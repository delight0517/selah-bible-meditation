// @moasis-feature:selah-immersive-reader
// Immersive book-like reader, reader-mode A/B comparison and verse-marked voice readings.
// Runs after the main app script and reads its shared state (currentPassage, activeBibleData, ...).
(() => {
  "use strict";
  if (window.SelahImmersiveReader) return;

  // ---------- small helpers ----------
  const call = (name, ...args) => { try { const fn = globalThis[name] ?? safeEval(name); return typeof fn === "function" ? fn(...args) : undefined; } catch { return undefined; } };
  // Top-level `let`/`function` bindings of the main classic script are global lexical names,
  // reachable by bare name but not always as window properties.
  function safeEval(name) { try { return Function("return typeof " + name + "!=='undefined'?" + name + ":undefined")(); } catch { return undefined; } }
  const read = (name) => safeEval(name);
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const locale = () => { const value = call("preferredLocale") || document.documentElement.lang || "ko"; return String(value); };
  const isKo = () => locale().toLowerCase().startsWith("ko");
  const store = {
    get(key, fallback) { try { const raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
  };
  const fmtTime = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  const TEXT = {
    ko: {
      chapter: (n) => n + "장", close: "읽기 닫기", settings: "읽기 설정", record: "녹음", listen: "듣기",
      classic: "기본 읽기로", next: (n) => n + "장으로 이어 읽기", prev: "이전 장", nextShort: "다음 장",
      settingsTitle: "읽기 설정", done: "완료", size: "글자 크기 (두 손가락으로도 바꿀 수 있어요)", smaller: "글자 작게", bigger: "글자 크게",
      marks: "구분 표시", marksBoth: "장과 절", marksChapter: "장만", turn: "넘기기", turnPage: "책장처럼", turnScroll: "위아래 스크롤",
      font: "글꼴", fontSerif: "명조", fontSans: "고딕", theme: "배경", themePaper: "종이", themeWhite: "흰색", themeNight: "밤",
      sizeToast: (n) => "글자 크기 " + n, loading: "말씀을 불러오는 중이에요.",
      openImmersive: "몰입 읽기", recording: "녹음 중", paused: "잠시 멈춤", nextVerse: (n) => "다음 절 · " + n + "절", lastVerse: "마지막 절이에요",
      undo: "한 절 되돌리기", pause: "잠시 멈춤", resume: "이어서 녹음", finish: "마치기", cancel: "녹음 취소", cancelConfirm: "녹음 지우기",
      marked: (count, verse) => count + "개 절 표시됨 · 지금 " + verse + "절",
      noMic: "이 기기에서는 녹음을 쓸 수 없어요.", micDenied: "마이크 사용을 허락해야 녹음할 수 있어요.",
      reviewTitle: "녹음 확인", playFrom: (v) => v + "절부터 듣기", markersHint: "절 표시를 누르면 그 절부터 들려요",
      translation: "읽은 번역본", who: "누가 들을 수 있나요", private: "나만 듣기", public: "모두에게 공개",
      privateNote: "이 기기의 내 기록에만 남아요. 언제든 다시 듣거나 지울 수 있어요.",
      publicNote: "저장하면 올라가고, 누구나 이 장에서 내 이름과 함께 들을 수 있어요.",
      accountNote: "저장하면 내 계정에 올라가요. 나만 들을 수 있고 다른 기기에서도 들려요.",
      uploaded: "올렸어요.", uploadFailed: "올리지 못해 이 기기에만 저장했어요.", upload: "올리기", report: "신고", reported: "신고를 접수했어요.",
      publicBadge: "공개", accountBadge: "내 계정", deviceBadge: "이 기기", loadingList: "불러오는 중…", listFailed: "서버에 연결하지 못했어요.", removeFailed: "서버에서 지우지 못했어요. 다시 해 주세요.",
      publicNeedsLogin: "공개하려면 먼저 로그인해 주세요.",
      publicBlocked: "이 번역본은 공개 낭독 허락을 아직 확인하지 못해서 나만 듣기로만 저장돼요.",
      rerecord: "다시 녹음", save: "저장", saved: "녹음을 저장했어요.", saveFailed: "녹음을 저장하지 못했어요.",
      libraryTitle: (ref) => ref + " 듣기", mine: "내 녹음", publicList: "공개 낭독", all: "전체",
      emptyMine: "아직 이 장의 녹음이 없어요. 위의 '녹음'으로 직접 읽어 남겨 보세요.",
      emptyPublic: "아직 이 장의 공개 낭독이 없어요.",
      verses: (n) => n + "개 절", pending: "공개 대기", privateBadge: "나만", play: "재생", stop: "멈춤", remove: "지우기",
      readAlong: (v) => v + "절 읽는 중", recordStart: "녹음 시작", markLabel: (v) => v + "절"
    },
    en: {
      chapter: (n) => "Chapter " + n, close: "Close reader", settings: "Reading settings", record: "Record", listen: "Listen",
      classic: "Classic reader", next: (n) => "Continue to chapter " + n, prev: "Previous chapter", nextShort: "Next chapter",
      settingsTitle: "Reading settings", done: "Done", size: "Text size (or pinch with two fingers)", smaller: "Smaller text", bigger: "Larger text",
      marks: "Show", marksBoth: "Chapters and verses", marksChapter: "Chapters only", turn: "Turn pages", turnPage: "Like a book", turnScroll: "Scroll",
      font: "Font", fontSerif: "Serif", fontSans: "Sans", theme: "Background", themePaper: "Paper", themeWhite: "White", themeNight: "Night",
      sizeToast: (n) => "Text size " + n, loading: "Loading Scripture.",
      openImmersive: "Immersive", recording: "Recording", paused: "Paused", nextVerse: (n) => "Next verse · " + n, lastVerse: "Last verse",
      undo: "Undo one verse", pause: "Pause", resume: "Resume", finish: "Finish", cancel: "Cancel", cancelConfirm: "Delete recording",
      marked: (count, verse) => count + " verses marked · now verse " + verse,
      noMic: "Recording isn't available on this device.", micDenied: "Allow the microphone to record.",
      reviewTitle: "Review recording", playFrom: (v) => "Play from verse " + v, markersHint: "Tap a verse mark to play from there",
      translation: "Translation read", who: "Who can listen", private: "Only me", public: "Everyone",
      privateNote: "Kept only on this device. Listen again or delete any time.",
      publicNote: "Saving uploads it; anyone can listen to it here with your name.",
      accountNote: "Saving uploads it to your account. Only you can listen, on any device.",
      uploaded: "Uploaded.", uploadFailed: "Upload failed; kept on this device.", upload: "Upload", report: "Report", reported: "Report received.",
      publicBadge: "Public", accountBadge: "My account", deviceBadge: "This device", loadingList: "Loading…", listFailed: "Couldn't reach the server.", removeFailed: "Couldn't delete it from the server.",
      publicNeedsLogin: "Sign in to publish.", publicBlocked: "Public readings of this translation aren't cleared yet, so it is saved as private.",
      rerecord: "Record again", save: "Save", saved: "Recording saved.", saveFailed: "Couldn't save the recording.",
      libraryTitle: (ref) => "Listen to " + ref, mine: "My recordings", publicList: "Public readings", all: "All",
      emptyMine: "No recordings for this chapter yet.", emptyPublic: "No public readings for this chapter yet.",
      verses: (n) => n + " verses", pending: "Waiting", privateBadge: "Private", play: "Play", stop: "Stop", remove: "Delete",
      readAlong: (v) => "Reading verse " + v, recordStart: "Start recording", markLabel: (v) => "v" + v
    }
  };
  const tx = (key, ...args) => { const dict = isKo() ? TEXT.ko : TEXT.en; const value = dict[key] ?? TEXT.en[key] ?? key; return typeof value === "function" ? value(...args) : value; };

  // ---------- reading data ----------
  function passageInfo() {
    const passage = call("currentPassage");
    if (!passage) return null;
    const index = Number(call("currentPassageIndex")) || 0;
    const db = read("db") || {};
    const books = read("activeBibleBooks") || [];
    const bookId = read("activeBibleBookId") || "MAT";
    const bible = read("activeBibleData") || {};
    const book = books.find((item) => item.id === bookId);
    const custom = !!db.customPassageActive;
    const chapter = Number(passage.chapter || index + 1);
    return {
      custom, bookId, chapter,
      bookName: custom ? (passage.ref || "") : (book?.name || book?.commonName || bookId),
      ref: custom ? (passage.ref || "") : (book?.name || book?.commonName || bookId) + " " + tx("chapter", chapter),
      verses: Array.isArray(passage.verses) ? passage.verses.map((v) => ({ verse: Number(v.verse), text: String(v.text || "") })) : null,
      text: passage.text || "",
      translationId: bible.id || "default",
      translationName: bible.shortName || bible.name || bible.englishName || bible.id || "",
      rightsId: bible.rightsId || bible.id || "",
      hasNext: !custom && !!call("adjacentBibleChapter", 1),
      hasPrev: !custom && !!call("adjacentBibleChapter", -1)
    };
  }

  // ---------- preferences ----------
  const PREFS_KEY = "selah.immersiveReader.prefs";
  const defaults = { size: 21, marks: "both", turn: "scroll", font: "serif", theme: "paper" };
  let prefs = { ...defaults, ...store.get(PREFS_KEY, {}) };
  const savePrefs = () => store.set(PREFS_KEY, prefs);
  const clampSize = (value) => Math.max(15, Math.min(40, Math.round(value)));

  // ---------- reader-mode A/B comparison ----------
  // a = classic reader, b = immersive reader. Each person gets a random first mode; after they have
  // used both, the mode they read longer in (or keep choosing) becomes their default.
  const EXPERIMENT = "reader-mode-v1";
  const VARIANT_KEY = "selah.experiment." + EXPERIMENT + ".variant";
  const STATS_KEY = "selah.readerMode.stats";
  const emptyStats = () => ({ a: { sessions: 0, seconds: 0, chapters: 0, picks: 0 }, b: { sessions: 0, seconds: 0, chapters: 0, picks: 0 }, lastPick: "" });
  function stats() { const value = store.get(STATS_KEY, null); return value && value.a && value.b ? value : emptyStats(); }
  function assignedVariant() {
    const qa = new URLSearchParams(location.search).get("reader_mode");
    if (qa === "a" || qa === "b") return qa;
    let value = "";
    try { value = localStorage.getItem(VARIANT_KEY) || ""; } catch {}
    if (value !== "a" && value !== "b") {
      value = crypto.getRandomValues(new Uint8Array(1))[0] < 128 ? "a" : "b";
      try { localStorage.setItem(VARIANT_KEY, value); } catch {}
    }
    return value;
  }
  function engagementScore(mode) {
    const s = stats()[mode];
    if (!s.sessions) return 0;
    return s.seconds / s.sessions + (s.chapters / s.sessions) * 60;
  }
  function preferredMode() {
    const assigned = assignedVariant();
    const s = stats();
    if (Math.abs(s.a.picks - s.b.picks) >= 2) return s.a.picks > s.b.picks ? "a" : "b";
    if (s.a.sessions >= 3 && s.b.sessions >= 3) {
      const a = engagementScore("a"), b = engagementScore("b");
      if (Math.max(a, b) > 0 && Math.abs(a - b) / Math.max(a, b) >= 0.2) return a > b ? "a" : "b";
    }
    return assigned;
  }
  function sendExperimentEvent(variant, event, occurrence) {
    try {
      if (call("selahAnalyticsExcluded")) return;
      const loc = locale();
      const allowed = ["ko", "en", "ja", "zh-CN", "zh-TW", "fil", "es", "pt-BR"];
      if (!allowed.includes(loc)) return;
      const key = "selah.experiment." + EXPERIMENT + "." + variant + "." + event + "." + occurrence;
      if (localStorage.getItem(key) === "1") return;
      const device = call("selahSignupDevice") || {};
      const native = !!window.Capacitor?.isNativePlatform?.();
      const body = { appId: "selah", experiment: EXPERIMENT, variant, event, locale: loc, landingRoute: call("selahLandingRoute") || "app",
        client: native ? "app" : (device.client || "web"), deviceClass: device.deviceClass || "unknown", source: "", medium: "", campaign: "" };
      fetch("https://selah-feature-analytics.imdisablebutgodisable.workers.dev/analytics/experiment/event", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true
      }).then((response) => { if (response.ok) try { localStorage.setItem(key, "1"); } catch {} }).catch(() => {});
    } catch {}
  }
  const today = () => new Date().toISOString().slice(0, 10);

  // One reading session per visible mode. Idle time (no touch/scroll for 90 s) is not counted.
  let session = null, lastActivity = Date.now();
  const markActivity = () => { lastActivity = Date.now(); };
  ["pointerdown", "touchstart", "scroll", "wheel", "keydown"].forEach((type) => document.addEventListener(type, markActivity, { capture: true, passive: true }));
  function currentMode() {
    if (open) return "b";
    return document.body.classList.contains("mobile-reading-focus") ? "a" : "";
  }
  function flushSession() {
    if (!session) return;
    const s = stats();
    if (session.seconds >= 10) { s[session.mode].sessions += 1; s[session.mode].seconds += Math.round(session.seconds); }
    store.set(STATS_KEY, s);
    session = null;
  }
  function tickSession() {
    const mode = document.visibilityState === "visible" ? currentMode() : "";
    if (session && session.mode !== mode) flushSession();
    if (!mode) return;
    if (!session) { session = { mode, seconds: 0 }; markActivity(); sendExperimentEvent(mode, "reading_start", today()); }
    if (Date.now() - lastActivity < 90000) session.seconds += 5;
    if (session.seconds >= 30) sendExperimentEvent(mode, "reader_30s", today());
    if (session.seconds >= 120) sendExperimentEvent(mode, "reader_120s", today());
  }
  setInterval(tickSession, 5000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") flushSession(); });
  window.addEventListener("pagehide", flushSession);
  function countChapter(mode) { const s = stats(); s[mode].chapters += 1; store.set(STATS_KEY, s); }
  function recordPick(mode) { const s = stats(); s[mode].picks += 1; s.lastPick = mode; store.set(STATS_KEY, s); sendExperimentEvent(mode, "cta_click", today()); }

  // ---------- DOM ----------
  let root, scroller, content, overlay, toast, sheet, recBar, open = false, overlayTimer = 0, toastTimer = 0;
  function build() {
    if (root) return;
    root = document.createElement("section");
    root.className = "sir";
    root.id = "immersiveReader";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", tx("openImmersive"));
    root.hidden = true;
    root.innerHTML = '<div class="sir-scroll" tabindex="-1"><div class="sir-content" lang=""></div></div>' +
      '<div class="sir-overlay" hidden><div class="sir-top"><button type="button" class="sir-icon" data-act="close"></button><span class="sir-title"></span>' +
      '<span class="sir-top-actions"><button type="button" class="sir-text-btn" data-act="listen"></button><button type="button" class="sir-text-btn" data-act="record"></button><button type="button" class="sir-icon sir-ga" data-act="settings">가</button></span></div>' +
      '<div class="sir-bottom"><button type="button" class="sir-text-btn" data-act="prev">‹</button><button type="button" class="sir-text-btn" data-act="classic"></button><button type="button" class="sir-text-btn" data-act="next">›</button></div></div>' +
      '<div class="sir-toast" role="status" aria-live="polite" hidden></div><div class="sir-sheet" hidden></div><div class="sir-recbar" hidden></div>';
    document.body.appendChild(root);
    scroller = root.querySelector(".sir-scroll");
    content = root.querySelector(".sir-content");
    overlay = root.querySelector(".sir-overlay");
    toast = root.querySelector(".sir-toast");
    sheet = root.querySelector(".sir-sheet");
    recBar = root.querySelector(".sir-recbar");
    root.querySelector('[data-act="close"]').innerHTML = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    root.addEventListener("click", onClick);
    scroller.addEventListener("click", onTextTap);
    scroller.addEventListener("scroll", () => { if (!recorder) rememberAnchor(); }, { passive: true });
    installPinch();
    installSwipe();
    document.addEventListener("keydown", onKey);
  }
  function labels() {
    root.setAttribute("aria-label", tx("openImmersive"));
    root.querySelector('[data-act="close"]').setAttribute("aria-label", tx("close"));
    root.querySelector('[data-act="settings"]').setAttribute("aria-label", tx("settings"));
    root.querySelector('[data-act="listen"]').textContent = tx("listen");
    root.querySelector('[data-act="record"]').textContent = tx("record");
    root.querySelector('[data-act="classic"]').textContent = tx("classic");
    root.querySelector('[data-act="prev"]').setAttribute("aria-label", tx("prev"));
    root.querySelector('[data-act="next"]').setAttribute("aria-label", tx("nextShort"));
  }
  function applyPrefs() {
    root.dataset.theme = prefs.theme;
    root.dataset.font = prefs.font;
    root.dataset.marks = prefs.marks;
    root.dataset.turn = recorder ? "scroll" : prefs.turn;
    root.style.setProperty("--sir-size", prefs.size + "px");
  }

  // ---------- rendering ----------
  let renderedKey = "";
  function render(keepAnchor) {
    const info = passageInfo();
    const anchor = keepAnchor ? visibleVerse() : 0;
    if (!info) { content.innerHTML = '<p class="sir-text">' + escapeHtml(tx("loading")) + "</p>"; return; }
    const key = info.translationId + "|" + info.bookId + "|" + info.chapter + "|" + (info.verses ? info.verses.length : info.text.length);
    content.lang = (read("activeBibleData") || {}).language || "";
    const heading = info.custom ? escapeHtml(info.ref) : escapeHtml(tx("chapter", info.chapter));
    const body = info.verses
      ? info.verses.map((v) => '<span class="sir-verse" data-verse="' + v.verse + '"><sup class="sir-num">' + v.verse + "</sup>" + escapeHtml(v.text) + " </span>").join("")
      : escapeHtml(info.text);
    const end = info.hasNext ? '<div class="sir-end"><button type="button" class="sir-text-btn" data-act="next">' + escapeHtml(tx("next", info.chapter + 1)) + "</button></div>" : '<div class="sir-end"></div>';
    content.innerHTML = '<div class="sir-chapter"><span class="sir-rule"></span><h2>' + heading + '</h2><span class="sir-rule"></span></div><p class="sir-text">' + body + "</p>" + end;
    root.querySelector(".sir-title").textContent = info.ref;
    root.querySelector('[data-act="prev"]').disabled = !info.hasPrev;
    root.querySelectorAll('[data-act="next"]').forEach((button) => { button.disabled = !info.hasNext; });
    const changed = key !== renderedKey;
    renderedKey = key;
    if (anchor && !changed) scrollToVerse(anchor, "auto");
    else if (changed) {
      const saved = prefs.anchor;
      if (saved && saved.key === key && saved.verse) scrollToVerse(saved.verse, "auto");
      else { scroller.scrollTop = 0; scroller.scrollLeft = 0; }
    }
  }
  function verseNodes() { return [...content.querySelectorAll(".sir-verse")]; }
  function visibleVerse() {
    const box = scroller.getBoundingClientRect();
    for (const node of verseNodes()) {
      const rect = node.getBoundingClientRect();
      if (rect.bottom > box.top + 8 && rect.right > box.left + 4 && rect.left < box.right - 4) return Number(node.dataset.verse);
    }
    return 0;
  }
  function scrollToVerse(verse, behavior = "smooth") {
    const node = content.querySelector('.sir-verse[data-verse="' + verse + '"]');
    if (!node) return;
    if (root.dataset.turn === "page") {
      const page = scroller.clientWidth;
      const offset = node.getBoundingClientRect().left - content.getBoundingClientRect().left;
      scroller.scrollTo({ left: Math.floor(offset / page) * page, behavior });
    } else {
      const top = node.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 72;
      scroller.scrollTo({ top: Math.max(0, top), behavior });
    }
  }
  let anchorTimer = 0;
  function rememberAnchor() {
    clearTimeout(anchorTimer);
    anchorTimer = setTimeout(() => { const verse = visibleVerse(); if (verse) { prefs.anchor = { key: renderedKey, verse }; savePrefs(); } }, 400);
  }

  // ---------- open / close ----------
  let passageObserver = null;
  function openReader(source = "") {
    build();
    labels();
    applyPrefs();
    if (!open) {
      open = true;
      root.hidden = false;
      document.documentElement.classList.add("sir-open");
      renderedKey = "";
      render(false);
      const verseText = document.getElementById("verseText");
      if (verseText && !passageObserver) {
        passageObserver = new MutationObserver(() => { if (open && !recorder) render(false); });
        passageObserver.observe(verseText, { childList: true });
      }
      scroller.focus({ preventScroll: true });
      sendExperimentEvent("b", "exposure", "once");
    }
    if (source === "pick") recordPick("b");
  }
  function closeReader(toClassic) {
    if (!open || recorder) return;
    open = false;
    root.hidden = true;
    hideOverlay();
    closeSheet();
    stopPlayback();
    document.documentElement.classList.remove("sir-open");
    flushSession();
    if (toClassic) { recordPick("a"); call("setReaderFocus", true); }
    else call("setReaderFocus", false);
  }

  // ---------- overlay (shown only after a tap) ----------
  function showOverlay() {
    if (recorder) return;
    overlay.hidden = false;
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(hideOverlay, 4000);
  }
  function hideOverlay() { if (overlay) overlay.hidden = true; clearTimeout(overlayTimer); }
  function onTextTap(event) {
    if (event.target.closest("button")) return;
    if (pinching) return;
    if (playback && event.target.closest(".sir-verse")) { seekToVerse(Number(event.target.closest(".sir-verse").dataset.verse)); return; }
    if (recorder) return;
    if (root.dataset.turn === "page") {
      const x = event.clientX / window.innerWidth;
      if (x < 0.25) { turnPage(-1); return; }
      if (x > 0.75) { turnPage(1); return; }
    }
    if (overlay.hidden) showOverlay(); else hideOverlay();
  }
  function onKey(event) {
    if (!open) return;
    if (event.key === "Escape") { if (!sheet.hidden) closeSheet(); else closeReader(false); }
    if (root.dataset.turn === "page" && (event.key === "ArrowRight" || event.key === "ArrowLeft")) turnPage(event.key === "ArrowRight" ? 1 : -1);
  }
  async function goChapter(delta) {
    if (recorder) return;
    if (delta > 0) countChapter("b");
    prefs.anchor = null;
    savePrefs();
    await call("navigateBibleChapter", delta);
    render(false);
  }
  function onClick(event) {
    const button = event.target.closest("[data-act]");
    if (!button || button.disabled) return;
    const act = button.dataset.act;
    if (act === "close") closeReader(false);
    else if (act === "classic") closeReader(true);
    else if (act === "settings") { hideOverlay(); openSettings(); }
    else if (act === "record") { hideOverlay(); startRecording(); }
    else if (act === "listen") { hideOverlay(); openLibrary(); }
    else if (act === "prev") goChapter(-1);
    else if (act === "next") goChapter(1);
    else if (act === "sheet-close") closeSheet();
  }

  // ---------- page turning ----------
  function turnPage(direction) {
    const page = scroller.clientWidth;
    const max = scroller.scrollWidth - page;
    const target = Math.round(scroller.scrollLeft / page + direction) * page;
    if (target > max + 4) { if (passageInfo()?.hasNext) goChapter(1); return; }
    if (target < -4) { if (passageInfo()?.hasPrev) goChapter(-1); return; }
    scroller.scrollTo({ left: Math.max(0, Math.min(max, target)), behavior: "smooth" });
  }
  function installSwipe() {
    let start = null;
    scroller.addEventListener("touchstart", (event) => { start = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null; }, { passive: true });
    scroller.addEventListener("touchend", (event) => {
      if (!start || root.dataset.turn !== "page" || pinching) return;
      const touch = event.changedTouches[0], dx = touch.clientX - start.x, dy = touch.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) turnPage(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  // ---------- pinch to resize text ----------
  let pinching = false;
  function installPinch() {
    let startSize = prefs.size, startDistance = 0, anchor = 0, endTimer = 0;
    const begin = () => { pinching = true; clearTimeout(endTimer); startSize = prefs.size; anchor = visibleVerse(); };
    const update = (ratio) => {
      const size = clampSize(startSize * ratio);
      if (size === prefs.size) return;
      prefs.size = size;
      root.style.setProperty("--sir-size", size + "px");
      if (anchor) scrollToVerse(anchor, "auto");
      showToast(tx("sizeToast", size));
    };
    const finish = () => { savePrefs(); endTimer = setTimeout(() => { pinching = false; }, 250); };
    // iOS WebKit gesture events give the pinch scale directly and stop the page from zooming.
    root.addEventListener("gesturestart", (event) => { event.preventDefault(); begin(); });
    root.addEventListener("gesturechange", (event) => { event.preventDefault(); update(event.scale); });
    root.addEventListener("gestureend", (event) => { event.preventDefault(); finish(); });
    const distance = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    root.addEventListener("touchstart", (event) => { if (event.touches.length === 2) { startDistance = distance(event.touches); begin(); } }, { passive: true });
    root.addEventListener("touchmove", (event) => {
      if (event.touches.length !== 2 || !startDistance) return;
      event.preventDefault();
      if (!("ongesturechange" in window)) update(distance(event.touches) / startDistance);
    }, { passive: false });
    root.addEventListener("touchend", (event) => { if (startDistance && event.touches.length < 2) { startDistance = 0; finish(); } }, { passive: true });
    // Trackpad pinch on computers arrives as ctrl+wheel.
    root.addEventListener("wheel", (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      if (!pinching) begin();
      update(Math.exp(-event.deltaY / 100) * (prefs.size / startSize));
      startSize = prefs.size;
      clearTimeout(endTimer);
      endTimer = setTimeout(() => { savePrefs(); pinching = false; }, 300);
    }, { passive: false });
  }
  function showToast(message) {
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 1100);
  }

  // ---------- sheets ----------
  function openSheetHtml(html, className) {
    sheet.className = "sir-sheet " + (className || "");
    sheet.innerHTML = html;
    sheet.hidden = false;
    sheet.querySelector("button, input, select")?.focus({ preventScroll: true });
  }
  function closeSheet() { if (!sheet) return; sheet.hidden = true; sheet.innerHTML = ""; }
  const chip = (group, value, label, current) => '<button type="button" class="sir-chip" data-group="' + group + '" data-value="' + value + '" aria-pressed="' + (current === value) + '">' + escapeHtml(label) + "</button>";

  function openSettings() {
    const row = (label, inner) => '<div class="sir-row"><span class="sir-label">' + escapeHtml(label) + "</span>" + inner + "</div>";
    openSheetHtml(
      '<div class="sir-sheet-head"><strong>' + escapeHtml(tx("settingsTitle")) + '</strong><button type="button" class="sir-text-btn sir-strong" data-act="sheet-close">' + escapeHtml(tx("done")) + "</button></div>" +
      row(tx("size"), '<div class="sir-size"><button type="button" class="sir-step" data-size="-1" aria-label="' + escapeHtml(tx("smaller")) + '">가−</button><output class="sir-size-value">' + prefs.size + '</output><button type="button" class="sir-step" data-size="1" aria-label="' + escapeHtml(tx("bigger")) + '">가+</button></div>') +
      row(tx("marks"), '<div class="sir-chips">' + chip("marks", "both", tx("marksBoth"), prefs.marks) + chip("marks", "chapter", tx("marksChapter"), prefs.marks) + "</div>") +
      row(tx("turn"), '<div class="sir-chips">' + chip("turn", "scroll", tx("turnScroll"), prefs.turn) + chip("turn", "page", tx("turnPage"), prefs.turn) + "</div>") +
      row(tx("font"), '<div class="sir-chips">' + chip("font", "serif", tx("fontSerif"), prefs.font) + chip("font", "sans", tx("fontSans"), prefs.font) + "</div>") +
      row(tx("theme"), '<div class="sir-chips">' + chip("theme", "paper", tx("themePaper"), prefs.theme) + chip("theme", "white", tx("themeWhite"), prefs.theme) + chip("theme", "night", tx("themeNight"), prefs.theme) + "</div>"),
      "is-settings"
    );
    sheet.onclick = (event) => {
      const step = event.target.closest("[data-size]");
      const option = event.target.closest(".sir-chip");
      if (!step && !option) return;
      const anchor = visibleVerse();
      if (step) { prefs.size = clampSize(prefs.size + Number(step.dataset.size)); sheet.querySelector(".sir-size-value").textContent = prefs.size; }
      if (option) {
        prefs[option.dataset.group] = option.dataset.value;
        sheet.querySelectorAll('.sir-chip[data-group="' + option.dataset.group + '"]').forEach((node) => node.setAttribute("aria-pressed", String(node === option)));
      }
      savePrefs();
      applyPrefs();
      if (anchor) requestAnimationFrame(() => scrollToVerse(anchor, "auto"));
    };
  }

  // ---------- voice readings: storage ----------
  const DB_NAME = "selah-voice-readings";
  function idb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => { const db = request.result; if (!db.objectStoreNames.contains("recordings")) db.createObjectStore("recordings", { keyPath: "id" }); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function idbDo(mode, fn) {
    const db = await idb();
    return new Promise((resolve, reject) => {
      const tr = db.transaction("recordings", mode);
      const result = fn(tr.objectStore("recordings"));
      tr.oncomplete = () => { db.close(); resolve(result && "result" in result ? result.result : undefined); };
      tr.onerror = () => { db.close(); reject(tr.error); };
    });
  }
  const saveRecording = (item) => idbDo("readwrite", (s) => s.put(item));
  const deleteRecording = (id) => idbDo("readwrite", (s) => s.delete(id));
  const allRecordings = () => idbDo("readonly", (s) => s.getAll()).then((rows) => rows || []);

  async function publicAllowed(rightsId) {
    try {
      const registry = await (read("bibleRightsRegistryPromise") || fetch("./bible-rights.json").then((r) => r.json()));
      const edition = registry?.editions?.[rightsId] || registry?.bundled?.[rightsId];
      return !!edition && edition.rightsStatus === "verified" && edition.redistribution === "allowed";
    } catch { return false; }
  }

  // ---------- voice readings: server ----------
  const VOICE_API = "https://brainwire-games-edge.rogan2534.workers.dev/api/selah/recordings";
  const authHeaders = () => read("token") ? { authorization: "Bearer " + read("token") } : {};
  async function uploadRecording(row) {
    if (!read("token") || !row.blob) return false;
    const meta = { clientId: row.id, book: row.book, chapter: row.chapter, translationId: row.translationId, translationName: row.translationName,
      rightsId: row.rightsId, durationMs: row.durationMs, marks: row.marks, visibility: row.visibility };
    try {
      const response = await fetch(VOICE_API + "?meta=" + encodeURIComponent(JSON.stringify(meta)), {
        method: "POST", headers: { ...authHeaders(), "content-type": row.mime || "audio/mp4" }, body: row.blob });
      if (!response.ok) return false;
      row.serverId = (await response.json()).recording.id;
      row.uploadState = "uploaded";
      await saveRecording(row);
      return true;
    } catch { return false; }
  }
  async function serverRecordings(book, chapter) {
    const response = await fetch(VOICE_API + "?book=" + encodeURIComponent(book) + "&chapter=" + chapter, { headers: authHeaders() });
    if (!response.ok) throw new Error("list_failed");
    return (await response.json()).recordings;
  }
  const serverAudio = (id) => fetch(VOICE_API + "/" + id + "/audio", { headers: authHeaders() }).then((response) => { if (!response.ok) throw new Error("audio_failed"); return response.blob(); });
  const serverAction = (path, method) => fetch(VOICE_API + "/" + path, { method, headers: authHeaders() }).then((response) => response.ok, () => false);

  // ---------- voice readings: recording ----------
  let recorder = null, stream = null, chunks = [], marks = [], verseOrder = [], currentIndex = 0, recStart = 0, pausedAt = 0, pausedTotal = 0, recClock = 0, recInfo = null, cancelArmed = false;
  const elapsed = () => (pausedAt || performance.now()) - recStart - pausedTotal;
  function pickMime() {
    if (!window.MediaRecorder?.isTypeSupported) return "";
    return ["audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find((type) => MediaRecorder.isTypeSupported(type)) || "";
  }
  async function startRecording() {
    if (recorder) return;
    const info = passageInfo();
    if (!info?.verses?.length) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { showToast(tx("noMic")); return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { showToast(tx("micDenied")); return; }
    const mime = pickMime();
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunks = [];
    recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
    recInfo = info;
    verseOrder = info.verses.map((v) => v.verse);
    const startVerse = visibleVerse() || verseOrder[0];
    currentIndex = Math.max(0, verseOrder.indexOf(startVerse));
    marks = [{ verse: verseOrder[currentIndex], t: 0 }];
    recorder.start(1000);
    recStart = performance.now(); pausedAt = 0; pausedTotal = 0; cancelArmed = false;
    root.classList.add("is-recording");
    applyPrefs();
    highlightVerse(verseOrder[currentIndex], true);
    renderRecBar();
    recClock = setInterval(renderRecBar, 500);
  }
  function highlightVerse(verse, scroll) {
    content.querySelectorAll(".sir-verse.is-current").forEach((node) => node.classList.remove("is-current"));
    const node = content.querySelector('.sir-verse[data-verse="' + verse + '"]');
    if (!node) return;
    node.classList.add("is-current");
    if (scroll) scrollToVerse(verse);
  }
  function renderRecBar() {
    if (!recorder) { recBar.hidden = true; return; }
    const last = currentIndex >= verseOrder.length - 1;
    const paused = recorder.state === "paused";
    recBar.hidden = false;
    recBar.innerHTML =
      '<div class="sir-rec-status"><span class="sir-rec-dot' + (paused ? " is-paused" : "") + '" aria-hidden="true"></span><strong>' + escapeHtml(paused ? tx("paused") : tx("recording")) + '</strong><span class="sir-rec-time">' + fmtTime(elapsed()) +
      '</span><span class="sir-rec-tr">' + escapeHtml(recInfo.translationName) + '</span></div>' +
      '<div class="sir-rec-info"><span>' + escapeHtml(tx("marked", marks.length, verseOrder[currentIndex])) + '</span><button type="button" class="sir-text-btn" data-rec="undo"' + (marks.length < 2 ? " disabled" : "") + ">" + escapeHtml(tx("undo")) + "</button></div>" +
      '<div class="sir-rec-actions"><button type="button" class="sir-round" data-rec="pause" aria-label="' + escapeHtml(paused ? tx("resume") : tx("pause")) + '">' + (paused ? "▶" : "❚❚") + '</button>' +
      '<button type="button" class="sir-next" data-rec="next"' + (last ? " disabled" : "") + ">" + escapeHtml(last ? tx("lastVerse") : tx("nextVerse", verseOrder[currentIndex + 1])) + "</button>" +
      '<button type="button" class="sir-round sir-finish" data-rec="finish">' + escapeHtml(tx("finish")) + "</button></div>" +
      '<button type="button" class="sir-text-btn sir-cancel" data-rec="cancel">' + escapeHtml(cancelArmed ? tx("cancelConfirm") : tx("cancel")) + "</button>";
    recBar.onclick = onRecAction;
  }
  function onRecAction(event) {
    const button = event.target.closest("[data-rec]");
    if (!button || button.disabled || !recorder) return;
    const act = button.dataset.rec;
    if (act !== "cancel") cancelArmed = false;
    if (act === "next" && currentIndex < verseOrder.length - 1) {
      currentIndex += 1;
      marks.push({ verse: verseOrder[currentIndex], t: Math.round(elapsed()) });
      highlightVerse(verseOrder[currentIndex], true);
    } else if (act === "undo" && marks.length > 1) {
      marks.pop();
      currentIndex = verseOrder.indexOf(marks[marks.length - 1].verse);
      highlightVerse(verseOrder[currentIndex], true);
    } else if (act === "pause") {
      if (recorder.state === "recording") { recorder.pause(); pausedAt = performance.now(); }
      else if (recorder.state === "paused") { recorder.resume(); pausedTotal += performance.now() - pausedAt; pausedAt = 0; }
    } else if (act === "finish") { finishRecording(); return; }
    else if (act === "cancel") {
      if (!cancelArmed) cancelArmed = true;
      else { endRecording(false); return; }
    }
    renderRecBar();
  }
  function endRecording(keep) {
    return new Promise((resolve) => {
      const active = recorder;
      const duration = Math.round(elapsed());
      clearInterval(recClock);
      const done = () => {
        stream?.getTracks().forEach((track) => track.stop());
        const blob = keep && chunks.length ? new Blob(chunks, { type: active.mimeType || chunks[0].type || "audio/mp4" }) : null;
        recorder = null; stream = null;
        root.classList.remove("is-recording");
        content.querySelectorAll(".sir-verse.is-current").forEach((node) => node.classList.remove("is-current"));
        recBar.hidden = true;
        applyPrefs();
        resolve(blob ? { blob, duration, marks: marks.slice(), info: recInfo } : null);
      };
      if (active.state === "inactive") done();
      else { active.addEventListener("stop", done, { once: true }); active.stop(); }
    });
  }
  async function finishRecording() {
    const result = await endRecording(true);
    if (result) openReview(result);
  }

  // ---------- voice readings: review & save ----------
  let playback = null;
  function stopPlayback() {
    if (!playback) return;
    playback.audio.pause();
    URL.revokeObjectURL(playback.url);
    playback = null;
    content?.querySelectorAll(".sir-verse.is-current").forEach((node) => node.classList.remove("is-current"));
  }
  function startPlayback(blob, recMarks, onVerse) {
    stopPlayback();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.preload = "auto";
    playback = { audio, url, marks: recMarks, verse: 0 };
    audio.addEventListener("timeupdate", () => {
      const ms = audio.currentTime * 1000;
      let current = recMarks[0]?.verse || 0;
      for (const mark of recMarks) if (mark.t <= ms + 120) current = mark.verse;
      if (playback && current !== playback.verse) { playback.verse = current; highlightVerse(current, true); onVerse?.(current); }
    });
    audio.addEventListener("ended", () => { onVerse?.(0, true); });
    return audio;
  }
  function seekToVerse(verse) {
    if (!playback) return;
    const mark = playback.marks.find((item) => item.verse === verse);
    if (!mark) return;
    playback.audio.currentTime = mark.t / 1000;
    playback.audio.play().catch(() => {});
  }
  async function openReview(result) {
    const loggedIn = !!read("token");
    const allowed = await publicAllowed(result.info.rightsId);
    const canPublic = loggedIn && allowed;
    let visibility = "private";
    const audio = startPlayback(result.blob, result.marks, (verse) => {
      sheet.querySelectorAll(".sir-mark").forEach((node) => node.setAttribute("aria-current", String(Number(node.dataset.verse) === verse)));
    });
    const marksHtml = result.marks.map((mark) => '<button type="button" class="sir-mark" data-verse="' + mark.verse + '" aria-label="' + escapeHtml(tx("playFrom", mark.verse)) + '">' + escapeHtml(tx("markLabel", mark.verse)) + " " + fmtTime(mark.t) + "</button>").join("");
    const publicReason = !loggedIn ? tx("publicNeedsLogin") : !allowed ? tx("publicBlocked") : "";
    const note = () => !loggedIn ? tx("privateNote") : visibility === "private" ? tx("accountNote") : tx("publicNote");
    openSheetHtml(
      '<div class="sir-sheet-head"><strong>' + escapeHtml(tx("reviewTitle")) + "</strong><span>" + fmtTime(result.duration) + "</span></div>" +
      '<div class="sir-review-ref">' + escapeHtml(result.info.ref) + "</div>" +
      '<div class="sir-row"><span class="sir-label">' + escapeHtml(tx("markersHint")) + '</span><div class="sir-marks">' + marksHtml + "</div></div>" +
      '<div class="sir-row sir-inline"><span>' + escapeHtml(tx("translation")) + " · <b>" + escapeHtml(result.info.translationName) + "</b></span></div>" +
      '<div class="sir-row"><span class="sir-label">' + escapeHtml(tx("who")) + '</span><div class="sir-chips">' + chip("vis", "private", tx("private"), visibility) +
      '<button type="button" class="sir-chip" data-group="vis" data-value="public" aria-pressed="false"' + (canPublic ? "" : " disabled") + ">" + escapeHtml(tx("public")) + "</button></div>" +
      '<p class="sir-note" data-note>' + escapeHtml(publicReason ? note() + " " + publicReason : note()) + "</p></div>" +
      '<div class="sir-actions"><button type="button" class="sir-secondary" data-review="again">' + escapeHtml(tx("rerecord")) + '</button><button type="button" class="sir-primary" data-review="save">' + escapeHtml(tx("save")) + "</button></div>",
      "is-review"
    );
    sheet.onclick = async (event) => {
      const mark = event.target.closest(".sir-mark");
      if (mark) { seekToVerse(Number(mark.dataset.verse)); return; }
      const option = event.target.closest('.sir-chip[data-group="vis"]');
      if (option && !option.disabled) {
        visibility = option.dataset.value;
        sheet.querySelectorAll('.sir-chip[data-group="vis"]').forEach((node) => node.setAttribute("aria-pressed", String(node === option)));
        sheet.querySelector("[data-note]").textContent = publicReason ? note() + " " + publicReason : note();
        return;
      }
      const action = event.target.closest("[data-review]");
      if (!action) return;
      if (action.dataset.review === "again") { stopPlayback(); closeSheet(); startRecording(); return; }
      action.disabled = true;
      try {
        const row = {
          id: (crypto.randomUUID?.() || String(Date.now()) + Math.random().toString(36).slice(2)),
          createdAt: Date.now(), book: result.info.bookId, bookName: result.info.bookName, chapter: result.info.chapter,
          translationId: result.info.translationId, translationName: result.info.translationName, rightsId: result.info.rightsId,
          durationMs: result.duration, marks: result.marks, visibility, uploadState: "local",
          mime: result.blob.type, blob: result.blob
        };
        await saveRecording(row);
        call("trackSelahFeature", "voice_reading_saved");
        stopPlayback(); closeSheet(); showToast(tx("saved"));
        if (read("token")) showToast(tx(await uploadRecording(row) ? "uploaded" : "uploadFailed"));
      } catch { action.disabled = false; showToast(tx("saveFailed")); }
    };
    audio.play().catch(() => {});
  }

  // ---------- voice readings: library ----------
  async function openLibrary(filter = "") {
    const info = passageInfo();
    if (!info) return;
    const rows = (await allRecordings().catch(() => [])).filter((row) => row.book === info.bookId && row.chapter === info.chapter).sort((a, b) => b.createdAt - a.createdAt);
    const translations = [...new Map(rows.map((row) => [row.translationId, row.translationName])).entries()];
    const shown = filter ? rows.filter((row) => row.translationId === filter) : rows;
    const dateFmt = new Intl.DateTimeFormat(locale(), { month: "short", day: "numeric" });
    const list = shown.map((row) => '<div class="sir-item" data-id="' + escapeHtml(row.id) + '"><div class="sir-item-text"><strong>' + escapeHtml(tx("mine")) + " · " + escapeHtml(dateFmt.format(row.createdAt)) + "</strong><span>" +
      escapeHtml([row.translationName, fmtTime(row.durationMs), tx("verses", row.marks.length), row.serverId ? (row.visibility === "public" ? tx("publicBadge") : tx("accountBadge")) : tx("deviceBadge")].join(" · ")) +
      '</span></div><button type="button" class="sir-round" data-lib="play" aria-label="' + escapeHtml(playback?.id === row.id ? tx("stop") : tx("play")) + '">' + (playback?.id === row.id ? "❚❚" : "▶") + '</button><button type="button" class="sir-text-btn" data-lib="delete">' + escapeHtml(tx("remove")) + "</button>" + (!row.serverId && read("token") ? '<button type="button" class="sir-text-btn" data-lib="upload">' + escapeHtml(tx("upload")) + "</button>" : "") + "</div>").join("");
    openSheetHtml(
      '<div class="sir-sheet-head"><strong>' + escapeHtml(tx("libraryTitle", info.ref)) + '</strong><button type="button" class="sir-text-btn sir-strong" data-act="sheet-close">' + escapeHtml(tx("done")) + "</button></div>" +
      (translations.length > 1 ? '<div class="sir-chips">' + chip("tr", "", tx("all"), filter) + translations.map(([id, name]) => chip("tr", id, name, filter)).join("") + "</div>" : "") +
      '<div class="sir-row"><span class="sir-label">' + escapeHtml(tx("mine")) + "</span>" + (list || '<p class="sir-note">' + escapeHtml(tx("emptyMine")) + "</p>") + "</div>" +
      '<div class="sir-row"><span class="sir-label">' + escapeHtml(tx("publicList")) + '</span><div data-server><p class="sir-note">' + escapeHtml(tx("loadingList")) + "</p></div></div>" +
      '<div class="sir-actions"><button type="button" class="sir-primary" data-lib="record">' + escapeHtml(tx("recordStart")) + "</button></div>",
      "is-library"
    );
    const own = new Set(rows.map((row) => row.serverId).filter(Boolean));
    let remote = [];
    const box = sheet.querySelector("[data-server]");
    serverRecordings(info.bookId, info.chapter).then((list) => {
      if (!box.isConnected) return;
      remote = list.filter((row) => !own.has(row.id) && (!filter || row.translationId === filter));
      box.innerHTML = remote.map((row) => '<div class="sir-item" data-remote="' + escapeHtml(row.id) + '"><div class="sir-item-text"><strong>' + escapeHtml(row.mine ? tx("mine") : row.username) + " · " + escapeHtml(dateFmt.format(row.createdAt)) + "</strong><span>" +
        escapeHtml([row.translationName, fmtTime(row.durationMs), tx("verses", row.marks.length)].join(" · ")) + '</span></div><button type="button" class="sir-round" data-lib="play" aria-label="' + escapeHtml(tx("play")) + '">▶</button>' +
        (read("token") ? '<button type="button" class="sir-text-btn" data-lib="' + (row.mine ? "delete" : "report") + '">' + escapeHtml(row.mine ? tx("remove") : tx("report")) + "</button>" : "") + "</div>").join("") ||
        '<p class="sir-note">' + escapeHtml(tx("emptyPublic")) + "</p>";
    }).catch(() => { if (box.isConnected) box.innerHTML = '<p class="sir-note">' + escapeHtml(tx("listFailed")) + "</p>"; });
    sheet.onclick = async (event) => {
      const option = event.target.closest('.sir-chip[data-group="tr"]');
      if (option) { openLibrary(option.dataset.value); return; }
      const action = event.target.closest("[data-lib]");
      if (!action) return;
      if (action.dataset.lib === "record") { closeSheet(); startRecording(); return; }
      const remoteId = action.closest(".sir-item")?.dataset.remote;
      const id = remoteId || action.closest(".sir-item")?.dataset.id;
      const row = (remoteId ? remote : rows).find((item) => item.id === id);
      if (!row) return;
      if (action.dataset.lib === "report") { showToast(tx(await serverAction(id + "/report", "POST") ? "reported" : "listFailed")); return; }
      if (action.dataset.lib === "upload") { action.disabled = true; showToast(tx(await uploadRecording(row) ? "uploaded" : "uploadFailed")); openLibrary(filter); return; }
      if (action.dataset.lib === "delete") {
        if (playback) stopPlayback();
        const serverId = remoteId || row.serverId;
        if (serverId && !(await serverAction(serverId, "DELETE"))) { showToast(tx("removeFailed")); return; }
        if (!remoteId) await deleteRecording(id).catch(() => {});
        openLibrary(filter); return;
      }
      if (playback && playback.id === id) { stopPlayback(); action.textContent = "▶"; return; }
      sheet.querySelectorAll('[data-lib="play"]').forEach((node) => { node.textContent = "▶"; });
      let blob = row.blob;
      if (!blob) { try { blob = await serverAudio(id); } catch { showToast(tx("listFailed")); return; } }
      const audio = startPlayback(blob, row.marks, (verse, ended) => { if (ended) { action.textContent = "▶"; stopPlayback(); } else showToast(tx("readAlong", verse)); });
      playback.id = id;
      action.textContent = "❚❚";
      action.setAttribute("aria-label", tx("stop"));
      closeSheetKeepPlayback();
      audio.play().catch(() => {});
    };
  }
  // Let the text show behind while a reading plays; tapping a verse jumps there.
  function closeSheetKeepPlayback() { sheet.hidden = true; }

  // ---------- entry points ----------
  function addClassicEntry() {
    const group = document.querySelector(".passage-picker .reader-display-controls");
    if (!group || document.getElementById("openImmersiveReader")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.id = "openImmersiveReader";
    button.className = "reader-theme-toggle reader-immersive-toggle";
    button.textContent = tx("openImmersive");
    button.setAttribute("aria-label", tx("openImmersive"));
    button.addEventListener("click", () => { flushSession(); openReader("pick"); });
    group.insertBefore(button, group.querySelector("[data-reader-theme-toggle]"));
    const record = document.createElement("button");
    record.type = "button";
    record.id = "openVoiceReading";
    record.className = "reader-theme-toggle reader-immersive-toggle";
    record.textContent = isKo() ? "낭독 녹음" : "Record";
    record.addEventListener("click", () => { flushSession(); openReader("pick"); openLibrary(); });
    group.insertBefore(record, button.nextSibling);
  }
  function hookReadingStart() {
    const start = document.getElementById("startFocusReading");
    if (!start || start.dataset.immersiveHook) return;
    start.dataset.immersiveHook = "1";
    start.addEventListener("click", () => {
      const mode = preferredMode();
      if (mode === "a") sendExperimentEvent("a", "exposure", "once");
      // Wait until the classic reader has opened and loaded the passage, then cover it.
      if (mode === "b") setTimeout(() => openReader(""), 60);
    });
    document.getElementById("focusNextChapter")?.addEventListener("click", () => { if (!open) countChapter("a"); });
  }
  function init() {
    addClassicEntry();
    hookReadingStart();
    window.addEventListener("resize", () => { if (open && !recorder) { const verse = visibleVerse(); if (verse) requestAnimationFrame(() => scrollToVerse(verse, "auto")); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();

  window.SelahImmersiveReader = {
    open: () => openReader("pick"), close: () => closeReader(false), preferredMode, assignedVariant,
    stats, isOpen: () => open, _test: { engagementScore, publicAllowed }
  };
})();
