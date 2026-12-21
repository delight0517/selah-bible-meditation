(function (global) {
  'use strict';

  const SAVE_KEY = 'selah.expedition2d.v1';

  const TRIBES = [
    {
      id: 'steel_guard',
      name: '🛡️ 강철 수호단',
      desc: '기본 해금 · 단단한 체력과 강철 근접 화력',
      unlockText: '기본 해금',
      color: '#4a7c59',
      atkMult: 1.0,
      hpMult: 1.25,
      range: 46,
      speed: 58,
      isUnlocked: () => true
    },
    {
      id: 'precision_ranger',
      name: '🎯 빛의 정밀 사수족',
      desc: '원거리 정밀 타격 · 은폐/회피 적 카운터',
      unlockText: '차단 1단계 또는 유튜브·인스타 한도 미사용 또는 출석 1일',
      color: '#3b82c4',
      atkMult: 1.15,
      hpMult: 0.9,
      range: 180,
      speed: 52,
      isUnlocked: (ctx) => ctx.stageCount >= 1 || ctx.attendanceCount >= 1 || ctx.youtubeUnused || ctx.instagramUnused
    },
    {
      id: 'serenity_monk',
      name: '🌿 고요의 수도승족',
      desc: '여백 정화 오라 · 기지 회복 & 정신 저항',
      unlockText: '묵상 1편 또는 차단 2단계 또는 유튜브+인스타 모두 미사용',
      color: '#d48c3b',
      atkMult: 0.95,
      hpMult: 1.15,
      range: 95,
      speed: 62,
      isUnlocked: (ctx) => ctx.reflectionCount >= 1 || ctx.stageCount >= 2 || (ctx.youtubeUnused && ctx.instagramUnused)
    },
    {
      id: 'temperance_mage',
      name: '⏳ 절제의 시간술사족',
      desc: '시간 감속 & 디텍터 · 불사군단/혼령교단 카운터',
      unlockText: 'Detox 1일 또는 차단 3단계',
      color: '#7c65a9',
      atkMult: 1.3,
      hpMult: 0.95,
      range: 155,
      speed: 55,
      isUnlocked: (ctx) => ctx.detoxDays >= 1 || ctx.stageCount >= 3
    },
    {
      id: 'golden_vanguard',
      name: '✨ 황금 시간보석 선봉대',
      desc: '5대 종족 모두에 강한 각성 전설 족속',
      unlockText: '성장 Lv.6 또는 차단 5단계',
      color: '#d99b26',
      atkMult: 1.55,
      hpMult: 1.4,
      range: 120,
      speed: 70,
      isUnlocked: (ctx) => ctx.growthLevel >= 6 || ctx.stageCount >= 5
    },
    {
      id: 'vital_runner',
      name: '🏃 생명의 질주족',
      desc: '운동·활동 앱 연동 시 해금 · 빠른 기동과 생명력',
      unlockText: '운동 앱 출시·연동 후 선택 가능',
      requiredApp: 'health_trainer',
      comingSoon: true,
      color: '#2d9d78',
      atkMult: 1.25,
      hpMult: 1.35,
      range: 65,
      speed: 88,
      isUnlocked: (ctx) => Array.isArray(ctx.linkedApps) && ctx.linkedApps.includes('health_trainer')
    },
    {
      id: 'night_sentinel',
      name: '🌙 밤의 파수꾼족',
      desc: '수면·기상 앱 연동 시 해금 · 기지 수리 및 정신 저항',
      unlockText: '수면 루틴 앱 출시·연동 후 선택 가능',
      requiredApp: 'sleep_routine',
      comingSoon: true,
      color: '#5a5f9e',
      atkMult: 1.15,
      hpMult: 1.45,
      range: 130,
      speed: 56,
      isUnlocked: (ctx) => Array.isArray(ctx.linkedApps) && ctx.linkedApps.includes('sleep_routine')
    }
  ];

  const ENEMY_FACTIONS = [
    { id: 'orc', name: '🪓 오크 연맹', color: '#8f4739', hp: 58, atk: 8, speed: 40, reward: 12 },
    { id: 'undead', name: '⏳ 불사군단', color: '#5c6b73', hp: 52, atk: 9, speed: 36, stealth: true, reward: 16 },
    { id: 'plague', name: '🦠 역병충', color: '#6b8e23', hp: 44, atk: 11, speed: 46, reward: 14 },
    { id: 'spirit', name: '👻 혼령교단', color: '#7b5ea7', hp: 64, atk: 12, speed: 34, reward: 18 },
    { id: 'judgment', name: '❄️ 심판군', color: '#4682b4', hp: 82, atk: 14, speed: 30, reward: 22 }
  ];

  function loadProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return {
        level: Math.max(1, Number(saved.level) || 1),
        xp: Math.max(0, Number(saved.xp) || 0),
        gems: Math.max(0, Number(saved.gems) || 20),
        bestWave: Math.max(1, Number(saved.bestWave) || 1),
        tribeId: TRIBES.some((t) => t.id === saved.tribeId) ? saved.tribeId : 'steel_guard'
      };
    } catch {
      return { level: 1, xp: 0, gems: 20, bestWave: 1, tribeId: 'steel_guard' };
    }
  }

  function saveProgress(p) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(p));
    } catch {}
  }

  function computeHealthBuffs(ctx) {
    const stageCount = Math.max(0, Number(ctx.stageCount) || 0);
    const detoxDays = Math.max(0, Number(ctx.detoxDays) || 0);
    const attendanceCount = Math.max(0, Number(ctx.attendanceCount) || 0);
    const reflectionCount = Math.max(0, Number(ctx.reflectionCount) || 0);
    const growthLevel = Math.max(0, Number(ctx.growthLevel) || (stageCount * 2 + (detoxDays > 0 ? 1 : 0)));
    const linkedApps = Array.isArray(ctx.linkedApps) ? ctx.linkedApps : [];
    const limits = ctx.limits && typeof ctx.limits === 'object' ? ctx.limits : {};
    const youtubeUnused = Boolean(limits.youtube?.installed && limits.youtube?.unusedToday);
    const instagramUnused = Boolean(limits.instagram?.installed && limits.instagram?.unusedToday);
    const limitSynergy = youtubeUnused && instagramUnused ? 15 : 0;
    const limitAtk = (youtubeUnused ? 20 : 0) + (instagramUnused ? 20 : 0) + limitSynergy;
    const limitHp = (youtubeUnused ? 15 : 0) + (instagramUnused ? 15 : 0) + limitSynergy;

    return {
      stageCount,
      detoxDays,
      attendanceCount,
      reflectionCount,
      growthLevel,
      linkedApps,
      youtubeUnused,
      instagramUnused,
      atkBonusPct: stageCount * 12 + attendanceCount * 3 + limitAtk,
      hpBonusPct: detoxDays * 8 + reflectionCount * 5 + limitHp,
      detectorActive: stageCount >= 1 || detoxDays >= 1 || youtubeUnused || instagramUnused,
      regenPerSec: 1 + Math.floor((detoxDays + reflectionCount) / 2) + (youtubeUnused && instagramUnused ? 1 : 0)
    };
  }

  function mount(container, initialContext = {}, callbacks = {}) {
    if (!container) throw new Error('SelahExpedition2D container required');
    let progress = loadProgress();
    let healthCtx = { ...initialContext };
    let buffs = computeHealthBuffs(healthCtx);

    let running = false;
    let rafId = 0;
    let lastTs = performance.now();
    let wave = 1;
    let baseHp = 220 + buffs.hpBonusPct * 2;
    let maxBaseHp = baseHp;
    let allies = [];
    let enemies = [];
    let projectiles = [];
    let spawnTimer = 0;
    let waveRemaining = 6;
    let battleMsg = '출진 버튼을 눌러 2D 원정대 전투를 시작하세요!';
    let skillCooldowns = { strike: 0, snipe: 0, purify: 0 };

    container.innerHTML = `
      <div class="selah-exp-shell">
        <div class="selah-exp-head">
          <div>
            <strong>⚔️ 데스크톱 원정대 2D 미니게임</strong>
            <span class="selah-space-muted" data-exp-buffs></span>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn secondary" data-exp-action="upgrade">⬆️ 전사 강화 (💎 <span data-exp-gems>0</span>)</button>
            <button type="button" class="btn" data-exp-action="toggle-run">▶ 원정 시작</button>
          </div>
        </div>
        <div class="selah-exp-tribes" data-exp-tribes></div>
        <div class="selah-exp-stage-wrap">
          <canvas class="selah-exp-canvas" width="720" height="250"></canvas>
        </div>
        <div class="selah-exp-controls">
          <div class="selah-invite-actions">
            <button type="button" class="btn secondary" data-exp-skill="strike">⚔️ 강철 타격</button>
            <button type="button" class="btn secondary" data-exp-skill="snipe">🎯 정밀 사격</button>
            <button type="button" class="btn secondary" data-exp-skill="purify">🌿 여백 정화</button>
          </div>
          <span class="selah-space-muted" data-exp-status></span>
        </div>
      </div>
    `;

    const canvas = container.querySelector('.selah-exp-canvas');
    const ctx = canvas.getContext('2d');
    const buffsEl = container.querySelector('[data-exp-buffs]');
    const gemsEl = container.querySelector('[data-exp-gems]');
    const tribesEl = container.querySelector('[data-exp-tribes]');
    const statusEl = container.querySelector('[data-exp-status]');
    const runBtn = container.querySelector('[data-exp-action="toggle-run"]');

    function currentTribe() {
      const found = TRIBES.find((t) => t.id === progress.tribeId);
      if (found && found.isUnlocked(buffs)) return found;
      progress.tribeId = 'steel_guard';
      return TRIBES[0];
    }

    function renderUI() {
      buffs = computeHealthBuffs(healthCtx);
      const tribe = currentTribe();
      gemsEl.textContent = String(progress.gems);
      const limitTags = [
        buffs.youtubeUnused ? '📺 유튜브 Limit 미사용(+20%)' : '',
        buffs.instagramUnused ? '📸 인스타 Limit 미사용(+20%)' : ''
      ].filter(Boolean).join(' · ');
      buffsEl.textContent = `전사 Lv.${progress.level} · 최고 웨이브 ${progress.bestWave} · 건강 버프: 공격 +${buffs.atkBonusPct}% / 체력 +${buffs.hpBonusPct}%${limitTags ? ` · ${limitTags}` : ''}`;
      statusEl.textContent = battleMsg;
      runBtn.textContent = running ? '⏸ 일시정지' : '▶ 원정 시작';

      tribesEl.innerHTML = TRIBES.map((t) => {
        const unlocked = t.isUnlocked(buffs);
        const active = tribe.id === t.id;
        const lockLabel = unlocked ? '' : (t.comingSoon ? ` ⏳ (${t.unlockText})` : ` 🔒 (${t.unlockText})`);
        return `
          <button type="button" class="selah-member-pill ${active ? 'active' : ''}"
            data-exp-tribe="${t.id}" ${unlocked ? '' : 'disabled'}
            title="${unlocked ? t.desc : t.unlockText}">
            ${t.name}${lockLabel}
          </button>
        `;
      }).join('');
    }

    function spawnWarrior() {
      const tribe = currentTribe();
      const baseAtk = (12 + progress.level * 4) * tribe.atkMult * (1 + buffs.atkBonusPct / 100);
      const maxHp = (75 + progress.level * 16) * tribe.hpMult * (1 + buffs.hpBonusPct / 100);
      allies.push({
        x: 78,
        y: 175 + (Math.random() - 0.5) * 26,
        hp: maxHp,
        maxHp,
        atk: baseAtk,
        range: tribe.range,
        speed: tribe.speed,
        color: tribe.color,
        cd: 0
      });
    }

    function spawnEnemy() {
      const pool = ENEMY_FACTIONS.slice(0, Math.min(ENEMY_FACTIONS.length, 1 + Math.ceil(wave / 2)));
      const tpl = pool[Math.floor(Math.random() * pool.length)];
      const scale = 1 + (wave - 1) * 0.24;
      enemies.push({
        ...tpl,
        x: 685,
        y: 175 + (Math.random() - 0.5) * 28,
        hp: tpl.hp * scale,
        maxHp: tpl.hp * scale,
        atk: tpl.atk * scale,
        cd: 0,
        revealed: !tpl.stealth || buffs.detectorActive
      });
    }

    function startBattle() {
      running = true;
      if (allies.length === 0) spawnWarrior();
      battleMsg = `웨이브 ${wave} 진행 중 — 아군 족속: ${currentTribe().name}`;
      renderUI();
    }

    function step(dt) {
      for (const k of Object.keys(skillCooldowns)) {
        skillCooldowns[k] = Math.max(0, skillCooldowns[k] - dt);
      }
      if (!running) return;

      baseHp = Math.min(maxBaseHp, baseHp + buffs.regenPerSec * dt);
      spawnTimer -= dt;
      if (spawnTimer <= 0 && waveRemaining > 0) {
        spawnEnemy();
        waveRemaining -= 1;
        spawnTimer = Math.max(0.85, 2.2 - wave * 0.08);
      }

      if (allies.length < 3 && Math.random() < dt * 0.45) {
        spawnWarrior();
      }

      for (const a of allies) {
        a.cd = Math.max(0, a.cd - dt);
        const target = enemies.find((e) => Math.abs(e.x - a.x) <= a.range && e.revealed);
        if (target) {
          if (a.cd <= 0) {
            a.cd = 0.72;
            if (a.range > 70) {
              projectiles.push({ x: a.x + 10, y: a.y - 12, tx: target.x, ty: target.y - 12, dmg: a.atk, color: a.color });
            } else {
              target.hp -= a.atk;
            }
          }
        } else if (a.x < 560) {
          a.x += a.speed * dt;
        }
      }

      for (const p of projectiles) {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 12) {
          const hit = enemies.find((e) => Math.abs(e.x - p.tx) < 28);
          if (hit) hit.hp -= p.dmg;
          p.done = true;
        } else {
          p.x += (dx / d) * 260 * dt;
          p.y += (dy / d) * 260 * dt;
        }
      }
      projectiles = projectiles.filter((p) => !p.done);

      for (const e of enemies) {
        e.cd = Math.max(0, e.cd - dt);
        if (e.stealth && buffs.detectorActive) e.revealed = true;
        const target = allies.find((a) => Math.abs(a.x - e.x) <= 34);
        if (target) {
          if (e.cd <= 0) {
            e.cd = 0.9;
            target.hp -= e.atk;
          }
        } else if (e.x > 64) {
          e.x -= e.speed * dt;
        } else if (e.cd <= 0) {
          e.cd = 1.0;
          baseHp -= e.atk;
        }
      }

      const defeated = enemies.filter((e) => e.hp <= 0);
      if (defeated.length) {
        for (const d of defeated) {
          progress.xp += d.reward;
          progress.gems += 2 + Math.floor(buffs.stageCount / 2);
        }
        while (progress.xp >= progress.level * 40) {
          progress.xp -= progress.level * 40;
          progress.level += 1;
          battleMsg = `🎉 전사 레벨업! Lv.${progress.level}`;
        }
        saveProgress(progress);
        callbacks.onProgress?.(progress);
      }

      allies = allies.filter((a) => a.hp > 0);
      enemies = enemies.filter((e) => e.hp > 0);

      if (waveRemaining <= 0 && enemies.length === 0) {
        wave += 1;
        progress.bestWave = Math.max(progress.bestWave, wave);
        progress.gems += 10;
        waveRemaining = 5 + wave * 2;
        saveProgress(progress);
        battleMsg = `🏆 웨이브 ${wave - 1} 방어 성공! 보석 +10`;
        renderUI();
      }

      if (baseHp <= 0) {
        running = false;
        wave = 1;
        baseHp = maxBaseHp;
        allies = [];
        enemies = [];
        waveRemaining = 6;
        battleMsg = '기지가 무너졌어요. 전사를 강화하고 다시 도전해 보세요!';
        renderUI();
      }
    }

    function draw() {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Sky & 2D battlefield
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#dbe9f4');
      grad.addColorStop(0.65, '#eef3e8');
      grad.addColorStop(1, '#c8d6bd');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#8aa87d';
      ctx.fillRect(0, 195, w, 55);

      // Sanctuary base
      ctx.fillStyle = '#4a614f';
      ctx.fillRect(18, 118, 44, 82);
      ctx.fillStyle = '#d9b44a';
      ctx.beginPath();
      ctx.arc(40, 110, 14, 0, Math.PI * 2);
      ctx.fill();

      // Base HP bar
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(16, 90, 62, 7);
      ctx.fillStyle = '#4caf50';
      ctx.fillRect(16, 90, 62 * Math.max(0, baseHp / maxBaseHp), 7);

      // Allies
      for (const a of allies) {
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.roundRect(a.x - 10, a.y - 24, 20, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#fde6cd';
        ctx.beginPath();
        ctx.arc(a.x, a.y - 30, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4caf50';
        ctx.fillRect(a.x - 12, a.y - 44, 24 * Math.max(0, a.hp / a.maxHp), 4);
      }

      // Enemies
      for (const e of enemies) {
        ctx.globalAlpha = e.revealed ? 1 : 0.35;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.roundRect(e.x - 11, e.y - 24, 22, 24, 6);
        ctx.fill();
        ctx.fillStyle = '#e53935';
        ctx.fillRect(e.x - 12, e.y - 33, 24 * Math.max(0, e.hp / e.maxHp), 4);
        ctx.globalAlpha = 1;
      }

      // Projectiles
      for (const p of projectiles) {
        ctx.fillStyle = p.color || '#ffd54f';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#20251f';
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(`Wave ${wave} · 기지 HP ${Math.ceil(baseHp)}/${Math.ceil(maxBaseHp)} · 족속: ${currentTribe().name}`, 18, 24);
    }

    function loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      step(dt);
      draw();
      rafId = requestAnimationFrame(loop);
    }

    container.addEventListener('click', (e) => {
      const tribeBtn = e.target.closest('[data-exp-tribe]');
      if (tribeBtn && !tribeBtn.disabled) {
        progress.tribeId = tribeBtn.dataset['expTribe'];
        saveProgress(progress);
        battleMsg = `족속 변경: ${currentTribe().name}`;
        renderUI();
        return;
      }

      const actionBtn = e.target.closest('[data-exp-action]');
      if (actionBtn) {
        const act = actionBtn.dataset['expAction'];
        if (act === 'toggle-run') {
          if (running) { running = false; renderUI(); }
          else startBattle();
        } else if (act === 'upgrade') {
          const cost = 10 + progress.level * 5;
          if (progress.gems < cost) {
            battleMsg = `보석이 부족해요 (필요: 💎 ${cost})`;
            renderUI();
            return;
          }
          progress.gems -= cost;
          progress.level += 1;
          saveProgress(progress);
          battleMsg = `⬆️ 전사 Lv.${progress.level} 강화 완료!`;
          renderUI();
        }
        return;
      }

      const skillBtn = e.target.closest('[data-exp-skill]');
      if (skillBtn && running) {
        const sk = skillBtn.dataset['expSkill'];
        if (skillCooldowns[sk] > 0) {
          battleMsg = `스킬 재사용 대기 중 (${skillCooldowns[sk].toFixed(1)}s)`;
          renderUI();
          return;
        }
        if (sk === 'strike') {
          skillCooldowns.strike = 3;
          const dmg = 35 + progress.level * 10 + buffs.stageCount * 12;
          enemies.slice(0, 3).forEach((en) => { en.hp -= dmg; });
          battleMsg = `⚔️ 강철 타격! 적에게 ${dmg} 피해`;
        } else if (sk === 'snipe') {
          skillCooldowns.snipe = 4;
          const target = enemies[0];
          if (target) {
            target.revealed = true;
            const dmg = 55 + progress.level * 14 + buffs.attendanceCount * 6;
            target.hp -= dmg;
            battleMsg = `🎯 정밀 사격! 은폐 해제 및 ${dmg} 치명타`;
          }
        } else if (sk === 'purify') {
          skillCooldowns.purify = 5;
          const heal = 35 + buffs.reflectionCount * 10 + buffs.detoxDays * 6;
          baseHp = Math.min(maxBaseHp, baseHp + heal);
          allies.forEach((a) => { a.hp = Math.min(a.maxHp, a.hp + heal); });
          battleMsg = `🌿 여백 정화! 기지와 아군 +${heal} 회복`;
        }
        renderUI();
      }
    });

    renderUI();
    rafId = requestAnimationFrame(loop);

    return {
      updateContext(nextCtx = {}) {
        healthCtx = { ...healthCtx, ...nextCtx };
        buffs = computeHealthBuffs(healthCtx);
        maxBaseHp = 220 + buffs.hpBonusPct * 2;
        baseHp = Math.min(maxBaseHp, baseHp);
        renderUI();
      },
      destroy() {
        cancelAnimationFrame(rafId);
      }
    };
  }

  global.SelahExpedition2D = { mount, TRIBES, computeHealthBuffs };
})(window);
