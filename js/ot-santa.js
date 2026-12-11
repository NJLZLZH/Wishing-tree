/* 祝福树 · 第六十句的彩蛋：粒子圣诞老人拉着雪橇从树梢飞过
   图来自 img/santa.png，采样成点云，沿一条抛物线横穿天空，身后拖一条星尘尾巴。*/
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});

  // 按本脚本所在的 js/ 目录往上找 img/，放在哪个页面下都能取到图
  const SELF = document.currentScript && document.currentScript.src;
  const SRC = SELF ? new URL('../img/santa.png', SELF).href : './img/santa.png';
  const UNIT_W = 4.2;      // 整张图在世界里的宽度（世界单位）
  const STEP = 2;          // 采样步长（像素）
  const FLY = 11;          // 一头飞到另一头，秒
  const TRAIL_N = 760;
  const SPARK_N = 800;
  const TRAIL_RATE = 95;   // 每秒撒几颗尾巴上的星尘
  let sampled = false;     // 图采样好了没
  let pts = null;          // { pos, col, size, phase, w, h, unit }

  const imgEl = new Image();
  imgEl.onload = function () {
    try { pts = sample(imgEl); sampled = true; } catch (e) { /* 采样失败就不放彩蛋 */ }
  };
  imgEl.src = SRC;

  /* ---------- 把图切成点 ---------- */
  function sample(el) {
    const w = el.naturalWidth, h = el.naturalHeight;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.drawImage(el, 0, 0);
    const data = g.getImageData(0, 0, w, h).data;

    const pos = [], col = [], size = [], phase = [];
    const unit = UNIT_W / w;
    for (let y = 0; y < h; y += STEP) {
      for (let x = 0; x < w; x += STEP) {
        const i = (y * w + x) * 4;
        if (data[i + 3] < 96) continue;
        if (Math.random() < 0.1) continue;    // 稍微稀疏一点，点云别太密
        // 往亮里提一点，加色混合下暗色才不会糊成一片
        const r = Math.min(1, data[i] / 255 * 1.36 + 0.2);
        const gg = Math.min(1, data[i + 1] / 255 * 1.36 + 0.2);
        const b = Math.min(1, data[i + 2] / 255 * 1.36 + 0.2);
        pos.push((x - w * 0.5) * unit, (h * 0.5 - y) * unit, (Math.random() - 0.5) * 0.06);
        col.push(r, gg, b);
        size.push(0.039 * (0.78 + Math.random() * 0.5));
        phase.push(Math.random() * 6.283);
      }
    }
    return { pos, col, size, phase, w, h, unit };
  }

  /* ---------- 小圆点贴图 ---------- */
  let TEX = null;
  function tex() {
    if (TEX) return TEX;
    const s = 64;
    const cv = document.createElement('canvas');
    cv.width = cv.height = s;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.22, 'rgba(255,252,245,0.92)');
    grd.addColorStop(0.5, 'rgba(255,240,210,0.30)');
    grd.addColorStop(1, 'rgba(255,235,200,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    TEX = new THREE.CanvasTexture(cv);
    TEX.needsUpdate = true;
    return TEX;
  }

  const VS = [
    'attribute float aSize;',
    'attribute float aAlpha;',
    'attribute vec3 aColor;',
    'attribute float aPhase;',
    'uniform float uTime;',
    'uniform float uScale;',
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'void main() {',
    '  vColor = aColor;',
    '  float tw = 0.86 + 0.14 * sin(uTime * 2.1 + aPhase);',
    '  vAlpha = aAlpha * tw;',
    '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
    '  gl_PointSize = aSize * uScale / max(0.6, -mv.z);',
    '  gl_Position = projectionMatrix * mv;',
    '}',
  ].join('\n');

  const FS = [
    'uniform sampler2D uTex;',
    'varying vec3 vColor;',
    'varying float vAlpha;',
    'void main() {',
    '  vec4 t = texture2D(uTex, gl_PointCoord);',
    '  float a = t.a * vAlpha;',
    '  if (a < 0.004) discard;',
    '  gl_FragColor = vec4(vColor * t.rgb, a);',
    '}',
  ].join('\n');

  function mat() {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uScale: { value: 900 }, uTex: { value: tex() } },
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
  }

  /* ---------- 星尘池：尾巴和礼花共用 ---------- */
  function makePool(n, tex) {
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    const phase = new Float32Array(n);
    const vx = new Float32Array(n), vy = new Float32Array(n), vz = new Float32Array(n);
    const life = new Float32Array(n), maxLife = new Float32Array(n), size0 = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setDrawRange(0, n);
    const m = mat();
    const points = new THREE.Points(geo, m);
    points.frustumCulled = false;
    let head = 0;
    return {
      points: points,
      material: m,
      geo: geo,
      spawn: function (p, v, c, s, ls) {
        const i = head;
        head = (head + 1) % n;
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        vx[i] = v.x; vy[i] = v.y; vz[i] = v.z;
        col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
        size0[i] = s;
        size[i] = s;
        life[i] = ls;
        maxLife[i] = ls;
        alpha[i] = 1;
        phase[i] = Math.random() * 6.283;
      },
      step: function (dt, gravity) {
        for (let i = 0; i < n; i++) {
          if (life[i] <= 0) { alpha[i] = 0; continue; }
          life[i] -= dt;
          if (life[i] <= 0) { life[i] = 0; alpha[i] = 0; continue; }
          pos[i * 3] += vx[i] * dt;
          pos[i * 3 + 1] += vy[i] * dt;
          pos[i * 3 + 2] += vz[i] * dt;
          vy[i] -= gravity * dt;
          const k = life[i] / maxLife[i];
          alpha[i] = k * k * 0.95;
          size[i] = size0[i] * (0.35 + 0.65 * k);
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
      },
      dispose: function () {
        geo.dispose();
        m.dispose();
      },
    };
  }

  /* ---------- 飞行轨道 ---------- */
  // 镜头空间里的固定轨道：镜头怎么转、屏幕多宽，都是从画面一侧划到另一侧
  const PATH = { w: 11, depth: 15, y0: -0.6, amp: 4.2 };
  function pathAt(u, out) {
    const s = Math.sin(Math.PI * u);
    out.set(
      -PATH.w + 2 * PATH.w * u,
      PATH.y0 + PATH.amp * Math.pow(Math.max(0, s), 0.8),
      -PATH.depth + (u - 0.5) * 1.4
    );
    return out;
  }
  function speedAt(u) {
    // 中间快一点，两头慢一点，别像匀速传送带
    return 0.72 + 0.75 * Math.sin(Math.PI * u);
  }

  /* ---------- 主体 ---------- */
  let S = null;

  function start(ctx) {
    if (!sampled || S || !ctx || !ctx.scene) return false;
    const scene = ctx.scene;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.pos), 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(pts.col), 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(pts.size), 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(pts.size.length).fill(1), 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(pts.phase), 1));
    const m = mat();
    const cloud = new THREE.Points(geo, m);
    cloud.frustumCulled = false;

    const cam = ctx.camera || null;
    const aspect = (cam && cam.aspect) || (window.innerWidth / Math.max(1, window.innerHeight));
    const fov = (cam ? cam.fov : 46) * Math.PI / 180;
    const halfH = PATH.depth * Math.tan(fov / 2);
    PATH.w = halfH * aspect + UNIT_W * 1.15;

    // 挂在镜头上，保证任何屏幕比例下都在画面里飞
    let host = scene;
    if (cam) {
      if (!cam.parent) scene.add(cam);
      cam.updateMatrixWorld();
      host = cam;
    }

    const group = new THREE.Group();
    group.add(cloud);
    host.add(group);

    const trail = makePool(TRAIL_N, tex());
    const spark = makePool(SPARK_N, tex());
    host.add(trail.points);
    host.add(spark.points);

    const scaleRef = ctx.camera
      ? window.innerHeight / (2 * Math.tan((ctx.camera.fov * Math.PI / 180) / 2))
      : 900;

    S = {
      scene: scene,
      host: host,
      group: group,
      cloud: cloud,
      mat: m,
      geo: geo,
      trail: trail,
      spark: spark,
      topStar: ctx.topStar || null,
      t: 0,
      u: 0,
      uPrev: 0,
      spawned: 0,       // 尾巴已经撒了多少颗
      starShown: false,
      burst: -1,        // 越过树顶那一刻
      dot: new THREE.Vector3(),
      prev: new THREE.Vector3(),
      prevSet: false,
      scaleRef: scaleRef,
      fit: Math.min(1, Math.max(0.52, aspect / 1.4)),
      done: false,
    };
    pathAt(0, S.prev);
    return true;
  }

  function update(dt, t) {
    if (!S) return;
    S.t += dt;
    const U = S.u;

    // 进度推进（两头慢中间快）
    S.u = Math.min(1.02, S.u + dt / FLY * speedAt(S.u) * 1.05);

    const u = Math.min(1, S.u);
    const p = pathAt(u, S.dot);
    S.group.position.copy(p);

    // 大小：远处小、掠过树顶时最大（竖屏按比例收一点，别把整个屏占满）
    const k = (0.44 + 0.54 * Math.sin(Math.PI * u)) * S.fit;
    S.group.scale.setScalar(k);

    // 姿态：顺着他飞的斜率微微抬，再加一点点摇摆
    const ahead = pathAt(Math.min(1, u + 0.01), new THREE.Vector3());
    const dx = ahead.x - p.x, dy = ahead.y - p.y;
    const tilt = Math.atan2(dy, Math.max(0.001, dx)) * 0.55;
    S.group.rotation.z = tilt + Math.sin(S.t * 1.7) * 0.025;
    S.group.rotation.x = Math.sin(S.t * 1.1) * 0.02;


    S.mat.uniforms.uTime.value = t;
    S.mat.uniforms.uScale.value = S.scaleRef * 1.0;
    S.trail.material.uniforms.uTime.value = t;
    S.trail.material.uniforms.uScale.value = S.scaleRef;
    S.spark.material.uniforms.uTime.value = t;
    S.spark.material.uniforms.uScale.value = S.scaleRef;

    // 星尘尾巴：从雪橇后方均匀撒
    const want = Math.floor((S.t) * TRAIL_RATE * 1.0);
    const emitN = Math.min(26, want - S.spawned);
    if (emitN > 0 && S.u < 1.0) {
      const tailLocal = new THREE.Vector3(-2.05, -0.95, 0);
      for (let i = 0; i < emitN; i++) {
        S.spawned++;
        const off = tailLocal.clone().applyEuler(S.group.rotation).multiplyScalar(S.group.scale.x);
        const wp = off.add(S.group.position);
        wp.x += (Math.random() - 0.5) * 0.25;
        wp.y += (Math.random() - 0.5) * 0.25;
        const warm = Math.random();
        const c = [
          1.0,
          0.72 + 0.24 * warm,
          0.45 + 0.35 * warm,
        ];
        const v = new THREE.Vector3(
          -0.55 - Math.random() * 0.85,
          -0.10 - Math.random() * 0.30,
          (Math.random() - 0.5) * 0.25
        );
        S.trail.spawn(wp, v, c, 0.038 + Math.random() * 0.045, 1.7 + Math.random() * 1.5);
      }
      S.spawned = want;
    }

    // 飞到树顶上方那一下，往下撒一把光
    if (!S.starShown && u >= 0.5) {
      S.starShown = true;
      S.burst = 0;
      const N = Math.floor(SPARK_N * 0.34);
      for (let i = 0; i < N; i++) {
        const r = Math.random();
        const wp = new THREE.Vector3(
          p.x + (Math.random() - 0.5) * 8.6,
          p.y - 0.2 - Math.random() * 2.6,
          p.z + (Math.random() - 0.5) * 3.0
        );
        const v = new THREE.Vector3(
          (Math.random() - 0.5) * 0.9,
          -0.25 - r * 0.7,
          (Math.random() - 0.5) * 0.4
        );
        const c = [1.0, 0.88 + Math.random() * 0.1, 0.66 + Math.random() * 0.22];
        S.spark.spawn(wp, v, c, 0.03 + Math.random() * 0.05, 2.4 + Math.random() * 2.2);
      }
    }

    // 树顶的星跟着亮一下
    if (S.topStar) {
      const since = S.t - (S.starShown ? (FLY * 0.5) : 0);
      const flash = S.starShown ? Math.max(0, 1 - Math.abs(since) / 1.6) : 0;
      const base = 2.35 + Math.sin(t * 1.4) * 0.12;
      const s2 = base * (1 + flash * 0.85);
      S.topStar.scale.set(s2, s2, 1);
      S.topStar.material.rotation += dt * (0.25 + flash * 2.2);
    }

    S.trail.step(dt, 0.22);
    S.spark.step(dt, 0.16);

    // 飞出去了，尾巴散完就收摊
    if (S.u >= 1.02) {
      S.trail.material.uniforms.uScale.value = S.scaleRef;
      if (S.t > FLY + 4.2) finish();
    }
  }

  function finish() {
    if (!S) return;
    const s = S;
    S = null;
    s.host.remove(s.group);
    s.host.remove(s.trail.points);
    s.host.remove(s.spark.points);
    s.geo.dispose();
    s.mat.dispose();
    s.trail.dispose();
    s.spark.dispose();
    if (s.topStar) {
      const b = 2.35;
      s.topStar.scale.set(b, b, 1);
    }
  }

  OT.SANTA = {
    ready: function () { return sampled; },
    active: function () { return !!S; },
    start: start,
    update: update,
    stop: finish,
  };
})();
