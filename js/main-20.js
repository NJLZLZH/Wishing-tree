/* 祝福树 · 场景与交互 */
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});

  const stage = document.getElementById('stage');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x040b07, 1);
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
    if (OT.WALL && OT.WALL.isOpen()) OT.WALL.close();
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
    if (eggsOn()) { closePanel(); return; }
    if (wishes.length >= MAX_ALIVE) return;   // 天上太挤，等一会儿再点
    addWish(text, { ghost: true });
    closePanel();
  }

  // 留言墙上点一句，也挂到自己这棵树上
  window.addEventListener('wall-pick', (e) => {
    const t = e.detail && e.detail.text;
    if (!t || (eggsOn())) return;
    if (wishes.length >= MAX_ALIVE) return;
    addWish(t, { ghost: true });
  });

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

  /* ---------- 第六十句：圣诞老人从树梢飞过（只放一次，刷新不复现） ---------- */
  let santaFired = false;
  function fireSanta() {
    if (santaFired) return;
    if (!(OT.SANTA && OT.SANTA.ready())) return;
    if (eggsOn()) return;
    if (OT.SANTA.start({ scene: scene, camera: camera, topStar: topStar })) santaFired = true;
  }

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
      // 正好这一句把树填满：等它落定，再请圣诞老人出来
      if (litTo >= 0.999 && litFrom < 0.999) setTimeout(fireSanta, 1400);
    }
    const targets = sampleRange(litFrom, litTo, 1500);

    // 提示字少，用更密的采样，免得点太散看不清
    const mesh = OT.makeWish(text.trim(), pos, targets, o.sample || (isTip ? { maxPoints: 26000, maxWidth: 5.6 } : null));
    if (!mesh) return false;

    mesh.position.copy(pos);

    scene.add(mesh);
    const ci = lightCluster();

    wishes.push({
      mesh, t0: performance.now(), tip: isTip, text: text.trim(),
      phase: 'in', cluster: ci,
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
    if (eggsOn()) return;
    for (let i = wishes.length - 1; i >= 0; i--) {
      const w = wishes[i];
      const age = now - w.t0;
      const u = w.mesh.material.uniforms;

      if (w.phase === 'in') {
        u.uProgress.value = Math.min(1, age / w.inMs);
        if (age >= w.inMs) { w.phase = 'hold'; w.t0 = now; }
      } else if (w.phase === 'hold') {
        u.uProgress.value = 1;
        if (age >= w.holdMs) {
          w.phase = 'merge'; w.t0 = now;
        }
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
    guideOn(true);   // 问号里除了飞一句提示，也把输入条那行小字叫出来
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

  /* 两首轮着放：一首放完自动接下一首，一直转 */
  const TRACKS = [
    ['./audio/bgm.m4a?v=20261215a', './audio/bgm.mp3?v=20261215a'],
    ['./audio/bgm2.m4a?v=20261215a', './audio/bgm2.mp3?v=20261215a'],
  ];
  let trackIdx = 0;
  const canM4a = !!bgm.canPlayType('audio/mp4; codecs="mp4a.40.2"');

  function loadTrack(i) {
    trackIdx = (i + TRACKS.length) % TRACKS.length;
    const t = TRACKS[trackIdx];
    bgm.innerHTML = canM4a
      ? '<source src="' + t[0] + '" type="audio/mp4">'
      : '<source src="' + t[1] + '" type="audio/mpeg">';
    bgm.load();
  }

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

  /* 一首放完，换下一首接着放 */
  bgm.addEventListener('ended', () => {
    loadTrack(trackIdx + 1);
    if (bgmOn) startBgm();
  });

  loadTrack(0);   // 先把第一首摆好，等用户一抬手就放

  /* ---------- 表单 ---------- */
  const form = document.getElementById('composer');
  const input = document.getElementById('wish');

  /* 彩蛋：输入「白至」，全场粒子归心 → 亮球 → 大爆炸 → 粒子成字 */
  function startGift() {
    if (!OT.GIFT || OT.GIFT.active()) return;
    /* 眼前有多少就收多少：树亮到哪儿就收到哪儿，飘着的祝福也跟着收，不凭空加点 */
    const items = [tree.points, tree.clusters, topStar, stars, snow, galaxy];
    for (const w of wishes) items.push(w.mesh);
    OT.GIFT.start({ scene, camera, cam, items });
  }

  /* 彩蛋：输入「致谢人员」，粒子凝成一行行名字，整块往上滚 */
  function startCredits() {
    if (!OT.CREDITS || OT.CREDITS.active()) return;
    OT.CREDITS.start({ scene, camera, cam });
  }

  /* 两个彩蛋占着场子的时候，别让别的东西插进来 */
  function eggsOn() {
    return !!((OT.GIFT && OT.GIFT.active()) || (OT.CREDITS && OT.CREDITS.active()));
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (eggsOn()) { input.value = ''; return; }
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    if (text === '白至') {   // 只认这两个字
      input.value = '';
      input.blur();
      startGift();
      return;
    }
    if (text === '致谢人员') {
      input.value = '';
      input.blur();
      startCredits();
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
  /* 输入条上方那行轻提示：首次进来自己浮上来；点「?」也能再叫出来；只等它自己退场 */
  const guideEl = document.getElementById('guide');
  const GKEY = 'ot.guide.v1';
  let guideDone = false;
  let guideTimer = 0;
  try { guideDone = localStorage.getItem(GKEY) === '1'; } catch (e) {}
  function guideOff() {
    if (guideEl) guideEl.classList.remove('on');
    clearTimeout(guideTimer);
    if (guideDone) return;
    guideDone = true;
    try { localStorage.setItem(GKEY, '1'); } catch (e) {}
  }
  function guideOn(force) {
    if (!guideEl) return;
    if (!force && guideDone) return;
    if (document.body.classList.contains('hud-off')) return;
    guideEl.classList.add('on');
    clearTimeout(guideTimer);
    guideTimer = setTimeout(guideOff, force ? 6500 : 9000);
  }
  if (guideEl && !guideDone) {
    setTimeout(() => { if (!input.value.trim()) guideOn(); }, 1500);
  }

  document.getElementById('toggle').addEventListener('click', () => {
    document.body.classList.toggle('hud-off');
    if (document.body.classList.contains('hud-off')) input.blur();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const cardEl = document.getElementById('cardBox');
      if (cardEl && cardEl.classList.contains('on')) { closeCard(); return; }
      if (OT.WALL && OT.WALL.isOpen()) { OT.WALL.close(); return; }
      if (panelOpen) { closePanel(); return; }
      document.body.classList.toggle('hud-off');
    }
  });

  /* ---------- 祝福卡：把眼前这棵树拍成一张 3:4 的分享图 ---------- */
  const shotBtn = document.getElementById('shot');
  const cardMask = document.getElementById('cardMask');
  const cardBox = document.getElementById('cardBox');
  const cardImg = document.getElementById('cardImg');
  const cardSave = document.getElementById('cardSave');
  const cardClose = document.getElementById('cardClose');
  let cardUrl = null;
  let cardBusy = false;

  const CARD_W = 1080, CARD_H = 1440;
  const CARD_SERIF = '"Kaiti SC","KaiTi","STKaiti","Songti SC","Noto Serif SC",serif';
  const CARD_SANS = '"Segoe UI",system-ui,-apple-system,"PingFang SC",sans-serif';

  /* 四芒星：上下左右四个尖，边往里收一点 */
  function star4(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
    c.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
    c.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
    c.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
    c.closePath();
    c.fill();
  }

  function trackedWidth(c, text, sp) {
    const ch = Array.from(text);
    let w = 0;
    for (let i = 0; i < ch.length; i++) w += c.measureText(ch[i]).width + sp;
    return ch.length ? w - sp : 0;
  }

  /* 手动加字距，画布里的 letterSpacing 靠不住 */
  function drawTracked(c, text, cx, y, sp) {
    const ch = Array.from(text);
    let x = cx - trackedWidth(c, text, sp) / 2;
    c.textAlign = 'left';
    for (let i = 0; i < ch.length; i++) {
      c.fillText(ch[i], x, y);
      x += c.measureText(ch[i]).width + sp;
    }
  }

  function wrapText(c, text, maxW, sp) {
    const ch = Array.from(text);
    const lines = [];
    let cur = '', w = 0;
    for (let i = 0; i < ch.length; i++) {
      const cw = c.measureText(ch[i]).width + (cur ? sp : 0);
      if (cur && w + cw > maxW) { lines.push(cur); cur = ch[i]; w = c.measureText(ch[i]).width; }
      else { cur += ch[i]; w += cw; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* 卡片上那句：优先取正停在半空的那句，其次清单里最后一句 */
  function cardWishText() {
    for (let i = wishes.length - 1; i >= 0; i--) {
      const w = wishes[i];
      if (!w.tip && w.text && w.phase === 'hold') return w.text;
    }
    if (wishList.length) return wishList[wishList.length - 1].text;
    return '愿你所愿成真';
  }

  function paintCard(g) {
    const now = new Date();
    const dstr = now.getFullYear() + '.' + pad2(now.getMonth() + 1) + '.' + pad2(now.getDate());

    /* 四周压暗，让字浮起来 */
    let gr = g.createRadialGradient(CARD_W / 2, 760, 240, CARD_W / 2, 760, 1000);
    gr.addColorStop(0, 'rgba(2,6,13,0)');
    gr.addColorStop(1, 'rgba(2,6,13,.6)');
    g.fillStyle = gr;
    g.fillRect(0, 0, CARD_W, CARD_H);

    gr = g.createLinearGradient(0, 0, 0, 300);
    gr.addColorStop(0, 'rgba(2,6,13,.36)');
    gr.addColorStop(1, 'rgba(2,6,13,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, CARD_W, 300);

    gr = g.createLinearGradient(0, 1180, 0, CARD_H);
    gr.addColorStop(0, 'rgba(2,6,13,0)');
    gr.addColorStop(0.55, 'rgba(2,6,13,.5)');
    gr.addColorStop(1, 'rgba(2,6,13,.8)');
    g.fillStyle = gr;
    g.fillRect(0, 1180, CARD_W, CARD_H - 1180);

    /* 顶上垂一根线，末端挂一颗小星 */
    gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(214,232,255,0)');
    gr.addColorStop(0.4, 'rgba(214,232,255,.3)');
    gr.addColorStop(1, 'rgba(214,232,255,.08)');
    g.strokeStyle = gr;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(540.5, 0);
    g.lineTo(540.5, 64);
    g.stroke();
    g.fillStyle = 'rgba(255,231,192,.9)';
    g.shadowColor = 'rgba(255,204,140,.85)';
    g.shadowBlur = 18;
    star4(g, 540, 78, 9);
    g.shadowBlur = 0;

    g.textBaseline = 'alphabetic';

    /* 抬头 */
    g.fillStyle = 'rgba(168,198,232,.42)';
    g.font = '400 15px ' + CARD_SANS;
    drawTracked(g, 'WISHING TREE  ·  ' + dstr, 540, 132, 6);

    /* 主标题，两侧各一段细线 */
    g.strokeStyle = 'rgba(200,224,255,.14)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(300, 184.5); g.lineTo(452, 184.5);
    g.moveTo(628, 184.5); g.lineTo(780, 184.5);
    g.stroke();
    g.fillStyle = 'rgba(238,246,255,.92)';
    g.font = '400 34px ' + CARD_SERIF;
    g.shadowColor = 'rgba(180,214,255,.35)';
    g.shadowBlur = 16;
    drawTracked(g, '祝 福 树', 540, 197, 4);
    g.shadowBlur = 0;

    /* 第几句 */
    const cnt = wishList.length || totalWishes || 1;
    g.fillStyle = 'rgba(158,188,224,.46)';
    g.font = '400 15px ' + CARD_SANS;
    drawTracked(g, '第 ' + cnt + ' 句祝福', 540, 240, 4);

    /* 正文：一句祝福，最多两行 */
    const text = cardWishText();
    const size = text.length <= 7 ? 78 : (text.length <= 14 ? 64 : 56);
    const sp = size * 0.06;
    g.font = '400 ' + size + 'px ' + CARD_SERIF;
    const lines = wrapText(g, text, 860, sp).slice(0, 2);
    const lh = size * 1.34;
    const blockH = (lines.length - 1) * lh + size;
    const cy = 372;

    const gl = g.createRadialGradient(540, cy, 30, 540, cy, 430);
    gl.addColorStop(0, 'rgba(255,204,148,.14)');
    gl.addColorStop(0.55, 'rgba(255,196,140,.05)');
    gl.addColorStop(1, 'rgba(255,196,140,0)');
    g.fillStyle = gl;
    g.fillRect(80, cy - 330, 920, 660);

    g.fillStyle = 'rgba(247,250,255,.96)';
    g.shadowColor = 'rgba(255,196,132,.5)';
    g.shadowBlur = 28;
    let ty = cy - blockH / 2 + size * 0.8;
    for (let i = 0; i < lines.length; i++) {
      drawTracked(g, lines[i], 540, ty, sp);
      ty += lh;
    }
    g.shadowBlur = 0;

    /* 落款的上一行：圣诞艺术字 */
    g.fillStyle = 'rgba(232,204,146,.68)';
    g.shadowColor = 'rgba(230,201,141,.3)';
    g.shadowBlur = 16;
    g.font = '400 33px ' + CARD_SERIF;
    drawTracked(g, '\u{1D4DC}\u{1D4EE}\u{1D4FB}\u{1D4FB}\u{1D502} \u{1D49E}\u{1D4F1}\u{1D4FB}\u{1D4F2}\u{1D4FC}\u{1D4FD}\u{1D4F6}\u{1D4EA}\u{1D4FC}', 540, 1300, 3.5);
    g.shadowBlur = 0;

    /* 落款 */
    const fb = g.createLinearGradient(0, 1322, 0, 1440);
    fb.addColorStop(0, 'rgba(2,6,13,0)');
    fb.addColorStop(1, 'rgba(2,6,13,.26)');
    g.fillStyle = fb;
    g.fillRect(0, 1322, CARD_W, 118);
    g.fillStyle = 'rgba(158,188,224,.42)';
    g.font = '400 14px ' + CARD_SANS;
    drawTracked(g, 'njlzlzh.dpdns.org   ·   made by 林子涵 and 泡泡', 540, 1388, 2.5);

    /* 落款下面压一条极细金线，两端淡出 */
    (function () {
      const lw = 92, lx = 540 - lw / 2, ly = 1402;
      const lg = g.createLinearGradient(lx, 0, lx + lw, 0);
      lg.addColorStop(0, 'rgba(230,201,141,0)');
      lg.addColorStop(0.5, 'rgba(230,201,141,.32)');
      lg.addColorStop(1, 'rgba(230,201,141,0)');
      g.fillStyle = lg;
      g.fillRect(lx, ly, lw, 1);
    })();

    /* 取景框 + 四角 */
    const IN = 30;
    g.strokeStyle = 'rgba(212,232,255,.13)';
    g.lineWidth = 1;
    g.strokeRect(IN + 0.5, IN + 0.5, CARD_W - IN * 2 - 1, CARD_H - IN * 2 - 1);
    g.strokeStyle = 'rgba(226,240,255,.4)';
    g.beginPath();
    const tick = 26;
    g.moveTo(IN, IN + tick); g.lineTo(IN, IN); g.lineTo(IN + tick, IN);
    g.moveTo(CARD_W - IN - tick, IN); g.lineTo(CARD_W - IN, IN); g.lineTo(CARD_W - IN, IN + tick);
    g.moveTo(IN, CARD_H - IN - tick); g.lineTo(IN, CARD_H - IN); g.lineTo(IN + tick, CARD_H - IN);
    g.moveTo(CARD_W - IN - tick, CARD_H - IN); g.lineTo(CARD_W - IN, CARD_H - IN); g.lineTo(CARD_W - IN, CARD_H - IN - tick);
    g.stroke();
  }

  function buildCard() {
    const cv = document.createElement('canvas');
    cv.width = CARD_W;
    cv.height = CARD_H;
    const g = cv.getContext('2d');

    /* 用专门的机位渲一帧：树压在下半张，上面留出天空写祝福 */
    const pr = renderer.getPixelRatio();
    const aspect0 = camera.aspect;
    const pos0 = camera.position.clone();
    const D = 21.5, cp = Math.cos(cam.pitch);
    /* 卡片分辨率高，点相对变小、看着发干，渲的时候把点放大一点 */
    const pxs = [];
    const seen = [];
    scene.traverse((o) => {
      const u = o.material && o.material.uniforms;
      if (!u || !u.uPixel) return;
      if (seen.indexOf(u.uPixel) >= 0) return;
      seen.push(u.uPixel);
      pxs.push([u.uPixel, u.uPixel.value]);
    });
    renderer.setPixelRatio(1);
    renderer.setSize(CARD_W, CARD_H, false);
    for (let i = 0; i < pxs.length; i++) pxs[i][0].value = pxs[i][1] * 1.55;
    camera.aspect = CARD_W / CARD_H;
    camera.position.set(
      Math.sin(cam.yaw) * cp * D,
      Math.sin(cam.pitch) * D + 0.8,
      Math.cos(cam.yaw) * cp * D
    );
    camera.lookAt(0, 2.04, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    g.drawImage(renderer.domElement, 0, 0, CARD_W, CARD_H);

    /* 还原渲染器，下一帧画面照旧 */
    for (let i = 0; i < pxs.length; i++) pxs[i][0].value = pxs[i][1];
    renderer.setPixelRatio(pr);
    camera.aspect = aspect0;
    resize();
    camera.position.copy(pos0);
    camera.lookAt(0, -0.55, 0);

    paintCard(g);
    return cv;
  }

  function closeCard() {
    if (!cardBox || !cardBox.classList.contains('on')) return;
    cardBox.classList.remove('on');
    cardBox.setAttribute('aria-hidden', 'true');
    if (cardMask) cardMask.classList.remove('on');
    setTimeout(() => {
      if (cardBox.classList.contains('on')) return;
      if (cardUrl) { URL.revokeObjectURL(cardUrl); cardUrl = null; }
      if (cardImg) cardImg.removeAttribute('src');
    }, 440);
  }

  function openCard() {
    if (!cardBox || cardBusy) return;
    cardBusy = true;
    if (shotBtn) shotBtn.classList.add('busy');
    let cv = null;
    try { cv = buildCard(); } catch (e) { cv = null; }
    const show = (url) => {
      if (!url) { cardBusy = false; if (shotBtn) shotBtn.classList.remove('busy'); return; }
      if (cardUrl) URL.revokeObjectURL(cardUrl);
      cardUrl = url;
      if (cardImg) cardImg.src = url;
      if (cardSave) {
        const d = new Date();
        cardSave.href = url;
        cardSave.download = '祝福树-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.png';
      }
      if (cardMask) cardMask.classList.add('on');
      cardBox.classList.add('on');
      cardBox.setAttribute('aria-hidden', 'false');
      cardBusy = false;
      if (shotBtn) shotBtn.classList.remove('busy');
    };
    if (!cv) { show(null); return; }
    if (cv.toBlob) {
      cv.toBlob((b) => { show(b ? URL.createObjectURL(b) : cv.toDataURL('image/png')); }, 'image/png');
    } else {
      show(cv.toDataURL('image/png'));
    }
  }

  if (shotBtn) shotBtn.addEventListener('click', (e) => { e.stopPropagation(); openCard(); });
  if (cardMask) cardMask.addEventListener('click', closeCard);
  if (cardClose) cardClose.addEventListener('click', closeCard);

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
    tree.cmat.uniforms.uFill.value = uf.value;
    tree.cmat.uniforms.uTime.value = t;
    stars.material.uniforms.uTime.value = t;
    snow.material.uniforms.uTime.value = t;
    const gu = galaxy.material.uniforms;
    gu.uTime.value = t;
    gu.uOpacity.value = noFade ? 1 : gu.uOpacity.value + (1.0 - gu.uOpacity.value) * Math.min(1, dt * 0.55);

    const top = 2.35 + Math.sin(t * 1.4) * 0.12;
    if (!(eggsOn())) {
      topStar.material.rotation = Math.sin(t * 0.4) * 0.06;
      topStar.scale.set(top, top, 1);
    }

    updateWishes(now);
    if (OT.GIFT && OT.GIFT.active()) OT.GIFT.update(dt, t);
    if (OT.CREDITS && OT.CREDITS.active()) OT.CREDITS.update(dt, t);
    if (OT.SANTA && OT.SANTA.active()) OT.SANTA.update(dt, t);

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // 开场先自己亮一句，免得第一次进来是空的
  const params = new URLSearchParams(location.search);
  const qlit = params.has('lit');

  /* 调试：?credits 直接放彩蛋；?credits&at=6 表示从第 6 秒钉住不动 */
  if (params.has('credits')) {
    const at = parseFloat(params.get('at')) || 0;
    setTimeout(() => {
      startCredits();
      if (at > 0 && OT.CREDITS) OT.CREDITS.freeze(at);
    }, 400);
  }

  setTimeout(() => {
    input.focus();
    if (eggsOn()) return;
    if (!qlit) addWish('愿你所愿成真', { inMs: 850, holdMs: 1200, ghost: true });
  }, 900);

  requestAnimationFrame(frame);
})();
