/* 祝福树 · 彩蛋「致谢人员」：
   一行行名字由粒子凝成，整块缓缓往上滚，像片尾字幕。
   触发词在 main-20.js 里认：「致谢人员」 */
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});

  /* ---- 名单：想改就改这里，一行一个 ---- */
  const TITLE = '致 谢';
  const NAMES = [
    '泡泡',
    '华野',
    '陈欣渝',
    '张宇浩',
    '李子阳',
    '屈煦程',
    '李佳鑫',
    '孙晨皓',
    '刘倚麟',
    '伍一',
  ];

  /* 字幕放在树前面一点，比树的粒子更近，看着像浮在树上 */
  const Z = 2.4;
  const ROW_H = 0.86;      // 名字的字高（世界单位）
  const ROW_GAP = 1.72;    // 行距
  const TITLE_H = 1.02;
  const TITLE_GAP = 1.95;  // 标题和第一个名字之间多留一点

  const CAM_DIST = 10.8;   // 放字幕时镜头拉近到这儿，字才够大

  const T = {
    in: 1.6,     // 从四面飞进来凝成字
    hold: 0.5,   // 凝住停一下，再开滚
    roll: 18.5,  // 滚动全程
    out: 1.5,    // 滚完淡出、镜头退回
  };

  const GOLD = [1.00, 0.88, 0.66];
  const GOLD_HEAD = [1.00, 0.94, 0.80];

  let S = null;

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const easeOut3 = (x) => 1 - Math.pow(1 - x, 3);
  const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* ---- 一句话 → 点云：自己排版、自己量 bbox、按预算撒点 ---- */
  function sampleText(text, targetH, budget) {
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
    if (maxx < 0) return { arr: new Float32Array(0), n: 0, gap: 0 };

    const bw = maxx - minx + 1, bh = maxy - miny + 1;
    const step = Math.max(1.55, Math.sqrt((bw * bh) / budget));
    const unit = targetH / bh;
    const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
    const pts = [];

    /* alpha 双线性采样：边缘按浓度概率取点，笔画边就干净，不会毛毛的 */
    const alphaAt = (x, y) => {
      const x0 = Math.max(0, Math.min(w - 1, x | 0));
      const y0 = Math.max(0, Math.min(h - 1, y | 0));
      const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
      const fx = Math.min(1, Math.max(0, x - x0)), fy = Math.min(1, Math.max(0, y - y0));
      const a00 = d[(y0 * w + x0) * 4 + 3], a10 = d[(y0 * w + x1) * 4 + 3];
      const a01 = d[(y1 * w + x0) * 4 + 3], a11 = d[(y1 * w + x1) * 4 + 3];
      return ((a00 * (1 - fx) + a10 * fx) * (1 - fy) + (a01 * (1 - fx) + a11 * fx) * fy) / 255;
    };

    for (let y = miny; y <= maxy; y += step) {
      for (let x = minx; x <= maxx; x += step) {
        /* 轻抖一下，别让点乖乖排成网格 */
        const jx = x + (Math.random() - 0.5) * step * 0.42;
        const jy = y + (Math.random() - 0.5) * step * 0.42;
        const a = alphaAt(jx, jy);
        if (a < 0.20) continue;
        if (a < 0.995 && Math.random() > (a - 0.20) / 0.80) continue;
        pts.push((jx - cx) * unit, -(jy - cy) * unit, (Math.random() - 0.5) * 0.08);
      }
    }
    return { arr: new Float32Array(pts), n: pts.length / 3, gap: step * unit };
  }

  /* ---- 把整份名单拼成一团点云，一次画完 ---- */
  function buildCloud(pxPerWorld) {
    const rows = [];
    let y = 0;
    rows.push({ text: TITLE, h: TITLE_H, y, tint: GOLD_HEAD, head: true, budget: 5200 });
    y -= TITLE_GAP;
    for (const name of NAMES) {
      rows.push({ text: name, h: ROW_H, y, tint: GOLD, head: false, budget: 4400 });
      y -= ROW_GAP;
    }

    const parts = [];
    let total = 0;
    for (const r of rows) {
      const s = sampleText(r.text, r.h, r.budget);
      if (!s.n) continue;
      const w = 1.0;
      parts.push({ s, y: r.y, tint: r.tint, w });
      total += s.n;
    }
    if (!total) return null;

    const home = new Float32Array(total * 3);
    const start = new Float32Array(total * 3);
    const seed = new Float32Array(total);
    const size = new Float32Array(total);
    const col = new Float32Array(total * 3);
    const rowY = new Float32Array(total);

    let k = 0;
    for (const p of parts) {
      /* 点的大小跟着字距走：间距多宽，点就多大，笔画才是连的 */
      const dot = Math.min(7.0, Math.max(2.5, (p.s.gap || 0.03) * pxPerWorld * 1.06));
      for (let i = 0; i < p.s.n; i++) {
        home[k * 3] = p.s.arr[i * 3];
        home[k * 3 + 1] = p.s.arr[i * 3 + 1] + p.y;
        home[k * 3 + 2] = p.s.arr[i * 3 + 2];

        /* 起点：外面一圈球壳上随机散着，飞进来凝字 */
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(Math.random() * 2 - 1);
        const rad = 2.2 + Math.random() * 4.6;
        start[k * 3] = Math.sin(ph) * Math.cos(th) * rad;
        start[k * 3 + 1] = Math.cos(ph) * rad * 0.8;
        start[k * 3 + 2] = Math.sin(ph) * Math.sin(th) * rad;

        seed[k] = Math.random();
        size[k] = dot * (0.94 + Math.random() * 0.12);
        rowY[k] = p.y;

        const t = p.tint;
        const w = (0.94 + Math.random() * 0.14) * p.w;
        col[k * 3] = t[0] * w;
        col[k * 3 + 1] = t[1] * w;
        col[k * 3 + 2] = t[2] * w;
        k++;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(home, 3));
    geo.setAttribute('aStart', new THREE.Float32BufferAttribute(start, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aRowY', new THREE.Float32BufferAttribute(rowY, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uScroll: { value: 0 },
        uOpacity: { value: 1 },
        uHalfY: { value: 4.0 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uRef: { value: CAM_DIST },
      },
      vertexShader: `
        uniform float uTime, uProgress, uScroll, uOpacity, uHalfY, uPixel, uRef;
        attribute vec3 aStart, aColor;
        attribute float aSeed, aRowY, aSize;
        varying vec3 vCol;
        varying float vA;
        void main() {
          /* 飞进来：每颗点自己错开一点时间，像被风吹到一起 */
          float t = clamp((uProgress - aSeed * 0.42) / 0.58, 0.0, 1.0);
          float e = 1.0 - pow(1.0 - t, 3.0);
          vec3 p = mix(aStart, position, e);

          /* 滚动：整团往上推 */
          p.y += uScroll;
          /* 凝住以后极轻地呼吸，别死板 */
          p.x += sin(uTime * 0.9 + aSeed * 21.0 + aRowY) * 0.012 * e;
          p.y += cos(uTime * 0.8 + aSeed * 27.0) * 0.012 * e;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixel * (uRef / max(1.0, -mv.z)) * (0.40 + 0.60 * e);
          gl_Position = projectionMatrix * mv;
          vCol = aColor;
          /* 滚到画面上下沿就淡掉，不硬切 */
          float edge = smoothstep(uHalfY * 1.02, uHalfY * 0.72, abs(p.y));
          vA = uOpacity * (0.26 + 0.74 * e) * edge * (0.70 + 0.30 * e);
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vA;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float a = smoothstep(0.5, 0.02, r);
          gl_FragColor = vec4(vCol * 1.06, a * vA * 0.80);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });

    const pts = new THREE.Points(geo, mat);
    pts.position.set(0, 0, Z);
    pts.frustumCulled = false;
    pts.renderOrder = 401;
    return { cloud: pts, rows: rows.length };
  }


  /* 字幕后面垫一层极淡的暗，树还在，只是让字看得清 */
  function makeVeil(halfY, camera) {
    const h = halfY * 2 * 1.35;
    const w = h * ((camera.aspect || 1.6));
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uOpacity;
        void main() {
          float r = length((vUv - 0.5) * vec2(1.06, 1.0)) * 2.0;
          float a = smoothstep(1.0, 0.06, r);
          gl_FragColor = vec4(0.010, 0.030, 0.026, a * 0.72 * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, 0, Z - 0.12);
    m.frustumCulled = false;
    m.renderOrder = 400;
    return m;
  }

  /* 画面在 Z 这个深度上能看见多高（半高），决定从哪进、到哪出 */
  function halfHeightAt(camera, dist) {
    const d = Math.max(1, (dist || camera.position.length()) - Z);
    return Math.tan((camera.fov * Math.PI) / 360) * d;
  }

  const spanOf = () => (NAMES.length) * ROW_GAP + TITLE_GAP - ROW_GAP;

  OT.CREDITS = {
    active: function () { return !!S; },

    /** ctx: { scene, camera, cam } */
    start: function (ctx) {
      if (S) return false;
      /* 半高按「拉近后」的机位算，别拿现在的机位，不然起滚位置对不上画面 */
      const halfY = halfHeightAt(ctx.camera, CAM_DIST);
      const pxPerWorld = (ctx.renderer ? ctx.renderer.domElement.height : window.innerHeight) / (2 * halfY);
      const built = buildCloud(pxPerWorld);
      if (!built) return false;

      built.cloud.material.uniforms.uHalfY.value = halfY;
      const veil = makeVeil(halfY, ctx.camera);
      ctx.scene.add(veil);
      ctx.scene.add(built.cloud);

      /* 名单从下往上滚：开头第一行在画面底下外面，结尾最后一行滚出画面上沿 */
      /* 开头「致 谢」就在画面正中成形，成形后再往上滚 */
      const distStart = 0;
      const distEnd = spanOf() + halfY + ROW_H;

      S = {
        scene: ctx.scene,
        camera: ctx.camera,
        cam: ctx.cam,
        cloud: built.cloud,
        veil,
        acc: 0,
        halfY,
        distStart,
        distEnd,
        yaw0: ctx.cam ? ctx.cam.yaw : 0,
        dist0: ctx.cam ? ctx.cam.dist : 16,
        freezeAt: null,
      };
      if (S.cam) S.cam.auto = false;
      return true;
    },

    update: function (dt, t) {
      if (!S) return;
      if (S.freezeAt != null) S.acc = Math.min(S.freezeAt, S.acc + dt);
      else S.acc += dt;
      const acc = S.acc;

      const u = S.cloud.material.uniforms;
      u.uTime.value = t;

      let scroll = S.distStart;
      let opacity = 1;
      let camDist = CAM_DIST;
      let finished = false;

      const inEnd = T.in + T.hold;
      const rollEnd = inEnd + T.roll;

      if (acc < T.in) {
        u.uProgress.value = clamp01(acc / T.in);
        opacity = clamp01(acc / 0.35);
        camDist = 16.0 - 5.2 * easeInOut(clamp01(acc / T.in));
      } else if (acc < inEnd) {
        u.uProgress.value = 1;
      } else if (acc < rollEnd) {
        u.uProgress.value = 1;
        const r = clamp01((acc - inEnd) / T.roll);
        /* 匀速滚，字幕就该是这个节奏；起步那 8% 稍微加点速，别一顿一顿 */
        const e = r < 0.08 ? (r * r) / 0.16 : r - 0.04;
        scroll = S.distStart + (S.distEnd - S.distStart) * e;
      } else {
        u.uProgress.value = 1;
        const b = clamp01((acc - rollEnd) / T.out);
        scroll = S.distEnd;
        opacity = 1 - easeInOut(b);
        camDist = CAM_DIST + 5.2 * easeInOut(b);
        if (b >= 1) finished = true;
      }

      u.uScroll.value = scroll;
      u.uOpacity.value = opacity;
      S.veil.material.uniforms.uOpacity.value = opacity;

      if (S.cam) {
        S.cam.yawTarget = S.yaw0 * (1 - easeInOut(clamp01(acc / 1.0)));
        S.cam.pitchTarget = 0.10;
        S.cam.distTarget = camDist;
      }

      if (finished) this._finish();
    },

    freeze: function (sec) {
      if (S) S.freezeAt = sec;
    },

    abort: function () {
      if (S) this._finish();
    },

    _finish: function () {
      const s = S;
      if (!s) return;
      S = null;
      s.scene.remove(s.veil);
      s.veil.geometry.dispose();
      s.veil.material.dispose();
      s.scene.remove(s.cloud);
      s.cloud.geometry.dispose();
      s.cloud.material.dispose();
      if (s.cam) {
        s.cam.auto = true;
        s.cam.distTarget = s.dist0;
      }
    },
  };
})();
