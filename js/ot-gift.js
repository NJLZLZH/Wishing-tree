/* 祝福树 · 彩蛋「白至」：
   全场粒子收拢成一颗粒子球 → 停顿两秒 → 宇宙大爆炸 → 粒子凝成两行字 */
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});

  /* 汇聚点：树的胸口位置，正好在镜头看的地方 */
  const CENTER = new THREE.Vector3(0, 0.25, 0);
  const S_MIN = 0.008;    // 收到最小，所有点几乎重合 → 一个极密的亮球
  const S_BOOM = 5.2;     // 炸开放大倍数
  const S_FAR = 10.5;
  const BALL_R = 1.15;    // 粒子球半径（世界单位）

  /* 亮球里各团粒子绕着球心打转的半径 / 转速，做出球内流动感 */
  const ORB_R = 0.22;
  const ORB_SPIN = 1.55;

  const T = {
    collapse: 4.6,   // 收拢：很长一段慢慢吸，最后猛地往里塌
    hold: 2.2,       // 亮球停住，憋一口气
    boom: 1.05,      // 炸开：先顿一下，再轰出去
    gap: 1.0,        // 两行字之间隔一秒
    lineIn: 0.95,    // 单行字凝成的时间
    tail: 3.4,       // 最后一行停留
    back: 2.8,       // 一切归位
  };

  const LINE_T = T.collapse + T.hold + T.boom;

  const LINES = [
    { text: '白至',      y: 0.78, h: 1.02, tint: [1.00, 0.90, 0.72] },
    { text: '圣诞快乐！', y: -0.78, h: 0.92, tint: [1.00, 0.82, 0.60] },
  ];

  const BACK_T = LINES.length * T.gap + T.tail;

  let S = null;          // 运行中的状态
  let GLOW = null;       // 光晕贴图（只造一次）

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const easeIn3 = (x) => x * x * x;
  const easeOut3 = (x) => 1 - Math.pow(1 - x, 3);
  const easeOut4 = (x) => 1 - Math.pow(1 - x, 4);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  function glowTexture() {
    if (GLOW) return GLOW;
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0.00, 'rgba(255,255,250,1)');
    grd.addColorStop(0.10, 'rgba(255,244,205,0.95)');
    grd.addColorStop(0.26, 'rgba(255,212,132,0.50)');
    grd.addColorStop(0.58, 'rgba(255,176,84,0.12)');
    grd.addColorStop(1.00, 'rgba(255,150,40,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);
    GLOW = new THREE.CanvasTexture(c);
    return GLOW;
  }

  /* 炸开时额外撒出去的碎片：一整层实打实的粒子，从球心朝四面八方崩开。
     原来那些粒子被拉到 S_BOOM 倍以后太稀，靠它把「炸」的密度补回来 */
  function makeBurstCloud() {
    const N = 11000;
    const dir = new Float32Array(N * 3);
    const seed = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      /* 球面上均匀取方向，再往里收一点，让它是一团而不是一个壳 */
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random() * 2 - 1);
      const r = 0.18 + Math.pow(Math.random(), 0.7) * 0.82;
      dir[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      dir[i * 3 + 1] = Math.cos(ph) * r * 0.92;
      dir[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
      seed[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(dir, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSpread: { value: 0 },
        uOpacity: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        uniform float uSpread, uOpacity, uPixel;
        attribute float aSeed;
        varying vec3 vCol;
        varying float vA;
        void main() {
          /* 每个碎片自己一个速度，跑得远的先暗下去 */
          float sp = uSpread * (0.55 + aSeed * 0.95);
          vec3 p = position * (4.2 + aSeed * 7.4) * sp;
          p.y -= uSpread * uSpread * (0.6 + aSeed * 1.6);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.55 + aSeed * 0.80) * uPixel * (34.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
          float w = 0.74 + aSeed * 0.46;
          vCol = vec3(w, w * (0.86 + aSeed * 0.10), w * (0.56 + aSeed * 0.22));
          vA = uOpacity * (0.26 + aSeed * 0.50);
        }`,
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, r);
          if (a <= 0.003) discard;
          gl_FragColor = vec4(vCol, a * vA);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });

    const pts = new THREE.Points(geo, mat);
    pts.position.copy(CENTER);
    pts.frustumCulled = false;
    pts.visible = false;
    return pts;
  }

  /* 亮球本体：一颗真正由粒子组成的球。
     点在投影面上均匀铺开（r = R*sqrt(u)），所以整颗球看着是一粒粒的，中心不会糊成白饼；
     z 取球面高度，轮廓就是圆的。每个点自己明暗跳动，球里就有东西在流。 */
  function makeBallCloud() {
    const N = 5200;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const col = new Float32Array(N * 3);

    for (let i = 0; i < N; i++) {
      const rr = BALL_R * Math.sqrt(Math.random());
      const a = Math.random() * Math.PI * 2;
      const zz = Math.sqrt(Math.max(0, BALL_R * BALL_R - rr * rr)) * (Math.random() < 0.5 ? 1 : -1);
      pos[i * 3] = Math.cos(a) * rr;
      pos[i * 3 + 1] = Math.sin(a) * rr;
      pos[i * 3 + 2] = zz * 0.92;
      seed[i] = Math.random();
      const w = 0.80 + Math.random() * 0.40;
      col[i * 3] = w;
      col[i * 3 + 1] = w * (0.96 + Math.random() * 0.04);
      col[i * 3 + 2] = w * (0.94 + Math.random() * 0.06);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uSize: { value: 1 },
      },
      vertexShader: `
        uniform float uTime, uOpacity, uPixel, uSize;
        attribute float aSeed;
        attribute vec3 aColor;
        varying vec3 vCol;
        varying float vA;
        void main() {
          /* 每个点自己一鼓一缩、一亮一暗，整颗球就在轻轻活着 */
          float puff = 1.0 + sin(uTime * (1.5 + aSeed * 1.6) + aSeed * 31.0) * 0.045;
          vec3 p = position * puff;
          p.y += sin(uTime * (1.1 + aSeed * 0.9) + aSeed * 17.0) * 0.03;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.75 + aSeed * 0.95) * uSize * uPixel * (36.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
          vCol = aColor;
          float flick = 0.72 + 0.28 * sin(uTime * (2.2 + aSeed * 3.4) + aSeed * 47.0);
          /* 边上更亮一圈，中间留出颗粒，不要糊成一块白饼 */
          float rr = clamp(length(position.xy) / ${BALL_R.toFixed(2)}, 0.0, 1.0);
          vA = uOpacity * (0.30 + aSeed * 0.30) * flick * (0.62 + 0.62 * rr * rr);
        }`,
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.05, r);
          if (a <= 0.003) discard;
          gl_FragColor = vec4(vCol, a * vA);
        }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });

    const pts = new THREE.Points(geo, mat);
    pts.position.copy(CENTER);
    pts.scale.setScalar(0.01);
    pts.frustumCulled = false;
    return pts;
  }

  /* ---- 把一句话采样成点云，按目标高度归一，自己量 bbox，不受字号影响 ---- */
  function sampleLine(text, targetH) {
    const FS = 220;
    const FONT = `900 ${FS}px "Microsoft YaHei","PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif`;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = FONT;
    const tw = probe.measureText(text).width;
    const pad = FS * 0.2;
    const w = Math.ceil(tw + pad * 2), h = Math.ceil(FS * 1.42);

    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(text, pad, h * 0.5);
    const d = ctx.getImageData(0, 0, w, h).data;

    let minx = w, maxx = -1, miny = h, maxy = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 120) {
          if (x < minx) minx = x;
          if (x > maxx) maxx = x;
          if (y < miny) miny = y;
          if (y > maxy) maxy = y;
        }
      }
    }
    if (maxx < 0) return { arr: new Float32Array(0), n: 0 };

    const bw = maxx - minx + 1, bh = maxy - miny + 1;
    const step = Math.max(2, Math.round(Math.sqrt((bw * bh) / 14000)));
    const unit = targetH / bh;
    const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
    const pts = [];

    for (let y = miny; y <= maxy; y += step) {
      for (let x = minx; x <= maxx; x += step) {
        const jx = x + (Math.random() - 0.5) * step * 0.9;
        const jy = y + (Math.random() - 0.5) * step * 0.9;
        const sx = jx | 0, sy = jy | 0;
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        if (d[(sy * w + sx) * 4 + 3] > 120) {
          pts.push((jx - cx) * unit, -(jy - cy) * unit, (Math.random() - 0.5) * 0.14);
        }
      }
    }
    return { arr: new Float32Array(pts), n: pts.length / 3 };
  }

  function makeLineCloud(spec) {
    const s = sampleLine(spec.text, spec.h);
    if (!s.n) return null;
    const n = s.n, home = s.arr;
    const start = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const col = new Float32Array(n * 3);
    const t = spec.tint;

    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random() * 2 - 1);
      const r = 1.3 + Math.random() * 4.8;
      start[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      start[i * 3 + 1] = Math.cos(ph) * r * 0.82;
      start[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
      seed[i] = Math.random();
      const wgt = 0.78 + Math.random() * 0.48;
      col[i * 3] = t[0] * wgt;
      col[i * 3 + 1] = t[1] * wgt;
      col[i * 3 + 2] = t[2] * wgt;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(home, 3));
    geo.setAttribute('aStart', new THREE.Float32BufferAttribute(start, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uOpacity: { value: 1 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: `
        uniform float uTime, uProgress, uOpacity, uPixel;
        attribute vec3 aStart, aColor;
        attribute float aSeed;
        varying vec3 vCol;
        varying float vA;
        void main() {
          float t = clamp((uProgress - aSeed * 0.34) / 0.66, 0.0, 1.0);
          float e = 1.0 - pow(1.0 - t, 3.0);
          vec3 p = mix(aStart, position, e);
          p.x += sin(uTime * 1.5 + aSeed * 21.0) * 0.016 * e;
          p.y += cos(uTime * 1.2 + aSeed * 27.0) * 0.016 * e;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.72 + aSeed * 0.76) * uPixel * (23.0 / max(1.0, -mv.z)) * (0.32 + 0.68 * e);
          gl_Position = projectionMatrix * mv;
          vCol = aColor;
          vA = uOpacity * (0.30 + 0.70 * e);
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float a = smoothstep(0.5, 0.03, r);
          gl_FragColor = vec4(vCol * 1.15, a * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const p = new THREE.Points(geo, mat);
    p.position.set(0, spec.y, 2.4);
    p.frustumCulled = false;
    return p;
  }

  function bind(obj) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.35 + Math.random() * 0.9;
    const r = Math.sqrt(Math.max(0, 1 - y * y * 0.45));
    return {
      obj,
      basePos: obj.position.clone(),
      baseScale: obj.scale.clone(),
      baseRot: obj.rotation.clone(),
      dir: { x: Math.cos(a) * r, y: (y - 0.6) * 0.9, z: Math.sin(a) * r },
      rad: 0.55 + Math.random() * 0.45,     // 每个粒子团绕球心转的半径系数
      spin: 0.65 + Math.random() * 0.85,    // 转速系数
      phase: a,
    };
  }

  OT.GIFT = {
    active: function () { return !!S; },

    /** ctx: { scene, camera, cam, items[] } */
    start: function (ctx) {
      if (S) return false;

      const scene = ctx.scene;
      const items = ctx.items.map(bind);

      /* 粒子球：收拢到球心后慢慢显出来，收进去的粒子正好接上它 */
      const ball = makeBallCloud();
      scene.add(ball);

      const flash = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTexture(), color: 0xffffff, transparent: true,
        opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      }));
      flash.position.copy(CENTER);
      flash.scale.setScalar(0.01);
      scene.add(flash);

      /* 炸开时补上去的那一层碎片 */
      const burst = makeBurstCloud();
      scene.add(burst);

      /* 字用的点云不在这儿造：造三团要几十毫秒，输入那一帧会卡。
         等收拢停下来，在停顿的两秒里一帧造一团，谁都看不出来。 */
      const pending = LINES.slice();

      S = {
        scene, camera: ctx.camera, cam: ctx.cam, items, ball, flash, burst,
        lines: [], pending, acc: 0, orbPhase: 0,
        yaw0: ctx.cam ? ctx.cam.yaw : 0,
        dbgEl: ctx.dbgEl,
        done: false,
      };
      if (S.cam) { S.cam.auto = false; }
      return true;
    },

    update: function (dt, t) {
      if (!S) return;
      if (S.freezeAt != null) {
        S.acc = Math.min(S.freezeAt, S.acc + dt);
      } else {
        S.acc += dt;
      }
      const acc = S.acc;

      let s = 1;
      let ballOp = 0, ballScale = 1.0;
      let burstOp = 0, burstSpread = 0;
      let flashOp = 0, flashScale = 0.01;
      let shake = 0, camDist = 16.0, camPitch = 0.16;
      let lineOp = 0;
      let orbAmp = 0, orbRate = 0;
      let finished = false;

      if (acc < T.collapse) {
        /* 1) 收拢：先往外吸一口气，再被拽着越收越快，最后一下塌进球心 */
        const u = acc / T.collapse;
        const u2 = clamp01((u - 0.10) / 0.90);
        const breath = Math.sin(Math.PI * clamp01(u / 0.30)) * (1 - u2);
        const pull = u2 * u2 * u2 * (0.5 + 0.5 * u2);   // 前段几乎不动，后段陡然加速
        const base = 1 + 0.055 * breath;
        s = base + (S_MIN - base) * pull;

        /* 球出现得最晚：粒子几乎全收到位置上了，球才在那里亮起来，
           一开始还是散的、大的、暗的，边收边亮，看着就是被吸进去的粒子攒成了球 */
        const bIn = clamp01((u - 0.95) / 0.05);
        ballOp = 0.97 * Math.pow(bIn, 0.6);
        ballScale = 1.70 - 0.70 * easeOut3(bIn);

        orbAmp = u < 0.42 ? 0 : easeOut3((u - 0.42) / 0.58);
        orbRate = 0.5 + 3.2 * easeIn3(clamp01((u - 0.35) / 0.65));
        camDist = 16.0 - 0.35 * easeOut3(u) - 1.05 * easeIn3(u2);
        camPitch = 0.16 - 0.05 * u;
        shake = 0.16 * easeIn3(u2);
      } else if (acc < T.collapse + T.hold) {
        /* 2) 亮球停两秒：球里粒子绕着转，球整体轻轻搏动，最后憋着要炸 */
        const u = (acc - T.collapse) / T.hold;
        s = S_MIN;
        ballOp = 0.97 + Math.sin(u * Math.PI * 4.0) * 0.03;
        ballScale = 1.0 + Math.sin(u * Math.PI * 3.0 + 1.0) * 0.03;
        orbAmp = 1.0 + Math.sin(u * Math.PI * 2.5) * 0.10;
        orbRate = 3.4 - 1.4 * clamp01((u - 0.72) / 0.28);   // 炸之前先憋住
        shake = 0.14 * clamp01((u - 0.72) / 0.28);
        camDist = 14.6;
        camPitch = 0.11;
      } else if (acc < LINE_T) {
        /* 3) 炸开：先顶住不动，然后轰出去，冲击波一圈圈荡开 */
        const u = clamp01((acc - T.collapse - T.hold) / T.boom);
        const burst = clamp01((u - 0.16) / 0.84);
        /* 先猛地一顶到四成，再匀速往外撑，比一口气弹到底更有劲 */
        const kick = burst < 0.22
          ? (burst / 0.22) * 0.42
          : 0.42 + 0.58 * ((burst - 0.22) / 0.78);
        s = S_MIN + (S_BOOM - S_MIN) * kick;
        ballOp = 0.97 * (1 - easeOut3(clamp01((u - 0.06) / 0.40)));
        ballScale = 1.0 + 3.4 * easeOut3(clamp01((u - 0.04) / 0.52));
        /* 补一层实打实的碎片往外崩，光靠原来那些粒子撑不出密度 */
        burstOp = Math.min(1, u / 0.09) * Math.pow(1 - u, 1.2) * 1.3;
        burstSpread = 1 - Math.pow(1 - u, 2.8);
        flashOp = Math.pow(1 - u, 2.6) * 1.25;
        flashScale = 2.2 + 5.5 * easeOut3(clamp01(u / 0.30));
        shake = Math.pow(1 - u, 2.2) * 0.62;
        orbAmp = 1 - clamp01(u / 0.5);
        orbRate = 0.6 + 2.2 * (1 - u);
        camDist = 14.6 + 1.3 * u;
        camPitch = 0.11;
      } else {
        /* 4) 粒子成字，逐行浮现；5) 一切归位 */
        const u = acc - LINE_T;
        s = S_BOOM + 1.5 * clamp01(u / 3.0);
        camDist = 13.7;
        camPitch = 0.10;
        lineOp = clamp01(u / 0.25);

        for (let i = 0; i < S.lines.length; i++) {
          const startAt = i * T.gap;
          const p = clamp01((u - startAt) / T.lineIn);
          const m = S.lines[i].cloud.material.uniforms;
          m.uProgress.value = p;
        }

        if (u > BACK_T) {
          const b = clamp01((u - BACK_T) / T.back);
          s = S_FAR + (1 - S_FAR) * easeInOut(b);
          camDist = 13.7 + 2.3 * b;
          lineOp = 1 - b;
          if (b >= 1) finished = true;
        }
      }

      S.orbPhase += Math.min(dt, 0.05) * orbRate;
      const orbBase = S.orbPhase;

      /* 粒子整体缩放：以 CENTER 为心，s=1 时完全等于原样
         收拢到球心后，各团粒子再沿球面错开、绕着球心转，球里就有流动感 */
      const n = S.items.length;
      for (let i = 0; i < n; i++) {
        const it = S.items[i];
        it.obj.position.copy(it.basePos).sub(CENTER).multiplyScalar(s).add(CENTER);
        it.obj.scale.set(it.baseScale.x * s, it.baseScale.y * s, it.baseScale.z * s);
        if (orbAmp > 0.001) {
          const ang = it.phase + orbBase * ORB_SPIN * it.spin;
          const r = ORB_R * it.rad * orbAmp;
          it.obj.position.x += Math.cos(ang) * r;
          it.obj.position.z += Math.sin(ang) * r;
          it.obj.position.y += (it.dir.y * 0.7 + Math.sin(ang * 1.3 + it.phase) * 0.5) * r * 0.9;
          it.obj.rotation.y = it.baseRot.y + orbBase * 0.6 * it.spin;
        } else if (it.obj.rotation.y !== it.baseRot.y) {
          it.obj.rotation.y = it.baseRot.y;
        }
      }

      /* 字用的点云在停顿那两秒里一帧造一团，避开输入那一帧的卡顿 */
      if (S.pending.length && acc > T.collapse + 0.15) {
        const spec = S.pending.shift();
        const cloud = makeLineCloud(spec);
        if (cloud) { S.scene.add(cloud); S.lines.push({ cloud, spec }); }
      }

      /* 点的大小不受物体缩放影响：收成一个点以后所有粒子会叠成一块白饼，
         把粒子球糊掉。所以停顿那两秒先把原来那些点收起来，等炸开再放出去当碎片 */
      /* 球是最后才亮起来的，原来的粒子得在球完全成形前退场，别在球里糊成一片 */
      const itemsOn = acc < T.collapse - 0.12 || acc > T.collapse + T.hold + 0.10;
      for (const it of S.items) {
        if (it.obj.visible !== itemsOn) it.obj.visible = itemsOn;
      }

      const bu = S.ball.material.uniforms;
      bu.uTime.value = t;
      bu.uOpacity.value = ballOp;
      S.ball.scale.setScalar(Math.max(0.01, ballScale));

      const bu2 = S.burst.material.uniforms;
      bu2.uOpacity.value = burstOp;
      bu2.uSpread.value = burstSpread;
      S.burst.visible = burstOp > 0.004;

      const fu = S.flash.material;
      fu.opacity = flashOp;
      S.flash.scale.setScalar(Math.max(0.01, flashScale));

      for (const l of S.lines) {
        const m = l.cloud.material.uniforms;
        m.uTime.value = t;
        m.uOpacity.value = lineOp;
      }

      if (S.cam) {
        /* 开场把镜头当前的偏角慢慢收正，别让它一上来就猛地拧回去 */
        S.cam.yawTarget = S.yaw0 * (1 - easeInOut(clamp01(acc / 0.9)));
        S.cam.pitchTarget = camPitch;
        S.cam.distTarget = camDist;
      }

      /* 爆炸那一下镜头抖一抖 */
      if (shake > 0.001) {
        const k = shake;
        S.camera.position.x += (Math.random() - 0.5) * k;
        S.camera.position.y += (Math.random() - 0.5) * k;
        S.camera.position.z += (Math.random() - 0.5) * k * 0.5;
      }

      if (S.dbgEl) {
        S.dbgEl.textContent = 'acc=' + acc.toFixed(2) + ' s=' + s.toFixed(3) + '\n' +
          S.items.map((it) => it.obj.type + ':' + it.obj.scale.x.toFixed(3)).join(' ');
      }

      if (finished) this._finish();
    },

    _finish: function () {
      if (!S) return;
      const s = S;
      S = null;

      for (const it of s.items) {
        it.obj.position.copy(it.basePos);
        it.obj.scale.copy(it.baseScale);
        it.obj.rotation.copy(it.baseRot);
        it.obj.visible = true;
      }
      s.scene.remove(s.ball);
      s.ball.geometry.dispose();
      s.ball.material.dispose();
      s.scene.remove(s.flash);
      s.flash.material.dispose();
      s.scene.remove(s.burst);
      s.burst.geometry.dispose();
      s.burst.material.dispose();
      for (const l of s.lines) {
        s.scene.remove(l.cloud);
        l.cloud.geometry.dispose();
        l.cloud.material.dispose();
      }
      if (s.cam) s.cam.auto = true;
    },

    /** 调试：把动画钉在某一秒不动 */
    freeze: function (sec) {
      if (S) S.freezeAt = sec;
    },

    /** 中途强制结束（比如用户又点了页面） */
    abort: function () {
      if (S) this._finish();
    },
  };
})();
