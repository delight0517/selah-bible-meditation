import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { buildEnvelope, normalizeEndpoint, verifyEnvelope } from './sign-service-config.mjs';

const source = await readFile(new URL('../assets/service-endpoints.js', import.meta.url), 'utf8');
const names = ['bluecloud', 'cloudStorage', 'featureAnalytics', 'together', 'youtubeGateway'];
const originals = {
  bluecloud: 'https://brainwire-f2gf.onrender.com',
  cloudStorage: 'https://cloud-account-storage.imdisablebutgoddisable.workers.dev',
  featureAnalytics: 'https://selah-feature-analytics.imdisablebutgoddisable.workers.dev',
  together: 'https://selah-together.rogan2534.workers.dev',
  youtubeGateway: 'https://selah-youtube-api-gateway.pages.dev'
};
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const publicDer = publicKey.export({ format: 'der', type: 'spki' });
const next = { ...originals, bluecloud: 'https://bluecloud-replacement.example', together: 'https://together-replacement.example' };
const endpoints = values => Object.fromEntries(names.map(name => [name, values[name]]));
let envelope = buildEnvelope({ endpoints: endpoints(originals), privateKey, publicKey, now: new Date('2026-10-21T00:00:00.000Z') });
assert.equal(verifyEnvelope(envelope, publicKey), true);
const updated = buildEnvelope({ previous: envelope, endpoints: endpoints(next), privateKey, publicKey, now: new Date('2026-10-21T00:05:00.000Z') });
assert.equal(updated.payload.revision, 2);
assert.ok(updated.payload.services.bluecloud.aliases.includes(originals.bluecloud));
assert.equal(verifyEnvelope(updated, publicKey), true);
const imported = await webcrypto.subtle.importKey('spki', publicDer, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
assert.equal(await webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, imported, Buffer.from(updated.signature, 'base64'), new TextEncoder().encode(JSON.stringify(updated.payload))), true);
assert.throws(() => normalizeEndpoint('http://bad.example'));
assert.throws(() => normalizeEndpoint('https://user:pass@bad.example'));
assert.throws(() => normalizeEndpoint('https://bad.example/api'));

function signed(payload) {
  const signer = createSign('SHA256');
  signer.update(JSON.stringify(payload)); signer.end();
  return { payload, signature: signer.sign({ key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}
function payloadFor(services, revision) {
  return { schema: 'selah-service-config-v1', revision, issuedAt: '2026-10-21T00:00:00.000Z', services: Object.fromEntries(names.map(name => [name, { base: services[name], aliases: [...new Set([originals[name], services[name]])] }])) };
}
async function runClient({ remote, cache = null, failConfig = false }) {
  const saved = new Map(cache ? [['selah.service-config.v1', JSON.stringify(cache)]] : []);
  const seen = [];
  const apiCalls = [];
  let apiStatus = 200;
  let config = remote;
  const nativeFetch = async input => {
    const url = String(input?.url || input);
    seen.push(url);
    if (url.includes('raw.githubusercontent.com')) {
      if (failConfig) throw Error('config_offline');
      return { ok: true, status: 200, json: async () => config };
    }
    apiCalls.push(url);
    return { ok: apiStatus < 400, status: apiStatus, json: async () => ({}) };
  };
  const listeners = {};
  const window = { fetch: nativeFetch, addEventListener: (name, callback) => { listeners[name] = callback; } };
  const context = { window, URL, Request, AbortSignal, TextEncoder, Uint8Array, Object, Set, Date, JSON, Error, crypto: webcrypto, atob: value => Buffer.from(value, 'base64').toString('binary'), localStorage: { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) } };
  vm.runInNewContext(source.replace(/const PUBLIC_KEY = '[^']+';/, `const PUBLIC_KEY = '${publicDer.toString('base64')}';`), context);
  await window.SelahServiceEndpoints.refresh();
  return { window, seen, apiCalls, saved, setConfig: value => { config = value; }, setApiStatus: value => { apiStatus = value; }, setOffline: () => { failConfig = true; } };
}

const client = await runClient({ remote: signed(payloadFor(next, 3)) });
await client.window.fetch(`${originals.together}/rooms`, { method: 'POST', body: '{}' });
assert.ok(client.seen.includes('https://together-replacement.example/rooms'));
await client.window.fetch(`${originals.bluecloud}/api/auth/me`);
assert.ok(client.seen.includes('https://bluecloud-replacement.example/api/auth/me'));
await client.window.fetch('https://unrelated.example/api/test');
assert.ok(client.seen.includes('https://unrelated.example/api/test'));

const nextAgain = { ...next, together: 'https://together-replacement-2.example' };
client.setConfig(signed(payloadFor(nextAgain, 4)));
client.setApiStatus(503);
const callsBeforeFailure = client.apiCalls.length;
await client.window.fetch(`${originals.together}/rooms`, { method: 'POST', body: '{}' });
await client.window.SelahServiceEndpoints.refresh();
assert.equal(client.apiCalls.length, callsBeforeFailure + 1, 'a failed write is not automatically replayed');
assert.equal(client.window.SelahServiceEndpoints.snapshot().revision, 4);
client.setApiStatus(200);
await client.window.fetch(`${originals.together}/rooms`);
assert.ok(client.seen.includes('https://together-replacement-2.example/rooms'));

const tamperedPayload = payloadFor({ ...next, bluecloud: 'https://attacker.example' }, 4);
client.setConfig({ payload: tamperedPayload, signature: signed(payloadFor(next, 4)).signature });
await client.window.SelahServiceEndpoints.refresh();
assert.equal(client.window.SelahServiceEndpoints.snapshot().services.bluecloud, next.bluecloud);

const cached = signed(payloadFor(next, 5));
const offline = await runClient({ cache: cached, failConfig: true });
await offline.window.fetch(`${originals.together}/rooms/abc`);
assert.ok(offline.seen.includes('https://together-replacement.example/rooms/abc'));
assert.equal(offline.window.SelahServiceEndpoints.snapshot().revision, 5);

console.log('remote service endpoint signature, URL validation, alias routing, tamper rejection, and offline cache checks passed');
