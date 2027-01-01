// @moasis-feature:selah-church
// 누구나 만드는 교회(유튜브 연결·설교 요약·설교 묵상)와, 고르는 대로 '성경 앱' 또는 '교회 앱'.
(() => {
  "use strict";
  if (window.SelahChurch) return;
  const API = "https://brainwire-games-edge.rogan2534.workers.dev/api/selah";
  const STAMP_KEY = "selah.church.stamp", OWNER_KEY = "selah.church.owner", CODE_KEY = "selah.church.codes", MODE_KEY = "selah.app.mode", CHURCH_KEY = "selah.church.id", NOTE_KEY = "selah.church.sermonNotes";
  const $ = (id) => document.getElementById(id);
  const get = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
  const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} };
  const token = () => { try { return Function("return typeof token!=='undefined'?token:''")() || ""; } catch { return ""; } };
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mode = () => get(MODE_KEY) === "church" ? "church" : "bible";
  const ERRORS = { login_required: "로그인하면 할 수 있어요.", name_required: "교회 이름을 적어 주세요.", title_required: "설교 제목을 적어 주세요.",
    youtube_invalid: "유튜브 채널이나 영상 주소를 확인해 주세요.", too_many_churches: "한 계정에서 만들 수 있는 교회는 3곳까지예요.", slow_down: "잠시 뒤에 다시 해 주세요.",
    not_found: "찾을 수 없어요.", paid_only: "질문은 유료 기능이에요. 아직 준비 중이에요.", code_wrong: "교회에서 받은 초대 링크로 들어오면 게시판을 볼 수 있어요.", members_only: "이 교회 소속만 볼 수 있어요.", quota: "이번 달 질문을 다 썼어요.", stt_limit: "오늘 무료로 받아쓸 수 있는 시간을 다 썼어요. 내일 이어서 해 주세요.", text_required: "대본을 먼저 넣고 저장해 주세요.", bad_type: "음성 조각을 읽지 못했어요.", too_large: "너무 커요. 나눠서 올려 주세요.", ai_unavailable: "지금은 AI 답을 받을 수 없어요. 내일 다시 해 주세요.", not_member: "교회에 가입한 사람의 사용자 이름을 적어 주세요.", question_required: "질문을 적어 주세요.", auth_unavailable: "로그인 확인 서버가 깨어나는 중이에요. 잠시 뒤 다시 해 주세요." };

  async function api(path, method = "GET", body) {
    const headers = {};
    if (token()) headers.authorization = "Bearer " + token();
    if (body) headers["content-type"] = "application/json";
    let response;
    try { response = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw new Error("연결하지 못했어요. 인터넷을 확인해 주세요."); }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(ERRORS[data.error] || "교회 서버가 아직 준비되지 않았어요. 잠시 뒤 다시 해 주세요.");
    return data;
  }

  function safeSite(value) {
    try { const u = new URL(value); return ["https:","http:"].includes(u.protocol) && !u.username && !u.password ? u.href : ""; }
    catch { return ""; }
  }
  function siteLink(value, label) {
    const url = safeSite(value);
    return url ? '<a class="sc-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + label + '</a>' : "";
  }
  const audioButton = () => '<button type="button" class="sc-btn" data-act="church-audio">교회 설교 녹음·올리기</button>';
  const importButton = () => '<button type="button" class="sc-btn" data-act="import-site">홈페이지 설교 가져오기</button>';
  // Public example identified by its YouTube title. This is a single video,
  // and does not establish ownership of a church record or a channel.
  const sejongExample = {videoId:"rVaRYKjsC2A", url:"https://www.youtube.com/watch?v=rVaRYKjsC2A"};
  function churchVideo(church) {
    return video(church.youtube?.url ? church.youtube : church.name === "신세종교회" ? sejongExample : church.youtube);
  }
  function video(youtube) {
    if (!youtube) return "";
    const list = youtube.listId || (youtube.channelId ? "UU" + youtube.channelId.slice(2) : "");
    const src = youtube.videoId ? "https://www.youtube.com/embed/" + encodeURIComponent(youtube.videoId)
      : list ? "https://www.youtube.com/embed/videoseries?list=" + encodeURIComponent(list) : "";
    let link = String(youtube.url || "");
    if (link.startsWith("@")) link = "https://www.youtube.com/" + link;
    else if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
    const anchor = link ? '<a class="sc-link" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">유튜브에서 열기 ↗</a>' : "";
    return (src ? '<button type="button" class="sc-btn" data-play="' + esc(src) + '">▶ 영상 보기</button>' : "") + anchor;
  }

  // Canonical book identifiers used by Selah's Bible reader.
  const books = [
    ["GEN","창세기","창",50],["EXO","출애굽기","출",40],["LEV","레위기","레",27],["NUM","민수기","민",36],["DEU","신명기","신",34],
    ["JOS","여호수아","수",24],["JDG","사사기","삿",21],["RUT","룻기","룻",4],["1SA","사무엘상","삼상",31],["2SA","사무엘하","삼하",24],
    ["1KI","열왕기상","왕상",22],["2KI","열왕기하","왕하",25],["1CH","역대상","대상",29],["2CH","역대하","대하",36],
    ["EZR","에스라","스",10],["NEH","느헤미야","느",13],["EST","에스더","에",10],["JOB","욥기","욥",42],
    ["PSA","시편","시",150],["PRO","잠언","잠",31],["ECC","전도서","전",12],["SNG","아가","아",8],["ISA","이사야","사",66],
    ["JER","예레미야","렘",52],["LAM","예레미야애가","애",5],["EZK","에스겔","겔",48],["DAN","다니엘","단",12],
    ["HOS","호세아","호",14],["JOL","요엘","욜",3],["AMO","아모스","암",9],["OBA","오바댜","옵",1],["JON","요나","욘",4],
    ["MIC","미가","미",7],["NAM","나훔","나",3],["HAB","하박국","합",3],["ZEP","스바냐","습",3],["HAG","학개","학",2],
    ["ZEC","스가랴","슥",14],["MAL","말라기","말",4],["MAT","마태복음","마",28],["MRK","마가복음","막",16],
    ["LUK","누가복음","눅",24],["JHN","요한복음","요",21],["ACT","사도행전","행",28],["ROM","로마서","롬",16],
    ["1CO","고린도전서","고전",16],["2CO","고린도후서","고후",13],["GAL","갈라디아서","갈",6],["EPH","에베소서","엡",6],
    ["PHP","빌립보서","빌",4],["COL","골로새서","골",4],["1TH","데살로니가전서","살전",5],["2TH","데살로니가후서","살후",3],
    ["1TI","디모데전서","딤전",6],["2TI","디모데후서","딤후",4],["TIT","디도서","딛",3],["PHM","빌레몬서","몬",1],
    ["HEB","히브리서","히",13],["JAS","야고보서","약",5],["1PE","베드로전서","벧전",5],["2PE","베드로후서","벧후",3],
    ["1JN","요한일서","요일",5],["2JN","요한이서","요이",1],["3JN","요한삼서","요삼",1],["JUD","유다서","유",1],["REV","요한계시록","계",22]
  ];
  function parsePassage(value) {
    const m = String(value || "").trim().match(/^(.+?)\s*(\d{1,3})(?:(?:장|:)\s*(\d{1,3})(?:절)?)?(?:\s*[-–~]\s*(\d{1,3})(?:절)?)?\s*장?$/);
    if (!m) return null;
    const name = m[1].replace(/\s/g, "").toUpperCase();
    const aliases = {"예레미야애가":"LAM","애가":"LAM","요한1서":"1JN","요한2서":"2JN","요한3서":"3JN"};
    const book = books.find(row => row[0] === aliases[name] || row.slice(0,3).some(n => n.toUpperCase() === name));
    const chapter = Number(m[2]), verse = Number(m[3] || 1), end = Number(m[4] || verse);
    if (!book || chapter < 1 || chapter > book[3] || verse < 1 || verse > 200 || end < verse || end > 200) return null;
    return {book:book[0], chapter, verse};
  }
  function explicitPassage(title) {
    const names = books.flatMap(row => [row[1], row[2]]).sort((a,b) => b.length-a.length);
    for (const name of names) {
      const re = new RegExp("(?:^|[\\s(\\[])" + name + "\\s*\\d{1,3}(?::\\s*\\d{1,3}|장\\s*\\d{1,3}절?)(?:\\s*[-–~]\\s*\\d{1,3}절?)?");
      const found = String(title || "").match(re)?.[0]?.trim().replace(/^[([]/, "");
      if (found && parsePassage(found)) return found;
    }
    return "";
  }
  async function readPassage(reference, href) {
    const ref = parsePassage(reference), bridge = window.SelahTogetherBridge;
    if (!ref) return;
    const active = bridge?.current?.().passage;
    if (!active || !bridge?.open) { location.href = href; return; }
    try {
      close();
      await bridge.open({...active, book:ref.book, chapter:ref.chapter});
      bridge.goToVerse?.(ref.verse);
    } catch { location.href = href; }
  }
  function passageLink(value) {
    const ref = parsePassage(value);
    if (!ref) return "";
    const url = new URL(location.href);
    url.search = ""; url.hash = "";
    for (const [key, val] of Object.entries({homeAction:"read", selahBook:ref.book, selahPassage:ref.chapter, selahVerse:ref.verse})) url.searchParams.set(key, val);
    return '<a class="sc-btn sc-primary" data-read-passage="' + esc(value) + '" href="' + esc(url.href) + '">본문 읽기 · ' + esc(value) + '</a>';
  }

  const codes = () => { try { return JSON.parse(get(CODE_KEY) || "{}"); } catch { return {}; } };

  // ---------- 교회 질문 게시판: 이름 없이, 교회 소속만, 교정은 목사님만 ----------
  async function openBoard() {
    const church = current;
    if (!church) return;
    if (!token()) return needLogin();
    show(church.name + " 질문", '<p class="sc-note">불러오는 중…</p>');
    const base = "/churches/" + church.id;
    try {
      if (!church.member) await api(base + "/join", "POST", { code: codes()[church.id] || "" });
      const board = await api(base + "/board");
      const post = (p) => '<article class="sc-sermon" data-post="' + esc(p.id) + '"><p class="sc-meta">익명' + (p.mine ? " · 내 질문" : "") + (p.published ? "" : " · 아직 나만 보여요") + '</p><p class="sc-summary">' + esc(p.question) + "</p>" +
        (p.answer ? '<p class="sc-meta">AI 답변 · 틀릴 수 있어요</p><p class="sc-summary">' + esc(p.answer) + "</p>" : '<p class="sc-note">AI 답변을 아직 못 받았어요.</p>' + (p.mine && board.canAsk ? '<button type="button" class="sc-btn" data-act="answer">AI 답변 다시 받기</button>' : "")) +
        p.notes.map((n) => '<p class="sc-meta">우리 목사님의 관점</p><p class="sc-summary">' + esc(n.text) + "</p>").join("") +
        (p.mine && !p.published ? '<label>올라갈 질문 (이름·연락처를 다시 확인해 주세요)<textarea rows="3" maxlength="1000">' + esc(p.question) + '</textarea></label><button type="button" class="sc-btn sc-primary" data-act="publish">익명으로 교회에 올리기</button>' : "") +
        (board.pastor && p.published ? '<form data-form="note" data-id="' + esc(p.id) + '"><label>목사님 교정·관점<textarea name="text" rows="3" maxlength="2000" required></textarea></label><button class="sc-btn sc-primary">남기기</button></form>' : "") +
        '<div class="sc-foot">' + (p.mine || board.pastor || board.owner ? '<button type="button" class="sc-text sc-danger" data-act="del-post">삭제</button>' : "") + (p.mine ? "" : '<button type="button" class="sc-text" data-act="report-post">신고</button>') + "</div></article>";
      show(church.name + " 질문", '<p class="sc-note">이름 없이 올라가고, 우리 교회 소속만 볼 수 있어요. 교정은 목사님만 해요.</p>' +
        (board.usage ? '<p class="sc-note">이번 달 질문 ' + board.usage.used + "/" + board.usage.quota + " · 안 쓴 비율 " + board.usage.unusedPercent + "% (결제를 켜면 다음 달 크레딧으로 계산해요)</p>" : "") +
        (board.canAsk ? '<p class="sc-note">질문은 이름·연락처를 가린 뒤 AI에게 보내요.</p><form data-form="ask"><label>질문<textarea name="question" rows="3" maxlength="1000" required></textarea></label><button class="sc-btn sc-primary">질문하기</button></form>'
          : '<p class="sc-note">질문은 유료 기능이에요. 결제는 아직 준비 중이에요.</p>') +
        (board.owner ? '<form data-form="pastor" class="sc-row"><input name="username" maxlength="60" required placeholder="' + (board.hasPastor ? "목사님 바꾸기: 사용자 이름" : "목사님 지정: 사용자 이름") + '"><button class="sc-btn">지정</button></form>' : "") +
        (board.posts.map(post).join("") || '<p class="sc-note">아직 올라온 질문이 없어요.</p>'));
    } catch (error) { show(church.name + " 질문", ""); status(error.message); }
  }

  // ---------- 같은 계정이면 웹과 iOS가 이어진다: 앱 모양, 우리 교회, 설교 묵상 ----------
  const local = () => ({ mode: mode(), churchId: get(CHURCH_KEY), sermonNotes: notes(), updatedAt: Number(get(STAMP_KEY)) || 0 });
  function apply(prefs) {
    put(MODE_KEY, prefs?.mode === "church" ? "church" : ""); put(CHURCH_KEY, prefs?.churchId || "");
    put(NOTE_KEY, prefs ? JSON.stringify(prefs.sermonNotes || {}) : ""); put(STAMP_KEY, prefs ? String(prefs.updatedAt) : "");
  }
  async function pull() {
    if (!token()) return;
    try {
      const { user, prefs } = await api("/me");
      const mine = local(), other = get(OWNER_KEY) && get(OWNER_KEY) !== user;
      put(OWNER_KEY, user);
      if (other) apply(prefs); // 다른 계정의 기록은 섞지 않는다
      else if (prefs && prefs.updatedAt > mine.updatedAt) apply({ ...prefs, sermonNotes: { ...mine.sermonNotes, ...prefs.sermonNotes } });
      else if (mine.updatedAt && (!prefs || mine.updatedAt > prefs.updatedAt)) await api("/me", "PUT", { ...mine, sermonNotes: { ...(prefs?.sermonNotes || {}), ...mine.sermonNotes } });
      renderPanel();
    } catch {} // 오프라인이면 이 기기 기록을 그대로 쓴다
  }
  function changed() { put(STAMP_KEY, String(Date.now())); if (token()) api("/me", "PUT", local()).catch(() => {}); }

  // ---------- 첫 화면 띠: 성경 앱 / 교회 앱 ----------
  let panel, sheet, current = null;
  function mount() {
    const bar = $("selahModeBar");
    if (!bar || panel) return;
    panel = document.createElement("section");
    panel.id = "selahChurchPanel";
    panel.className = "sc-panel";
    bar.insertAdjacentElement("afterend", panel);
    sheet = document.createElement("dialog");
    sheet.id = "selahChurchSheet";
    sheet.className = "sc-sheet";
    document.body.appendChild(sheet);
    panel.addEventListener("click", onClick);
    panel.addEventListener("submit", onSubmit);
    sheet.addEventListener("click", onClick);
    sheet.addEventListener("submit", onSubmit);
    sheet.addEventListener("change", onFile);
    renderPanel();
    pull();
    const params = new URLSearchParams(location.search), linked = params.get("church"), code = params.get("code");
    if (linked && code) put(CODE_KEY, JSON.stringify({ ...codes(), [linked]: code }));
    if (linked) openChurch(linked);
  }

  // 읽기는 계정 없이 된다. 녹음을 올리거나 교회를 만들 때 쓰는 개인 계정(BlueCloud)은 이미 있는 창을 연다.
  const account = () => token() ? "" : '<button type="button" class="sc-text" data-act="signup">개인 계정 만들기·로그인</button>';
  const openAccount = () => { $("accountBtn")?.click(); };
  let signedIn = null;
  setInterval(() => { const now = !!token(); if (panel && signedIn !== null && now !== signedIn) { renderPanel(); if (now) pull(); } signedIn = now; }, 2000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pull(); });

  async function renderPanel() {
    if (mode() !== "church") {
      current = null;
      panel.className = "sc-panel is-slim";
      panel.innerHTML = '<button type="button" class="sc-text" data-act="start">⛪ 교회 기능을 쓰러 오셨나요? 우리 교회 설정하기</button>' + account();
      return;
    }
    panel.className = "sc-panel";
    const id = get(CHURCH_KEY);
    const foot = '<div class="sc-foot"><button type="button" class="sc-text" data-act="find">교회 바꾸기·만들기</button><button type="button" class="sc-text" data-act="bible">성경 앱으로 바꾸기</button>' + account() + "</div>";
    if (!id) { panel.innerHTML = '<strong>⛪ 우리 교회를 정해 주세요</strong><button type="button" class="sc-btn sc-primary" data-act="find">교회 찾기·만들기</button>' + foot; return; }
    panel.innerHTML = '<p class="sc-note">우리 교회를 불러오는 중이에요…</p>' + foot;
    try {
      const { church } = await api("/churches/" + encodeURIComponent(id));
      if (mode() !== "church" || get(CHURCH_KEY) !== id) return;
      current = church;
      const sermon = church.sermons[0];
      panel.innerHTML = roleBox(church) + requests(church) + '<div class="sc-head"><strong>⛪ ' + esc(church.name) + '</strong><button type="button" class="sc-text" data-act="open">설교 모두 보기</button></div><button type="button" class="sc-btn" data-act="board">교회 질문 게시판</button>' +
        (church.member ? audioButton() : "") + (canEdit(church) ? importButton() : "") + siteLink(church.website, "교회 홈페이지 ↗") +
        (sermon ? sermonCard(sermon, canEdit(church), church.mine) : '<p class="sc-note">아직 올라온 설교가 없어요.</p>' + churchVideo(church) +
          (canEdit(church) ? '<button type="button" class="sc-btn sc-primary" data-act="new-sermon">설교 올리기</button>' : "")) + videos(church, 3) + (church.member ? "" : joinBox(church)) + foot;
    } catch (error) {
      panel.innerHTML = '<p class="sc-note">' + esc(error.message) + '</p><button type="button" class="sc-btn" data-act="retry">다시 불러오기</button>' + foot;
    }
  }

  function notes() { try { return JSON.parse(get(NOTE_KEY) || "{}"); } catch { return {}; } }
  const canEdit = church => church.canManageSermons ?? church.mine;
  const roleName = role => role === "senior" ? "담임목사" : "부목사";
  function roleBox(church) {
    let html = "";
    if (church.member && !canEdit(church)) {
      html += church.sermonRolePending ? '<p class="sc-note">설교 관리 권한 신청을 검토 중이에요.</p>' :
        '<form data-form="sermon-role"><label>설교 관리 권한 신청<select name="role"><option value="senior">담임목사</option><option value="associate">부목사</option></select></label><button class="sc-btn">신청하기</button><p class="sc-note">교회 관리자가 소속과 역할을 확인한 뒤 승인해요.</p></form>';
    }
    if (church.mine) {
      if (church.feedError) html += '<p class="sc-note">유튜브 새 영상을 확인하지 못했어요. 다음 자동 확인 때 다시 시도해요.</p>';
      html += (church.sermonRoleRequests || []).map(r =>
        '<div class="sc-foot" data-role-id="' + esc(r.id) + '"><span>권한 신청 · ' + esc(r.name) + ' · ' + roleName(r.role) + '</span><span><button type="button" class="sc-btn" data-act="role-approve">승인</button><button type="button" class="sc-btn" data-act="role-reject">거절</button></span></div>').join("");
      html += (church.sermonEditors || []).map(r =>
        '<div class="sc-foot" data-role-id="' + esc(r.id) + '"><span>설교 관리자 · ' + esc(r.name) + ' · ' + roleName(r.role) + '</span><button type="button" class="sc-btn" data-act="role-revoke">권한 회수</button></div>').join("");
    }
    return html;
  }
  function sermonCard(s, owner, canDelete = owner) {
    return '<article class="sc-sermon" data-sermon="' + esc(s.id) + '"><h4>' + esc(s.title) + '</h4><p class="sc-meta">' + esc([s.date, s.service, s.passage].filter(Boolean).join(" · ")) + "</p>" +
      passageLink(s.passage) + (s.summary ? '<p class="sc-summary">' + esc(s.summary) + "</p>" : "") + video(s.youtube) + siteLink(s.sourceUrl, "원문 설교 열기 ↗") +
      (s.hasScript ? '<details class="sc-meditate sc-script"><summary data-act="read-script">전체 대본 보기</summary><p class="sc-summary">불러오는 중…</p></details>' : "") +
      '<details class="sc-meditate"><summary>이 설교 묵상하기</summary><label>' + esc(s.question || "마음에 남은 말씀과, 이번 주에 해 볼 한 가지는 무엇인가요?") +
      '<textarea rows="4" maxlength="2000">' + esc(notes()[s.id] || "") + '</textarea></label><button type="button" class="sc-btn sc-primary" data-act="keep">묵상 노트에 담기</button></details>' +
      (owner ? '<div class="sc-foot"><button type="button" class="sc-text" data-act="script">대본 받아쓰기·정리</button><button type="button" class="sc-text" data-act="edit-sermon">고치기</button>' +
        (canDelete ? '<button type="button" class="sc-text sc-danger" data-act="del-sermon">삭제</button>' : "") + '</div>' : "") + "</article>";
  }

  // ---------- 채널의 새 영상 (유튜브 공개 RSS) ----------
  function videos(church, count) {
    const used = new Set(church.sermons.map((s) => s.youtube?.videoId));
    const list = (church.videos || []).filter((v) => !used.has(v.videoId)).slice(0, count);
    return list.length ? '<h4>채널에 새로 올라온 영상</h4>' + list.map((v) => '<article class="sc-sermon" data-video="' + esc(v.videoId) + '"><p><strong>' + esc(v.title) + '</strong></p><p class="sc-meta">' + esc(v.date) + "</p>" +
      passageLink(explicitPassage(v.title)) + video({ videoId: v.videoId, url: "https://youtu.be/" + v.videoId }) + (canEdit(church) ? '<button type="button" class="sc-btn" data-act="from-video">설교로 정리하기</button>' : "") + "</article>").join("") : "";
  }
  function joinBox(church) {
    if (church.member) return '<p class="sc-note">이 교회에 가입돼 있어요.</p>';
    if (church.pending) return '<p class="sc-note">가입 신청을 보냈어요. 교회에서 승인하면 질문 게시판이 열려요.</p>';
    return '<button type="button" class="sc-btn" data-act="request">이 교회 교인으로 가입 신청</button>';
  }
  const requests = (church) => (church.requests || []).map((name) => '<div class="sc-foot" data-name="' + esc(name) + '"><span>가입 신청: ' + esc(name) + '</span><span><button type="button" class="sc-btn sc-primary" data-act="approve">승인</button><button type="button" class="sc-btn" data-act="reject">거절</button></span></div>').join("");

  // ---------- 대본: 음성 받아쓰기, 자막 붙여넣기, AI 정리 ----------
  let micRecorder = null;
  const sermonPath = (id) => "/churches/" + current.id + "/sermons/" + id;
  async function scriptForm(id) {
    const s = current.sermons.find((x) => x.id === id);
    show("대본 · " + s.title, '<p class="sc-note">설교 음성을 올리거나 녹음하면 글로 받아써요. 유튜브 자막(SRT·VTT)이나 대본을 그대로 붙여넣어도 돼요. 음성은 받아쓴 뒤 저장하지 않아요.</p>' +
      '<label>음성·영상 파일<input type="file" data-audio accept="audio/*,video/*"></label><button type="button" class="sc-btn" data-act="mic">지금 녹음해서 받아쓰기</button>' +
      '<label>자막 파일<input type="file" data-captions accept=".srt,.vtt,.txt,.sbv"></label>' +
      '<form data-form="script" data-id="' + esc(id) + '"><label>전체 대본<textarea name="text" rows="12" maxlength="120000">불러오는 중…</textarea></label><button class="sc-btn sc-primary">대본 저장</button></form>' +
      '<button type="button" class="sc-btn" data-act="draft" data-id="' + esc(id) + '">AI 정리 초안 만들기</button>');
    const area = sheet.querySelector("textarea");
    try { area.value = s.hasScript ? (await api(sermonPath(id) + "/transcript")).text : ""; } catch (error) { area.value = ""; status(error.message); }
  }
  async function sendClip(blob) {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(API + "/churches/" + current.id + "/transcribe", { method: "POST", headers: { authorization: "Bearer " + token(), "content-type": "audio/wav" }, body: blob });
      const data = await response.json().catch(() => ({}));
      if (response.ok) return data;
      if (data.error === "slow_down" && attempt < 3) { await new Promise((done) => setTimeout(done, 20000)); continue; }
      throw new Error(ERRORS[data.error] || "받아쓰기에 실패했어요. 잠시 뒤 다시 해 주세요.");
    }
  }
  async function runTranscribe(file) {
    const area = sheet.querySelector("textarea"), before = area.value.trim();
    const add = (text) => { area.value = (before ? before + "\n" : "") + text; };
    status("파일을 읽는 중이에요…");
    try {
      await window.SelahSermon.transcribe(file, sendClip, (i, n) => status("받아쓰는 중 " + i + "/" + n + " · 창을 닫지 마세요"), add);
      status("받아썼어요. 틀린 곳을 고치고 '대본 저장'을 눌러 주세요.");
    } catch (error) { status(error.message); }
  }
  async function toggleMic(button) {
    if (micRecorder) { micRecorder.stop(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { status("마이크 사용을 허락해야 녹음할 수 있어요."); return; }
    const chunks = [];
    micRecorder = new MediaRecorder(stream);
    micRecorder.ondataavailable = (event) => chunks.push(event.data);
    micRecorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const type = micRecorder.mimeType; micRecorder = null;
      if (!button.isConnected) return;
      button.textContent = "지금 녹음해서 받아쓰기";
      runTranscribe(new Blob(chunks, { type }));
    };
    micRecorder.start();
    button.textContent = "■ 녹음 끝내고 받아쓰기";
  }
  function onFile(event) {
    const input = event.target, file = input.files?.[0];
    if (!file) return;
    if (input.matches("[data-audio]")) runTranscribe(file);
    else if (input.matches("[data-captions]")) file.text().then((text) => { sheet.querySelector("textarea").value = text; status("자막을 불러왔어요. '대본 저장'을 누르면 시간 표시는 지워져요."); });
    input.value = "";
  }

  // ---------- 창 ----------
  function show(title, html) {
    sheet.innerHTML = '<div class="sc-head"><strong>' + esc(title) + '</strong><button type="button" class="sc-text" data-act="close">닫기</button></div><p class="sc-status" role="status"></p>' + html;
    if (!sheet.open) sheet.showModal ? sheet.showModal() : sheet.setAttribute("open", "");
  }
  const status = (message) => { const node = sheet.querySelector(".sc-status"); if (node && sheet.open) node.textContent = message; else alert(message); };
  const close = () => { micRecorder?.stop(); sheet.close ? sheet.close() : sheet.removeAttribute("open"); sheet.innerHTML = ""; };

  async function openFind(q = "") {
    show("교회 찾기·만들기", '<form data-form="search" class="sc-row"><input name="q" maxlength="40" placeholder="교회 이름이나 동네" value="' + esc(q) + '"><button class="sc-btn">찾기</button></form><div class="sc-list">불러오는 중…</div>' +
      (q.trim() === "신세종교회" ? '<p class="sc-meta">신세종교회 이름으로 공개된 묵상 영상 예시</p>' + video(sejongExample) + '<button type="button" class="sc-btn" data-act="sejong-create">신세종교회 등록 양식 열기</button>' : "") +
      '<button type="button" class="sc-btn sc-primary" data-act="new">새 교회 만들기</button>');
    try {
      const { churches } = await api("/churches?q=" + encodeURIComponent(q));
      const list = sheet.querySelector(".sc-list");
      if (!list) return;
      list.innerHTML = churches.map((c) => '<button type="button" class="sc-item" data-church="' + esc(c.id) + '"><strong>' + esc(c.name) + (c.mine ? " · 내가 만든 교회" : "") + "</strong><span>" + esc([c.place, "설교 " + c.sermons + "개"].filter(Boolean).join(" · ")) + "</span></button>").join("") ||
        '<p class="sc-note">아직 없어요. 새로 만들어 보세요.</p>';
    } catch (error) { status(error.message); const list = sheet.querySelector(".sc-list"); if (list) list.textContent = ""; }
  }

  async function openChurch(id) {
    show("교회", '<p class="sc-note">불러오는 중…</p>');
    try {
      const { church } = await api("/churches/" + encodeURIComponent(id));
      drawChurch(church);
    } catch (error) { show("교회", ""); status(error.message); }
  }
  function drawChurch(church) {
    current = church;
    const chosen = mode() === "church" && get(CHURCH_KEY) === church.id;
    show(church.name, '<p class="sc-note">' + esc([church.place, church.intro].filter(Boolean).join(" · ")) + "</p>" + siteLink(church.website, "교회 홈페이지 ↗") + churchVideo(church) +
      (church.member ? audioButton() : "") + (canEdit(church) ? importButton() : "") +
      (chosen ? "" : '<button type="button" class="sc-btn sc-primary" data-act="choose">우리 교회로 정하기</button>') +
      '<button type="button" class="sc-btn" data-act="board">교회 질문 게시판</button>' +
      '<div class="sc-foot"><button type="button" class="sc-text" data-act="share">초대 링크 복사</button>' +
      (church.mine ? '<button type="button" class="sc-text" data-act="edit">교회 정보 고치기</button><button type="button" class="sc-text sc-danger" data-act="del">교회 삭제</button>'
        : '<button type="button" class="sc-text" data-act="report">신고</button>') + "</div>" +
      joinBox(church) + roleBox(church) + requests(church) +
      (canEdit(church) ? '<button type="button" class="sc-btn" data-act="new-sermon">설교 올리기</button>' : "") + videos(church, 8) +
      (church.sermons.map((s) => sermonCard(s, canEdit(church), church.mine)).join("") || '<p class="sc-note">아직 올라온 설교가 없어요.</p>'));
  }

  const field = (label, name, value, extra = "") => "<label>" + label + '<input name="' + name + '" value="' + esc(value) + '" ' + extra + "></label>";
  function churchForm(church, preset = {}) {
    if (!token()) return needLogin();
    const c = church || preset;
    show(church ? "교회 정보 고치기" : "새 교회 만들기", '<form data-form="church" data-id="' + esc(c.id || "") + '">' +
      field("교회 이름", "name", c.name, "required maxlength=30") + field("동네 (선택)", "place", c.place, "maxlength=60") +
      field("한 줄 소개 (선택)", "intro", c.intro, "maxlength=200") +
      field("교회 홈페이지 주소 (선택)", "website", c.website, 'type=url maxlength=1000 placeholder="https://..."') +
      field("유튜브 채널이나 영상 주소 (선택)", "youtube", c.youtube?.url, 'maxlength=300 placeholder="youtube.com/@우리교회"') +
      '<label><input type="checkbox" name="followVideoChannel" ' + (!c.id || (c.youtube?.videoId && c.youtube?.channelId) ? 'checked' : '') + '> 영상 주소를 넣을 때 해당 채널의 새 영상도 가져오기</label>' +
      '<p class="sc-note">채널을 연결하면 6시간마다 새 영상을 확인해요. 공개 채널 주소를 직접 넣어도 돼요.</p><button class="sc-btn sc-primary">저장</button></form>');
  }
  function sermonForm(sermon) {
    const s = sermon || { date: new Date().toLocaleDateString("sv-SE") };
    show(sermon?.id ? "설교 고치기" : "설교 올리기", '<form data-form="sermon" data-id="' + esc(s.id || "") + '">' +
      field("제목", "title", s.title, "required maxlength=80") + field("어느 예배", "service", s.service, 'maxlength=30 placeholder="주일 2부"') +
      field("날짜", "date", s.date, "type=date") + field("본문 말씀", "passage", s.passage, 'maxlength=60 placeholder="마태복음 5:1-12"') +
      field("설교 원문 주소 (선택)", "sourceUrl", s.sourceUrl, 'type=url maxlength=1000') +
      field("설교 영상 주소 (선택)", "youtube", s.youtube?.url, "maxlength=300") +
      '<label>설교 요약<textarea name="summary" rows="8" maxlength="4000">' + esc(s.summary) + "</textarea></label>" +
      field("함께 묵상할 질문 (선택)", "question", s.question, "maxlength=200") + '<button class="sc-btn sc-primary">저장</button></form>');
  }
  function needLogin() {
    show("로그인이 필요해요", '<p class="sc-note">교회를 만들거나 신고하려면 개인 계정(BlueCloud)이 필요해요. 말씀 읽기는 계정 없이도 돼요.</p><button type="button" class="sc-btn sc-primary" data-act="login">계정 만들기·로그인</button>');
  }

  function choose(id) {
    put(CHURCH_KEY, id); put(MODE_KEY, "church"); changed(); close(); renderPanel();
    panel.scrollIntoView({ block: "nearest" });
  }

  async function onSubmit(event) {
    const form = event.target.closest("[data-form]");
    if (!form) return;
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (form.dataset.form === "search") return openFind(values.q);
    const button = form.querySelector("button.sc-primary") || form.querySelector("button");
    button.disabled = true;
    try {
      if (form.dataset.form === "sermon-role") {
        const { church } = await api("/churches/" + current.id + "/sermon-role", "POST", values);
        drawChurch(church); renderPanel(); return;
      }
      if (form.dataset.form === "script") {
        const { church } = await api(sermonPath(form.dataset.id) + "/transcript", "PUT", values);
        drawChurch(church); renderPanel(); return;
      }
      if (["ask", "note", "pastor"].includes(form.dataset.form)) {
        const base = "/churches/" + current.id;
        if (form.dataset.form === "ask") await api(base + "/board", "POST", values);
        else if (form.dataset.form === "note") await api(base + "/board/" + form.dataset.id + "/notes", "POST", values);
        else await api(base + "/pastor", "POST", values);
        return openBoard();
      }
      if (form.dataset.form === "church") {
        const id = form.dataset.id;
        values.followVideoChannel = values.followVideoChannel === "on";
        const { church } = await api(id ? "/churches/" + id : "/churches", id ? "PATCH" : "POST", values);
        if (!id) { put(CHURCH_KEY, church.id); put(MODE_KEY, "church"); changed(); }
        drawChurch(church);
        if (values.followVideoChannel && church.youtube?.videoId && !church.youtube?.channelId)
          status("영상은 저장했지만 채널을 확인하지 못했어요. 교회 채널 주소를 직접 입력해 주세요.");
      } else {
        const id = form.dataset.id;
        const { church } = await api("/churches/" + current.id + "/sermons" + (id ? "/" + id : ""), id ? "PATCH" : "POST", values);
        drawChurch(church);
      }
      renderPanel();
    } catch (error) { button.disabled = false; status(error.message); }
  }

  const armed = new WeakSet(); // 삭제는 두 번 눌러야 된다
  async function onClick(event) {
    const passage = event.target.closest("[data-read-passage]");
    if (passage && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault(); return readPassage(passage.dataset.readPassage, passage.href);
    }
    const play = event.target.closest("[data-play]");
    if (play) {
      const frame = document.createElement("iframe");
      frame.className = "sc-video"; frame.src = play.dataset.play; frame.title = "설교 영상"; frame.allowFullscreen = true;
      frame.allow = "autoplay; encrypted-media; picture-in-picture"; frame.referrerPolicy = "strict-origin-when-cross-origin";
      play.replaceWith(frame); return;
    }
    const item = event.target.closest("[data-church]");
    if (item) return openChurch(item.dataset.church);
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const act = button.dataset.act;
    const sermonId = button.closest("[data-sermon]")?.dataset.sermon;
    const postId = button.closest("[data-post]")?.dataset.post;
    if ((act === "del" || act === "del-sermon" || act === "del-post") && !armed.has(button)) { armed.add(button); button.textContent = "한 번 더 누르면 삭제돼요"; return; }
    try {
      if (["role-approve","role-reject","role-revoke"].includes(act)) {
        const id = button.closest("[data-role-id]").dataset.roleId;
        if (act === "role-revoke" && !armed.has(button)) {
          armed.add(button); button.textContent = "한 번 더 누르면 권한 회수"; return;
        }
        const endpoint = act === "role-revoke" ? "sermon-role-revoke" : "sermon-role-review";
        button.disabled = true;
        try {
          const { church } = await api("/churches/" + current.id + "/" + endpoint, "POST", {id, ok:act === "role-approve"});
          drawChurch(church); renderPanel();
        } finally { button.disabled = false; }
      }
      else if (act === "close") close();
      else if (act === "start" || act === "find") { if (act === "start") { put(MODE_KEY, "church"); changed(); renderPanel(); } openFind(); }
      else if (act === "bible") { put(MODE_KEY, ""); changed(); renderPanel(); }
      else if (act === "retry") renderPanel();
      else if (act === "board") openBoard();
      else if (act === "church-audio") {
        if (!current?.member || !window.SelahChurchAudio) return;
        window.SelahChurchAudio.open({church:current, auth:token, refresh:() => renderPanel()});
      }
      else if (act === "import-site") {
        if (!current || !canEdit(current) || !window.SelahChurchImport) return;
        const churchId = current.id;
        window.SelahChurchImport.open({church:current,
          publish: async item => {
            const { transcript, ...metadata } = item;
            const result = await api("/churches/" + churchId + "/sermons", "POST", metadata);
            const sermon = result.church.sermons.find(s => s.sourceUrl === item.sourceUrl);
            if (transcript && sermon) {
              try { return await api("/churches/" + churchId + "/sermons/" + sermon.id + "/transcript", "PUT", {text:transcript}); }
              catch { return {...result, warning:"일부 대본 저장에 실패했어요. 해당 설교에서 다시 저장해 주세요."}; }
            }
            return result;
          },
          onDone: church => { current = church; if (sheet.open) drawChurch(church); renderPanel(); }
        });
      }
      else if (act === "script") { if (!sheet.open) show(current.name, ""); await scriptForm(sermonId); }
      else if (act === "mic") await toggleMic(button);
      else if (act === "read-script") {
        const box = button.parentElement.querySelector("p");
        box.textContent = (await api(sermonPath(sermonId) + "/transcript")).text;
      }
      else if (act === "draft") {
        const id = button.dataset.id, area = sheet.querySelector("textarea");
        button.disabled = true; status("대본을 저장하고 정리하는 중이에요…");
        try {
          current = (await api(sermonPath(id) + "/transcript", "PUT", { text: area.value })).church;
          const draft = await api(sermonPath(id) + "/draft", "POST", {});
          const s = current.sermons.find((x) => x.id === id);
          sermonForm({ ...s, summary: draft.summary, question: draft.question || s.question });
          status("AI가 만든 초안이에요. 틀린 곳을 고치고 저장해 주세요.");
        } finally { button.disabled = false; }
      }
      else if (act === "from-video") {
        const v = current.videos.find((x) => x.videoId === button.closest("[data-video]").dataset.video);
        if (!v) return;
        if (!sheet.open) show(current.name, "");
        sermonForm({title:v.title.slice(0,80), date:v.date, passage:explicitPassage(v.title), youtube:{url:"https://youtu.be/" + v.videoId}});
      }
      else if (act === "request") { if (!token()) return needLogin(); drawChurch((await api("/churches/" + current.id + "/request", "POST", {})).church); }
      else if (act === "approve" || act === "reject") {
        const username = button.closest("[data-name]").dataset.name;
        current = (await api("/churches/" + current.id + "/approve", "POST", { username, ok: act === "approve" })).church;
        if (sheet.open) drawChurch(current);
        renderPanel();
      }
      else if (act === "publish") { const question = button.closest("[data-post]").querySelector("textarea").value; await api("/churches/" + current.id + "/board/" + postId + "/publish", "POST", { question }); openBoard(); }
      else if (act === "answer") { button.disabled = true; try { await api("/churches/" + current.id + "/board/" + postId + "/answer", "POST", {}); openBoard(); } catch (error) { button.disabled = false; throw error; } }
      else if (act === "report-post") { await api("/churches/" + current.id + "/board/" + postId + "/report", "POST", {}); status("신고를 접수했어요."); }
      else if (act === "del-post") { await api("/churches/" + current.id + "/board/" + postId, "DELETE"); openBoard(); }
      else if (act === "open") openChurch(get(CHURCH_KEY));
      else if (act === "sejong-create") churchForm(null, {name:"신세종교회", place:"세종특별자치시 연동면 청연로 592-16", youtube:{url:"https://www.youtube.com/watch?v=rVaRYKjsC2A"}});
      else if (act === "new") churchForm();
      else if (act === "edit") churchForm(current);
      else if (act === "new-sermon") { if (!sheet.open) show(current.name, ""); sermonForm(); }
      else if (act === "edit-sermon") sermonForm(current.sermons.find((s) => s.id === sermonId));
      else if (act === "choose") choose(current.id);
      else if (act === "login") { close(); openAccount(); }
      else if (act === "signup") openAccount();
      else if (act === "share") {
        const link = "https://delight0517.github.io/selah-bible-meditation/?church=" + current.id + (current.joinCode ? "&code=" + current.joinCode : "");
        try { await navigator.clipboard.writeText(link); status("초대 링크를 복사했어요."); } catch { status(link); }
      }
      else if (act === "report") { if (!token()) return needLogin(); await api("/churches/" + current.id + "/report", "POST", {}); status("신고를 접수했어요."); }
      else if (act === "del") { await api("/churches/" + current.id, "DELETE"); if (get(CHURCH_KEY) === current.id) { put(CHURCH_KEY, ""); changed(); } close(); renderPanel(); }
      else if (act === "del-sermon") { const { church } = await api("/churches/" + current.id + "/sermons/" + sermonId, "DELETE"); drawChurch(church); renderPanel(); }
      else if (act === "keep") {
        const card = button.closest(".sc-sermon"), text = card.querySelector("textarea").value.trim();
        if (!text) return;
        const all = notes(); all[sermonId] = text; put(NOTE_KEY, JSON.stringify(all)); changed();
        const note = $("reflection"), block = "[설교 묵상 · " + card.querySelector("h4").textContent + "]\n" + text;
        if (note && !note.value.includes(block)) { note.value = (note.value ? note.value.trimEnd() + "\n\n" : "") + block; note.dispatchEvent(new Event("input", { bubbles: true })); }
        button.textContent = "묵상 노트에 담았어요";
      }
    } catch (error) { status(error.message); }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
  else mount();
  window.SelahChurch = { mode, open: openFind };
})();
