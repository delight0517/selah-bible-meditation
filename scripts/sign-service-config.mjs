import { createPrivateKey, createPublicKey, createSign, createVerify } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configPath = path.join(root, 'remote-config/selah-service-config.json');
const serviceNames = ['bluecloud', 'cloudStorage', 'featureAnalytics', 'together', 'youtubeGateway'];
const defaults = {
  bluecloud: 'https://brainwire-f2gf.onrender.com',
  cloudStorage: 'https://cloud-account-storage.imdisablebutgoddisable.workers.dev',
  featureAnalytics: 'https://selah-feature-analytics.imdisablebutgoddisable.workers.dev',
  together: 'https://selah-together.rogan2534.workers.dev',
  youtubeGateway: 'https://selah-youtube-api-gateway.pages.dev'
};

export function normalizeEndpoint(value) {
  const url = new URL(String(value || '').trim());
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Endpoint must be an HTTPS origin without credentials, path, query, or fragment.');
  return url.origin;
}

export function verifyEnvelope(envelope, publicKey) {
  const payload = envelope?.payload;
  if (payload?.schema !== 'selah-service-config-v1' || !Number.isSafeInteger(payload.revision) || payload.revision < 1) return false;
  const verify = createVerify('SHA256');
  verify.update(JSON.stringify(payload));
  verify.end();
  return verify.verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(envelope.signature || '', 'base64'));
}

export function buildEnvelope({ previous, endpoints, privateKey, publicKey, now = new Date() }) {
  const normalized = Object.fromEntries(serviceNames.map(name => [name, normalizeEndpoint(endpoints[name])]));
  if (Object.keys(endpoints).some(name => !serviceNames.includes(name))) throw new Error('Unknown service name.');
  let revision = 1;
  const priorServices = {};
  if (previous) {
    if (!verifyEnvelope(previous, publicKey)) throw new Error('Existing service configuration signature is invalid.');
    revision = previous.payload.revision + 1;
    for (const name of serviceNames) {
      const prior = previous.payload.services[name];
      if (!prior) throw new Error(`Existing service configuration is missing ${name}.`);
      priorServices[name] = [...new Set([...(prior.aliases || []), normalizeEndpoint(prior.base)])];
    }
  }
  const payload = {
    schema: 'selah-service-config-v1',
    revision,
    issuedAt: now.toISOString(),
    services: Object.fromEntries(serviceNames.map(name => [name, {
      base: normalized[name],
      aliases: [...new Set([...(priorServices[name] || [normalized[name]]), normalized[name]])]
    }]))
  };
  const signer = createSign('SHA256');
  signer.update(JSON.stringify(payload));
  signer.end();
  return { payload, signature: signer.sign({ key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64') };
}

async function main() {
  const privatePem = process.env.SELAH_SERVICE_CONFIG_SIGNING_KEY;
  if (!privatePem) throw new Error('SELAH_SERVICE_CONFIG_SIGNING_KEY is required.');
  const source = await readFile(path.join(root, 'assets/service-endpoints.js'), 'utf8');
  const publicKey = source.match(/const PUBLIC_KEY = '([^']+)'/)?.[1];
  if (!publicKey || publicKey.includes('__SELAH_')) throw new Error('Embedded service-config public key is not initialized.');
  const publicPem = createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
  const previous = process.argv.includes('--bootstrap') ? null : await readFile(configPath, 'utf8').then(JSON.parse).catch(error => error.code === 'ENOENT' ? null : Promise.reject(error));
  const endpoints = Object.fromEntries(serviceNames.map(name => [name, process.env[`SELAH_SERVICE_${name.replace(/[A-Z]/g, letter => `_${letter}`).toUpperCase()}_URL`]?.trim() || previous?.payload.services[name].base || defaults[name]]));
  if (previous && serviceNames.every(name => normalizeEndpoint(endpoints[name]) === normalizeEndpoint(previous.payload.services[name].base))) throw new Error('No endpoint changes were provided.');
  const envelope = buildEnvelope({ previous, endpoints, privateKey: createPrivateKey(privatePem), publicKey: publicPem });
  if (!verifyEnvelope(envelope, publicPem)) throw new Error('The signing key does not match the embedded public key.');
  await writeFile(configPath, `${JSON.stringify(envelope, null, 2)}\n`, { mode: 0o644 });
  process.stdout.write(`Signed service config revision ${envelope.payload.revision}.\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
