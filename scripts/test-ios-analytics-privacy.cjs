const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('index.html', 'utf8');

function declaration(name) {
  const line = source.split('\n').find(line => line.startsWith('function ' + name + '(') || line.startsWith('async function ' + name + '('));
  assert.ok(line, 'Missing ' + name);
  return line;
}

async function check(platform) {
  const calls = [];
  const storage = new Map();
  const context = vm.createContext({
    window: { Capacitor: { getPlatform: () => platform } },
    localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
    selahInternalQa: false,
    selahAnalyticsOptOutKey: 'optout',
    selahFeatureNames: { scripture_read: true },
    preferredLocale: () => 'en',
    $: () => null,
    location: { pathname: '/' },
    fetch: (...args) => { calls.push(args); return Promise.resolve({ ok: true }); },
    Promise, Date
  });
  const names = ['selahIosPrivateMode', 'selahAnalyticsOptedOut', 'selahAnalyticsExcluded',
    'updateForestVisitors', 'trackSelahFeature', 'activateKoreanHomeExperiment', 'applyRegionalFeatureEmphasis'];
  vm.runInContext(names.map(declaration).join('\n'), context);
  await vm.runInContext('updateForestVisitors(); trackSelahFeature("scripture_read"); activateKoreanHomeExperiment(); applyRegionalFeatureEmphasis()', context);
  await Promise.resolve();
  assert.equal(vm.runInContext('selahAnalyticsExcluded()', context), platform === 'ios');
  if (platform === 'ios') {
    assert.equal(calls.length, 0);
    assert.equal(storage.size, 0);
  } else {
    assert.ok(calls.some(([url]) => url.includes('/analytics/event')));
    assert.ok(calls.some(([url]) => url.includes('/analytics/market')));
  }
}
(async () => {
  await check('ios');
  await check('web');
  for (const platform of ['ios', 'web']) {
    let locationCalls = 0, headers;
    const context = vm.createContext({
      window: { Capacitor: { getPlatform: () => platform } },
      selahSignupLocation: async () => { locationCalls++; return { country: 'KR', subdivisionCode: 'KR-11' }; },
      selahSignupDevice: () => ({ client: 'web', deviceClass: 'phone' }),
      appId: 'selah', token: '', cloudRetryAt: 0, Date,
      cloudFetch: async (_, options) => {
        headers = options.headers;
        return { ok: true, json: async () => ({}) };
      }
    });
    vm.runInContext([declaration('selahIosPrivateMode'), declaration('request')].join('\n'), context);
    await vm.runInContext('request("/auth/signup")', context);
    assert.equal(locationCalls, platform === 'ios' ? 0 : 1);
    assert.equal(Object.hasOwn(headers, 'x-selah-signup-country'), platform !== 'ios');
    assert.equal(Object.hasOwn(headers, 'x-selah-device-class'), platform !== 'ios');
  }
  console.log('iOS analytics privacy checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });

// Localized landing pages can load their own analytics script.
for (const path of ['fil/analytics.js', 'mobile/www/fil/analytics.js']) {
  const script = fs.readFileSync(path, 'utf8');
  vm.runInNewContext(script, { window: { Capacitor: { getPlatform: () => 'ios' } } });
}
