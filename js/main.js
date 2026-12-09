/* 祝福树 · 场景与交互 */
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});

  const stage = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x02060d, 1);
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 300);

  /* ---------- 树 ---------- */
  const tree = OT.buildTree();
  scene.add(tree.points);
  scene.add(tree.clusters);

  const topStar = OT.buildStar();
  topStar.position.set(0, OT.TREE.H * 0.5 + 0.18, 0);
  scene.add(topStar);

  const stars = OT.buildStars(1400);
  scene.add(stars);

  const snow = OT.buildSnow(2200);
  scene.add(snow);

  /* ---------- 树下银河 ---------- */
  const galaxy = OT.buildGalaxy(72000);
  scene.add(galaxy);
  const noFade = /[?&]fade=0/.test(location.search);

  /* ---------- 相机 ---------- */
  const cam = {
    yaw: 0, yawTarget: 0,
    pitch: 0.16, pitchTarget: 0.16,
    dist: 16.0, distTarget: 16.0,
    auto: true, autoT: 0,
  };

  let dragging = false, lastX = 0, lastY = 0;

  function onDown(e) {
    dragging = true;
    cam.auto = false;
    const p = e.touches ? e.touches[0] : e;
    lastX = p.clientX; lastY = p.clientY;
  }
  function onMove(e) {
    if (!dragging) return;
    const p = e.touches ? e.touches[0] : e;
    const dx = p.clientX - lastX;
    const dy = p.clientY - lastY;
    lastX = p.clientX; lastY = p.clientY;
    cam.yawTarget -= dx * 0.0042;
    cam.pitchTarget = Math.max(-0.15, Math.min(0.72, cam.pitchTarget + dy * 0.0024));
    if (e.cancelable) e.preventDefault();
  }
  function onUp() { dragging = false; }

  renderer.domElement.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  renderer.domElement.addEventListener('touchstart', onDown, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onUp);

  renderer.domElement.addEventListener('wheel', (e) => {
    cam.distTarget = Math.max(8.5, Math.min(22, cam.distTarget + e.deltaY * 0.008));
    e.preventDefault();
  }, { passive: false });

  /* ---------- 祝福 ---------- */
  const WISH_Z = 4.9;
  const wishes = [];
  const MAX_ALIVE = 3;
  let usedClusters = 0;
  let totalWishes = 0;

  const countEl = document.getElementById('count');
  const wcountEl = document.getElementById('wcount');
  const FAST = new URLSearchParams(location.search).has('fast');
  const DBG = new URLSearchParams(location.search).has('dbg');

  /* ---------- 愿望清单：本地存档 ---------- */
  const WKEY = 'ot.wishes.v1';
  let wishList = [];
  try {
    const raw = localStorage.getItem(WKEY);
    const arr = raw ? JSON.parse(raw) : null;
    if (Array.isArray(arr)) {
      wishList = arr.filter((w) => w && typeof w.text === 'string' && w.text).slice(-400);
    }
  } catch (e) { wishList = []; }

  function saveWishes() {
    try { localStorage.setItem(WKEY, JSON.stringify(wishList)); } catch (e) {}
  }

  const panelEl = document.getElementById('wishPanel');
  const maskEl = document.getElementById('wpMask');
  const listEl = document.getElementById('wpList');
  const sumEl = document.getElementById('wpSum');
  const clearBtn = document.getElementById('wpClear');
  let panelOpen = false;

  function ago(ts) {
    const m = Math.max(0, Date.now() - ts) / 60000;
    if (m < 1) return '刚刚';
    if (m < 60) return Math.floor(m) + ' 分钟前';
    if (m < 1440) return Math.floor(m / 60) + ' 小时前';
    if (m < 43200) return Math.floor(m / 1440) + ' 天前';
    const d = new Date(ts);
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  function renderList() {
    const items = wishList.slice().sort((a, b) => b.ts - a.ts);
    listEl.innerHTML = '';
    if (!items.length) {
      const li = document.createElement('li');
      li.className = 'wp-empty';
      li.textContent = '还没有愿望\n写下第一句，看它落进树里';
      listEl.appendChild(li);
      sumEl.textContent = '共 0 句';
      clearBtn.disabled = true;
      return;
    }
    clearBtn.disabled = false;
    sumEl.textContent = '共 ' + items.length + ' 句 · 最早 ' + ago(items[items.length - 1].ts);
    for (let i = 0; i < items.length; i++) {
      const w = items[i];
      const li = document.createElement('li');
      li.className = 'wp-item';
      li.style.animationDelay = Math.min(i, 12) * 34 + 'ms';
      const t = document.createElement('div');
      t.className = 'wp-item-text';
      t.textContent = w.text;
      const meta = document.createElement('div');
      meta.className = 'wp-item-meta';
      meta.textContent = ago(w.ts) + ' · 点一下再升一次';
      li.appendChild(t);
      li.appendChild(meta);
      li.addEventListener('click', () => replay(w.text));
      listEl.appendChild(li);
    }
  }

  function openPanel() {
    if (panelOpen) return;
    panelOpen = true;
    renderList();
    panelEl.classList.add('on');
    maskEl.classList.add('on');
    panelEl.setAttribute('aria-hidden', 'false');
    document.body.classList.remove('hud-off');
  }

  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    panelEl.classList.remove('on');
    maskEl.classList.remove('on');
    panelEl.setAttribute('aria-hidden', 'true');
  }

  function replay(text) {
    if (OT.GIFT && OT.GIFT.active()) { closePanel(); return; }
    if (wishes.length >= MAX_ALIVE) return;   // 天上太挤，等一会儿再点
    addWish(text, { ghost: true });
    closePanel();
  }

  totalWishes = wishList.length;   // 刷新之后数字接着算
  wcountEl.textContent = totalWishes + ' 句祝福';

  wcountEl.addEventListener('click', openPanel);
  const wpTagEl = document.getElementById('wpTag');
  wpTagEl.addEventListener('click', openPanel);
  wpTagEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPanel(); }
  });
  wcountEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPanel(); }
  });
  document.getElementById('wpClose').addEventListener('click', closePanel);
  maskEl.addEventListener('click', closePanel);
  clearBtn.addEventListener('click', () => {
    if (!wishList.length) return;
    if (!window.confirm('清空愿望清单？树上的光会跟着慢慢暗下去')) return;
    wishList = [];
    saveWishes();
    totalWishes = 0;
    wcountEl.textContent = '0 句祝福';
    usedClusters = 0;
    nextLit = 0;
    fillTarget = 0;
    renderList();
  });

  // 树的"生长度"：0 空 1 满。uFill 走到哪个序号，那段点就长出来。
  const LIT0 = Math.min(1, Math.max(0, parseFloat(new URLSearchParams(location.search).get('lit') || '0') || 0));
  let fillTarget = LIT0;
  let nextLit = LIT0;   // 下一句该点亮的那一小段的起点；只增不退，几句并行也不打架
  let snapDone = false;
  const CHUNK = 1 / 60;   // 一句祝福点亮六十分之一棵树，攒够六十句才填满

  // 存在本地的愿望，刷新之后树也照着亮回来
  fillTarget = Math.max(fillTarget, Math.min(1, wishList.length * CHUNK));
  nextLit = Math.max(nextLit, fillTarget);

  /* 把树的点位按落位序号分箱，好在"即将长出来的那一段"里取落点 */
  const TREE_BINS = (function () {
    const posArr = tree.points.geometry.attributes.position.array;
    const ordArr = tree.points.geometry.attributes.aOrder.array;
    const NB = 100;
    const bins = [];
    for (let i = 0; i < NB; i++) bins.push([]);
    for (let i = 0; i < ordArr.length; i++) {
      let b = Math.floor(ordArr[i] * NB);
      if (b < 0) b = 0;
      if (b > NB - 1) b = NB - 1;
      bins[b].push(i);
    }
    return { bins, posArr, NB };
  })();

  // 从 [a, b) 这一段里取 n 个落点 —— 文字散开后正好落在这批坐标上
  function sampleRange(a, b, n) {
    const { bins, posArr, NB } = TREE_BINS;
    const pool = [];
    const i0 = Math.max(0, Math.floor(a * NB));
    const i1 = Math.min(NB - 1, Math.ceil(b * NB) - 1);
    for (let i = i0; i <= i1; i++) {
      const arr = bins[i];
      for (let j = 0; j < arr.length; j++) pool.push(arr[j]);
    }
    const out = new Float32Array(n * 3);
    if (!pool.length) return out;
    for (let i = 0; i < n; i++) {
      const k = pool[(Math.random() * pool.length) | 0];
      out[i * 3] = posArr[k * 3];
      out[i * 3 + 1] = posArr[k * 3 + 1];
      out[i * 3 + 2] = posArr[k * 3 + 2];
    }
    return out;
  }

  function lightCluster() {
    const i = usedClusters % OT.TREE.CLUSTERS;
    usedClusters++;
    tree.birth[i] = performance.now() / 1000;
    return i;
  }

  const TIP_TEXT = '写下你的祝福';

  function addWish(text, opt) {
    const o = opt || {};
    const isTip = !!o.tip;
    // 位置：树前下方的空处，按已有数量往上错开；提示固定用最下面那个位置
    const lift = isTip ? 0 : wishes.filter((w) => !w.tip).length * 0.62;
    const pos = new THREE.Vector3(0, -1.75 + lift, WISH_Z);

    // 这一句要长出来的那一撮树点。提示只借用已亮区域尾巴上的一小撮，
    // 不推进 nextLit —— 不然点几次提示，树就偷偷长高了。
    let litFrom, litTo;
    if (isTip) {
      litFrom = Math.max(0, Math.min(1 - CHUNK, nextLit - CHUNK));
      litTo = litFrom + CHUNK;
    } else {
      litFrom = nextLit;
      litTo = Math.min(1, litFrom + CHUNK);
      nextLit = litTo;
    }
    const targets = sampleRange(litFrom, litTo, 1500);

    // 提示字少，用更密的采样，免得点太散看不清
    const mesh = OT.makeWish(text.trim(), pos, targets, o.sample || (isTip ? { maxPoints: 26000, maxWidth: 5.6 } : null));
    if (!mesh) return false;

    mesh.position.copy(pos);

    scene.add(mesh);
    lightCluster();

    wishes.push({
      mesh, t0: performance.now(), tip: isTip,
      phase: 'in',
      inMs: o.inMs || (FAST ? 400 : 1050),
      holdMs: o.holdMs || (FAST ? 500 : 2300),
      mergeMs: o.mergeMs || (FAST ? 6000 : 1900),
      litFrom, litTo, lit: false,
    });

    if (!isTip && !o.ghost) {
      totalWishes++;
      wcountEl.textContent = totalWishes + ' 句祝福';
      wishList.push({ text: text.trim(), ts: Date.now() });
      saveWishes();
      if (panelOpen) renderList();
    }
    return true;
  }

  function updateWishes(now) {
    /* 彩蛋进行中，飘着的祝福交给彩蛋一起收，别各自动 */
    if (OT.GIFT && OT.GIFT.active()) return;
    for (let i = wishes.length - 1; i >= 0; i--) {
      const w = wishes[i];
      const age = now - w.t0;
      const u = w.mesh.material.uniforms;

      if (w.phase === 'in') {
        u.uProgress.value = Math.min(1, age / w.inMs);
        if (age >= w.inMs) { w.phase = 'hold'; w.t0 = now; }
      } else if (w.phase === 'hold') {
        u.uProgress.value = 1;
        if (age >= w.holdMs) { w.phase = 'merge'; w.t0 = now; }
      } else if (w.phase === 'merge') {
        u.uProgress.value = 1;
        const k = Math.min(1, age / w.mergeMs);
        u.uMerge.value = k;
        // 粒子往树上飞的过程中，树上这段点才跟着亮；飞到哪儿亮到哪儿
        fillTarget = Math.max(fillTarget, w.litFrom + (w.litTo - w.litFrom) * k);
        if (k >= 1) {
          // 落定的光不撤走，就地化开融进树里，再交给树点接管
          w.phase = 'fade'; w.t0 = now;
        }
      } else if (w.phase === 'fade') {
        u.uProgress.value = 1;
        u.uMerge.value = 1;
        const f = Math.min(1, age / (w.fadeMs || 420));
        u.uFade.value = 1 - f;
        if (f >= 1) {
          scene.remove(w.mesh);
          w.mesh.geometry.dispose();
          w.mesh.material.dispose();
          wishes.splice(i, 1);
          lightCluster();   // 融进去的那一刻，树上再亮一簇
        }
      }
      u.uTime.value = now / 1000;
    }
  }

  /* ---------- 提示 ---------- */
  const helpBtn = document.getElementById('help');
  helpBtn.addEventListener('click', () => {
    if (wishes.some((w) => w.tip)) return;   // 上一个提示还在飞，别叠在一起
    addWish(TIP_TEXT, { tip: true, inMs: FAST ? 450 : 1000, holdMs: FAST ? 700 : 2100 });
  });

  /* ---------- 背景音乐 ---------- */
  const bgm = document.getElementById('bgm');
  const musicBtn = document.getElementById('music');
  const BGM_VOL = 0.45;
  let bgmOn = false;
  let fading = 0;
  bgm.volume = 0;

  function fadeIn() {
    cancelAnimationFrame(fading);
    const step = () => {
      bgm.volume = Math.min(BGM_VOL, bgm.volume + 0.012);
      if (bgm.volume < BGM_VOL) fading = requestAnimationFrame(step);
    };
    step();
  }

  function fadeOut() {
    cancelAnimationFrame(fading);
    const step = () => {
      bgm.volume = Math.max(0, bgm.volume - 0.03);
      if (bgm.volume > 0) fading = requestAnimationFrame(step);
      else bgm.pause();
    };
    step();
  }

  function startBgm() {
    const p = bgm.play();
    if (p && p.catch) p.catch(() => {});
  }

  bgm.addEventListener('playing', () => {
    bgmOn = true;
    musicBtn.classList.add('on');
    musicBtn.setAttribute('aria-label', '关闭背景音乐');
    fadeIn();
  });

  musicBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (bgmOn) {
      bgmOn = false;
      musicBtn.classList.remove('on');
      musicBtn.setAttribute('aria-label', '播放背景音乐');
      fadeOut();
    } else {
      startBgm();   // 浏览器必须先有过用户操作，点击就是操作
    }
  });

  // 第一次点页面 / 按键就开始放，不用等用户找到小按钮
  ['pointerdown', 'keydown'].forEach((ev) => {
    window.addEventListener(ev, (e) => {
      if (e.target && e.target.closest && e.target.closest('#music')) return;
      if (!bgmOn && !bgm.dataset.stopped) startBgm();
    });
  });
  bgm.addEventListener('pause', () => { if (!bgmOn) bgm.dataset.stopped = '1'; });

  /* ---------- 表单 ---------- */
  const form = document.getElementById('composer');
  const input = document.getElementById('wish');

  /* 彩蛋：输入「白至」，全场粒子归心 → 亮球 → 大爆炸 → 粒子成字 */
  let dbgEl = null;
  function startGift() {
    if (!OT.GIFT || OT.GIFT.active()) return;
    /* 眼前有多少就收多少：树亮到哪儿就收到哪儿，飘着的祝福也跟着收，不凭空加点 */
    const items = [tree.points, tree.clusters, topStar, stars, snow, galaxy];
    for (const w of wishes) items.push(w.mesh);
    OT.GIFT.start({ scene, camera, cam, items, dbgEl });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (OT.GIFT && OT.GIFT.active()) { input.value = ''; return; }
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    if (text === '白至') {   // 只认这两个字
      input.value = '';
      input.blur();
      startGift();
      return;
    }
    if (wishes.length >= MAX_ALIVE) {
      form.classList.add('full');
      setTimeout(() => form.classList.remove('full'), 620);
      return;
    }
    if (!addWish(text)) return;
    input.value = '';
    input.focus();
  });

  document.getElementById('toggle').addEventListener('click', () => {
    document.body.classList.toggle('hud-off');
    if (document.body.classList.contains('hud-off')) input.blur();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (panelOpen) { closePanel(); return; }
      document.body.classList.toggle('hud-off');
    }
  });

  /* ---------- 循环 ---------- */
  let prev = performance.now();

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // 竖屏（手机）视野窄，镜头拉远一点，免得锥形树底贴着屏幕两边
    const a = camera.aspect;
    cam.distTarget = a >= 1 ? 16.0 : 16.0 * Math.min(1.35, 1 + (1 - a) * 0.42);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    const t = now / 1000;

    if (cam.auto) {
      cam.autoT += dt;
      cam.yawTarget = Math.sin(cam.autoT * 0.14) * 0.36;
      cam.pitchTarget = 0.16 + Math.sin(cam.autoT * 0.09) * 0.03;
    }

    cam.yaw += (cam.yawTarget - cam.yaw) * Math.min(1, dt * 4);
    cam.pitch += (cam.pitchTarget - cam.pitch) * Math.min(1, dt * 4);
    cam.dist += (cam.distTarget - cam.dist) * Math.min(1, dt * 4);

    const cp = Math.cos(cam.pitch);
    camera.position.set(
      Math.sin(cam.yaw) * cp * cam.dist,
      Math.sin(cam.pitch) * cam.dist + 0.8,
      Math.cos(cam.yaw) * cp * cam.dist
    );
    camera.lookAt(0, -0.55, 0);

    tree.mat.uniforms.uTime.value = t;
    const uf = tree.mat.uniforms.uFill;
    if (!snapDone) { uf.value = fillTarget; snapDone = true; }   // 首帧直接给到存档的亮度，别从零爬
    uf.value += (fillTarget - uf.value) * Math.min(1, dt * 3.0);
    if (DBG) wcountEl.textContent = totalWishes + ' 句祝福 | fill ' + uf.value.toFixed(3) + ' → ' + fillTarget.toFixed(3) + ' | alive ' + wishes.length;
    tree.cmat.uniforms.uFill.value = uf.value;
    tree.cmat.uniforms.uTime.value = t;
    stars.material.uniforms.uTime.value = t;
    snow.material.uniforms.uTime.value = t;
    const gu = galaxy.material.uniforms;
    gu.uTime.value = t;
    gu.uOpacity.value = noFade ? 1 : gu.uOpacity.value + (1.0 - gu.uOpacity.value) * Math.min(1, dt * 0.55);

    const top = 2.35 + Math.sin(t * 1.4) * 0.12;
    if (!(OT.GIFT && OT.GIFT.active())) {
      topStar.material.rotation = Math.sin(t * 0.4) * 0.06;
      topStar.scale.set(top, top, 1);
    }

    updateWishes(now);
    if (OT.GIFT && OT.GIFT.active()) OT.GIFT.update(dt, t);

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // 开场先自己亮一句，免得第一次进来是空的
  const params = new URLSearchParams(location.search);
  const qs = params.get('wish');
  const qn = parseInt(params.get('n') || '0', 10);
  const qlit = params.has('lit');

  setTimeout(() => {
    input.focus();
    if (OT.GIFT && OT.GIFT.active()) return;
    if (!qs && !qn && !qlit) addWish('愿你所愿成真', { inMs: 850, holdMs: 1200, ghost: true });
  }, 900);

  // 调试用：?wish=某某 自动投一句
  if (qs) setTimeout(() => { addWish(qs, { inMs: 850, holdMs: 1400, ghost: true }); }, 260);

  // 调试用：?n=6 连投六句，看树一点点长满
  for (let i = 0; i < qn; i++) {
    setTimeout(() => { addWish('第' + (i + 1) + '句祝福', { ghost: true }); }, 260 + i * 2200);
  }

  // 调试用：?tip=1 自动弹一次提示，方便截图
  if (params.has('tip')) setTimeout(() => { addWish(TIP_TEXT, { tip: true }); }, 600);

  requestAnimationFrame(frame);
})();
