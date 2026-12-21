'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

// 1. Validate selah-community-3d.js syntax & public API
const engineSrc = read('assets/selah-community-3d.js');
const sandbox = {
  window: {},
  localStorage: { getItem: () => null, setItem: () => {} },
  performance: { now: () => 0 },
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  document: { activeElement: null },
};
sandbox.window = sandbox;
vm.runInNewContext(engineSrc, sandbox, { filename: 'assets/selah-community-3d.js' });
assert.equal(typeof sandbox.SelahCommunity3D?.create, 'function', 'SelahCommunity3D.create must be exported');
assert.ok(Array.isArray(sandbox.SelahCommunity3D.OUTFIT_COLORS) && sandbox.SelahCommunity3D.OUTFIT_COLORS.length >= 4);
assert.ok(Array.isArray(sandbox.SelahCommunity3D.ACCESSORIES) && sandbox.SelahCommunity3D.ACCESSORIES.length >= 4);

// 2. Validate index.html integration (tabs, 3D mount, GitHub login, hash token)
const indexHtml = read('index.html');
assert.match(indexHtml, /id="selahModeBar"/, 'index.html must include mode bar');
assert.match(indexHtml, /id="selahCommunityAppView"/, 'index.html must include 3D community view mount');
assert.match(indexHtml, /id="githubLoginButton"/, 'index.html must include GitHub login button');
assert.match(indexHtml, /\/api\/auth\/github\?/, 'index.html must trigger BlueCloud GitHub OAuth');
assert.match(indexHtml, /selahAuthToken/, 'index.html must consume selahAuthToken from OAuth redirect');
assert.match(indexHtml, /assets\/selah-community-3d\.js/, 'index.html must load selah-community-3d.js');
assert.match(indexHtml, /styles\/selah-community-3d\.css/, 'index.html must load selah-community-3d.css');
assert.match(indexHtml, /detox-endurance/, 'index.html must integrate /detox-endurance');

// 3. Validate standalone web community.html
const communityHtml = read('community.html');
assert.match(communityHtml, /id="communityStageMount"/, 'community.html must mount 3D stage');
assert.match(communityHtml, /id="githubLoginButton"/, 'community.html must include GitHub login button');
assert.match(communityHtml, /selahAuthToken/, 'community.html must handle OAuth return token');
assert.match(communityHtml, /selahCommunity/, 'community.html must support community invite URLs');
assert.match(communityHtml, /SelahCommunity3D\.create/, 'community.html must instantiate SelahCommunity3D');
assert.match(communityHtml, /detox-endurance/, 'community.html must integrate /detox-endurance');
assert.match(engineSrc, /data-3d-detox-badge/, 'selah-community-3d.js must render Detox endurance HUD badge');
assert.match(engineSrc, /data-3d-block-stage/, 'selah-community-3d.js must render blocking stage toggles for 3D garden growth');
assert.match(engineSrc, /data-3d-profile-form/, 'selah-community-3d.js must include nickname & avatar profile form');
assert.match(indexHtml, /\/account\/nickname/, 'index.html must sync nickname with BlueCloud');
assert.match(communityHtml, /\/account\/avatar/, 'community.html must sync avatar with BlueCloud');
assert.match(engineSrc, /data-3d-wall-form/, 'selah-community-3d.js must include 3D Prayer & Memo Wall board');
assert.match(engineSrc, /data-3d-wall-reply-form/, 'selah-community-3d.js must include life-sharing reply form');
assert.match(indexHtml, /\/prayer-wall/, 'index.html must integrate /prayer-wall');
assert.match(communityHtml, /\/prayer-wall/, 'community.html must integrate /prayer-wall');
assert.match(engineSrc, /data-3d-plaza-chat-form/, 'selah-community-3d.js must include live plaza chat form');
assert.match(indexHtml, /\/plaza-chat/, 'index.html must integrate /plaza-chat');
assert.match(communityHtml, /\/plaza-chat/, 'community.html must integrate /plaza-chat');

