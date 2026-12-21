(() => {
  const CONFIG_URL = 'https://raw.githubusercontent.com/delight0517/selah-bible-meditation/main/remote-config/selah-service-config.json';
  const PUBLIC_KEY = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEeYwxggArGheHLUo1382e7c99xlLdFytmP35slDqcvrlHYwylpDJ8gE939j0qkjrDBlIOIy7X6HAnRXlF4Wfvww==';
  const STORAGE_KEY = 'selah.service-config.v1';
  const CHECKED_KEY = 'selah.service-config.checked-at';
  const defaults = {
    bluecloud: 'https://brainwire-f2gf.onrender.com',
    cloudStorage: 'https://cloud-account-storage.imdisablebutgodisable.workers.dev',
    featureAnalytics: 'https://selah-feature-analytics.imdisablebutgodisable.workers.dev',
    together: 'https://selah-together.rogan2534.workers.dev',
    youtubeGateway: 'https://selah-youtube-api-gateway.pages.dev'
  };
  const nativeFetch = window.fetch.bind(window);
  let active = defaults;
  let highestRevision = 0;
  let cacheReady;
  let refreshPromise;
  let lastChecked = 0;
  let routes = Object.fromEntries(Object.entries(defaults).map(([name, base]) => [base, base]));

  const normalizedBase = value => {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('invalid_service_endpoint');
    return url.origin;
  };
  const decodeBase64 = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
  async function verify(envelope) {
    const payload = envelope?.payload;
    if (payload?.schema !== 'selah-service-config-v1' || !Number.isSafeInteger(payload.revision) || payload.revision < 1) return false;
    const serviceNames = Object.keys(defaults);
    if (!payload.services || !serviceNames.every(name => payload.services[name]) || Object.keys(payload.services).some(name => !serviceNames.includes(name))) return false;
    try {
      const services = {}, verifiedRoutes = {};
      for (const name of serviceNames) {
        const service = payload.services[name];
        const base = normalizedBase(service.base);
        services[name] = base;
        verifiedRoutes[normalizedBase(defaults[name])] = base;
        for (const alias of service.aliases || []) verifiedRoutes[normalizedBase(alias)] = base;
      }
      const key = await crypto.subtle.importKey('spki', decodeBase64(PUBLIC_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, decodeBase64(envelope.signature), new TextEncoder().encode(JSON.stringify(payload)));
      return valid ? { revision: payload.revision, services, routes: verifiedRoutes } : false;
    } catch { return false; }
  }
  function save(envelope, verified) {
    if (!verified || verified.revision <= highestRevision) return false;
    active = verified.services;
    routes = verified.routes;
    highestRevision = verified.revision;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope)); } catch {}
    return true;
  }
  cacheReady = (async () => {
    try {
      const cached = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      const verified = await verify(cached);
      if (verified) save(cached, verified);
      lastChecked = Number(localStorage.getItem(CHECKED_KEY)) || 0;
    } catch {}
  })();
  async function refresh(force = false) {
    await cacheReady;
    if (refreshPromise) return refreshPromise;
    if (!force && Date.now() - lastChecked < 5 * 60 * 1000) return false;
    refreshPromise = (async () => {
      try {
        const response = await nativeFetch(CONFIG_URL, { cache: 'no-store', signal: AbortSignal.timeout(2500) });
        if (!response.ok) return false;
        const envelope = await response.json();
        const verified = await verify(envelope);
        if (verified && verified.revision > highestRevision) save(envelope, verified);
        return !!verified;
      } catch { return false; }
      finally {
        lastChecked = Date.now();
        try { localStorage.setItem(CHECKED_KEY, String(lastChecked)); } catch {}
        refreshPromise = null;
      }
    })();
    return refreshPromise;
  }
  function rewrite(input) {
    let source;
    try { source = new URL(typeof input === 'string' || input instanceof URL ? input.href || input : input.url); } catch { return { input, managed: false }; }
    const base = routes[source.origin];
    if (!base) return { input, managed: false };
    if (base === source.origin) return { input, managed: true };
    source.protocol = new URL(base).protocol;
    source.host = new URL(base).host;
    if (input instanceof Request) return { input: new Request(source.href, input), managed: true };
    return { input: source.href, managed: true };
  }
  window.fetch = async (input, init) => {
    await cacheReady;
    let target = rewrite(input);
    if (!target.managed) return nativeFetch(input, init);
    if (highestRevision === 0) {
      await refresh();
      target = rewrite(input);
    }
    let response;
    try { response = await nativeFetch(target.input, init); }
    catch (error) { void refresh(true); throw error; }
    if (response.status >= 500) void refresh(true);
    return response;
  };
  window.SelahServiceEndpoints = { refresh: () => refresh(true), snapshot: () => ({ revision: highestRevision, services: active }) };
  window.addEventListener('online', () => void refresh(true));
  void refresh();
})();
