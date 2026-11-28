(function (global) {
  'use strict';

  /**
   * Low-Poly Medieval Village 3D Renderer powered by Three.js (WebGL)
   * Designed for cross-platform reuse across Selah Web, iOS Capacitor, Windows FF (WebView2), and Mac FF (WKWebView).
   * - 3D Space: Flat-shaded low-poly medieval village (chapel, cottage, watchtower, stone well, wooden notice board,
   *   expedition tent, growing farm plots & pine trees).
   * - 2D Characters & UI: Crisp 2D CanvasTexture billboard sprites for avatars, profile photos, nameplates, and speech bubbles.
   */
  function isSupported() {
    if (!global.THREE) return false;
    try {
      const testCanvas = document.createElement('canvas');
      return !!(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl'));
    } catch {
      return false;
    }
  }

  function make2DCharacterTexture(opts) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 280;
    const ctx = c.getContext('2d');

    const { name, color, accessory, avatarImg, bubble, isSelf } = opts;

    // Ground shadow
    ctx.fillStyle = isSelf ? 'rgba(52,76,58,0.34)' : 'rgba(20,25,20,0.26)';
    ctx.beginPath();
    ctx.ellipse(128, 224, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2D Character Body (chibi medieval tunic)
    ctx.fillStyle = color || '#4a7c59';
    ctx.beginPath();
    ctx.roundRect(96, 148, 64, 62, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Belt
    ctx.fillStyle = '#5c4028';
    ctx.fillRect(98, 182, 60, 8);
    ctx.fillStyle = '#e0bd79';
    ctx.fillRect(122, 181, 12, 10);

    // 2D Head / Profile Picture
    const hr = 36;
    const hx = 128;
    const hy = 122;
    if (avatarImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(avatarImg, hx - hr, hy - hr, hr * 2, hr * 2);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fde6cd';
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(32,37,31,0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Eyes & smile
      ctx.fillStyle = '#252924';
      ctx.beginPath();
      ctx.arc(hx - 12, hy - 2, 4, 0, Math.PI * 2);
      ctx.arc(hx + 12, hy - 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(235,120,115,0.45)';
      ctx.beginPath();
      ctx.arc(hx - 19, hy + 8, 5, 0, Math.PI * 2);
      ctx.arc(hx + 19, hy + 8, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Accessory
    if (accessory === 'sprout') {
      ctx.strokeStyle = '#4f8259';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(hx, hy - hr);
      ctx.quadraticCurveTo(hx + 6, hy - hr - 16, hx + 16, hy - hr - 16);
      ctx.stroke();
      ctx.fillStyle = '#6db577';
      ctx.beginPath();
      ctx.ellipse(hx + 16, hy - hr - 16, 11, 6, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (accessory === 'halo') {
      ctx.strokeStyle = '#f6c453';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(hx, hy - hr - 10, 22, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (accessory === 'cap') {
      ctx.fillStyle = color || '#344c3a';
      ctx.beginPath();
      ctx.arc(hx, hy - 8, hr + 2, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(hx - 6, hy - 14, 46, 8);
    } else if (accessory === 'ribbon') {
      ctx.fillStyle = '#e56b6f';
      ctx.beginPath();
      ctx.ellipse(hx - 10, hy - hr - 2, 10, 6, -0.3, 0, Math.PI * 2);
      ctx.ellipse(hx + 10, hy - hr - 2, 10, 6, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nameplate
    ctx.font = '700 20px system-ui, -apple-system, sans-serif';
    const label = String(name || '여행자').slice(0, 22);
    const tw = Math.min(236, ctx.measureText(label).width + 26);
    ctx.fillStyle = isSelf ? 'rgba(52,76,58,0.92)' : 'rgba(255,254,250,0.92)';
    ctx.beginPath();
    ctx.roundRect(128 - tw * 0.5, 236, tw, 32, 14);
    ctx.fill();
    ctx.fillStyle = isSelf ? '#ffffff' : '#20251f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 252, tw - 14);

    // Speech bubble
    if (bubble) {
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      const bText = String(bubble).slice(0, 24);
      const bw = Math.min(238, ctx.measureText(bText).width + 26);
      ctx.fillStyle = 'rgba(255,255,255,0.97)';
      ctx.strokeStyle = 'rgba(32,37,31,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(128 - bw * 0.5, 16, bw, 36, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#20251f';
      ctx.fillText(bText, 128, 34, bw - 16);
    }

    const tex = new global.THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function create(stageEl, options = {}) {
    const THREE = global.THREE;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'selah-3d-canvas';
    renderer.domElement.setAttribute('aria-label', '셀라 로우 폴리 중세 마을 3D 공간');

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);

    // Warm medieval daylight
    const hemiLight = new THREE.HemisphereLight(0xfff7e6, 0x5c7258, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 0.95);
    sunLight.position.set(8, 14, 9);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    const worldGroup = new THREE.Group();
    const dynamicGroup = new THREE.Group();
    const actorGroup = new THREE.Group();
    scene.add(worldGroup);
    scene.add(dynamicGroup);
    scene.add(actorGroup);

    const mat = (hex, opts = {}) => new THREE.MeshStandardMaterial({
      color: hex,
      flatShading: true,
      roughness: opts.roughness ?? 0.85,
      metalness: opts.metalness ?? 0.05,
      ...opts
    });

    const groundMeshes = [];
    const staticClickableMeshes = [];
    const dynamicClickableMeshes = [];

    function addLowPolyBox(parent, x, y, z, sx, sy, sz, color, shadow = true) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat(color));
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    }

    function addMedievalCottage(parent, x, z, scale = 1, roofColor = 0xb55d47, action = null) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(scale);

      // Stone foundation + timber walls
      addLowPolyBox(g, 0, 0.15, 0, 1.9, 0.3, 1.7, 0x8b867e);
      addLowPolyBox(g, 0, 0.85, 0, 1.7, 1.1, 1.5, 0xf2e7d3);
      // Timber beams
      addLowPolyBox(g, -0.82, 0.85, 0.72, 0.12, 1.12, 0.12, 0x5e432d);
      addLowPolyBox(g, 0.82, 0.85, 0.72, 0.12, 1.12, 0.12, 0x5e432d);
      // Warm door & glowing windows
      addLowPolyBox(g, 0, 0.65, 0.76, 0.42, 0.72, 0.06, 0x6b472c);
      addLowPolyBox(g, -0.48, 0.9, 0.76, 0.26, 0.26, 0.06, 0xffd56b);
      addLowPolyBox(g, 0.48, 0.9, 0.76, 0.26, 0.26, 0.06, 0xffd56b);

      // Low-poly pitched roof (4-sided cone rotated 45 deg)
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.05, 4), mat(roofColor));
      roof.position.set(0, 1.88, 0);
      roof.rotation.y = Math.PI * 0.25;
      roof.castShadow = true;
      g.add(roof);

      // Chimney
      addLowPolyBox(g, 0.55, 2.0, -0.35, 0.26, 0.7, 0.26, 0x7d7770);

      if (action) {
        g.traverse((child) => {
          if (child.isMesh) {
            child.userData.onClick = action;
            staticClickableMeshes.push(child);
          }
        });
      }
      parent.add(g);
      return g;
    }

    function addMedievalChapel(parent, x, z) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      addLowPolyBox(g, 0, 0.95, 0, 2.1, 1.9, 2.5, 0xe8dfd0);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.25, 4), mat(0x52677a));
      roof.position.set(0, 2.5, 0);
      roof.rotation.y = Math.PI * 0.25;
      roof.castShadow = true;
      g.add(roof);
      // Bell tower spire
      addLowPolyBox(g, 0, 2.3, 0.75, 0.75, 1.3, 0.75, 0xd8cfc0);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.15, 4), mat(0x3c5266));
      spire.position.set(0, 3.5, 0.75);
      spire.rotation.y = Math.PI * 0.25;
      spire.castShadow = true;
      g.add(spire);
      addLowPolyBox(g, 0, 0.68, 1.27, 0.52, 0.95, 0.08, 0x5c3e26);
      parent.add(g);
    }

    function addWatchtower(parent, x, z, action = null) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.88, 2.5, 6), mat(0x9a958c));
      tower.position.set(0, 1.25, 0);
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.0, 6), mat(0x4a6b53));
      cap.position.set(0, 2.95, 0);
      cap.castShadow = true;
      g.add(cap);
      if (action) {
        g.traverse((c) => { if (c.isMesh) { c.userData.onClick = action; staticClickableMeshes.push(c); } });
      }
      parent.add(g);
    }

    function addLowPolyPineTree(parent, x, z, scale = 1, blossom = false) {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(scale);

      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.8, 5), mat(0x6e4b32));
      trunk.position.y = 0.4;
      trunk.castShadow = true;
      g.add(trunk);

      const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.1, 6), mat(0x467850));
      c1.position.y = 1.15;
      c1.castShadow = true;
      g.add(c1);

      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.95, 6), mat(0x589162));
      c2.position.y = 1.72;
      c2.castShadow = true;
      g.add(c2);

      if (blossom) {
        const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), mat(0xf4b6c2));
        b1.position.set(0.28, 1.45, 0.22);
        g.add(b1);
        const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), mat(0xf7d07a));
        b2.position.set(-0.24, 1.85, -0.18);
        g.add(b2);
      }

      parent.add(g);
    }

    function buildStaticWorld(mode) {
      worldGroup.clear();
      staticClickableMeshes.length = 0;
      groundMeshes.length = 0;

      // Floating low-poly earth & grass base
      addLowPolyBox(worldGroup, 0, -0.45, 0, 13.0, 0.7, 13.0, 0x735b46, false);
      const meadow = addLowPolyBox(worldGroup, 0, -0.05, 0, 12.6, 0.16, 12.6, mode === 'my-space' ? 0x8db67b : 0x9ac088, false);
      groundMeshes.push(meadow);

      // Medieval cobblestone crossroad paths
      addLowPolyBox(worldGroup, 0, 0.04, 0, 11.2, 0.05, 1.35, 0xc4bca8, false);
      addLowPolyBox(worldGroup, 0, 0.04, 0, 1.35, 0.05, 11.2, 0xc4bca8, false);

      if (mode === 'my-space') {
        addMedievalCottage(worldGroup, -3.5, 3.0, 1.0, 0xb85d43);
        addWatchtower(worldGroup, 3.9, 1.6, () => options.onOpenCommunity?.());
      } else {
        // Medieval village plaza buildings
        addMedievalChapel(worldGroup, -3.9, -3.6);
        addMedievalCottage(worldGroup, 3.8, -3.4, 0.95, 0xb85d43);
        addMedievalCottage(worldGroup, -4.0, 3.4, 0.88, 0x5c7b99);
        addWatchtower(worldGroup, 4.1, 3.4, () => options.onOpenGame?.());

        // Central stone well / campfire
        const well = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.45, 8), mat(0x9a958c));
        well.position.set(0, 0.22, 0);
        well.castShadow = true;
        worldGroup.add(well);
        const water = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.38, 8), mat(0x4ea8de));
        water.position.set(0, 0.25, 0);
        worldGroup.add(water);
      }
    }

    function rebuildDynamicWorld(mode, state) {
      dynamicGroup.clear();
      dynamicClickableMeshes.length = 0;
      const detox = state.detoxStats || { stageCount: 0, days: 0, active: false, growthLevel: 0 };
      const attendance = Number(state.attendanceCount) || 0;

      // Growing trees & medieval farm plots
      const treeScale = Math.min(1.6, 0.9 + attendance * 0.03 + detox.stageCount * 0.07);
      addLowPolyPineTree(dynamicGroup, 0.3, -2.1, treeScale, attendance >= 3 || detox.stageCount >= 2);
      addLowPolyPineTree(dynamicGroup, -4.4, -0.9, 0.95 + detox.stageCount * 0.05, detox.stageCount >= 1);
      addLowPolyPineTree(dynamicGroup, 4.4, -1.2, 0.9 + detox.stageCount * 0.05, true);
      if (detox.stageCount >= 2) addLowPolyPineTree(dynamicGroup, 2.2, -4.3, 0.95, detox.stageCount >= 4);
      if (detox.stageCount >= 4) addLowPolyPineTree(dynamicGroup, -1.9, -4.4, 1.0, true);

      // Farm plots (밭)
      const plots = [[-2.5, -1.5], [-1.3, -1.5], [-2.5, -2.7], [-1.3, -2.7], [-2.4, 1.8]];
      for (let i = 0; i < plots.length; i++) {
        const [px, pz] = plots[i];
        const unlocked = i < detox.stageCount || (i === 0 && detox.active);
        addLowPolyBox(dynamicGroup, px, 0.08, pz, 0.95, 0.1, 0.85, unlocked ? 0x6b4a33 : 0x9e8f7e);
        if (unlocked) {
          const lush = Math.min(1.35, 0.8 + detox.growthLevel * 0.04);
          const crop1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 * lush, 0), mat(0x69b05c));
          crop1.position.set(px - 0.18, 0.24 * lush, pz);
          dynamicGroup.add(crop1);
          const crop2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * lush, 0), mat(0x88c973));
          crop2.position.set(px + 0.18, 0.22 * lush, pz + 0.12);
          dynamicGroup.add(crop2);
          if (detox.growthLevel >= 4) {
            const flower = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat(i % 2 === 0 ? 0xf6c453 : 0xf4a2b8));
            flower.position.set(px, 0.32 * lush, pz - 0.1);
            dynamicGroup.add(flower);
          }
        }
      }

      // Detox Shield Monument
      const pillarH = detox.uninstalled ? 0.45 : Math.min(1.7, 0.5 + detox.days * 0.05 + detox.stageCount * 0.12);
      const pillarColor = detox.uninstalled ? 0xb84a4a : (detox.active ? 0x3c6e71 : 0x9aa39b);
      const orbColor = detox.uninstalled ? 0xe06c75 : (detox.active ? 0x5bc0be : 0xb7bfb8);
      addLowPolyBox(dynamicGroup, -1.6, pillarH * 0.5, 1.5, 0.44, pillarH, 0.44, pillarColor);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), mat(orbColor));
      orb.position.set(-1.6, pillarH + 0.3, 1.5);
      dynamicGroup.add(orb);

      // Town Wooden Notice Board (기도제목 · 메모 게시판)
      const bx = mode === 'my-space' ? 2.1 : 0;
      const bz = mode === 'my-space' ? -2.1 : -3.7;
      const boardGroup = new THREE.Group();
      boardGroup.position.set(bx, 0, bz);
      addLowPolyBox(boardGroup, -0.95, 0.8, 0, 0.15, 1.6, 0.15, 0x5e412a);
      addLowPolyBox(boardGroup, 0.95, 0.8, 0, 0.15, 1.6, 0.15, 0x5e412a);
      addLowPolyBox(boardGroup, 0, 1.15, 0, 2.25, 1.2, 0.14, 0x8c6239);
      addLowPolyBox(boardGroup, 0, 1.15, 0.06, 2.0, 0.96, 0.06, 0xd9be94);
      const notes = Array.isArray(state.wallNotes) ? state.wallNotes.slice(0, 6) : [];
      const fallbackColors = [0xfff3b0, 0xd8f3dc, 0xe0f2fe, 0xfce7f3];
      for (let i = 0; i < Math.max(2, notes.length); i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const parsed = notes[i]?.color ? parseInt(String(notes[i].color).replace('#', ''), 16) : NaN;
        const colHex = Number.isFinite(parsed) ? parsed : fallbackColors[i % fallbackColors.length];
        addLowPolyBox(boardGroup, -0.58 + col * 0.58, 1.35 - row * 0.42, 0.11, 0.4, 0.32, 0.04, colHex, false);
      }
      boardGroup.traverse((c) => {
        if (c.isMesh) {
          c.userData.onClick = () => options.onOpenBoard?.();
          dynamicClickableMeshes.push(c);
        }
      });
      dynamicGroup.add(boardGroup);
    }

    const spritePool = new Map();
    function sync2DCharacters(player, actors, state, getAvatarImg) {
      const keep = new Set();

      const upsert = (key, data) => {
        keep.add(key);
        let entry = spritePool.get(key);
        const sig = `${data.name}|${data.color}|${data.accessory}|${data.avatarSrc || ''}|${data.avatarImg ? 1 : 0}|${data.bubble || ''}`;
        if (!entry) {
          const tex = make2DCharacterTexture(data);
          const spMat = new THREE.SpriteMaterial({ map: tex, transparent: true });
          const sprite = new THREE.Sprite(spMat);
          sprite.scale.set(1.55, 1.7, 1);
          actorGroup.add(sprite);
          entry = { sprite, sig, data };
          spritePool.set(key, entry);
        } else if (entry.sig !== sig) {
          entry.sprite.material.map?.dispose();
          entry.sprite.material.map = make2DCharacterTexture(data);
          entry.sprite.material.needsUpdate = true;
          entry.sig = sig;
        }
        entry.sprite.position.set(data.x, 0.88 + data.bob, data.z);
        entry.sprite.userData.onClick = data.onClick || null;
      };

      upsert('__self__', {
        x: player.x,
        z: player.z,
        bob: Math.abs(Math.sin(player.walkPhase)) * 0.08,
        name: state.selfLabel,
        color: state.selfColor,
        accessory: state.selfAccessory,
        avatarSrc: state.selfAvatar,
        avatarImg: getAvatarImg(state.selfAvatar),
        bubble: state.selfBubble,
        isSelf: true
      });

      for (const a of actors) {
        upsert(a.username, {
          x: a.x,
          z: a.z,
          bob: Math.abs(Math.sin(a.walkPhase)) * 0.08,
          name: a.displayLabel,
          color: a.color,
          accessory: a.accessory,
          avatarSrc: a.avatarSrc,
          avatarImg: getAvatarImg(a.avatarSrc),
          bubble: a.liveBubble,
          isSelf: false,
          onClick: a.onClick
        });
      }

      for (const [k, entry] of spritePool.entries()) {
        if (!keep.has(k)) {
          actorGroup.remove(entry.sprite);
          entry.sprite.material.map?.dispose();
          entry.sprite.material.dispose();
          spritePool.delete(k);
        }
      }
    }

    const raycaster = new THREE.Raycaster();
    function pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      const actorSprites = Array.from(spritePool.values(), (e) => e.sprite);
      const hitObjects = raycaster.intersectObjects([...staticClickableMeshes, ...dynamicClickableMeshes, ...actorSprites], false);
      if (hitObjects.length && typeof hitObjects[0].object.userData.onClick === 'function') {
        hitObjects[0].object.userData.onClick();
        return { kind: 'object' };
      }
      const hitGround = raycaster.intersectObjects(groundMeshes, false);
      if (hitGround.length) {
        return {
          kind: 'ground',
          x: Math.max(-5.2, Math.min(5.2, hitGround[0].point.x)),
          z: Math.max(-5.2, Math.min(5.2, hitGround[0].point.z))
        };
      }
      return null;
    }

    function renderFrame(camState) {
      const rect = stageEl.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(300, Math.round(rect.height));
      if (renderer.domElement.width !== w || renderer.domElement.height !== h) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const dist = 13.5 / Math.max(0.65, camState.zoom);
      const cx = camState.targetX + Math.sin(camState.yaw) * Math.cos(camState.pitch) * dist;
      const cy = Math.sin(camState.pitch) * dist + 1.2;
      const cz = camState.targetZ + Math.cos(camState.yaw) * Math.cos(camState.pitch) * dist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(camState.targetX, 0.55, camState.targetZ);
      renderer.render(scene, camera);
    }

    function dispose() {
      for (const entry of spritePool.values()) {
        entry.sprite.material.map?.dispose();
        entry.sprite.material.dispose();
      }
      spritePool.clear();
      renderer.dispose();
    }

    return {
      domElement: renderer.domElement,
      buildStaticWorld,
      rebuildDynamicWorld,
      sync2DCharacters,
      pick,
      renderFrame,
      dispose
    };
  }

  global.SelahMedievalVillage3D = { isSupported, create };
})(window);
