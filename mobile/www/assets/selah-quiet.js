// @moasis-feature:selah-quiet-home
// 폰 화면: 첫 화면은 읽기 하나. 읽기 도구는 'Aa' 안에, 나머지는 '더보기' 안에. 기능은 옮기기만 하고 없애지 않는다.
(() => {
  "use strict";
  if (window.SelahQuiet) return;
  window.SelahQuiet = true;
  const ko = () => (document.documentElement.lang || "").toLowerCase().startsWith("ko");
  const $ = (s) => document.querySelector(s);
  const make = (tag, id) => { const n = document.createElement(tag); n.id = id; return n; };

  function arrange() {
    const picker = $(".passage-picker"), column = $(".layout>section");
    if (!picker || !column) return;
    document.documentElement.classList.add("sq");

    const tools = make("div", "sqTools");
    tools.hidden = true;
    for (const s of [".reader-display-controls", "#readerZoomControls", "#startTogetherReading", "#bibleLibrary", "#readerAudioPrimary", ".bible-audio-disclosure", ".audio-options-panel", "#readerEditionName"]) {
      const node = $(s);
      if (node) tools.append(node);
    }
    const open = make("button", "sqToolsButton");
    open.type = "button";
    open.textContent = "Aa";
    open.setAttribute("aria-controls", "sqTools");
    open.setAttribute("aria-expanded", "false");
    open.addEventListener("click", () => {
      tools.hidden = !tools.hidden;
      open.setAttribute("aria-expanded", String(!tools.hidden));
    });
    const play = $("#readerAudioBottomPlay");
    if (play) { play.classList.add("sq-inline"); picker.append(play); }
    picker.append(open, tools);

    const more = make("details", "sqMore");
    const summary = document.createElement("summary");
    const links = make("div", "sqLinks");
    for (const s of ["#homeLink", "#openForest", ".selah-mode-web-link"]) { const node = $(s); if (node) links.append(node); }
    more.append(summary, links);
    for (const s of [".magazine-drawer", "#friendsDrawer", ".community-area", ".creator-footer"]) { const node = $(s); if (node) more.append(node); }
    column.append(more);
    $("#openFriends")?.addEventListener("click", () => { more.open = true; }, true);
    // 초대 링크 같은 주소로 들어오면 펼쳐 둔다.
    if (/[?&#](invite|community|join|qt|friend)/i.test(location.search + location.hash)) more.open = true;
    label();
  }

  // 화면 언어가 한국어가 아닐 때, 새 기능의 한국어 문구도 영어로 보인다.
  const EN = {
    "📖 말씀 묵상": "📖 Scripture", "🌿 내 공간": "🌿 My space", "🏕️ 3D 커뮤니티": "🏕️ Community",
    "웹 3D 광장 열기 ↗": "Open the 3D square ↗", "✋ 손동작": "✋ Gestures",
    "⛪ 우리 교회를 정해 주세요": "⛪ Choose your church", "교회 찾기·만들기": "Find or create a church",
    "교회 바꾸기·만들기": "Change or create church", "성경 앱으로 바꾸기": "Use as Bible app",
    "개인 계정 만들기·로그인": "Sign in or create account",
    "⛪ 교회 기능을 쓰러 오셨나요? 우리 교회 설정하기": "⛪ Set up my church",
    "오늘의 큐티 정하기": "Today's QT", "온라인에서 큐티 찾아보기": "Find QT online",
    "손동작으로 읽기 · 공개 브라우저 확장": "Read with gestures · browser extension",
    "링크는 내 라이브러리에 저장되고 BlueCloud 연결 시 동기화됩니다. YouTube 영상은 ‘앱에서 재생’을 눌러야 플레이어가 열립니다.": "Links are saved to your library and sync with BlueCloud.",
  };
  const KO = Object.fromEntries(Object.entries(EN).map(([k, v]) => [v, k]));
  function label() {
    const map = ko() ? KO : EN;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      const text = node.nodeValue.trim();
      if (Object.hasOwn(map, text)) node.nodeValue = node.nodeValue.replace(text, map[text]);
    }
    const summary = $("#sqMore>summary");
    const more = ko() ? "더보기" : "More";
    if (summary && summary.textContent !== more) summary.textContent = more;
    const tools = $("#sqToolsButton");
    tools?.setAttribute("aria-label", ko() ? "읽기 도구" : "Reading tools");
  }

  if (!window.matchMedia("(max-width:720px)").matches) return;
  arrange();
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; label(); });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();