// 5. Validate Three.js Low-Poly Medieval Village 3D engine
const villageSrc = read('assets/selah-medieval-village-3d.js');
vm.runInNewContext(villageSrc, sandbox, { filename: 'assets/selah-medieval-village-3d.js' });
assert.equal(typeof sandbox.SelahMedievalVillage3D?.isSupported, 'function', 'SelahMedievalVillage3D.isSupported must be exported');
assert.equal(typeof sandbox.SelahMedievalVillage3D?.create, 'function', 'SelahMedievalVillage3D.create must be exported');
assert.match(indexHtml, /assets\/vendor\/three\.min\.js/, 'index.html must load vendored three.min.js');
assert.match(indexHtml, /assets\/selah-medieval-village-3d\.js/, 'index.html must load selah-medieval-village-3d.js');
assert.match(communityHtml, /assets\/vendor\/three\.min\.js/, 'community.html must load vendored three.min.js');
assert.match(communityHtml, /assets\/selah-medieval-village-3d\.js/, 'community.html must load selah-medieval-village-3d.js');

// 6. Validate Desktop Expedition 2D mini-game & tribe unlocks
const expSrc = read('assets/selah-expedition-2d.js');
vm.runInNewContext(expSrc, sandbox, { filename: 'assets/selah-expedition-2d.js' });
assert.equal(typeof sandbox.SelahExpedition2D?.mount, 'function', 'SelahExpedition2D.mount must be exported');
assert.equal(sandbox.SelahExpedition2D.TRIBES.length, 7, 'Must provide 5 core tribes + 2 future app-link tribes');
const lowBuffs = sandbox.SelahExpedition2D.computeHealthBuffs({ stageCount: 0, detoxDays: 0, attendanceCount: 0, reflectionCount: 0 });
const highBuffs = sandbox.SelahExpedition2D.computeHealthBuffs({ stageCount: 5, detoxDays: 3, attendanceCount: 5, reflectionCount: 3 });
const linkedBuffs = sandbox.SelahExpedition2D.computeHealthBuffs({ stageCount: 5, detoxDays: 3, attendanceCount: 5, reflectionCount: 3, linkedApps: ['health_trainer', 'sleep_routine'] });
const limitBuffs = sandbox.SelahExpedition2D.computeHealthBuffs({
  stageCount: 0, detoxDays: 0, attendanceCount: 0, reflectionCount: 0,
  limits: {
    youtube: { installed: true, usedSecondsToday: 0, unusedToday: true },
    instagram: { installed: true, usedSecondsToday: 0, unusedToday: true },
  },
});
assert.ok(limitBuffs.youtubeUnused && limitBuffs.instagramUnused && limitBuffs.atkBonusPct === 55, 'Unused YouTube & Instagram limits must grant +55% synergy attack buff');
assert.ok(highBuffs.atkBonusPct > lowBuffs.atkBonusPct, 'Healthy app usage must boost attack bonus');
assert.equal(sandbox.SelahExpedition2D.TRIBES.filter((t) => t.isUnlocked(lowBuffs)).length, 1);
assert.equal(sandbox.SelahExpedition2D.TRIBES.filter((t) => t.isUnlocked(highBuffs)).length, 5);
assert.equal(sandbox.SelahExpedition2D.TRIBES.filter((t) => t.isUnlocked(linkedBuffs)).length, 7);
assert.match(indexHtml, /selah-expedition-2d\.js/, 'index.html must load selah-expedition-2d.js');
assert.match(communityHtml, /selah-expedition-2d\.js/, 'community.html must load selah-expedition-2d.js');

// 4. Validate mobile/www parity copies
for (const rel of ['community.html', 'styles/selah-community-3d.css', 'assets/selah-community-3d.js', 'index.html']) {
  const rootBytes = read(rel).replace(/\r\n/g, '\n');
  const mobileBytes = read(path.join('mobile/www', rel)).replace(/\r\n/g, '\n');
  assert.equal(mobileBytes, rootBytes, `mobile/www/${rel} must match ${rel}`);
}

console.log('test-community-3d.cjs ok');
