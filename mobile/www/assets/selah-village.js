// @moasis-feature:selah-detox-village
// Detox 얼림 약속에 동의한 사람에게만: 마을 상태 한 줄과, 셀라에서 묵상을 마치면 줄어드는 불.
// 읽기만 한다(서버에 쓰지 않음). 본문·기록·결제는 가리지 않는다. 읽기 실패면 아무것도 안 보인다.
(() => {
  "use strict";
  if (window.SelahVillage || window.Capacitor?.isNativePlatform?.()) return;
  const SERVER = "https://brainwire-f2gf.onrender.com/api/cloud-state/";
  const DAY = 864e5, QUIET = 3 * DAY, BUCKETS = 3, KEY = "selah.village.v1";
  const token = () => { try { return Function("return typeof token!=='undefined'?token:''")() || ""; } catch { return ""; } };

  // 규칙은 brainwire-app public/games/shared/freeze.js 의 judge() 와 같다. 거기가 바뀌면 여기도 바꾼다.
  function judge(s, detox, now) {
    if (!s.consentAt || (s.releaseAt && now >= s.releaseAt)) return null;
    const from = Math.max(s.consentAt, s.meltedAt || 0, s.clearedAt || 0);
    const seen = (detox && Date.parse(detox.updatedAt)) || 0;
    let broke = (s.brokeAt || 0) > from ? s.brokeAt : 0;
    if (seen > from && detox.broken) broke = Math.max(broke, seen);
    if (broke) return seen >= broke + DAY && !detox.broken ? { fire: 0 } : { fire: broke };
    return { fire: seen > from && now - seen > QUIET ? seen : 0 };
  }

  let state = null, account = "", card = null;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const water = () => { const w = load(); return state && w.since === state.fire ? w : { since: state?.fire || 0, n: 0, last: "" }; };

  function render() {
    if (!state) { card?.remove(); card = null; return; }
    if (!card) {
      card = document.createElement("section");
      card.id = "selahVillage";
      card.setAttribute("role", "status");
      card.style.cssText = "max-width:960px;margin:10px auto;padding:10px 16px;border:1px solid var(--line,#ddd);border-radius:12px;font-size:14px;line-height:1.6";
      const anchor = document.getElementById("selahChurchPanel");
      if (anchor) anchor.after(card); else (document.querySelector("main") || document.body).prepend(card);
    }
    const n = state.fire ? water().n : 0;
    const text = !state.fire ? "🐲 새끼 용 마을은 평온해요."
      : n >= BUCKETS ? "💧 물 3양동이를 날랐어요. 셀라에서 본 불은 꺼졌어요. 항구 마을에는 아직 따로 전해지지 않아요."
      : "🔥 새끼 용 마을에 불이 났어요. 묵상 시간을 마치거나 묵상 노트를 마치면 물 한 양동이예요 (" + n + "/3). 항구 마을에는 아직 따로 전해지지 않아요.";
    if (card.textContent !== text) card.textContent = text;
  }

  async function refresh() {
    const key = token();
    account = key;
    let next = null;
    if (key) {
      try {
        const read = async (id) => {
          const r = await fetch(SERVER + id, { cache: "no-store", headers: { Authorization: "Bearer " + key } });
          if (!r.ok) throw new Error("cloud " + r.status);
          return (await r.json()).state || null;
        };
        const promise = await read("detox-freeze");
        if (promise?.consentAt) next = judge(promise, await read("detox-game-stats"), Date.now());
      } catch { next = null; }
    }
    if (key !== token()) return;
    state = next;
    render();
  }

  function pour(mark) {
    if (!state?.fire) return;
    const w = water();
    if (mark && w.last === mark) return;
    try { localStorage.setItem(KEY, JSON.stringify({ since: state.fire, n: Math.min(BUCKETS, w.n + 1), last: mark || w.last })); } catch {}
    render();
  }

  document.addEventListener("click", (e) => {
    if (!e.target.closest?.("#saveReflection")) return;
    const note = (document.getElementById("reflection")?.value || "").trim();
    if (note) pour("note:" + note.length + ":" + note.slice(0, 40));
  }, true);
  let timerDone = false;
  setInterval(() => {
    let done = false;
    try { done = !!Function("return typeof meditationDone!=='undefined'&&meditationDone")(); } catch {}
    if (done && !timerDone) pour("");
    timerDone = done;
    if (token() !== account) { state = null; render(); refresh(); }
  }, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  window.SelahVillage = { refresh };
  refresh();
})();
