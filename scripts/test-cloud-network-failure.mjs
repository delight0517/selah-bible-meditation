import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const CLOUD_TIMEOUT_MS=');
const source = html.slice(start, html.indexOf('\nasync function request(path', start)).replace(/\nlet selahSignupLocationPromise;[\s\S]*?(?=\nasync function cloudFetch)/, '');
const probeStart = html.indexOf('async function probeBlueCloud()');
const probe = html.slice(probeStart, html.indexOf('\n', probeStart));
assert.ok(start > 0 && probeStart > 0, 'cloud request code found in index.html');

function client(fetchImpl) {
  const events = [], timers = [], listeners = {};
  let now = 1000;
  const document = { hidden: false, addEventListener: (name, run) => { listeners[name] = run; } };
  const navigator = { onLine: true };
  const context = {
    document, navigator, AbortController, Date: { now: () => now }, apiBase: 'https://api.example',
    telemetryConsentKey: 'consent', localStorage: { getItem: () => '1' },
    setTimeout: (run, ms) => { timers.push({ run, ms }); return timers.length; }, clearTimeout: () => {},
    recordErrorTelemetry: (type, details) => events.push({ type, ...details }),
    fetch: (url, options) => fetchImpl({ url, options, timers })
  };
  vm.runInNewContext(`${source}\n${probe}\nthis.cloudFetch=cloudFetch;this.probeBlueCloud=probeBlueCloud;`, context);
  return { events, timers, navigator, call: context.cloudFetch, probe: context.probeBlueCloud,
    hide() { now += 10; document.hidden = true; listeners.visibilitychange(); },
    show() { now += 10; document.hidden = false; listeners.visibilitychange(); } };
}
const networkError = () => Promise.reject(new TypeError('Load failed'));
const untilAborted = ({ options, timers }) => new Promise((_, reject) => {
  options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
  timers.at(-1).run();
});

let app = client(networkError);
await assert.rejects(app.call('/cloud-state/selah', {}), TypeError);
assert.deepEqual(app.events, [{ type: 'api_network_error', route: 'cloud-state', name: 'NetworkError' }]);
assert.ok(app.timers[0].ms > 60000, 'a server waking from sleep can take about a minute');

app = client(untilAborted);
await assert.rejects(app.call('/auth/me', {}), { name: 'AbortError' });
assert.equal(app.events[0].name, 'Timeout');

app = client(() => { app.hide(); app.show(); return networkError(); });
await assert.rejects(app.call('/cloud-state/selah', {}), TypeError);
assert.equal(app.events.length, 0, 'a request cut off by leaving the app is not a server error');

app = client(networkError); app.navigator.onLine = false;
await assert.rejects(app.call('/cloud-state/selah', {}), TypeError);
assert.equal(app.events.length, 0, 'an offline device is not a server error');

app = client(untilAborted);
await app.probe();
assert.ok(app.timers[0].ms > 60000);
assert.deepEqual(app.events, [{ type: 'server_health_unreachable', route: 'health', name: 'Timeout' }]);

app = client(async () => ({ status: 503 }));
await app.call('/feedback/submit', {});
assert.equal(app.events[0].type, 'api_server_error');

console.log('cloud cold start, timeout, offline and background classification checks passed');
