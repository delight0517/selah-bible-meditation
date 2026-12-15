// Checks the reader-mode A/B choice and the public-reading rights gate without a browser.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function load({ search = "", stored = {}, random = 0 } = {}) {
  const storage = new Map(Object.entries(stored));
  const node = () => ({ addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }, classList: { contains() { return false; }, add() {}, remove() {} }, dataset: {}, style: { setProperty() {} }, setAttribute() {} });
  const document = { readyState: "complete", visibilityState: "visible", addEventListener() {}, querySelector() { return null; }, getElementById() { return null; },
    createElement: node, body: node(), documentElement: { lang: "ko", classList: { add() {}, remove() {} } } };
  const rights = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "bible-rights.json"), "utf8"));
  const context = {
    document, location: { search }, console, URLSearchParams, performance, setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {},
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    crypto: { getRandomValues: (array) => { array[0] = random; return array; } },
    fetch: () => Promise.resolve({ ok: true, json: () => rights }), addEventListener() {}, requestAnimationFrame: (fn) => fn(),
    bibleRightsRegistryPromise: Promise.resolve(rights), selahAnalyticsExcluded: () => true
  };
  context.window = context; context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "assets", "selah-immersive-reader.js"), "utf8"), context);
  return { api: context.SelahImmersiveReader, storage };
}

(async () => {
  const variantKey = "selah.experiment.reader-mode-v1.variant";
  const statsKey = "selah.readerMode.stats";
  // A new reader is assigned once and keeps the same mode.
  let { api, storage } = load({ random: 10 });
  assert.equal(api.assignedVariant(), "a");
  assert.equal(storage.get(variantKey), "a");
  ({ api } = load({ random: 200 }));
  assert.equal(api.preferredMode(), "b");
  assert.equal(load({ search: "?reader_mode=b", random: 10 }).api.preferredMode(), "b");

  const stats = (a, b) => JSON.stringify({ a: { picks: 0, chapters: 0, ...a }, b: { picks: 0, chapters: 0, ...b }, lastPick: "" });
  // Too few sessions in one mode: keep the assigned mode.
  ({ api } = load({ stored: { [variantKey]: "a", [statsKey]: stats({ sessions: 5, seconds: 300 }, { sessions: 2, seconds: 2000 }) } }));
  assert.equal(api.preferredMode(), "a");
  // Both modes tried enough and immersive holds attention clearly longer: lean to immersive.
  ({ api } = load({ stored: { [variantKey]: "a", [statsKey]: stats({ sessions: 4, seconds: 400 }, { sessions: 3, seconds: 900 }) } }));
  assert.equal(api.preferredMode(), "b");
  // A small difference (under 20%) keeps the assignment.
  ({ api } = load({ stored: { [variantKey]: "a", [statsKey]: stats({ sessions: 4, seconds: 400 }, { sessions: 4, seconds: 440 }) } }));
  assert.equal(api.preferredMode(), "a");
  // Repeatedly choosing a mode by hand wins over timing.
  ({ api } = load({ stored: { [variantKey]: "b", [statsKey]: stats({ sessions: 1, seconds: 10, picks: 3 }, { sessions: 9, seconds: 9000, picks: 1 }) } }));
  assert.equal(api.preferredMode(), "a");

  // Public readings only for editions whose redistribution is verified.
  assert.equal(await api._test.publicAllowed("ko-krv1961"), true);
  assert.equal(await api._test.publicAllowed("AAB"), false);
  assert.equal(await api._test.publicAllowed("unknown-edition"), false);
  console.log("Selah immersive reader A/B choice and recording rights gate: ok");
})().catch((error) => { console.error(error); process.exit(1); });
