const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('modules/decision-card.html', 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, 'decision card module must expose its renderer');
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    textContent: '', hidden: false, style: { setProperty() {} },
    classList: { toggle(name, enabled) { this[name] = enabled; } },
  });
  return elements.get(id);
}
const context = { window: {}, document: { getElementById: element } };
vm.runInNewContext(script, context);
context.window.renderDecisionCard({
  title: '마지막 조정 판정', action: '← 다음 장', time: '오후 5:00',
  metrics: '좌우축 · 520°/s · 4/4축 일치 · 기준 400°/s', reason: '빠른 관절축 회전', accent: '#26e4c2',
});
assert.equal(element('action').textContent, '← 왼쪽 스와이프 · 다음 장');
assert.equal(element('details').hidden, false);
assert.equal(element('metrics').textContent, '좌우축 · 520°/s · 4/4축 일치 · 기준 400°/s');
for (const [action, expected] of [
  ['→ 이전 장', '→ 오른쪽 스와이프 · 이전 장'],
  ['↑ 위 스크롤', '↑ 위쪽 스와이프 · 위로 스크롤'],
  ['↓ 아래 스크롤', '↓ 아래쪽 스와이프 · 아래로 스크롤'],
]) {
  context.window.renderDecisionCard({ action });
  assert.equal(element('action').textContent, expected);
}
context.window.renderDecisionCard({ title: '마지막 조정 판정', action: '', accent: '#26e4c2' });
assert.equal(element('action').textContent, '판정 대기');
assert.equal(element('details').hidden, true);
console.log('PASS: decision card renders and clears placeholder/detail states');
