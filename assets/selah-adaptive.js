/* Local, reversible feature visibility. Scripture and navigation always remain available. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root?.document) api.mount(root);
})(typeof window === "undefined" ? null : window, function () {
  "use strict";
  const KEY = "selah.adaptive.v1";
  const DAY = 86400000;
  const FEATURES = ["meditation", "notes", "review", "community", "extras", "audio", "gestures"];
  const PRESETS = {
    read: [], meditate: ["meditation", "notes", "audio"],
    study: ["notes", "review", "audio"], full: [...FEATURES]
  };
  const LABELS = {
    meditation:"시간 묵상", notes:"묵상 노트와 지난 기록", review:"퀴즈와 복습",
    community:"친구와 3D 커뮤니티", extras:"글 모음과 묵상 리듬", audio:"성경 듣기", gestures:"카메라 손동작"
  };
  const DESCRIPTIONS = {
    read:"성경 본문과 책·장 이동에 집중합니다.",
    meditate:"말씀과 묵상 노트, 시간 묵상을 사용합니다.",
    study:"말씀과 기록, 복습 도구를 사용합니다.",
    full:"모든 기능을 표시합니다.", custom:"필요한 기능을 직접 선택합니다."
  };
  const NAMES = {read:"성경만 읽기", meditate:"묵상하기", study:"공부하기", full:"모든 기능", custom:"직접 구성"};
  function fresh(now = Date.now()) {
    return {version:1, preset:"read", features:[], autoAsk:true, visibility:{},
      enabledAt:{}, usedAt:{}, askedAt:{}, createdAt:now};
  }
  function normalize(raw, now = Date.now()) {
    if (!raw || raw.version !== 1 || !Object.hasOwn(NAMES, raw.preset)) return fresh(now);
    const features = raw.preset === "custom"
      ? FEATURES.filter(k => Array.isArray(raw.features) && raw.features.includes(k))
      : [...PRESETS[raw.preset]];
    const times = value => Object.fromEntries(FEATURES.filter(k =>
      Number.isFinite(value?.[k]) && value[k] > 0 && value[k] <= now
    ).map(k => [k, value[k]]));
    return {version:1, preset:raw.preset, features, autoAsk:raw.autoAsk !== false,
      visibility:Object.fromEntries(FEATURES.filter(k => raw.visibility?.[k] === "settings").map(k => [k,"settings"])),
      enabledAt:times(raw.enabledAt), usedAt:times(raw.usedAt), askedAt:times(raw.askedAt), createdAt:now};
  }
  function effective(state, session = new Set()) {
    return state.features.filter(k => state.visibility[k] !== "settings" || session.has(k));
  }
  function due(state, now = Date.now()) {
    if (!state.autoAsk) return [];
    return state.features.filter(k => state.visibility[k] !== "settings" &&
      state.enabledAt[k] && now - Math.max(state.enabledAt[k], state.usedAt[k] || 0) >= 14 * DAY &&
      (!state.askedAt[k] || now - state.askedAt[k] >= 30 * DAY));
  }
  function configure(state, preset, selected, autoAsk, now = Date.now()) {
    if (!Object.hasOwn(NAMES, preset)) preset = "custom";
    const features = preset === "custom" ? FEATURES.filter(k => selected.includes(k)) : [...PRESETS[preset]];
    const enabledAt = {...state.enabledAt};
    for (const k of features) if (!state.features.includes(k) || !enabledAt[k]) enabledAt[k] = now;
    return {...state, preset, features, enabledAt, autoAsk:!!autoAsk};
  }
  function decide(state, feature, choice, now = Date.now()) {
    if (!state.features.includes(feature)) return state;
    const next = {...state, visibility:{...state.visibility}, askedAt:{...state.askedAt, [feature]:now}};
    if (choice === "settings") next.visibility[feature] = "settings";
    if (choice === "keep") { delete next.visibility[feature]; next.usedAt = {...next.usedAt, [feature]:now}; }
    if (choice === "off") {
      next.features = next.features.filter(k => k !== feature);
      next.preset = "custom"; delete next.visibility[feature];
    }
    return next;
  }
  function mount(win) {
    const doc = win.document;
    let state;
    try { state = normalize(JSON.parse(win.localStorage.getItem(KEY))); }
    catch { state = fresh(); }
    const session = new Set();
    const persist = () => { try { win.localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
    // A newly shipped feature starts its own observation period.
    let initialized = false;
    for (const k of state.features) if (!state.enabledAt[k]) {
      state.enabledAt[k] = Date.now(); initialized = true;
    }
    if (initialized) persist();
    // Explicit community links remain usable.
    try {
      const query = new URLSearchParams(win.location.search);
      if (["community","my-space"].includes(query.get("selahMode")) || query.has("selahCommunity")) {
        if (!state.features.includes("community")) state = configure(state,"custom",[...state.features,"community"],state.autoAsk);
        delete state.visibility.community;
        persist();
      }
    } catch {}
    const apply = () => {
      doc.documentElement.dataset.selahFeatures = effective(state,session).join(" ");
      doc.documentElement.dataset.selahPreset = state.preset;
      doc.documentElement.classList.add("selah-adaptive-ready");
    };
    apply();
    const start = () => {
      const dialog = doc.getElementById("selahAdaptDialog");
      const trigger = doc.getElementById("selahAdaptOpen");
      const nudge = doc.getElementById("selahAdaptNudge");
      if (!dialog || !trigger || !nudge) return;
      const form = dialog.querySelector("form");
      const presets = dialog.querySelector("#selahAdaptPresets");
      const options = dialog.querySelector("#selahAdaptOptions");
      const auto = dialog.querySelector("#selahAdaptAuto");
      let draft, nudgeHandled = false;
      const sessionBar = doc.getElementById("selahAdaptSession");
      function updateSessionBar() {
        if (!sessionBar) return;
        sessionBar.hidden = session.size === 0;
        sessionBar.replaceChildren();
        for (const k of session) {
          const b = doc.createElement("button"); b.type = "button";
          b.textContent = LABELS[k] + " 임시 표시 끝내기";
          b.addEventListener("click", () => {
            if (k === "community") doc.getElementById("selahTabReading")?.click();
            session.delete(k); apply(); updateSessionBar();
          });
          sessionBar.append(b);
        }
      }
      function announce(message) {
        const status = doc.getElementById("selahAdaptStatus");
        if (status) status.textContent = message;
      }
      function showNudge() {
        const k = nudgeHandled ? null : due(state)[0];
        nudge.replaceChildren();
        nudge.hidden = !k;
        if (!k) return;
        const p = doc.createElement("p");
        p.textContent = "최근에 " + LABELS[k] + " 기능을 사용하지 않았어요. 앞으로 어떻게 표시할까요?";
        nudge.append(p);
        const actions = doc.createElement("div");
        for (const [choice,label] of [["settings","설정에서만 열기"],["off","기능 끄기"],["keep","계속 표시"],["later","나중에"]]) {
          const b = doc.createElement("button");
          b.type = "button"; b.textContent = label;
          b.addEventListener("click", () => {
            nudgeHandled = true;
            state = decide(state,k,choice);
            if (choice === "later") state.askedAt[k] = Date.now();
            session.delete(k);
            if (!effective(state,session).includes("community") &&
                doc.getElementById("selahTabReading")?.getAttribute("aria-selected") === "false") {
              doc.getElementById("selahTabReading").click();
            }
            persist(); apply(); showNudge(); announce("기능 표시 설정을 저장했어요.");
          });
          actions.append(b);
        }
        nudge.append(actions);
      }
      function openFeature(k) {
        session.add(k); state.usedAt[k] = Date.now(); persist(); apply(); updateSessionBar();
        close();
        const targets = {
          meditation:"#openMeditation", notes:"#openReaderNotebook", review:".side > .fold",
          community:"#selahTabCommunity", extras:".magazine-drawer",
          audio:".bible-audio-disclosure", gestures:"#readerGestureMenu"
        };
        const el = doc.querySelector(targets[k]);
        if (!el) return;
        if (el.tagName === "DETAILS") { el.open = true; el.scrollIntoView({block:"nearest"}); }
        else el.click();
      }
      function draw() {
        presets.innerHTML = Object.entries(NAMES).map(([id,label]) =>
          '<label class="sa-preset"><input type="radio" name="saPreset" value="'+id+'" '+(draft.preset === id ? "checked" : "")+'><span><strong>'+label+'</strong><small>'+DESCRIPTIONS[id]+'</small></span></label>'
        ).join("");
        options.replaceChildren();
        for (const k of FEATURES) {
          const row = doc.createElement("div"); row.className = "sa-feature";
          const label = doc.createElement("label"); label.className = "sa-option";
          const check = doc.createElement("input"); check.type = "checkbox"; check.checked = draft.features.includes(k);
          check.addEventListener("change", () => {
            draft.features = check.checked ? [...draft.features,k] : draft.features.filter(x => x !== k);
            draft.preset = "custom"; draw();
          });
          label.append(check, doc.createTextNode(LABELS[k])); row.append(label);
          if (check.checked) {
            const select = doc.createElement("select");
            select.setAttribute("aria-label", LABELS[k] + " 표시 방식");
            for (const [value,text] of [["visible","화면에 표시"],["settings","설정에서만"]]) {
              const o = doc.createElement("option"); o.value = value; o.textContent = text; select.append(o);
            }
            select.value = draft.visibility[k] || "visible";
            select.addEventListener("change", () => { draft.visibility[k] = select.value; });
            row.append(select);
          }
          if (state.features.includes(k) && state.visibility[k] === "settings") {
            const open = doc.createElement("button"); open.type = "button"; open.textContent = "지금 열기";
            open.addEventListener("click", () => openFeature(k)); row.append(open);
          }
          options.append(row);
        }
        auto.checked = draft.autoAsk;
      }
      const close = () => {
        if (typeof dialog.close === "function") dialog.close(); else dialog.removeAttribute("open");
        trigger.focus();
      };
      trigger.addEventListener("click", () => {
        draft = {...state, features:[...state.features], visibility:{...state.visibility}};
        draw();
        if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open","");
      });
      dialog.querySelector("#selahAdaptCancel").addEventListener("click", close);
      presets.addEventListener("change", e => {
        if (e.target.name !== "saPreset") return;
        draft.preset = e.target.value;
        if (draft.preset !== "custom") draft.features = [...PRESETS[draft.preset]];
        draft.autoAsk = auto.checked; draw();
      });
      form.addEventListener("submit", e => {
        e.preventDefault();
        state = configure(state,draft.preset,draft.features,auto.checked);
        state.visibility = {...draft.visibility};
        session.clear(); updateSessionBar();
        if (!effective(state).includes("community") &&
            doc.getElementById("selahTabReading")?.getAttribute("aria-selected") === "false") {
          doc.getElementById("selahTabReading").click();
        }
        persist(); apply(); close(); showNudge(); announce("화면 구성을 저장했어요.");
      });
      const use = {
        openMeditation:"meditation", startMeditation:"meditation", openReaderNotebook:"notes",
        openMeditationNotebook:"notes", saveReflection:"notes", showAnswer:"review", addCard:"review",
        openFriends:"community", selahTabCommunity:"community", selahTabMySpace:"community",
        readerAudioPrimary:"audio", readerAudioFocusPlay:"audio", selahGestureToggle:"gestures"
      };
      doc.addEventListener("click", e => {
        const target = e.target.closest("button,a,summary,input,textarea");
        if (!target) return;
        let feature = use[target.id];
        if (!feature && target.matches("summary")) {
          if (target.closest(".magazine-drawer,.attendance-details")) feature = "extras";
          else if (target.closest(".previous-fold")) feature = "notes";
          else if (target.closest(".side > .fold")) feature = "review";
          else if (target.closest("#friendsDrawer")) feature = "community";
          else if (target.closest(".bible-audio-disclosure")) feature = "audio";
          else if (target.closest("#readerGestureMenu")) feature = "gestures";
        }
        if (!feature || !state.features.includes(feature)) return;
        state.usedAt[feature] = Date.now(); persist();
      }, true);
      showNudge();
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded",start,{once:true});
    else start();
  }
  return {FEATURES, PRESETS, fresh, normalize, effective, due, configure, decide, mount};
});
