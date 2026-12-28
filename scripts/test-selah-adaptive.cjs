const test = require("node:test");
const assert = require("node:assert/strict");
const a = require("../assets/selah-adaptive.js");
const now = 1800000000000, day = 86400000;
test("reading is the default and invalid state is safe", () => {
  assert.deepEqual(a.effective(a.normalize(null,now)), []);
  assert.deepEqual(a.normalize({version:1,preset:"bad"},now).features, []);
});
test("unused features prompt without hiding automatically", () => {
  const s = a.configure(a.fresh(now),"custom",["notes","audio"],true,now);
  assert.deepEqual(a.due(s,now+15*day), ["notes","audio"]);
  assert.deepEqual(a.effective(s), ["notes","audio"]);
  s.usedAt.notes = now+10*day;
  assert.deepEqual(a.due(s,now+15*day), ["audio"]);
});
test("settings-only features can be opened for the session", () => {
  let s = a.configure(a.fresh(now),"full",[],true,now);
  s = a.decide(s,"audio","settings",now+15*day);
  assert.ok(!a.effective(s).includes("audio"));
  assert.ok(a.effective(s,new Set(["audio"])).includes("audio"));
  assert.ok(!a.due(s,now+50*day).includes("audio"));
});
test("off, keep and later decisions are reversible and respect cooldown", () => {
  let s = a.configure(a.fresh(now),"full",[],true,now);
  s = a.decide(s,"audio","off",now+15*day);
  assert.ok(!a.effective(s).includes("audio"));
  assert.equal(s.preset,"custom");
  s = a.decide(s,"notes","keep",now+15*day);
  assert.ok(!a.due(s,now+16*day).includes("notes"));
  s = a.decide(s,"review","later",now+15*day);
  assert.ok(!a.due(s,now+16*day).includes("review"));
  s = a.configure(s,"full",[],false,now+16*day);
  assert.ok(a.effective(s).includes("audio"));
  assert.deepEqual(a.due(s,now+40*day),[]);
});
