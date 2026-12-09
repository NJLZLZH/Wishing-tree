/* 祝福树 · 场景构件（自写，无第三方 shader 片段） */
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});
  const GOLD = 2.399963229728653; // 黄金角

  const rand = (function () {
    let s = 20251225;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  })();
  const rr = (a, b) => a + (b - a) * rand();

  /* ---------------- 树 ---------------- */

  OT.TREE = { H: 8.8, R: 3.75, LEAVES: 98000, CLUSTERS: 96 };

  OT.buildTree = function () {
    const H = OT.TREE.H;
    const R = OT.TREE.R;

    const pos = [];
    const col = [];
    const seed = [];
    const size = [];
    const order = [];

    const LAYERS = 8;       // 枝层
    const SEG = 9;          // 每枝采样段
    const NEEDLES = 6;      // 枝端针叶簇

    function pushLeaf(x, y, z, c, s, o) {
      pos.push(x, y, z);
      col.push(c[0], c[1], c[2]);
      seed.push(rand());
      size.push(s);
      order.push(y);   // 先只记高度；等全部生成完，再归一化成 0..1 的落位顺序
    }

    for (let L = 0; L < LAYERS; L++) {
      const t = (L + 0.5) / LAYERS;                  // 0 底 1 顶
      const y0 = t * H - H * 0.5;
      const rAt = R * Math.pow(1 - t, 1.02);
      if (rAt < 0.05) continue;

      const branches = 8 + Math.floor((1 - t) * 5);
      for (let b = 0; b < branches; b++) {
        const ang = b * GOLD + L * 1.91 + rr(-0.12, 0.12);
        const droop = rr(0.30, 0.60);

        for (let s = 0; s <= SEG; s++) {
          const d = s / SEG;
          const r = rAt * d;
          const sway = Math.sin(d * Math.PI * 0.9);
          const y = y0 + sway * 0.16 - droop * d * d * 0.9;
          const a = ang + d * 0.28;
          const x = Math.cos(a) * r;
          const z = Math.sin(a) * r;

          // 绿色：底部深，顶部亮；枝端带一点暖
          const tip = Math.pow(d, 2.2);
          const g = 0.26 + t * 0.26 + tip * 0.20;
          const c = [
            0.02 + tip * 0.15 + t * 0.05,
            g,
            0.09 + tip * 0.10 + t * 0.15,
          ];
          if (rand() < 0.04) { c[0] += 0.26; c[1] += 0.12; }  // 零星金点
          pushLeaf(x, y, z, c, rr(0.7, 1.5), rand() * 0.40);

          // 枝端针叶簇
          if (d > 0.86) {
            for (let k = 0; k < NEEDLES; k++) {
              const jr = r * rr(0.84, 1.28);
              const ja = a + rr(-0.18, 0.18);
              pushLeaf(
                Math.cos(ja) * jr,
                y + rr(-0.16, 0.16),
                Math.sin(ja) * jr,
                [0.06 + tip * 0.12, 0.40 + t * 0.22, 0.20 + t * 0.16],
                rr(0.45, 1.0),
                rand() * 0.40
              );
            }
          }
        }
      }
    }

    // 每层枝裙的半径系数：层底伸出最宽，往上收进去，层与层之间那道缝就出来了
    const TIER_BASE = 0.54;
    const TIER_GAIN = 0.60;
    function tierMul(u) { return TIER_BASE + TIER_GAIN * Math.pow(1 - u, 0.55); }

    // 树干：露一小截，压住树底
    const TY0 = -H * 0.5 - 0.90;
    const TY1 = -H * 0.5 + 1.0;
    for (let i = 0; i < 1600; i++) {
      const y = TY0 + (TY1 - TY0) * rand();
      const k = (y - TY0) / (TY1 - TY0);
      const r = (0.09 + 0.09 * (1 - k)) * Math.sqrt(rand());
      const a = rand() * Math.PI * 2;
      pushLeaf(
        Math.cos(a) * r,
        y,
        Math.sin(a) * r,
        [0.40 + 0.08 * rand(), 0.24, 0.11],
        rr(1.0, 2.0),
        rand()
      );
    }

    // 挂饰：每层枝梢上几颗暖光球，跟祝福的光分开颜色
    const ORN = [
      [1.00, 0.70, 0.26],
      [1.00, 0.36, 0.34],
      [0.56, 0.82, 1.00],
      [1.00, 0.94, 0.66],
      [0.88, 0.66, 1.00],
    ];
    for (let li = 1; li < LAYERS; li++) {
      const cnt = 3 + Math.floor(rand() * 3);
      for (let k = 0; k < cnt; k++) {
        const u = rr(0.03, 0.20);
        const t = (li + u) / LAYERS;
        const yc = t * H - H * 0.5 - (1 - u) * 0.12;
        const r = R * Math.pow(1 - t, 1.02) * tierMul(u) * rr(0.88, 1.03);
        const a = rand() * Math.PI * 2;
        const c = ORN[Math.floor(rand() * ORN.length)];
        const n = 7 + Math.floor(rand() * 5);
        for (let q = 0; q < n; q++) {
          pushLeaf(
            Math.cos(a) * r + rr(-0.06, 0.06),
            yc + rr(-0.07, 0.07),
            Math.sin(a) * r + rr(-0.06, 0.06),
            c,
            rr(3.8, 5.8),
            0.68 + rand() * 0.32
          );
        }
      }
    }

    // 补齐到目标数量：树冠内部薄雾，按枝层堆出一层层裙边
    while (pos.length / 3 < OT.TREE.LEAVES) {
      // 按体积分摊：越靠底部越胖，点也就越多，整棵树才不会头重脚轻
      const t = 1 - Math.cbrt(1 - rand());
      const li = Math.max(0, Math.min(LAYERS - 1, Math.floor(t * LAYERS)));
      const u = Math.pow(rand(), 1.6);
      if (u > 0.72 && rand() < 0.6) continue;     // 层顶留一道暗缝，层才分得开
      const tt = (li + u) / LAYERS;
      const y = tt * H - H * 0.5 - (1 - u) * 0.12;  // 层底的枝梢微微往下垂
      const rMax = R * Math.pow(1 - tt, 1.02) * tierMul(u);
      const a = rand() * Math.PI * 2;
      const r = rMax * Math.pow(rand(), 0.42);
      const skirt = Math.pow(1 - u, 2.0);            // 层底那一圈是枝梢，亮一档
      pushLeaf(
        Math.cos(a) * r,
        y + rr(-0.05, 0.05),
        Math.sin(a) * r,
        [0.06 + tt * 0.12 + skirt * 0.06, 0.34 + tt * 0.24 + skirt * 0.16, 0.16 + tt * 0.16],
        rr(1.0, 2.1) * (1 + skirt * 0.35),
        0.40 + rand() * 0.60
      );
    }

    // 落位顺序 = 全树均匀随机。祝福一句句来，树不是一段段长，
    // 而是整棵树一点点变密、变深：每句点亮的那一撮点撒满整棵树。
    for (let i = 0; i < order.length; i++) {
      order[i] = 0.0015 + rand() * 0.9985;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    geo.setAttribute('aOrder', new THREE.Float32BufferAttribute(order, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uGlow: { value: 1.20 },
        uFill: { value: 0.0 },
      },
      vertexShader: `
        uniform float uTime, uPixel, uFill;
        attribute vec3 aColor;
        attribute float aSeed, aSize, aOrder;
        varying vec3 vCol;
        varying float vTw;
        varying float vA;
        void main() {
          vec3 p = position;
          float s1 = sin(uTime * 0.85 + aSeed * 6.283) * 0.026;
          float s2 = cos(uTime * 0.62 + aSeed * 9.1) * 0.026;
          p.x += s1 * (0.4 + aSeed);
          p.z += s2 * (0.4 + aSeed);
          p.y += sin(uTime * 0.45 + aSeed * 12.0) * 0.014;

          // 每个点都有落位序号（aOrder）：uFill 走过它，它才真正长出来。
          // 没被点亮的点，一个都不画 —— 树是祝福一句句长起来的。
          float lit = step(aOrder, uFill);
          float fresh = clamp((uFill - aOrder) / 0.006, 0.0, 1.0);   // 0 = 刚点亮, 1 = 落定

          // 刚点亮那一下，从外面收进来一点，像吸住
          vec3 dir = normalize(vec3(position.x, (position.y + 0.6) * 0.35, position.z) + vec3(0.0001));
          p += dir * (1.0 - fresh) * 0.34;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float grow = 0.55 + 0.45 * fresh;
          gl_PointSize = aSize * uPixel * (20.0 / max(1.0, -mv.z)) * grow * (1.0 + 1.5 * (1.0 - fresh));
          gl_Position = projectionMatrix * mv;
          vCol = mix(vec3(1.15, 1.06, 0.86), aColor, fresh);
          vTw = 0.72 + 0.28 * sin(uTime * 1.7 + aSeed * 33.0);
          vA = lit * smoothstep(0.0, 0.55, fresh);
        }
      `,
      fragmentShader: `
        uniform float uGlow;
        varying vec3 vCol;
        varying float vTw;
        varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.02, r);
          float a = core * core;
          gl_FragColor = vec4(vCol * uGlow * vTw, a * 0.80 * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;

    /* ---- 祝福光簇：64 个槽位，等祝福来点亮 ---- */
    const CN = OT.TREE.CLUSTERS;
    const PER = 46;
    const cpos = [], cseed = [], cidx = [], ccol = [];
    const centers = [];
    const PALETTE = [
      [1.00, 0.82, 0.42], // 暖金
      [0.55, 0.86, 1.00], // 冰蓝
      [1.00, 0.62, 0.76], // 粉
      [0.70, 1.00, 0.78], // 薄荷
      [0.86, 0.74, 1.00], // 紫
      [1.00, 0.95, 0.72], // 奶白
    ];

    for (let i = 0; i < CN; i++) {
      const t = Math.pow((i + 0.6) / CN, 0.92);
      const y = t * H - H * 0.5 + rr(-0.2, 0.2);
      const rMax = R * Math.pow(1 - t, 1.02) * 1.02;
      const a = rand() * Math.PI * 2;
      const r = rMax * rr(0.55, 0.95);
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      centers.push(new THREE.Vector3(cx, y, cz));
      const pal = PALETTE[i % PALETTE.length];

      for (let k = 0; k < PER; k++) {
        const u = rand() * Math.PI * 2;
        const v = Math.acos(2 * rand() - 1);
        const rad = Math.pow(rand(), 0.55) * rr(0.10, 0.26);
        cpos.push(
          cx + Math.sin(v) * Math.cos(u) * rad,
          y + Math.cos(v) * rad * 0.85,
          cz + Math.sin(v) * Math.sin(u) * rad
        );
        cseed.push(rand());
        cidx.push(i);
        const warm = rr(0.8, 1.25);
        ccol.push(pal[0] * warm, pal[1] * warm, pal[2] * warm);
      }
    }

    const cgeo = new THREE.BufferGeometry();
    cgeo.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
    cgeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(cseed, 1));
    cgeo.setAttribute('aIdx', new THREE.Float32BufferAttribute(cidx, 1));
    cgeo.setAttribute('aColor', new THREE.Float32BufferAttribute(ccol, 3));

    const birth = new Float32Array(CN).fill(-9999);

    const cmat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uBirth: { value: birth },
        uFill: { value: 0 },
      },
      vertexShader: `
        uniform float uTime, uPixel, uFill;
        uniform float uBirth[${CN}];
        attribute float aSeed, aIdx;
        attribute vec3 aColor;
        varying vec3 vCol;
        varying float vLife;
        varying float vSec;
        void main() {
          int idx = int(aIdx + 0.5);
          float b = -9999.0;
          for (int i = 0; i < ${CN}; i++) { if (i == idx) b = uBirth[i]; }

          float age = uTime - b;
          float life = clamp(age / 1.1, 0.0, 1.0);
          float pop = 1.0 - pow(1.0 - life, 3.0);

          // 每簇的出场时机由它自己的 uBirth 管（一句祝福落定才点亮一簇）；
          // 没被点亮过的簇 uBirth 还是 -9999，这里直接判掉，免得开场就一堆白斑
          float on = step(0.0, b);

          vec3 p = position;
          vec3 dir = normalize(p + vec3(0.0001));
          p += dir * (1.0 - pop) * 0.9;

          float br = 0.55 + 0.45 * sin(uTime * 2.1 + aSeed * 44.0);
          p.x += sin(uTime * 1.3 + aSeed * 20.0) * 0.02;
          p.z += cos(uTime * 1.1 + aSeed * 17.0) * 0.02;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.9 + aSeed * 0.9) * uPixel * (34.0 / max(1.0, -mv.z)) * (0.4 + pop * 0.9);
          gl_Position = projectionMatrix * mv;

          vCol = aColor;
          vLife = pop * br * on;
          vSec = life;
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vLife;
        varying float vSec;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float core = smoothstep(0.5, 0.03, r);
          float a = core * vLife;
          gl_FragColor = vec4(vCol * (1.0 + vSec * 0.6), a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const clusters = new THREE.Points(cgeo, cmat);
    clusters.frustumCulled = false;

    return { points, clusters, mat, cmat, centers, birth };
  };

  /* ---------------- 星星 ---------------- */

  OT.buildStars = function (count) {
    const pos = [], col = [], seed = [];
    for (let i = 0; i < count; i++) {
      const r = rr(38, 70);
      const th = rand() * Math.PI * 2;
      const ph = Math.acos(rr(-0.25, 1));
      pos.push(
        Math.sin(ph) * Math.cos(th) * r,
        Math.cos(ph) * r * 0.9 + 6,
        Math.sin(ph) * Math.sin(th) * r
      );
      const w = rr(0.55, 1.0);
      col.push(w * 0.85, w * 0.92, w);
      seed.push(rand());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        uniform float uTime, uPixel;
        attribute vec3 aColor;
        attribute float aSeed;
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = (1.0 + aSeed * 2.2) * uPixel * (60.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
          vCol = aColor;
          vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (0.5 + aSeed) + aSeed * 30.0), 2.0);
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          gl_FragColor = vec4(vCol, smoothstep(0.5, 0.0, r) * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    return p;
  };

  /* ---------------- 雪 ---------------- */

  OT.buildSnow = function (count) {
    const pos = [], seed = [], spd = [];
    for (let i = 0; i < count; i++) {
      pos.push(rr(-16, 16), rr(-9, 16), rr(-16, 16));
      seed.push(rand());
      spd.push(rr(0.5, 1.3));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aSpd', new THREE.Float32BufferAttribute(spd, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        uniform float uTime, uPixel;
        attribute float aSeed, aSpd;
        varying float vA;
        void main() {
          vec3 p = position;
          float span = 26.0;
          p.y = mod(p.y - uTime * aSpd * 0.9 + 9.0, span) - 9.0;
          p.x += sin(uTime * 0.6 + aSeed * 12.0) * 0.7;
          p.z += cos(uTime * 0.5 + aSeed * 9.0) * 0.7;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.8 + aSeed * 1.4) * uPixel * (40.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
          vA = 0.18 + 0.42 * aSeed;
        }
      `,
      fragmentShader: `
        varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          gl_FragColor = vec4(vec3(0.78, 0.88, 1.0), smoothstep(0.5, 0.05, r) * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    return p;
  };

  /* ---------------- 顶部星光 ---------------- */

  OT.buildStar = function () {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0.0, 'rgba(255,255,235,1)');
    grd.addColorStop(0.10, 'rgba(255,240,180,0.95)');
    grd.addColorStop(0.22, 'rgba(255,205,110,0.42)');
    grd.addColorStop(0.55, 'rgba(255,180,80,0.10)');
    grd.addColorStop(1.0, 'rgba(255,170,60,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({
      map: tex, color: 0xffffff, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(2.4, 2.4, 1);
    return s;
  };

  /* ---------------- 银河（树下的粒子悬臂） ---------------- */

  OT.GALAXY = { ARMS: 6, RIN: 2.8, ROUT: 19.0, TILT: 0.52, Y: -6.6, Z: -3.0 };

  OT.buildGalaxy = function (count) {
    const G = OT.GALAXY;
    const pos = [], col = [], seed = [], rad = [], ang = [], lift = [], size = [], bright = [];

    function push(r, th, y, cr, cg, cb, br, sz) {
      pos.push(0, 0, 0);
      rad.push(r); ang.push(th); lift.push(y);
      col.push(cr, cg, cb);
      seed.push(rand()); size.push(sz); bright.push(br);
    }

    for (let i = 0; i < count; i++) {
      const t = rand();
      if (t < 0.14) {
        /* 核心球：暖白，扁一点 */
        const u = rand() * 2 - 1;
        const ph = rand() * Math.PI * 2;
        const rr0 = 4.4 * Math.pow(rand(), 1.9);
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        const r = Math.abs(rr0 * s);
        if (r < 0.08) continue;
        push(r, Math.atan2(u * rr0 * 0.5, rr0 * s * Math.cos(ph)) + (Math.cos(ph) < 0 ? Math.PI : 0),
          rr0 * u * 0.42, 1.0, 0.96, 0.88, rr(0.30, 0.62), rr(0.8, 1.8));
      } else {
        /* 悬臂：对数螺旋 + 臂间星尘 */
        const dust = t > 0.86;
        const arm = Math.floor(rand() * G.ARMS);
        const q = Math.pow(rand(), dust ? 0.42 : 0.68);
        const r = G.RIN + (G.ROUT - G.RIN) * q;
        const spiral = Math.log(r / G.RIN) / 0.32;        // 半径越大转过的角越多
        const spread = dust ? 0.95 : 0.070 + 0.040 * (r - G.RIN);
        const th = arm * (Math.PI * 2 / G.ARMS) + spiral
          + (rand() + rand() + rand() - 1.5) * spread;
        const hh = (rand() + rand() + rand() - 1.5) * (0.15 + 0.032 * r) * (dust ? 2.2 : 1.0);

        const k = Math.min(1, (r - G.RIN) / (G.ROUT - G.RIN));
        const br = (dust ? 0.04 : 0.36) + (dust ? 0.05 : 0.42) * (1 - k) + rand() * (dust ? 0.04 : 0.26);
        push(r, th, hh,
          dust ? 0.56 : 1.0 - 0.44 * k,
          dust ? 0.70 : 0.90 - 0.10 * k,
          dust ? 1.00 : 0.76 + 0.24 * k,
          Math.min(1, br), rr(0.45, dust ? 0.65 : 1.4));
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aR', new THREE.Float32BufferAttribute(rad, 1));
    geo.setAttribute('aTh', new THREE.Float32BufferAttribute(ang, 1));
    geo.setAttribute('aY', new THREE.Float32BufferAttribute(lift, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    geo.setAttribute('aBright', new THREE.Float32BufferAttribute(bright, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uTilt: { value: G.TILT },
        uCenter: { value: new THREE.Vector3(0, G.Y, G.Z) },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        uniform float uTime, uPixel, uTilt, uOpacity;
        uniform vec3 uCenter;
        attribute vec3 aColor;
        attribute float aSeed, aR, aTh, aY, aSize, aBright;
        varying vec3 vCol;
        varying float vA;
        void main() {
          /* 差速旋转：里圈快、外圈慢 */
          float w = 0.16 / (0.62 + aR * 0.15);
          float th = aTh + uTime * w;
          vec3 p = vec3(cos(th) * aR, aY, sin(th) * aR);
          float ct = cos(uTilt), st = sin(uTilt);
          p = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);
          p += uCenter;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = min(18.0, aSize * uPixel * (40.0 / max(2.0, -mv.z)));
          gl_Position = projectionMatrix * mv;

          float tw = 0.70 + 0.30 * sin(uTime * 1.6 + aSeed * 43.0);
          float far = 1.0 - smoothstep(7.5, 16.0, aR);
          float near = smoothstep(0.4, 1.6, aR);
          vA = aBright * tw * far * near * uOpacity;
          vCol = aColor;
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          gl_FragColor = vec4(vCol, smoothstep(0.5, 0.02, r) * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    return p;
  };
})();
