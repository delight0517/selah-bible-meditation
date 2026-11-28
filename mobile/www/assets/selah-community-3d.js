(function (global) {
  'use strict';

  const AVATAR_PREFS_KEY = 'selah.community3d.avatar.v1';
  const OUTFIT_COLORS = [
    { id: 'sage', hex: '#4a7c59', label: '세이지' },
    { id: 'sky', hex: '#3b82c4', label: '하늘' },
    { id: 'amber', hex: '#d48c3b', label: '노을' },
    { id: 'lavender', hex: '#7c65a9', label: '라벤더' },
    { id: 'coral', hex: '#cf6458', label: '코랄' },
    { id: 'slate', hex: '#465362', label: '슬레이트' }
  ];
  const ACCESSORIES = [
    { id: 'sprout', label: '🌱 새싹' },
    { id: 'halo', label: '✨ 빛링' },
    { id: 'cap', label: '🧢 모자' },
    { id: 'ribbon', label: '🎀 리본' },
    { id: 'none', label: '없음' }
  ];
  const EMOTES = ['👋', '📖', '🙏', '💛', '🌿'];
  const BLOCK_STAGES = [
    { id: 'youtube_block', label: '📺 유튜브 차단 활성화' },
    { id: 'single_browser', label: '🌐 다른 브라우저 사용 안 함' },
    { id: 'adult_block', label: '🚫 유해·웹툰 사이트 차단' },
    { id: 'uninstall_guard', label: '🔒 앱 삭제 방지 잠금' },
    { id: 'schedule_lock', label: '⏰ 집중 시간표 잠금' }
  ];

  function loadAvatarPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(AVATAR_PREFS_KEY) || '{}');
      return {
        color: OUTFIT_COLORS.some((c) => c.hex === saved.color) ? saved.color : OUTFIT_COLORS[0].hex,
        accessory: ACCESSORIES.some((a) => a.id === saved.accessory) ? saved.accessory : 'sprout'
      };
    } catch {
      return { color: OUTFIT_COLORS[0].hex, accessory: 'sprout' };
    }
  }

  function saveAvatarPrefs(prefs) {
    try {
      localStorage.setItem(AVATAR_PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || 'selah');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function shadeColor(hex, factor) {
    const clean = String(hex || '#4a7c59').replace('#', '');
    const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16) || 0x4a7c59;
    const r = Math.max(0, Math.min(255, Math.round(((num >> 16) & 255) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((num >> 8) & 255) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((num & 255) * factor)));
    return `rgb(${r},${g},${b})`;
  }

  function create(container, callbacks = {}) {
    if (!container) throw new Error('SelahCommunity3D container is required');

    let mode = 'community'; // 'my-space' | 'community'
    let paused = false;
    let destroyed = false;
    let rafId = 0;
    let lastTime = performance.now();
    let avatarPrefs = loadAvatarPrefs();

    let state = {
      token: '',
      username: '',
      nickname: '',
      avatar: '',
      communities: [],
      activeCommunityCode: '',
      activeSessionId: '',
      friends: [],
      attendanceCount: 0,
      reflectionCount: 0,
      currentPassageRef: '마태복음 1장',
      latestInviteUrl: '',
      wallNotes: [],
      chatMessages: [],
      onlineMembers: [],
      linkedApps: [],
      detoxEndurance: { active: false, startedAt: null, days: 0, hours: 0, minutes: 0, elapsedMs: 0, source: 'none', resetCount: 0, bestDurationMs: 0 },
      memberEnduranceMap: {}
    };

    // Camera & 3D stage state
    const camera = {
      yaw: 0.62,
      pitch: 0.56,
      zoom: 1,
      targetX: 0,
      targetZ: 0
    };
    const keys = new Set();
    let dragging = false;
    let dragMoved = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartYaw = 0;
    let dragStartPitch = 0;
    let groundRipple = null;
    let selectedMemberName = '';
    let activePopover = ''; // '' | 'avatar' | 'invite'

    // Player & NPC actors
    const player = {
      x: 0,
      y: 0,
      z: 2.2,
      tx: 0,
      tz: 2.2,
      facing: 0,
      walkPhase: 0,
      bubble: '',
      bubbleUntil: 0
    };
    let actors = [];
    let interactiveObjects = [];

    // Build DOM
    container.innerHTML = `
      <div class="selah-3d-root">
        <div class="selah-3d-stage">
          <canvas class="selah-3d-canvas" aria-label="셀라 3D 커뮤니티 공간"></canvas>
          <div class="selah-hud-top">
            <div class="selah-hud-cluster">
              <span class="selah-pill" data-3d-space-badge>🏕️ 3D 커뮤니티 광장</span>
              <span class="selah-pill" data-3d-online-badge>👥 1명</span>
              <span class="selah-pill" data-3d-detox-badge>🛡️ Detox 대기</span>
              <button type="button" class="selah-pill selah-pill-btn" data-3d-action="reset-cam" title="시점 초기화">🧭 시점</button>
            </div>
            <div class="selah-hud-cluster">
              <button type="button" class="selah-pill selah-pill-btn" data-3d-action="toggle-game">⚔️ 2D 원정대</button>
              <button type="button" class="selah-pill selah-pill-btn" data-3d-action="toggle-chat">💬 대화</button>
              <button type="button" class="selah-pill selah-pill-btn" data-3d-action="toggle-board">📌 게시판</button>
              <button type="button" class="selah-pill selah-pill-btn" data-3d-action="toggle-avatar">🎨 아바타</button>
              <button type="button" class="selah-pill selah-pill-btn primary" data-3d-action="toggle-invite">✉️ 초대하기</button>
              <button type="button" class="selah-pill selah-pill-btn" data-3d-action="open-auth" data-3d-auth-chip>BlueCloud 로그인</button>
            </div>
          </div>
          <div class="selah-hint-chip">바닥 클릭 또는 WASD 이동 · 드래그로 3D 회전</div>
          <div class="selah-stage-popover" data-3d-popover="avatar" hidden></div>
          <div class="selah-stage-popover" data-3d-popover="invite" hidden></div>
          <div class="selah-stage-popover selah-board-popover" data-3d-popover="board" hidden></div>
          <div class="selah-stage-popover selah-board-popover" data-3d-popover="chat" hidden></div>
          <div class="selah-hud-bottom">
            <div class="selah-emote-bar" role="group" aria-label="감정 표현">
              ${EMOTES.map((em) => `<button type="button" class="selah-emote-btn" data-3d-emote="${em}">${em}</button>`).join('')}
            </div>
            <form class="selah-chat-bar" data-3d-chat-form>
              <input type="text" maxlength="60" placeholder="말풍선으로 한마디 남기기…" data-3d-chat-input>
              <button type="submit">말하기</button>
            </form>
          </div>
        </div>
        <section class="selah-space-card" data-3d-expedition-card hidden></section>
        <div class="selah-space-grid" data-3d-panels></div>
      </div>
    `;

    const stage = container.querySelector('.selah-3d-stage');
    const canvas = container.querySelector('.selah-3d-canvas');
    const ctx = canvas.getContext('2d');
    const spaceBadge = container.querySelector('[data-3d-space-badge]');
    const onlineBadge = container.querySelector('[data-3d-online-badge]');
    const detoxBadge = container.querySelector('[data-3d-detox-badge]');
    const authChip = container.querySelector('[data-3d-auth-chip]');
    const avatarPopover = container.querySelector('[data-3d-popover="avatar"]');
    const invitePopover = container.querySelector('[data-3d-popover="invite"]');
    const boardPopover = container.querySelector('[data-3d-popover="board"]');
    const chatPopover = container.querySelector('[data-3d-popover="chat"]');
    const expeditionCard = container.querySelector('[data-3d-expedition-card]');
    const panelsEl = container.querySelector('[data-3d-panels]');
    let expeditionInstance = null;
    let expeditionOpen = false;

    function openExpeditionGame(forceOpen) {
      expeditionOpen = typeof forceOpen === 'boolean' ? forceOpen : !expeditionOpen;
      expeditionCard.hidden = !expeditionOpen;
      if (expeditionOpen && !expeditionInstance && global.SelahExpedition2D) {
        const dStats = computeDetoxStats(state.detoxEndurance);
        expeditionInstance = global.SelahExpedition2D.mount(expeditionCard, {
          stageCount: dStats.stageCount,
          detoxDays: dStats.days,
          attendanceCount: state.attendanceCount || 0,
          reflectionCount: state.reflectionCount || 0,
          growthLevel: dStats.growthLevel,
          linkedApps: state.linkedApps || [],
          limits: state.detoxEndurance?.limits || {}
        });
      } else if (expeditionOpen) {
        syncExpeditionContext();
      }
    }

    let village3D = null;
    if (global.SelahMedievalVillage3D?.isSupported?.()) {
      try {
        village3D = global.SelahMedievalVillage3D.create(stage, {
          onOpenBoard: () => {
            activePopover = 'board';
            renderPopovers();
          },
          onOpenCommunity: () => setMode('community'),
          onOpenGame: () => openExpeditionGame(true)
        });
        village3D.domElement.className = 'selah-3d-canvas';
        canvas.replaceWith(village3D.domElement);
        village3D.buildStaticWorld(mode);
        village3D.rebuildDynamicWorld(mode, { ...state, detoxStats: computeDetoxStats(state.detoxEndurance) });
      } catch (_err) {
        village3D = null;
      }
    }
    const activeCanvas = village3D ? village3D.domElement : canvas;

    function syncExpeditionContext() {
      if (!expeditionInstance) return;
      const dStats = computeDetoxStats(state.detoxEndurance);
      expeditionInstance.updateContext({
        stageCount: dStats.stageCount,
        detoxDays: dStats.days,
        attendanceCount: state.attendanceCount || 0,
        reflectionCount: state.reflectionCount || 0,
        growthLevel: dStats.growthLevel,
        linkedApps: state.linkedApps || [],
        limits: state.detoxEndurance?.limits || {}
      });
    }
    const chatForm = container.querySelector('[data-3d-chat-form]');
    const chatInput = container.querySelector('[data-3d-chat-input]');

    function currentCommunity() {
      return (state.communities || []).find((c) => c.code === state.activeCommunityCode) || (state.communities || [])[0] || null;
    }

    function syncActors() {
      if (mode === 'my-space') {
        actors = [];
        return;
      }
      const community = currentCommunity();
      if (community && Array.isArray(community.members) && community.members.length) {
        const others = community.members.filter((m) => m.username !== state.username);
        actors = others.map((member, idx) => {
          const seed = hashString(member.username);
          const angle = (idx / Math.max(1, others.length)) * Math.PI * 1.6 + 0.6;
          const dist = 2.4 + (seed % 18) * 0.14;
          const ox = Math.cos(angle) * dist;
          const oz = Math.sin(angle) * dist;
          const latestSession = (community.sessions || []).find((s) =>
            (s.reflections || []).some((r) => r.username === member.username)
          );
          const sharedReflection = latestSession?.reflections?.find((r) => r.username === member.username)?.text || '';
          const readCount = (community.sessions || []).filter((s) =>
            (s.progress || []).some((p) => p.username === member.username && p.status === 'read')
          ).length;
          const live = (state.onlineMembers || []).find((o) => o.username === member.username);
          const liveBubble = live?.bubble || '';
          return {
            username: member.username,
            role: member.role,
            color: OUTFIT_COLORS[seed % OUTFIT_COLORS.length].hex,
            accessory: ACCESSORIES[seed % (ACCESSORIES.length - 1)].id,
            x: live ? live.x : ox,
            y: 0,
            z: live ? live.z : oz,
            homeX: ox,
            homeZ: oz,
            tx: live ? live.x : ox,
            tz: live ? live.z : oz,
            facing: angle + Math.PI,
            walkPhase: (seed % 10) * 0.5,
            nextMoveAt: performance.now() + 1200 + (seed % 3000),
            readCount,
            sharedReflection,
            bubble: liveBubble || (sharedReflection ? sharedReflection.slice(0, 26) + (sharedReflection.length > 26 ? '…' : '') : ''),
            bubbleUntil: (liveBubble || sharedReflection) ? Infinity : 0
          };
        });
      } else {
        const liveOthers = (state.onlineMembers || []).filter((o) => o.username && o.username !== state.username);
        if (liveOthers.length) {
          actors = liveOthers.map((o, idx) => {
            const seed = hashString(o.username);
            return {
              username: o.username,
              color: OUTFIT_COLORS[seed % OUTFIT_COLORS.length].hex,
              accessory: ACCESSORIES[seed % (ACCESSORIES.length - 1)].id,
              x: o.x ?? 0,
              y: 0,
              z: o.z ?? 0,
              homeX: o.x ?? 0,
              homeZ: o.z ?? 0,
              tx: o.x ?? 0,
              tz: o.z ?? 0,
              facing: 0.3 * idx,
              walkPhase: idx,
              nextMoveAt: performance.now() + 3000,
              readCount: 0,
              sharedReflection: o.bubble || '',
              bubble: o.bubble || '',
              bubbleUntil: o.bubble ? Infinity : 0
            };
          });
          return;
        }
        // Cozy preview fellowship plaza when guest or before joining a community
        const presets = [
          { username: 'selah_guide', color: '#4a7c59', accessory: 'halo', x: -2.4, z: -1.4, bubble: '함께 말씀 읽어요 📖' },
          { username: 'grace_note', color: '#3b82c4', accessory: 'sprout', x: 2.3, z: -1.2, bubble: '오늘 묵상 나눌까요?' },
          { username: 'morning_pray', color: '#d48c3b', accessory: 'ribbon', x: 0.4, z: -3.0, bubble: '평안한 하루 되세요 🙏' }
        ];
        actors = presets.map((p, idx) => ({
          ...p,
          y: 0,
          homeX: p.x,
          homeZ: p.z,
          tx: p.x,
          tz: p.z,
          facing: 0.3 * idx,
          walkPhase: idx,
          nextMoveAt: performance.now() + 2000 + idx * 900,
          readCount: 0,
          sharedReflection: p.bubble,
          bubbleUntil: Infinity,
          isPreview: true
        }));
      }
    }

    function computeDetoxStats(endurance) {
      const info = endurance || state.detoxEndurance || {};
      const stages = info.stages && typeof info.stages === 'object' ? info.stages : {};
      const stageCount = BLOCK_STAGES.filter((s) => Boolean(stages[s.id])).length;
      const uninstalled = Boolean(info.uninstalled || info.status === 'uninstalled');
      const startedMs = info.startedAt ? Date.parse(info.startedAt) : NaN;
      if (uninstalled || !info.active || !Number.isFinite(startedMs)) {
        return {
          active: false,
          uninstalled,
          uninstalledAt: info.uninstalledAt || null,
          days: 0,
          hours: 0,
          minutes: 0,
          elapsedMs: 0,
          bestDays: Math.floor((Number(info.bestDurationMs) || 0) / 86400000),
          stages,
          stageCount,
          growthLevel: uninstalled ? 0 : stageCount * 2
        };
      }
      const elapsedMs = Math.max(0, Date.now() - startedMs);
      const totalMin = Math.floor(elapsedMs / 60000);
      const days = Math.floor(totalMin / 1440);
      const hours = Math.floor((totalMin % 1440) / 60);
      const minutes = totalMin % 60;
      const bestMs = Math.max(elapsedMs, Number(info.bestDurationMs) || 0);
      const growthLevel = stageCount * 2 + Math.min(10, Math.floor(days / 2) + 1);
      return { active: true, uninstalled: false, uninstalledAt: null, days, hours, minutes, elapsedMs, bestDays: Math.floor(bestMs / 86400000), stages, stageCount, growthLevel };
    }

    function formatDetoxShort(endurance) {
      const s = computeDetoxStats(endurance);
      if (s.uninstalled) return '⚠️ Detox 삭제됨 (Uninstall)';
      if (!s.active && s.stageCount === 0) return '🛡️ Detox 미시작';
      if (!s.active) return `🌱 차단 ${s.stageCount}단계`;
      return `🛡️ ${s.days}일 · 🌱 ${s.stageCount}단계`;
    }

    const avatarImageCache = new Map();
    function getAvatarImage(src) {
      if (!src) return null;
      let entry = avatarImageCache.get(src);
      if (!entry) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        entry = { img, ready: false };
        img.onload = () => { entry.ready = true; };
        img.src = src;
        avatarImageCache.set(src, entry);
      }
      return entry.ready ? entry.img : null;
    }

    function displayNameFor(username, fallbackNickname = '') {
      if (fallbackNickname) return fallbackNickname;
      if (username === state.username && state.nickname) return state.nickname;
      const memberMeta = state.memberEnduranceMap?.[username];
      if (memberMeta?.nickname) return memberMeta.nickname;
      return username ? `@${username}` : '나 (Guest)';
    }

    function refreshHUD() {
      const community = currentCommunity();
      const selfLabel = state.nickname || (state.username ? `@${state.username}` : '');
      if (mode === 'my-space') {
        spaceBadge.textContent = `🌿 ${selfLabel ? `${selfLabel}의 셀라 정원` : '내 공간 · 셀라 정원'}`;
        onlineBadge.textContent = `🔥 ${state.attendanceCount || 0}일 출석 · ✍️ ${state.reflectionCount || 0}편`;
      } else {
        const count = community ? community.members.length : actors.length + 1;
        spaceBadge.textContent = community ? `🏕️ ${community.name}` : '🏕️ 셀라 3D 광장 (미리보기)';
        onlineBadge.textContent = `👥 ${count}명`;
      }
      if (detoxBadge) detoxBadge.textContent = formatDetoxShort(state.detoxEndurance);
      authChip.textContent = state.token && state.username ? (state.nickname || `@${state.username}`) : 'BlueCloud / GitHub 로그인';
    }

    function renderPopovers() {
      avatarPopover.hidden = activePopover !== 'avatar';
      invitePopover.hidden = activePopover !== 'invite';
      boardPopover.hidden = activePopover !== 'board';
      chatPopover.hidden = activePopover !== 'chat';

      if (activePopover === 'chat') {
        const msgs = Array.isArray(state.chatMessages) ? state.chatMessages : [];
        const onlineCount = (state.onlineMembers || []).length;
        chatPopover.innerHTML = `
          <div class="selah-popover-head">
            <strong>💬 광장 모임 대화 (${onlineCount || 1}명)</strong>
            <button type="button" class="btn ghost" data-3d-action="close-popover">닫기</button>
          </div>
          <div class="selah-sticky-grid" style="max-height:220px;overflow-y:auto;margin-top:0;margin-bottom:10px">
            ${msgs.map((m) => `
              <div style="padding:8px 10px;border-radius:10px;border:1px solid var(--line,#e4dfd2);background:var(--paper,#f5f2eb)">
                <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--muted,#6a6d65)">
                  <strong>${esc(m.nickname || (m.username ? `@${m.username}` : '나'))}</strong>
                  <span>${m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
                </div>
                <div style="font-size:13px;margin-top:3px;word-break:break-word">${esc(m.text)}</div>
              </div>
            `).join('') || '<p class="selah-space-muted">아직 대화가 없어요. 모여서 인사를 나눠보세요!</p>'}
          </div>
          <form data-3d-plaza-chat-form style="display:flex;gap:6px">
            <input data-3d-plaza-chat-input type="text" maxlength="300" required placeholder="함께 나눌 이야기를 적어보세요…" style="flex:1;min-width:0;padding:8px 10px;border:1px solid var(--line,#e4dfd2);border-radius:10px;background:var(--paper,#f5f2eb);color:var(--ink,#20251f)">
            <button type="submit" class="btn">전송</button>
          </form>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px">
            <button type="button" class="btn ghost" style="padding:3px 8px;font-size:11.5px" data-3d-quick-chat="🌿 오늘 감사한 일 나누어요: ">🌿 감사 나눔</button>
            <button type="button" class="btn ghost" style="padding:3px 8px;font-size:11.5px" data-3d-quick-chat="🙏 기도 부탁해요: ">🙏 기도 요청</button>
            <button type="button" class="btn ghost" style="padding:3px 8px;font-size:11.5px" data-3d-quick-chat="💪 오늘도 절제하며 잘 버티고 있어요!">💪 응원 인사</button>
          </div>
        `;
      }

      if (activePopover === 'board') {
        const notes = Array.isArray(state.wallNotes) ? state.wallNotes : [];
        const noteColors = [
          { hex: '#fff3b0', label: '노랑' },
          { hex: '#d8f3dc', label: '민트' },
          { hex: '#e0f2fe', label: '하늘' },
          { hex: '#fce7f3', label: '분홍' }
        ];
        boardPopover.innerHTML = `
          <div class="selah-popover-head">
            <strong>📌 3D 삶 나눔 · 기도 게시판 (${notes.length})</strong>
            <button type="button" class="btn ghost" data-3d-action="close-popover">닫기</button>
          </div>
          <form data-3d-wall-form style="display:grid;gap:8px">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <select data-3d-wall-category style="padding:6px 8px;border:1px solid var(--line,#e4dfd2);border-radius:8px;background:var(--paper,#f5f2eb);color:var(--ink,#20251f)">
                <option value="삶나눔">🌿 삶 나눔</option>
                <option value="기도제목">🙏 기도제목</option>
                <option value="묵상메모">📝 묵상메모</option>
                <option value="감사">💛 감사</option>
              </select>
              <select data-3d-wall-color style="padding:6px 8px;border:1px solid var(--line,#e4dfd2);border-radius:8px;background:var(--paper,#f5f2eb);color:var(--ink,#20251f)">
                ${noteColors.map((c) => `<option value="${c.hex}">${c.label} 메모지</option>`).join('')}
              </select>
            </div>
            <textarea data-3d-wall-text maxlength="300" rows="2" required placeholder="오늘의 삶 나눔이나 기도제목을 벽에 붙여보세요…" style="width:100%;padding:8px 10px;border:1px solid var(--line,#e4dfd2);border-radius:10px;background:var(--paper,#f5f2eb);color:var(--ink,#20251f);font:inherit;font-size:13px"></textarea>
            <button type="submit" class="btn">📌 게시판에 붙이기</button>
          </form>
          <div class="selah-sticky-grid">
            ${notes.map((n) => `
              <article class="selah-sticky-note" style="background:${esc(n.color || '#fff3b0')}">
                <div class="selah-sticky-head">
                  <span class="selah-sticky-author">
                    ${n.avatar ? `<img src="${esc(n.avatar)}" alt="">` : '<span>📌</span>'}
                    <span>${esc(n.nickname || (n.username ? `@${n.username}` : '나'))}</span>
                  </span>
                  <span>${esc(n.category || '기도제목')}</span>
                </div>
                <p class="selah-sticky-text">${esc(n.text)}</p>
                <div class="selah-sticky-foot">
                  <button type="button" class="btn ghost" style="padding:3px 8px;font-size:12px" data-3d-amen-note="${esc(n.id)}">
                    🙏 아멘 ${n.amenCount || 0}
                  </button>
                  ${n.isMine ? `<button type="button" class="btn ghost" style="padding:3px 8px;font-size:12px" data-3d-delete-note="${esc(n.id)}">떼기</button>` : ''}
                </div>
                ${(Array.isArray(n.replies) && n.replies.length) ? `
                  <div style="margin-top:6px;padding-top:6px;border-top:1px dashed rgba(32,37,31,.15);display:grid;gap:3px;font-size:11.5px">
                    ${n.replies.slice(-4).map((r) => `<div><strong>${esc(r.nickname || (r.username ? `@${r.username}` : '이웃'))}</strong>: ${esc(r.text)}</div>`).join('')}
                  </div>
                ` : ''}
                <form data-3d-wall-reply-form data-3d-note-id="${esc(n.id)}" style="display:flex;gap:4px;margin-top:6px">
                  <input data-3d-wall-reply-input type="text" maxlength="200" required placeholder="응원·기도 답글…" style="flex:1;min-width:0;padding:4px 7px;border:1px solid rgba(32,37,31,.18);border-radius:7px;background:rgba(255,255,255,.72);color:#20251f;font-size:11.5px">
                  <button type="submit" class="btn ghost" style="padding:3px 7px;font-size:11.5px">답글</button>
                </form>
              </article>
            `).join('') || '<p class="selah-space-muted">아직 붙은 메모가 없어요. 첫 삶 나눔·기도제목을 붙여보세요!</p>'}
          </div>
        `;
      }

      if (activePopover === 'avatar') {
        const curNick = state.nickname || '';
        avatarPopover.innerHTML = `
          <div class="selah-popover-head">
            <strong>🎨 내 3D 아바타 &amp; 프로필</strong>
            <button type="button" class="btn ghost" data-3d-action="close-popover">닫기</button>
          </div>
          <form data-3d-profile-form style="display:grid;gap:8px;margin-bottom:12px">
            <label class="selah-space-muted" for="selah3dNickname">내 닉네임</label>
            <div style="display:flex;gap:6px">
              <input id="selah3dNickname" type="text" maxlength="32" value="${esc(curNick)}" placeholder="예: 은혜나무" style="flex:1;min-width:0;padding:7px 10px;border:1px solid var(--line,#e4dfd2);border-radius:8px;background:var(--paper,#f5f2eb);color:var(--ink,#20251f)">
              <button type="submit" class="btn secondary">저장</button>
            </div>
            <label class="selah-space-muted" for="selah3dAvatarFile">프로필 사진(프사)</label>
            <div style="display:flex;align-items:center;gap:10px">
              ${state.avatar
                ? `<img src="${esc(state.avatar)}" alt="" style="width:38px;height:38px;border-radius:50%;object-fit:cover;border:1px solid var(--line,#e4dfd2)">`
                : `<span style="width:38px;height:38px;border-radius:50%;display:grid;place-items:center;background:var(--paper,#f5f2eb);border:1px solid var(--line,#e4dfd2)">🙂</span>`}
              <input id="selah3dAvatarFile" type="file" accept="image/*" data-3d-avatar-file style="font-size:12px;min-width:0;flex:1">
            </div>
          </form>
          <div class="selah-space-muted">옷 색상</div>
          <div class="selah-swatch-row">
            ${OUTFIT_COLORS.map((c) => `
              <button type="button" class="selah-swatch" style="background:${c.hex}" title="${c.label}"
                aria-pressed="${avatarPrefs.color === c.hex}" data-3d-color="${c.hex}"></button>
            `).join('')}
          </div>
          <div class="selah-space-muted">머리 장식</div>
          <div class="selah-acc-row">
            ${ACCESSORIES.map((a) => `
              <button type="button" class="selah-acc-btn" aria-pressed="${avatarPrefs.accessory === a.id}"
                data-3d-acc="${a.id}">${a.label}</button>
            `).join('')}
          </div>
        `;
      }

      if (activePopover === 'invite') {
        const community = currentCommunity();
        const friendUrl = state.username
          ? `https://delight0517.github.io/selah-bible-meditation/community.html?selahAddFriend=${encodeURIComponent(state.username)}`
          : '';
        invitePopover.innerHTML = `
          <div class="selah-popover-head">
            <strong>✉️ 커뮤니티 & 친구 초대</strong>
            <button type="button" class="btn ghost" data-3d-action="close-popover">닫기</button>
          </div>
          ${!state.token ? `
            <p class="selah-space-muted">BlueCloud(GitHub 포함)로 로그인하면 초대 링크를 만들고 친구를 초대할 수 있어요.</p>
            <button type="button" class="btn" style="width:100%" data-3d-action="open-auth">로그인하기</button>
          ` : `
            ${community ? `
              <p class="selah-space-muted"><strong>${esc(community.name)}</strong>에 친구를 초대하세요.</p>
              ${community.myRole === 'owner' ? `
                <button type="button" class="btn secondary" style="width:100%" data-3d-action="create-invite" data-code="${esc(community.code)}">새 초대 링크 만들기</button>
              ` : `<p class="selah-space-muted">방장이 만든 초대 링크로 참여할 수 있어요.</p>`}
              ${state.latestInviteUrl ? `
                <div class="selah-invite-box">
                  <input type="url" readonly value="${esc(state.latestInviteUrl)}" data-3d-invite-input>
                  <div class="selah-invite-actions">
                    <button type="button" class="btn" data-3d-action="share-invite">공유 / 복사</button>
                  </div>
                </div>
              ` : ''}
            ` : `<p class="selah-space-muted">먼저 아래에서 커뮤니티를 만들거나 참여하면 초대 링크가 생성됩니다.</p>`}
            ${friendUrl ? `
              <hr style="border:0;border-top:1px solid var(--line,#e4dfd2);margin:12px 0">
              <p class="selah-space-muted">내 친구 초대 링크 (@${esc(state.username)})</p>
              <div class="selah-invite-actions">
                <button type="button" class="btn secondary" style="width:100%" data-3d-action="copy-friend-url" data-url="${esc(friendUrl)}">내 친구 링크 복사</button>
              </div>
            ` : ''}
          `}
        `;
      }
    }

    function renderPanels() {
      const communities = state.communities || [];
      const community = currentCommunity();
      const friends = state.friends || [];

      if (mode === 'my-space') {
        const dStats = computeDetoxStats(state.detoxEndurance);
        const detoxSourceLabel = state.detoxEndurance?.source?.startsWith('sync:')
          ? 'Focus Fence / Detox 클라우드 자동 연동'
          : state.detoxEndurance?.source === 'detox_app'
            ? 'Detox 앱 직접 연동'
            : dStats.active ? '직접 시작됨' : '아직 시작 전';
        panelsEl.innerHTML = `
          <section class="selah-space-card">
            <h3>🌿 내 셀라 공간</h3>
            <p class="small">
              ${state.token && state.username
                ? `@${esc(state.username)}님의 개인 묵상 정원이에요. 출석할수록 중앙의 나무가 자라고, 3D 문(아치)을 클릭하면 커뮤니티 광장으로 바로 이동합니다.`
                : '지금은 게스트 정원이에요. GitHub 또는 BlueCloud로 로그인하면 내 나무, 묵상 기록, 친구와 커뮤니티가 동기화됩니다.'}
            </p>
            <div class="selah-space-chips">
              <span class="selah-space-chip">🔥 연속/출석 ${state.attendanceCount || 0}일</span>
              <span class="selah-space-chip">✍️ 저장된 묵상 ${state.reflectionCount || 0}편</span>
              <span class="selah-space-chip">📖 ${esc(state.currentPassageRef || '마태복음 1장')}</span>
            </div>
            <div class="selah-invite-box" style="margin-top:12px">
              <strong>🛡️ Detox 앱 미삭제 버티기 &amp; 🌱 내 3D 밭·나무 성장 (${dStats.stageCount}/${BLOCK_STAGES.length}단계)</strong>
              <span class="small">
                ${dStats.uninstalled
                  ? `⚠️ <strong>Detox 앱이 삭제(Uninstall)되었습니다.</strong> 차단 및 버티기 기록이 중단되었어요. (최고 ${dStats.bestDays}일 · 다시 설치 후 로그인하면 복구됩니다)`
                  : dStats.active
                    ? `삭제하지 않고 버틴 기간: <strong>${dStats.days}일 ${dStats.hours}시간 ${dStats.minutes}분</strong> (최고 ${dStats.bestDays}일 · ${esc(detoxSourceLabel)})`
                    : 'Detox 앱을 삭제(uninstall)하지 않고 버틴 기간이 기록됩니다.'}
              </span>
              <div class="selah-member-pill-list" style="margin:4px 0">
                ${BLOCK_STAGES.map((st) => {
                  const on = Boolean(dStats.stages[st.id]);
                  return `<button type="button" class="selah-member-pill ${on ? 'active' : ''}" data-3d-block-stage="${st.id}" aria-pressed="${on}">${on ? '✓ ' : ''}${st.label}</button>`;
                }).join('')}
              </div>
              <span class="small">차단 단계를 설정하고 버틸수록 3D 공간의 밭 작물과 나무들이 풍성하게 자라납니다.</span>
              <div class="selah-invite-actions">
                <button type="button" class="btn secondary" data-3d-action="start-detox">${dStats.active ? '🛡️ 상태 동기화' : '🛡️ 버티기 시작'}</button>
                ${dStats.active ? `<button type="button" class="btn ghost" data-3d-action="reset-detox">재설치·초기화 기록</button>` : ''}
                ${dStats.active ? `<button type="button" class="btn ghost" data-3d-action="uninstall-detox">⚠️ 삭제(Uninstall)됨 기록</button>` : ''}
              </div>
            </div>
            <div class="selah-invite-actions" style="margin-top:12px">
              <button type="button" class="btn" data-3d-action="go-community">🏕️ 3D 커뮤니티 광장 가기</button>
              <button type="button" class="btn secondary" data-3d-action="go-reading">📖 말씀 묵상하기</button>
              ${!state.token ? `<button type="button" class="btn secondary" data-3d-action="open-github">GitHub로 BlueCloud 로그인</button>` : ''}
            </div>
          </section>
          <section class="selah-space-card">
            <h3>🤝 내 커뮤니티 (${communities.length}) & 친구 (${friends.length})</h3>
            ${communities.length ? `
              <div class="selah-space-chips">
                ${communities.map((g) => `
                  <button type="button" class="selah-space-chip ${community?.code === g.code ? 'active' : ''}"
                    data-3d-select-community="${esc(g.code)}">🏕️ ${esc(g.name)} (${g.members.length})</button>
                `).join('')}
              </div>
            ` : `<p class="small">아직 참여한 커뮤니티가 없어요. 광장에서 새 커뮤니티를 만들거나 초대를 받아 참여해 보세요.</p>`}
            ${friends.length ? `
              <p class="small" style="margin-top:10px"><strong>내 친구</strong> — 클릭해서 커뮤니티 초대 링크 보내기</p>
              <div class="selah-member-pill-list">
                ${friends.map((f) => `
                  <button type="button" class="selah-member-pill" data-3d-invite-friend="${esc(f.username)}">
                    @${esc(f.username)} · 초대 ↗
                  </button>
                `).join('')}
              </div>
            ` : `<p class="small">${state.token ? '친구 목록이 비어 있어요. 초대하기로 친구를 추가해 보세요.' : ''}</p>`}
          </section>
        `;
        return;
      }

      // Community mode panels
      const memberListHtml = community ? `
        <div class="selah-member-pill-list">
          ${community.members.map((m) => {
            const mDetox = m.username === state.username ? state.detoxEndurance : state.memberEnduranceMap?.[m.username];
            const mBadge = mDetox?.active ? ` · 🛡️${mDetox.days}일` : '';
            return `
            <button type="button" class="selah-member-pill ${selectedMemberName === m.username ? 'active' : ''}"
              data-3d-focus-member="${esc(m.username)}">
              @${esc(m.username)}${m.role === 'owner' ? ' 👑' : ''}${mBadge}
            </button>
          `;
          }).join('')}
        </div>
      ` : '';

      const selectedActor = actors.find((a) => a.username === selectedMemberName);
      const selectedSession = community?.sessions?.find((s) => s.id === state.activeSessionId) || community?.sessions?.[0] || null;
      if (selectedSession) state.activeSessionId = selectedSession.id;

      panelsEl.innerHTML = `
        <section class="selah-space-card">
          <h3>🏕️ 커뮤니티 선택 · 만들기 · 참여</h3>
          ${!state.token ? `
            <p class="small">누구나 GitHub 또는 BlueCloud 계정으로 로그인해 나만의 3D 커뮤니티를 만들고 친구를 초대할 수 있어요.</p>
            <div class="selah-invite-actions">
              <button type="button" class="btn" data-3d-action="open-github">GitHub로 BlueCloud 로그인</button>
              <button type="button" class="btn secondary" data-3d-action="open-auth">아이디 / Google 로그인</button>
            </div>
          ` : `
            <div class="selah-space-chips">
              ${communities.map((g) => `
                <button type="button" class="selah-space-chip ${community?.code === g.code ? 'active' : ''}"
                  data-3d-select-community="${esc(g.code)}">${esc(g.name)} (${g.members.length})</button>
              `).join('')}
              <button type="button" class="selah-space-chip" data-3d-action="refresh">↻ 새로고침</button>
            </div>
            <form class="selah-space-form" data-3d-create-form>
              <input type="text" maxlength="80" required placeholder="새 커뮤니티 이름 (예: 청년부 마태복음)" data-3d-create-name>
              <button type="submit" class="btn secondary">만들기</button>
            </form>
            <form class="selah-space-form" data-3d-join-form>
              <input type="text" maxlength="1000" required placeholder="초대 링크 또는 코드 붙여넣기" data-3d-join-input>
              <button type="submit" class="btn secondary">참여</button>
            </form>
          `}
        </section>

        <section class="selah-space-card">
          ${community ? `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <h3 style="margin:0">${esc(community.name)}</h3>
              ${community.myRole === 'owner'
                ? `<button type="button" class="btn secondary" data-3d-action="create-invite" data-code="${esc(community.code)}">초대 링크 만들기</button>`
                : ''}
            </div>
            ${memberListHtml}
            ${selectedActor ? `
              <div class="selah-invite-box" style="margin-bottom:10px">
                <strong>@${esc(selectedActor.username)}</strong>
                <span class="small">읽기 완료 ${selectedActor.readCount}장 · ${state.memberEnduranceMap?.[selectedActor.username]?.active ? `🛡️ Detox ${state.memberEnduranceMap[selectedActor.username].days}일 ${state.memberEnduranceMap[selectedActor.username].hours}시간 버티는 중` : 'Detox 미연동'}</span>
                <span class="small">${selectedActor.sharedReflection ? esc(selectedActor.sharedReflection) : '아직 공유한 묵상이 없어요.'}</span>
              </div>
            ` : ''}
            ${state.latestInviteUrl ? `
              <div class="selah-invite-box">
                <input type="url" readonly value="${esc(state.latestInviteUrl)}" data-3d-invite-input>
                <div class="selah-invite-actions">
                  <button type="button" class="btn" data-3d-action="share-invite">초대 링크 복사 / 공유</button>
                </div>
              </div>
            ` : ''}
            ${friends.length ? `
              <p class="small" style="margin-top:10px">내 친구 바로 초대</p>
              <div class="selah-member-pill-list">
                ${friends.map((f) => `
                  <button type="button" class="selah-member-pill" data-3d-invite-friend="${esc(f.username)}">+ @${esc(f.username)} 초대</button>
                `).join('')}
              </div>
            ` : ''}
            ${!community.plan ? `
              <div class="selah-invite-box" style="margin-top:12px">
                <strong>함께 읽을 말씀 플랜 시작하기</strong>
                <p class="small">마태복음 1~28장 읽기 일정을 만들고 3D 광장에서 같이 묵상을 나눠보세요.</p>
                <button type="button" class="btn" data-3d-action="create-default-plan" data-code="${esc(community.code)}">내일부터 마태복음 플랜 시작</button>
              </div>
            ` : `
              <div style="margin-top:12px">
                <label class="small" for="selah3dSessionSelect"><strong>${esc(community.plan.title)}</strong></label>
                <select id="selah3dSessionSelect" data-3d-session-select style="margin-top:6px">
                  ${community.sessions.map((s) => `
                    <option value="${esc(s.id)}" ${s.id === selectedSession?.id ? 'selected' : ''}>
                      ${esc(s.date)} · ${esc(s.ref)} (${s.myStatus === 'read' ? '읽음 ✓' : '읽기 전'})
                    </option>
                  `).join('')}
                </select>
                ${selectedSession ? `
                  <div class="selah-invite-actions" style="margin-top:8px">
                    <button type="button" class="btn secondary" data-3d-action="open-passage" data-session="${esc(selectedSession.id)}">📖 본문 펼치기</button>
                    <button type="button" class="btn ${selectedSession.myStatus === 'read' ? 'ghost' : ''}" data-3d-action="toggle-progress"
                      data-code="${esc(community.code)}" data-session="${esc(selectedSession.id)}"
                      data-status="${selectedSession.myStatus === 'read' ? 'unread' : 'read'}">
                      ${selectedSession.myStatus === 'read' ? '읽음 취소' : '✓ 읽음 표시'}
                    </button>
                  </div>
                  <form data-3d-reflection-form style="margin-top:10px;display:grid;gap:8px">
                    <textarea maxlength="1200" rows="3" required placeholder="이 말씀에서 받은 은혜를 광장에 나눠보세요…"
                      data-3d-reflection-text>${esc(selectedSession.myReflection || '')}</textarea>
                    <div class="selah-invite-actions">
                      <button type="submit" class="btn">묵상 나누기</button>
                      ${selectedSession.myReflection ? `<button type="button" class="btn ghost" data-3d-action="unshare-reflection" data-code="${esc(community.code)}" data-session="${esc(selectedSession.id)}">나눔 내리기</button>` : ''}
                    </div>
                  </form>
                  <div style="margin-top:12px;display:grid;gap:8px">
                    ${(selectedSession.reflections || []).map((r) => `
                      <div style="padding:10px;border:1px solid var(--line,#e4dfd2);border-radius:10px">
                        <strong>@${esc(r.username)}</strong>
                        <p style="margin:4px 0 0;font-size:13px;line-height:1.45">${esc(r.text).replace(/\n/g, '<br>')}</p>
                      </div>
                    `).join('') || '<p class="small">아직 나눈 묵상이 없어요. 첫 묵상을 남겨보세요.</p>'}
                  </div>
                ` : ''}
              </div>
            `}
          ` : `
            <h3>🌿 함께 머무는 말씀 공동체</h3>
            <p class="small">3D 광장은 WePlay처럼 가볍게 아바타로 걸어다니며 멤버들의 묵상과 출석을 한눈에 볼 수 있는 공간이에요. 왼쪽에서 커뮤니티를 만들거나 초대 링크로 들어가 보세요.</p>
            <button type="button" class="btn secondary" data-3d-action="go-my-space">🌿 내 셀라 공간 보기</button>
          `}
        </section>
      `;
    }

    // 3D Projection helpers
    function project(wx, wy, wz, w, h) {
      const cy = Math.cos(camera.yaw);
      const sy = Math.sin(camera.yaw);
      const cp = Math.cos(camera.pitch);
      const sp = Math.sin(camera.pitch);

      const dx = wx - camera.targetX;
      const dz = wz - camera.targetZ;
      const rx = dx * cy - dz * sy;
      const rz = dx * sy + dz * cy;
      const ry = wy * cp - rz * sp;
      const depth = wy * sp + rz * cp + 15.5;
      if (depth <= 0.8) return null;
      const fov = Math.min(w, h) * 0.98 * camera.zoom;
      const scale = fov / depth;
      return {
        sx: w * 0.5 + rx * scale,
        sy: h * 0.56 - ry * scale,
        scale,
        depth
      };
    }

    function screenToGround(sx, sy, w, h) {
      // Iterative ray-plane intersection on y = 0 (fast and exact with current yaw/pitch)
      let gx = camera.targetX;
      let gz = camera.targetZ;
      for (let i = 0; i < 6; i++) {
        const p = project(gx, 0, gz, w, h);
        if (!p) break;
        const errX = (sx - p.sx) / Math.max(10, p.scale);
        const errScreenY = (sy - p.sy) / Math.max(10, p.scale);
        const errZ = errScreenY / Math.max(0.25, Math.sin(camera.pitch));
        const cy = Math.cos(camera.yaw);
        const syYaw = Math.sin(camera.yaw);
        gx += errX * cy + errZ * syYaw;
        gz += -errX * syYaw + errZ * cy;
      }
      return {
        x: Math.max(-5.2, Math.min(5.2, gx)),
        z: Math.max(-5.2, Math.min(5.2, gz))
      };
    }

    function drawPoly(pts, fill, stroke = null) {
      if (pts.some((p) => !p)) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].sx, pts[0].sy);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function collectBoxFaces(drawList, cx, cy, cz, sx, sy, sz, baseColor) {
      const hx = sx * 0.5;
      const hy = sy * 0.5;
      const hz = sz * 0.5;
      const corners = [
        [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
        [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]
      ].map(([x, y, z]) => ({ x: cx + x, y: cy + y, z: cz + z }));

      const faces = [
        { idx: [3, 2, 6, 7], shade: 1.08, nx: 0, nz: 0, ny: 1 }, // top
        { idx: [4, 5, 6, 7], shade: 0.94, nx: 0, nz: 1, ny: 0 }, // front
        { idx: [1, 0, 3, 2], shade: 0.84, nx: 0, nz: -1, ny: 0 }, // back
        { idx: [5, 1, 2, 6], shade: 0.89, nx: 1, nz: 0, ny: 0 }, // right
        { idx: [0, 4, 7, 3], shade: 0.78, nx: -1, nz: 0, ny: 0 } // left
      ];

      const camDirX = -Math.sin(camera.yaw);
      const camDirZ = -Math.cos(camera.yaw);

      for (const face of faces) {
        if (face.ny === 0 && face.nx * camDirX + face.nz * camDirZ < -0.15) continue;
        const pts = face.idx.map((i) => corners[i]);
        const avgDepth = pts.reduce((sum, pt) => sum + ((pt.x - camera.targetX) * Math.sin(camera.yaw) + (pt.z - camera.targetZ) * Math.cos(camera.yaw)) * Math.cos(camera.pitch) + pt.y * Math.sin(camera.pitch), 0) / pts.length;
        drawList.push({
          depth: avgDepth,
          render(w, h) {
            const proj = pts.map((pt) => project(pt.x, pt.y, pt.z, w, h));
            drawPoly(proj, shadeColor(baseColor, face.shade), 'rgba(20,25,20,0.08)');
          }
        });
      }
    }

    function addSphereItem(drawList, wx, wy, wz, radius, color, highlight = true) {
      const centerDepth = ((wx - camera.targetX) * Math.sin(camera.yaw) + (wz - camera.targetZ) * Math.cos(camera.yaw)) * Math.cos(camera.pitch) + wy * Math.sin(camera.pitch);
      drawList.push({
        depth: centerDepth,
        render(w, h) {
          const p = project(wx, wy, wz, w, h);
          if (!p) return;
          const r = radius * p.scale;
          const grad = ctx.createRadialGradient(p.sx - r * 0.28, p.sy - r * 0.3, r * 0.1, p.sx, p.sy, r);
          grad.addColorStop(0, highlight ? shadeColor(color, 1.24) : color);
          grad.addColorStop(0.7, color);
          grad.addColorStop(1, shadeColor(color, 0.72));
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
        }
      });
    }

    function addTree(drawList, wx, wz, scale = 1, blossom = false) {
      collectBoxFaces(drawList, wx, 0.45 * scale, wz, 0.34 * scale, 0.9 * scale, 0.34 * scale, '#7c583c');
      addSphereItem(drawList, wx, 1.15 * scale, wz, 0.72 * scale, '#4f8259');
      addSphereItem(drawList, wx - 0.28 * scale, 1.45 * scale, wz + 0.16 * scale, 0.54 * scale, '#619668');
      addSphereItem(drawList, wx + 0.28 * scale, 1.38 * scale, wz - 0.14 * scale, 0.5 * scale, '#477851');
      if (blossom) {
        addSphereItem(drawList, wx + 0.22 * scale, 1.62 * scale, wz + 0.24 * scale, 0.14 * scale, '#f4b6c2');
        addSphereItem(drawList, wx - 0.32 * scale, 1.32 * scale, wz - 0.22 * scale, 0.12 * scale, '#f8d29d');
      }
    }

    function addAvatar(drawList, actor, isSelf, now) {
      const bob = Math.abs(Math.sin(actor.walkPhase)) * 0.08;
      const swing = Math.sin(actor.walkPhase) * 0.14;
      const depth = ((actor.x - camera.targetX) * Math.sin(camera.yaw) + (actor.z - camera.targetZ) * Math.cos(camera.yaw)) * Math.cos(camera.pitch) + (0.6 + bob) * Math.sin(camera.pitch);
      const color = isSelf ? avatarPrefs.color : actor.color;
      const accessory = isSelf ? avatarPrefs.accessory : actor.accessory;
      const baseName = isSelf ? displayNameFor(state.username, state.nickname) : displayNameFor(actor.username);
      const actorEndurance = isSelf ? computeDetoxStats(state.detoxEndurance) : state.memberEnduranceMap?.[actor.username];
      const name = actorEndurance?.active ? `${baseName} · 🛡️${actorEndurance.days}일` : baseName;
      const avatarSrc = isSelf ? state.avatar : state.memberEnduranceMap?.[actor.username]?.avatar;
      const avatarImg = getAvatarImage(avatarSrc);

      drawList.push({
        depth,
        render(w, h) {
          const base = project(actor.x, 0.02, actor.z, w, h);
          const body = project(actor.x, 0.52 + bob, actor.z, w, h);
          const head = project(actor.x, 1.04 + bob, actor.z, w, h);
          if (!base || !body || !head) return;

          // Ground shadow
          ctx.beginPath();
          ctx.ellipse(base.sx, base.sy, 0.34 * base.scale, 0.18 * base.scale, 0, 0, Math.PI * 2);
          ctx.fillStyle = isSelf ? 'rgba(52,76,58,0.28)' : 'rgba(20,25,20,0.22)';
          ctx.fill();

          if (isSelf) {
            ctx.beginPath();
            ctx.ellipse(base.sx, base.sy, 0.46 * base.scale, 0.24 * base.scale, 0, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.65)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // Legs
          const legR = 0.09 * body.scale;
          ctx.fillStyle = '#333a35';
          ctx.beginPath();
          ctx.ellipse(base.sx - 0.11 * base.scale, base.sy - 0.12 * base.scale - swing * 12, legR, legR * 1.4, 0, 0, Math.PI * 2);
          ctx.ellipse(base.sx + 0.11 * base.scale, base.sy - 0.12 * base.scale + swing * 12, legR, legR * 1.4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Torso (pill / rounded WePlay body)
          const torsoW = 0.28 * body.scale;
          const torsoH = 0.33 * body.scale;
          const torsoGrad = ctx.createLinearGradient(body.sx - torsoW, body.sy - torsoH, body.sx + torsoW, body.sy + torsoH);
          torsoGrad.addColorStop(0, shadeColor(color, 1.18));
          torsoGrad.addColorStop(1, shadeColor(color, 0.78));
          ctx.beginPath();
          ctx.ellipse(body.sx, body.sy, torsoW, torsoH, 0, 0, Math.PI * 2);
          ctx.fillStyle = torsoGrad;
          ctx.fill();

          // Arms
          ctx.fillStyle = shadeColor(color, 0.92);
          ctx.beginPath();
          ctx.ellipse(body.sx - torsoW * 1.05, body.sy + swing * 14, 0.085 * body.scale, 0.16 * body.scale, 0.2, 0, Math.PI * 2);
          ctx.ellipse(body.sx + torsoW * 1.05, body.sy - swing * 14, 0.085 * body.scale, 0.16 * body.scale, -0.2, 0, Math.PI * 2);
          ctx.fill();

          // Head (uses uploaded profile picture inside circular clip when available)
          const hr = 0.29 * head.scale;
          if (avatarImg) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(head.sx, head.sy, hr, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(avatarImg, head.sx - hr, head.sy - hr, hr * 2, hr * 2);
            ctx.restore();
            ctx.beginPath();
            ctx.arc(head.sx, head.sy, hr, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.85)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          } else {
            const headGrad = ctx.createRadialGradient(head.sx - hr * 0.25, head.sy - hr * 0.3, hr * 0.1, head.sx, head.sy, hr);
            headGrad.addColorStop(0, '#fff4e6');
            headGrad.addColorStop(1, '#f3d6b8');
            ctx.beginPath();
            ctx.arc(head.sx, head.sy, hr, 0, Math.PI * 2);
            ctx.fillStyle = headGrad;
            ctx.fill();

            // Eyes & cheeks
            const blink = Math.sin(now * 0.002 + actor.homeX || 0) > 0.985;
            ctx.fillStyle = '#252924';
            if (blink) {
              ctx.fillRect(head.sx - hr * 0.36, head.sy - hr * 0.04, hr * 0.18, 2);
              ctx.fillRect(head.sx + hr * 0.18, head.sy - hr * 0.04, hr * 0.18, 2);
            } else {
              ctx.beginPath();
              ctx.arc(head.sx - hr * 0.28, head.sy - hr * 0.03, Math.max(1.5, hr * 0.11), 0, Math.PI * 2);
              ctx.arc(head.sx + hr * 0.28, head.sy - hr * 0.03, Math.max(1.5, hr * 0.11), 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.fillStyle = 'rgba(235,130,120,0.42)';
            ctx.beginPath();
            ctx.arc(head.sx - hr * 0.45, head.sy + hr * 0.18, hr * 0.14, 0, Math.PI * 2);
            ctx.arc(head.sx + hr * 0.45, head.sy + hr * 0.18, hr * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }

          // Accessory
          if (accessory === 'sprout') {
            ctx.strokeStyle = '#4f8259';
            ctx.lineWidth = Math.max(1.5, hr * 0.12);
            ctx.beginPath();
            ctx.moveTo(head.sx, head.sy - hr * 0.92);
            ctx.quadraticCurveTo(head.sx + hr * 0.12, head.sy - hr * 1.35, head.sx + hr * 0.32, head.sy - hr * 1.35);
            ctx.stroke();
            ctx.fillStyle = '#6db577';
            ctx.beginPath();
            ctx.ellipse(head.sx + hr * 0.3, head.sy - hr * 1.35, hr * 0.24, hr * 0.12, -0.35, 0, Math.PI * 2);
            ctx.fill();
          } else if (accessory === 'halo') {
            ctx.strokeStyle = '#f6c453';
            ctx.lineWidth = Math.max(2, hr * 0.12);
            ctx.beginPath();
            ctx.ellipse(head.sx, head.sy - hr * 1.24, hr * 0.55, hr * 0.18, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else if (accessory === 'cap') {
            ctx.fillStyle = shadeColor(color, 0.72);
            ctx.beginPath();
            ctx.arc(head.sx, head.sy - hr * 0.25, hr * 1.02, Math.PI, 0);
            ctx.fill();
            ctx.fillRect(head.sx - hr * 0.2, head.sy - hr * 0.36, hr * 1.25, hr * 0.18);
          } else if (accessory === 'ribbon') {
            ctx.fillStyle = '#e56b6f';
            ctx.beginPath();
            ctx.ellipse(head.sx - hr * 0.22, head.sy - hr * 0.96, hr * 0.22, hr * 0.13, -0.3, 0, Math.PI * 2);
            ctx.ellipse(head.sx + hr * 0.22, head.sy - hr * 0.96, hr * 0.22, hr * 0.13, 0.3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Hitbox registration for clicking other avatars
          if (!isSelf) {
            interactiveObjects.push({
              sx: head.sx,
              sy: body.sy,
              radius: hr * 2.2,
              onClick: () => {
                selectedMemberName = actor.username;
                player.tx = Math.max(-5, Math.min(5, actor.x + 0.7));
                player.tz = Math.max(-5, Math.min(5, actor.z + 0.7));
                renderPanels();
              }
            });
          }

          // Nameplate
          ctx.font = '600 12px system-ui, -apple-system, sans-serif';
          const textW = ctx.measureText(name).width + 14;
          const labelY = head.sy + hr + 16;
          ctx.fillStyle = isSelf ? 'rgba(52,76,58,0.88)' : 'rgba(255,254,250,0.88)';
          ctx.beginPath();
          ctx.roundRect(head.sx - textW * 0.5, labelY - 11, textW, 20, 10);
          ctx.fill();
          ctx.fillStyle = isSelf ? '#ffffff' : '#20251f';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, head.sx, labelY - 1);

          // Speech / Emote bubble
          if (actor.bubble && now < actor.bubbleUntil) {
            ctx.font = '600 12px system-ui, -apple-system, sans-serif';
            const bw = Math.min(200, ctx.measureText(actor.bubble).width + 18);
            const by = head.sy - hr * 1.65 - 16;
            ctx.fillStyle = 'rgba(255,255,255,0.96)';
            ctx.strokeStyle = 'rgba(32,37,31,0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(head.sx - bw * 0.5, by - 14, bw, 26, 12);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#20251f';
            ctx.fillText(actor.bubble, head.sx, by - 1, bw - 12);
          }
        }
      });
    }

    function updateActors(dt, now) {
      // Player keyboard movement
      let kx = 0;
      let kz = 0;
      if (keys.has('KeyW') || keys.has('ArrowUp')) kz -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) kz += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += 1;
      if (kx !== 0 || kz !== 0) {
        const cy = Math.cos(camera.yaw);
        const sy = Math.sin(camera.yaw);
        const wx = kx * cy + kz * sy;
        const wz = -kx * sy + kz * cy;
        const len = Math.hypot(wx, wz) || 1;
        player.tx = Math.max(-5.1, Math.min(5.1, player.x + (wx / len) * 2.4 * dt));
        player.tz = Math.max(-5.1, Math.min(5.1, player.z + (wz / len) * 2.4 * dt));
      }

      const pdx = player.tx - player.x;
      const pdz = player.tz - player.z;
      const pdist = Math.hypot(pdx, pdz);
      if (pdist > 0.05) {
        const step = Math.min(pdist, 3.3 * dt);
        player.x += (pdx / pdist) * step;
        player.z += (pdz / pdist) * step;
        player.walkPhase += dt * 11;
      } else {
        player.walkPhase = 0;
      }
      camera.targetX += (player.x * 0.35 - camera.targetX) * Math.min(1, dt * 4);
      camera.targetZ += (player.z * 0.35 - camera.targetZ) * Math.min(1, dt * 4);

      for (const actor of actors) {
        if (now > actor.nextMoveAt) {
          actor.nextMoveAt = now + 2600 + Math.random() * 3400;
          const angle = Math.random() * Math.PI * 2;
          const r = Math.random() * 1.25;
          actor.tx = Math.max(-4.8, Math.min(4.8, actor.homeX + Math.cos(angle) * r));
          actor.tz = Math.max(-4.8, Math.min(4.8, actor.homeZ + Math.sin(angle) * r));
        }
        const dx = actor.tx - actor.x;
        const dz = actor.tz - actor.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          const step = Math.min(d, 1.2 * dt);
          actor.x += (dx / d) * step;
          actor.z += (dz / d) * step;
          actor.walkPhase += dt * 7;
        } else {
          actor.walkPhase = 0;
        }
      }
    }

    function addBulletinBoard3D(drawList, wx, wz, w, h) {
      // Wooden posts & warm cork bulletin board with pinned colorful sticky notes
      collectBoxFaces(drawList, wx - 1.0, 0.8, wz, 0.16, 1.6, 0.16, '#6e4e35');
      collectBoxFaces(drawList, wx + 1.0, 0.8, wz, 0.16, 1.6, 0.16, '#6e4e35');
      collectBoxFaces(drawList, wx, 1.15, wz, 2.35, 1.25, 0.14, '#8c6239');
      collectBoxFaces(drawList, wx, 1.15, wz + 0.06, 2.1, 1.02, 0.06, '#d9be94');

      const notes = Array.isArray(state.wallNotes) ? state.wallNotes.slice(0, 6) : [];
      const fallbackColors = ['#fff3b0', '#d8f3dc', '#e0f2fe', '#fce7f3'];
      const noteCount = Math.max(2, notes.length);
      for (let i = 0; i < Math.min(6, noteCount); i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const nx = wx - 0.62 + col * 0.62;
        const ny = 1.36 - row * 0.44;
        const nColor = notes[i]?.color || fallbackColors[i % fallbackColors.length];
        collectBoxFaces(drawList, nx, ny, wz + 0.11, 0.42, 0.34, 0.04, nColor);
      }

      const boardProj = project(wx, 1.15, wz, w, h);
      if (boardProj) {
        interactiveObjects.push({
          sx: boardProj.sx,
          sy: boardProj.sy,
          radius: 1.05 * boardProj.scale,
          onClick: () => {
            activePopover = 'board';
            renderPopovers();
          }
        });
      }
    }

    function renderScene(now) {
      if (village3D) {
        const selfEndurance = computeDetoxStats(state.detoxEndurance);
        const selfBase = displayNameFor(state.username, state.nickname);
        const villageState = {
          ...state,
          now,
          selfLabel: selfEndurance.active ? `${selfBase} · 🛡️${selfEndurance.days}일` : selfBase,
          selfColor: avatarPrefs.color,
          selfAccessory: avatarPrefs.accessory,
          selfAvatar: state.avatar,
          selfBubble: player.bubble && now < player.bubbleUntil ? player.bubble : ''
        };
        const villageActors = actors.map((a) => {
          const ae = state.memberEnduranceMap?.[a.username];
          const base = displayNameFor(a.username);
          return {
            ...a,
            displayLabel: ae?.active ? `${base} · 🛡️${ae.days}일` : base,
            avatarSrc: ae?.avatar || null,
            liveBubble: a.bubble && now < a.bubbleUntil ? a.bubble : '',
            onClick: () => {
              selectedMemberName = a.username;
              showBubble(`@${a.username}님에게 인사했어요!`, 2400);
              renderPanels();
            }
          };
        });
        village3D.sync2DCharacters(player, villageActors, villageState, getAvatarImage);
        village3D.renderFrame(camera);
        return;
      }
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(300, Math.round(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      interactiveObjects = [];
      const drawList = [];

      // Floating island base & ground deck
      collectBoxFaces(drawList, 0, -0.35, 0, 11.4, 0.7, 11.4, mode === 'my-space' ? '#8ca886' : '#9ab293');
      collectBoxFaces(drawList, 0, -0.02, 0, 10.6, 0.12, 10.6, mode === 'my-space' ? '#cfe0c4' : '#e6dfd0');

      if (mode === 'my-space') {
        // Wooden meditation deck
        collectBoxFaces(drawList, 0, 0.08, 0.8, 3.6, 0.14, 2.8, '#b58d63');
        // Scripture stand
        collectBoxFaces(drawList, -0.9, 0.48, 0.4, 0.65, 0.72, 0.45, '#8c6239');
        collectBoxFaces(drawList, -0.9, 0.88, 0.4, 0.75, 0.12, 0.55, '#f7f3e8');
        // Detox Endurance 3D Shield Pillar & Growing Field/Trees (grows with blocking stages + days)
        const detoxStats = computeDetoxStats(state.detoxEndurance);
        const pillarH = Math.min(1.6, 0.45 + detoxStats.days * 0.05 + detoxStats.stageCount * 0.12);
        collectBoxFaces(drawList, -2.5, pillarH * 0.5, 0.8, 0.44, pillarH, 0.44, detoxStats.active ? '#3c6e71' : '#9aa39b');
        addSphereItem(drawList, -2.5, pillarH + 0.28 + Math.sin(now * 0.004) * 0.03, 0.8, 0.24, detoxStats.active ? '#5bc0be' : '#b7bfb8');

        // 3D Garden Field Plots (밭): 5 plots corresponding to blocking stages & endurance growth
        const plotCoords = [[-3.5, -0.8], [-2.3, -0.8], [-3.5, -1.9], [-2.3, -1.9], [-3.5, 2.2]];
        for (let i = 0; i < plotCoords.length; i++) {
          const [px, pz] = plotCoords[i];
          const unlocked = i < detoxStats.stageCount || (i === 0 && detoxStats.active);
          collectBoxFaces(drawList, px, 0.07, pz, 0.92, 0.1, 0.82, unlocked ? '#6d4c35' : '#9c8b7a');
          if (unlocked) {
            const lush = Math.min(1.3, 0.75 + detoxStats.growthLevel * 0.04);
            addSphereItem(drawList, px - 0.2, 0.22 * lush, pz - 0.15, 0.18 * lush, '#72b068');
            addSphereItem(drawList, px + 0.2, 0.22 * lush, pz + 0.15, 0.18 * lush, '#8bc377');
            if (detoxStats.growthLevel >= 4) {
              addSphereItem(drawList, px, 0.28 * lush, pz, 0.12, i % 2 === 0 ? '#f6c453' : '#f4a2b8');
            }
          }
        }
        // Growing streak & blocking-stage trees
        const treeScale = Math.min(1.8, 0.85 + (state.attendanceCount || 0) * 0.04 + detoxStats.stageCount * 0.08);
        addTree(drawList, 0, -2.0, treeScale, (state.attendanceCount || 0) >= 3 || detoxStats.stageCount >= 2);
        addTree(drawList, -3.6, -3.4, 0.9 + detoxStats.stageCount * 0.06, detoxStats.stageCount >= 1);
        addTree(drawList, 3.8, -3.1, 0.85 + detoxStats.stageCount * 0.06, true);
        if (detoxStats.stageCount >= 2) addTree(drawList, 2.1, -3.6, 0.85 + detoxStats.stageCount * 0.05, detoxStats.stageCount >= 4);
        if (detoxStats.stageCount >= 4) addTree(drawList, -1.8, -3.7, 0.95, true);
        addBulletinBoard3D(drawList, 2.0, -2.0, w, h);
        // Community portal archway
        collectBoxFaces(drawList, 3.2, 0.85, 0.8, 0.28, 1.7, 0.28, '#5f7d65');
        collectBoxFaces(drawList, 3.2, 0.85, 2.4, 0.28, 1.7, 0.28, '#5f7d65');
        collectBoxFaces(drawList, 3.2, 1.75, 1.6, 0.34, 0.28, 2.0, '#344c3a');
        addSphereItem(drawList, 3.2, 0.95, 1.6, 0.42 + Math.sin(now * 0.004) * 0.04, '#88c999');

        const gateProj = project(3.2, 1.1, 1.6, w, h);
        if (gateProj) {
          interactiveObjects.push({
            sx: gateProj.sx,
            sy: gateProj.sy,
            radius: 0.7 * gateProj.scale,
            onClick: () => setMode('community')
          });
        }
      } else {
        // Community central fellowship deck & glowing table / campfire
        collectBoxFaces(drawList, 0, 0.07, 0, 4.4, 0.12, 4.4, '#d3c8b4');
        collectBoxFaces(drawList, 0, 0.38, 0, 1.35, 0.55, 1.35, '#8e6743');
        addSphereItem(drawList, 0, 0.88 + Math.sin(now * 0.005) * 0.05, 0, 0.26, '#f6b94e');
        // Wooden benches
        collectBoxFaces(drawList, 0, 0.24, -1.9, 1.8, 0.32, 0.48, '#a47952');
        collectBoxFaces(drawList, -1.9, 0.24, 0, 0.48, 0.32, 1.8, '#a47952');
        collectBoxFaces(drawList, 1.9, 0.24, 0, 0.48, 0.32, 1.8, '#a47952');
        // Corner trees & lantern posts
        addTree(drawList, -3.9, -3.7, 1.1, true);
        addTree(drawList, 3.9, -3.8, 1.0, false);
        addTree(drawList, -4.0, 3.4, 0.95, false);
        collectBoxFaces(drawList, 3.9, 0.75, 3.5, 0.16, 1.4, 0.16, '#46534b');
        addSphereItem(drawList, 3.9, 1.55, 3.5, 0.2, '#ffe082');
        addBulletinBoard3D(drawList, 0, -3.5, w, h);
      }

      // Ground walk ripple
      if (groundRipple && now < groundRipple.until) {
        const p = project(groundRipple.x, 0.05, groundRipple.z, w, h);
        if (p) {
          drawList.push({
            depth: p.depth - 0.1,
            render() {
              const t = 1 - (groundRipple.until - now) / 550;
              ctx.beginPath();
              ctx.ellipse(p.sx, p.sy, (0.22 + t * 0.35) * p.scale, (0.12 + t * 0.18) * p.scale, 0, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(52, 76, 58, ${Math.max(0, 1 - t)})`;
              ctx.lineWidth = 2;
              ctx.stroke();
            }
          });
        }
      }

      addAvatar(drawList, player, true, now);
      for (const actor of actors) addAvatar(drawList, actor, false, now);

      drawList.sort((a, b) => b.depth - a.depth);
      for (const item of drawList) item.render(w, h);
    }

    function loop(now) {
      if (destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!paused) {
        updateActors(dt, now);
        renderScene(now);
      }
      rafId = requestAnimationFrame(loop);
    }

    // Event wiring
    activeCanvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      dragMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragStartYaw = camera.yaw;
      dragStartPitch = camera.pitch;
      activeCanvas.setPointerCapture?.(e.pointerId);
    });

    activeCanvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 6) dragMoved = true;
      if (dragMoved) {
        camera.yaw = dragStartYaw + dx * 0.008;
        camera.pitch = Math.max(0.32, Math.min(0.95, dragStartPitch + dy * 0.005));
      }
    });

    activeCanvas.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      if (dragMoved) return;
      if (village3D) {
        const pickRes = village3D.pick(e.clientX, e.clientY);
        if (pickRes?.kind === 'ground') {
          player.tx = pickRes.x;
          player.tz = pickRes.z;
          groundRipple = { x: pickRes.x, z: pickRes.z, until: performance.now() + 550 };
        }
        return;
      }
      const rect = activeCanvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      for (let i = interactiveObjects.length - 1; i >= 0; i--) {
        const hit = interactiveObjects[i];
        if (Math.hypot(sx - hit.sx, sy - hit.sy) <= Math.max(24, hit.radius)) {
          hit.onClick();
          return;
        }
      }

      const pt = screenToGround(sx, sy, rect.width, rect.height);
      player.tx = pt.x;
      player.tz = pt.z;
      groundRipple = { x: pt.x, z: pt.z, until: performance.now() + 550 };
    });

    activeCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      camera.zoom = Math.max(0.75, Math.min(1.55, camera.zoom - Math.sign(e.deltaY) * 0.06));
    }, { passive: false });

    const onKeyDown = (e) => {
      if (paused || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      keys.add(e.code);
    };
    const onKeyUp = (e) => keys.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = chatInput.value.trim();
      if (!msg) return;
      showBubble(msg, 4800);
      callbacks.onSendPlazaMessage?.({ text: msg, kind: 'chat', communityCode: currentCommunity()?.code || '' });
      chatInput.value = '';
    });

    container.addEventListener('click', (e) => {
      const emoteBtn = e.target.closest('[data-3d-emote]');
      if (emoteBtn) {
        const em = emoteBtn.dataset['3dEmote'];
        showBubble(em, 2800);
        callbacks.onSendPlazaMessage?.({ text: em, kind: 'emote', communityCode: currentCommunity()?.code || '' });
        return;
      }

      const colorBtn = e.target.closest('[data-3d-color]');
      if (colorBtn) {
        avatarPrefs.color = colorBtn.dataset['3dColor'];
        saveAvatarPrefs(avatarPrefs);
        renderPopovers();
        return;
      }

      const accBtn = e.target.closest('[data-3d-acc]');
      if (accBtn) {
        avatarPrefs.accessory = accBtn.dataset['3dAcc'];
        saveAvatarPrefs(avatarPrefs);
        renderPopovers();
        return;
      }

      const selectComm = e.target.closest('[data-3d-select-community]');
      if (selectComm) {
        state.activeCommunityCode = selectComm.dataset['3dSelectCommunity'];
        setMode('community');
        callbacks.onSelectCommunity?.(state.activeCommunityCode);
        return;
      }

      const focusMember = e.target.closest('[data-3d-focus-member]');
      if (focusMember) {
        selectedMemberName = focusMember.dataset['3dFocusMember'];
        const actor = actors.find((a) => a.username === selectedMemberName);
        if (actor) {
          player.tx = Math.max(-5, Math.min(5, actor.x + 0.6));
          player.tz = Math.max(-5, Math.min(5, actor.z + 0.6));
        }
        renderPanels();
        return;
      }

      const inviteFriend = e.target.closest('[data-3d-invite-friend]');
      if (inviteFriend) {
        callbacks.onInviteFriend?.(inviteFriend.dataset['3dInviteFriend'], currentCommunity()?.code || '');
        return;
      }

      const blockStageBtn = e.target.closest('[data-3d-block-stage]');
      if (blockStageBtn) {
        const stageId = blockStageBtn.dataset['3dBlockStage'];
        const cur = Boolean(state.detoxEndurance?.stages?.[stageId]);
        callbacks.onToggleBlockStage?.(stageId, !cur);
        return;
      }

      const amenBtn = e.target.closest('[data-3d-amen-note]');
      if (amenBtn) {
        callbacks.onAmenWallNote?.(amenBtn.dataset['3dAmenNote'], currentCommunity()?.code || '');
        return;
      }

      const quickChatBtn = e.target.closest('[data-3d-quick-chat]');
      if (quickChatBtn) {
        const input = container.querySelector('[data-3d-plaza-chat-input]');
        if (input) {
          input.value = quickChatBtn.dataset['3dQuickChat'] || '';
          input.focus();
        }
        return;
      }

      const deleteNoteBtn = e.target.closest('[data-3d-delete-note]');
      if (deleteNoteBtn) {
        callbacks.onDeleteWallNote?.(deleteNoteBtn.dataset['3dDeleteNote'], currentCommunity()?.code || '');
        return;
      }

      const actionEl = e.target.closest('[data-3d-action]');
      if (!actionEl) return;
      const action = actionEl.dataset['3dAction'];

      if (action === 'reset-cam') {
        camera.yaw = 0.62;
        camera.pitch = 0.56;
        camera.zoom = 1;
      } else if (action === 'toggle-avatar') {
        activePopover = activePopover === 'avatar' ? '' : 'avatar';
        renderPopovers();
      } else if (action === 'toggle-invite') {
        activePopover = activePopover === 'invite' ? '' : 'invite';
        renderPopovers();
      } else if (action === 'toggle-board') {
        activePopover = activePopover === 'board' ? '' : 'board';
        renderPopovers();
      } else if (action === 'toggle-chat') {
        activePopover = activePopover === 'chat' ? '' : 'chat';
        renderPopovers();
      } else if (action === 'toggle-game') {
        openExpeditionGame();
      } else if (action === 'close-popover') {
        activePopover = '';
        renderPopovers();
      } else if (action === 'open-auth') {
        callbacks.onOpenAuth?.();
      } else if (action === 'open-github') {
        callbacks.onGithubLogin?.();
      } else if (action === 'go-community') {
        setMode('community');
      } else if (action === 'go-my-space') {
        setMode('my-space');
      } else if (action === 'go-reading') {
        callbacks.onOpenReadingMode?.();
      } else if (action === 'refresh') {
        callbacks.onRefresh?.();
      } else if (action === 'create-invite') {
        callbacks.onCreateInvite?.(actionEl.dataset.code);
      } else if (action === 'share-invite') {
        callbacks.onShareInvite?.(state.latestInviteUrl);
      } else if (action === 'copy-friend-url') {
        callbacks.onCopyUrl?.(actionEl.dataset.url);
      } else if (action === 'create-default-plan') {
        callbacks.onCreateDefaultPlan?.(actionEl.dataset.code);
      } else if (action === 'open-passage') {
        callbacks.onOpenPassage?.(actionEl.dataset.session);
      } else if (action === 'toggle-progress') {
        callbacks.onToggleProgress?.(actionEl.dataset.code, actionEl.dataset.session, actionEl.dataset.status);
      } else if (action === 'unshare-reflection') {
        callbacks.onUnshareReflection?.(actionEl.dataset.code, actionEl.dataset.session);
      } else if (action === 'start-detox') {
        callbacks.onStartDetoxEndurance?.();
      } else if (action === 'reset-detox') {
        callbacks.onResetDetoxEndurance?.();
      } else if (action === 'uninstall-detox') {
        callbacks.onResetDetoxEndurance?.({ clear: true, uninstalled: true });
      }
    });

    container.addEventListener('change', async (e) => {
      if (e.target.matches('[data-3d-session-select]')) {
        state.activeSessionId = e.target.value;
        renderPanels();
      } else if (e.target.matches('[data-3d-avatar-file]')) {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const bmp = await createImageBitmap(file);
          const side = 160;
          const off = document.createElement('canvas');
          off.width = side;
          off.height = side;
          const octx = off.getContext('2d');
          const minDim = Math.min(bmp.width, bmp.height);
          const sx = (bmp.width - minDim) * 0.5;
          const sy = (bmp.height - minDim) * 0.5;
          octx.drawImage(bmp, sx, sy, minDim, minDim, 0, 0, side, side);
          bmp.close();
          const dataUrl = off.toDataURL('image/jpeg', 0.82);
          callbacks.onSaveProfile?.({ avatarDataUrl: dataUrl });
        } catch {}
      }
    });

    container.addEventListener('submit', (e) => {
      if (e.target.matches('[data-3d-plaza-chat-form]')) {
        e.preventDefault();
        const input = e.target.querySelector('[data-3d-plaza-chat-input]');
        const text = input?.value.trim();
        if (text) {
          showBubble(text, 4800);
          callbacks.onSendPlazaMessage?.({ text, kind: 'chat', communityCode: currentCommunity()?.code || '' });
          input.value = '';
        }
      } else if (e.target.matches('[data-3d-wall-form]')) {
        e.preventDefault();
        const text = e.target.querySelector('[data-3d-wall-text]')?.value.trim();
        const category = e.target.querySelector('[data-3d-wall-category]')?.value || '기도제목';
        const color = e.target.querySelector('[data-3d-wall-color]')?.value || '#fff3b0';
        if (text) {
          callbacks.onPostWallNote?.({ text, category, color, communityCode: currentCommunity()?.code || '' });
          e.target.querySelector('[data-3d-wall-text]').value = '';
        }
      } else if (e.target.matches('[data-3d-wall-reply-form]')) {
        e.preventDefault();
        const noteId = e.target.dataset['3dNoteId'];
        const input = e.target.querySelector('[data-3d-wall-reply-input]');
        const text = input?.value.trim();
        if (noteId && text) {
          callbacks.onReplyWallNote?.(noteId, text, currentCommunity()?.code || '');
          input.value = '';
        }
      } else if (e.target.matches('[data-3d-profile-form]')) {
        e.preventDefault();
        const nick = e.target.querySelector('#selah3dNickname')?.value.trim() ?? '';
        callbacks.onSaveProfile?.({ nickname: nick });
      } else if (e.target.matches('[data-3d-create-form]')) {
        e.preventDefault();
        const name = e.target.querySelector('[data-3d-create-name]')?.value.trim();
        if (name) callbacks.onCreateCommunity?.(name);
      } else if (e.target.matches('[data-3d-join-form]')) {
        e.preventDefault();
        const raw = e.target.querySelector('[data-3d-join-input]')?.value.trim();
        if (raw) callbacks.onJoinCommunity?.(raw);
      } else if (e.target.matches('[data-3d-reflection-form]')) {
        e.preventDefault();
        const community = currentCommunity();
        const text = e.target.querySelector('[data-3d-reflection-text]')?.value.trim();
        if (community && state.activeSessionId && text) {
          callbacks.onShareReflection?.(community.code, state.activeSessionId, text);
        }
      }
    });

    function showBubble(text, ms = 3600) {
      player.bubble = String(text || '').slice(0, 60);
      player.bubbleUntil = performance.now() + ms;
    }

    function setMode(nextMode) {
      mode = nextMode === 'my-space' ? 'my-space' : 'community';
      syncActors();
      if (village3D) {
        village3D.buildStaticWorld(mode);
        village3D.rebuildDynamicWorld(mode, { ...state, detoxStats: computeDetoxStats(state.detoxEndurance) });
      }
      refreshHUD();
      renderPopovers();
      renderPanels();
      callbacks.onModeChange?.(mode);
    }

    function setState(patch = {}) {
      state = { ...state, ...patch };
      syncActors();
      if (village3D) {
        village3D.rebuildDynamicWorld(mode, { ...state, detoxStats: computeDetoxStats(state.detoxEndurance) });
      }
      refreshHUD();
      renderPopovers();
      renderPanels();
      syncExpeditionContext();
    }

    function pause() {
      paused = true;
    }

    function resume() {
      paused = false;
      lastTime = performance.now();
    }

    function destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      expeditionInstance?.destroy?.();
      village3D?.dispose?.();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    }

    syncActors();
    refreshHUD();
    renderPopovers();
    renderPanels();
    rafId = requestAnimationFrame(loop);

    return {
      setMode,
      setState,
      showBubble,
      pause,
      resume,
      destroy,
      getMode: () => mode,
      getPosition: () => ({ x: player.x, z: player.z })
    };
  }

  async function loadDetoxWithFallback(requestFn, current = {}) {
    try {
      return await requestFn('/detox-endurance');
    } catch {
      const unwrap = (res) => (res && typeof res === 'object' && res.state && typeof res.state === 'object') ? res.state : res;
      const [detoxRaw, pomRaw, ffRaw, ytRaw, vpnRaw, vpRaw] = await Promise.all([
        requestFn('/cloud-state/detox-endurance').catch(() => null),
        requestFn('/cloud-state/pomodoroCloud').catch(() => null),
        requestFn('/cloud-state/focus-fense').catch(() => null),
        requestFn('/cloud-state/youtubeUsage').catch(() => null),
        requestFn('/cloud-state/fourVpnRules').catch(() => null),
        requestFn('/cloud-state/viewingPlatformBudget').catch(() => null)
      ]);
      const detoxDoc = unwrap(detoxRaw);
      const pomDoc = unwrap(pomRaw);
      const ffDoc = unwrap(ffRaw);
      const ytDoc = unwrap(ytRaw);
      const vpnDoc = unwrap(vpnRaw);
      const vpDoc = unwrap(vpRaw);
      const parseTs = (v) => {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v > 1e12 ? v : v * 1000;
        if (typeof v === 'string' && v.trim()) { const ms = Date.parse(v.trim()); return Number.isFinite(ms) && ms > 0 ? ms : null; }
        return null;
      };
      let startedMs = parseTs(detoxDoc?.startedAt);
      let source = startedMs ? (detoxDoc.source || 'manual') : 'none';
      if (!startedMs && !detoxDoc?.cleared) {
        if (pomDoc?.activityReports && typeof pomDoc.activityReports === 'object') {
          for (const [k, entry] of Object.entries(pomDoc.activityReports)) {
            if (k.startsWith('ios-') || String(entry?.deviceName || '').toLowerCase().includes('detox')) {
              const ms = parseTs(entry?.observedAt) || parseTs(entry?.lastActivityAt);
              if (ms && ms <= Date.now() && (!startedMs || ms < startedMs)) {
                startedMs = ms;
                source = 'detox_app';
              }
            }
          }
        }
        const sources = [
          ['focus-fense', ffDoc],
          ['youtubeUsage', ytDoc],
          ['fourVpnRules', vpnDoc]
        ];
        for (const [appId, doc] of sources) {
          if (!doc || typeof doc !== 'object') continue;
          for (const raw of [doc.startedAt, doc.installedAt, doc.createdAt, doc.updatedAt, doc.focusFenseYoutubeBudgetV1?.updatedAt, doc.scheduleLock?.updatedAt]) {
            const ms = parseTs(raw);
            if (ms && ms <= Date.now() && (!startedMs || ms < startedMs)) {
              startedMs = ms;
              source = `sync:${appId}`;
            }
          }
        }
      }
      if (!startedMs && current?.startedAt) {
        startedMs = parseTs(current.startedAt);
        if (startedMs) source = current.source || 'manual';
      }
      const policySources = ffDoc?.detoxLocalBlockingPolicyV1?.sources && typeof ffDoc.detoxLocalBlockingPolicyV1.sources === 'object'
        ? Object.values(ffDoc.detoxLocalBlockingPolicyV1.sources)
        : [];
      const hasPolicyYt = policySources.some((s) =>
        (Array.isArray(s?.blockedTitleKeywords) && s.blockedTitleKeywords.length > 0) ||
        (Array.isArray(s?.blockedVideoIds) && s.blockedVideoIds.length > 0) ||
        (Array.isArray(s?.blockedChannelIds) && s.blockedChannelIds.length > 0));
      const hasPolicySchedule = policySources.some((s) => s?.blockSchedulesEnabled === true || s?.scheduleBlocking?.enabled === true);
      const stages = {
        youtube_block: Boolean(detoxDoc?.stages?.youtube_block ?? (policySources.length ? hasPolicyYt : (ytDoc || ffDoc?.focusFenseYoutubeBudgetV1 || current?.stages?.youtube_block))),
        single_browser: Boolean(detoxDoc?.stages?.single_browser ?? current?.stages?.single_browser),
        adult_block: Boolean(detoxDoc?.stages?.adult_block ?? (vpnDoc && Object.keys(vpnDoc).length > 1 ? true : current?.stages?.adult_block)),
        uninstall_guard: Boolean(detoxDoc?.stages?.uninstall_guard ?? current?.stages?.uninstall_guard),
        schedule_lock: Boolean(detoxDoc?.stages?.schedule_lock ?? (policySources.length ? hasPolicySchedule : (ffDoc?.scheduleLock || current?.stages?.schedule_lock)))
      };
      const uninstalledAtMs = parseTs(detoxDoc?.uninstalledAt);
      let uninstalled = Boolean(detoxDoc?.uninstalled);
      if (uninstalled && startedMs && uninstalledAtMs && startedMs > uninstalledAtMs) uninstalled = false;
      if (!uninstalled && source === 'detox_app') {
        const lastSeen = parseTs(detoxDoc?.lastConfirmedAt) || startedMs;
        if (lastSeen && Date.now() - lastSeen > 48 * 3600 * 1000) uninstalled = true;
      }
      const active = Boolean(!uninstalled && startedMs && startedMs <= Date.now());
      const elapsedMs = active ? Math.max(0, Date.now() - startedMs) : 0;
      const totalMin = Math.floor(elapsedMs / 60000);
      const days = Math.floor(totalMin / 1440);
      const hours = Math.floor((totalMin % 1440) / 60);
      const minutes = totalMin % 60;
      const stageCount = Object.values(stages).filter(Boolean).length;
      const todayKey = new Date().toISOString().slice(0, 10);
      const sumObj = (obj) => (obj && typeof obj === 'object')
        ? Object.values(obj).reduce((a, b) => a + (Number(b) || 0), 0)
        : (Number(obj) || 0);
      const ytInstalled = Boolean(stages.youtube_block || ytDoc?.dailyLimitMinutes > 0 || ytDoc?.enabled || ffDoc?.focusFenseYoutubeBudgetV1?.dailyLimitMinutes > 0);
      const ytUsedToday = sumObj(ytDoc?.days?.[todayKey] ?? ytDoc?.dailySeconds?.[todayKey] ?? 0);
      const igRow = vpDoc?.platforms?.['instagram.com'] || vpDoc?.['instagram.com'] || ffDoc?.viewingPlatformBudgets?.['instagram.com'] || detoxDoc?.limits?.instagram;
      const igInstalled = Boolean(igRow?.dailyCapMinutes > 0 || igRow?.enabled || detoxDoc?.limits?.instagram?.enabled);
      const igUsedToday = sumObj(igRow?.days?.[todayKey] ?? 0);
      return {
        active,
        uninstalled,
        uninstalledAt: uninstalled ? (detoxDoc?.uninstalledAt || null) : null,
        status: uninstalled ? 'uninstalled' : (active ? 'active' : 'not_started'),
        startedAt: active ? new Date(startedMs).toISOString() : null,
        elapsedMs,
        days,
        hours,
        minutes,
        source,
        resetCount: Number(detoxDoc?.resetCount ?? current?.resetCount ?? 0),
        bestDurationMs: Math.max(elapsedMs, Number(detoxDoc?.bestDurationMs ?? current?.bestDurationMs ?? 0)),
        stages,
        stageCount,
        growthLevel: stageCount * 2 + (active ? Math.min(10, Math.floor(days / 2) + 1) : 0),
        limits: {
          youtube: { installed: ytInstalled, usedSecondsToday: ytUsedToday, unusedToday: ytInstalled && ytUsedToday === 0 },
          instagram: { installed: igInstalled, usedSecondsToday: igUsedToday, unusedToday: igInstalled && igUsedToday === 0 }
        }
      };
    }
  }

  async function mutateDetoxWithFallback(requestFn, action, payload = {}, current = {}) {
    const endpoint = action === 'stages'
      ? ['/detox-endurance/stages', 'PUT', { stages: payload.stages || {} }]
      : action === 'reset'
        ? ['/detox-endurance/reset', 'POST', { clear: Boolean(payload.clear), uninstalled: Boolean(payload.uninstalled) }]
        : ['/detox-endurance/start', 'POST', {}];
    try {
      return await requestFn(endpoint[0], { method: endpoint[1], body: JSON.stringify(endpoint[2]) });
    } catch {
      const rawExisting = await requestFn('/cloud-state/detox-endurance').catch(() => null);
      const existing = (rawExisting && typeof rawExisting === 'object' && rawExisting.state && typeof rawExisting.state === 'object') ? rawExisting.state : rawExisting;
      const nowIso = new Date().toISOString();
      const base = existing && typeof existing === 'object' ? { ...existing } : {};
      delete base.cleared;
      if (action === 'start') {
        if (!base.startedAt) {
          base.startedAt = current?.startedAt || nowIso;
          base.source = current?.source && current.source !== 'none' ? current.source : 'manual';
        }
        base.uninstalled = false;
        delete base.uninstalledAt;
        base.lastConfirmedAt = nowIso;
      } else if (action === 'reset') {
        const prevMs = base.startedAt ? Math.max(0, Date.now() - Date.parse(base.startedAt)) : 0;
        base.bestDurationMs = Math.max(prevMs, Number(base.bestDurationMs || current?.bestDurationMs || 0));
        base.resetCount = Number(base.resetCount || 0) + 1;
        if (payload.uninstalled || payload.clear) {
          base.startedAt = null;
          base.source = 'none';
          base.cleared = true;
          base.uninstalled = Boolean(payload.uninstalled);
          base.uninstalledAt = payload.uninstalled ? nowIso : null;
        } else {
          base.startedAt = nowIso;
          base.source = 'manual';
          base.uninstalled = false;
          delete base.uninstalledAt;
        }
        base.lastConfirmedAt = nowIso;
      } else if (action === 'stages') {
        base.stages = { ...(base.stages || {}), ...(payload.stages || {}) };
      }
      await requestFn('/cloud-state/detox-endurance', { method: 'PUT', body: JSON.stringify(base) }).catch(() => null);
      return loadDetoxWithFallback(requestFn, { ...current, ...base, active: Boolean(base.startedAt) });
    }
  }

  global.SelahCommunity3D = { create, OUTFIT_COLORS, ACCESSORIES, loadDetoxWithFallback, mutateDetoxWithFallback };
})(window);
