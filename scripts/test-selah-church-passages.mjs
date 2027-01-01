import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../assets/selah-church.js',import.meta.url),'utf8')
 .replace('  if (document.readyState === "loading")','  window.testPassages = {parsePassage, explicitPassage};\n  if (document.readyState === "loading")');
const context={window:{},document:{readyState:'loading',addEventListener(){}},setInterval(){},URL,URLSearchParams};
vm.runInNewContext(source,context);
const {parsePassage,explicitPassage}=context.window.testPassages;
assert.equal(parsePassage('마태복음 5:1-12').book,'MAT');
assert.equal(parsePassage('요한복음 3장 16절').verse,16);
assert.equal(parsePassage('시편 23').chapter,23);
assert.equal(parsePassage('요한1서 2:1').book,'1JN');
assert.equal(parsePassage('마태복음 99:1'),null);
assert.equal(parsePassage('마태복음 5:12-1'),null);
assert.equal(explicitPassage('주일예배 (마태복음 5:1-12) 말씀'),'마태복음 5:1-12');
assert.equal(explicitPassage('사랑의 말씀 설교'),'');
console.log('Passage navigation parsing tests passed');
