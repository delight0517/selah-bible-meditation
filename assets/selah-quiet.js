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
    for (const s of [".meditation-entry", ".reader-display-controls", "#readerZoomControls", "#startTogetherReading", "#bibleLibrary", "#readerAudioPrimary", ".bible-audio-disclosure", ".audio-options-panel", "#readerEditionName"]) {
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
    for (const s of ["#openFriends", "#accountBtn"]) { const node = $(s); if (node) links.append(node); }
    $("#openFriends")?.addEventListener("click", () => { more.open = true; }, true);
    const church = make("button", "sqChurch");
    church.type = "button";
    church.textContent = "⛪";
    church.hidden = true;
    // 교회가 있으면 교회 칸을 펼쳐 보이고, 없으면 바로 설정 창을 연다.
    church.addEventListener("click", () => {
      const panel = $("#selahChurchPanel");
      if (!panel) return;
      const setup = !panel.querySelector('[data-act="open"],[data-act="retry"]') && panel.querySelector('[data-act="start"],[data-act="find"]');
      if (setup) return setup.click();
      more.open = true;
      panel.scrollIntoView({ block: "start" });
    });
    $(".topright")?.prepend(church);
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
  // 탭은 머리글 안으로, 교회 칸은 '더보기' 안으로. 둘 다 나중에 만들어질 수 있다.
  function place() {
    const bar = $("#selahModeBar"), header = $("header.top"), more = $("#sqMore"), panel = $("#selahChurchPanel");
    if (bar && header && bar.parentElement !== header) header.insertBefore(bar, header.querySelector(".topright"));
    if (panel && more && panel.parentElement !== more) {
      const village = $("#selahVillage");
      if (village) more.before(village);
      $("#sqLinks").after(panel);
    }
    const church = $("#sqChurch");
    if (church) {
      church.hidden = !panel;
      church.classList.toggle("sq-alert", !!panel?.querySelector('[data-act="approve"]'));
    }
  }
  function label() {
    place();
    const tabNames = ko() ? ["말씀", "내 공간", "함께"] : ["Bible", "Mine", "Together"];
    document.querySelectorAll(".selah-mode-tab").forEach((tab, i) => {
      if (tabNames[i] && tab.textContent !== tabNames[i]) tab.textContent = tabNames[i];
    });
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
    $("#sqChurch")?.setAttribute("aria-label", ko() ? "우리 교회" : "My church");
    for (const [s, k, e] of [["#openFriends", "친구 추가", "Add friend"], ["#accountBtn", "계정 연결", "Account"]]) {
      const node = $(s), text = ko() ? k : e;
      if (node && node.dataset.sqLabel !== text) node.dataset.sqLabel = text;
    }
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
