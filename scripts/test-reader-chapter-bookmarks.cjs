const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const SelahData = require('./unified-data.js');
const html = fs.readFileSync('index.html', 'utf8');
function between(start, end) {
  const from = html.indexOf(start), to = html.indexOf(end, from);
  assert.ok(from >= 0 && to > from, 'missing source block');
  return html.slice(from, to);
}
let currentVerse = 18, verseTop = 80, readerScrollTop = 240;
const reader = {
  get scrollTop() { return readerScrollTop; },
  set scrollTop(value) { readerScrollTop = value; },
  scrollHeight: 1000,
  clientHeight: 200,
  getBoundingClientRect: () => ({ top: 100, height: 200 }),
  querySelectorAll: () => [{
    dataset: { verse: String(currentVerse) },
    querySelector: selector => selector === '.bible-verse-num' ? { textContent: String(currentVerse) } : null,
    getBoundingClientRect: () => ({ top: verseTop, height: 40, bottom: verseTop + 40 })
  }]
};
const db = {
  bibleBook: 'MAT',
  bibleChapter: 7,
  passage: 6,
  customPassageActive: false,
  readingState: { book: 'MAT', chapter: 7, passage: 6, verseAnchor: 18, verseOffset: 0.5, scrollRatio: 0.3 }
};
const context = {
  db,
  activeBibleData: { id: 'KRV' },
  activeBibleBookId: 'MAT',
  activeBibleBooks: [{ id: 'MAT', numberOfChapters: 28 }],
  passages: Array.from({ length: 28 }, (_, index) => ({ chapter: index + 1 })),
  meditationView: { classList: { contains: () => true } },
  $: () => reader,
  setTimeout: () => 1,
  clearTimeout: () => {},
  requestAnimationFrame: callback => callback(),
  currentPassageIndex: () => db.passage,
  trackSelahFeature: () => {},
  revealBibleSource: () => {},
  persist: () => {},
  scheduleSync: () => {},
  ensureCurrentBibleChapter: async () => {},
  preloadAdjacentBibleChapters: () => {},
  applyReadingPosition: () => {}
};
vm.createContext(context);
vm.runInContext(
  'let readingSyncTimer=0;'+between('function scrollRatio(el)', 'function applyReadingPosition(){')+
  between('function chapterBookmarkKey', 'function saveCurrentChapterBookmark') +
  between('function saveCurrentChapterBookmark', 'function mergeSharedProgress') +
  between('function selectMeditationChapter(index,track=true){', '$("passageBookSelect").onchange='),
  context
);
context.saveCurrentChapterBookmark();
assert.equal(db.chapterReadingPositions['MAT::7'].verseAnchor, 18);
assert.equal(db.chapterReadingPositions['MAT::7'].verseOffset, 0.5);

(async () => {
  await context.selectMeditationChapter(7);
  assert.equal(db.bibleChapter, 8);
  assert.equal(db.readingState.verseAnchor, 1, 'an unvisited chapter starts at verse 1');
  assert.equal(db.readingState.scrollRatio, 0, 'an unvisited chapter starts at the top');

  currentVerse = 4;
  verseTop = 70;
  readerScrollTop = 300;
  context.saveCurrentChapterBookmark();
  await context.selectMeditationChapter(6);
  assert.equal(db.bibleChapter, 7);
  assert.equal(db.readingState.verseAnchor, 18, 'returning restores the saved verse');
  assert.equal(db.readingState.verseOffset, 0.5, 'returning restores its position');

  const left = { chapterReadingPositions: { 'MAT::7': { verseAnchor: 18, updatedAt: 20 } } };
  const right = { chapterReadingPositions: { 'MAT::8': { verseAnchor: 1, updatedAt: 30 } } };
  const merged = SelahData.merge(left, right);
  assert.equal(merged.chapterReadingPositions['MAT::7'].verseAnchor, 18);
  assert.equal(merged.chapterReadingPositions['MAT::8'].verseAnchor, 1);
  console.log('PASS new chapter starts at verse 1; returning restores its per-chapter bookmark; bookmarks merge across devices');
})().catch(error => { console.error(error); process.exitCode = 1; });
