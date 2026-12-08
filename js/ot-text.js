/* 祝福树 · 文字粒子化（自己采样，不依赖任何字体资源文件） */
(function () {
  'use strict';
  const OT = (window.OT = window.OT || {});

  const MAX_POINTS = 15000;

  /**
   * 把一句话采样成一组 3D 目标点。
   * 用系统字体在离屏 canvas 上画字，再按像素透明度取点。
   */
  OT.sampleWish = function (text, opt) {
    const o = opt || {};
    const MAXP = o.maxPoints || MAX_POINTS;
    const MAXW = o.maxWidth || 7.0;
    const FS = 200;
    const FONT = `900 ${FS}px "Microsoft YaHei","PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif`;

    const probe = document.createElement('canvas').getContext('2d');
    probe.font = FONT;
    const tw = probe.measureText(text).width;

    const padX = FS * 0.22;
    const w = Math.ceil(tw + padX * 2);
    const h = Math.ceil(FS * 1.45);

    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(text, padX, h * 0.52);

    const data = ctx.getImageData(0, 0, w, h).data;

    // 先粗扫一遍，估个步长，保证点数可控
    let lit = 0;
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        if (data[(y * w + x) * 4 + 3] > 140) lit++;
      }
    }
    const rough = Math.max(1, lit);
    let step = 2;
    while (step < 7 && rough / (step * step) * 4 > MAXP) step++;

    // 采样时给每个点一点随机抖动，避免排成整齐的方格
    const pts = [];
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const jx = x + (Math.random() - 0.5) * step * 0.95;
        const jy = y + (Math.random() - 0.5) * step * 0.95;
        const sx = Math.min(w - 1, Math.max(0, jx | 0));
        const sy = Math.min(h - 1, Math.max(0, jy | 0));
        if (data[(sy * w + sx) * 4 + 3] > 120) {
          pts.push((jx - w / 2) / step, -(jy - h / 2) / step);
        }
      }
    }

    // 归一到世界坐标：整句宽度压在 7 个单位内
    const WORLD_W = Math.min(MAXW, Math.max(2.2, tw / FS * 1.5));
    const unit = WORLD_W / (w / step);
    const out = new Float32Array(pts.length / 2 * 3);
    for (let i = 0, j = 0; i < pts.length; i += 2, j += 3) {
      out[j] = pts[i] * unit;
      out[j + 1] = pts[i + 1] * unit * 1.34;
      out[j + 2] = (Math.random() - 0.5) * 0.22;
    }

    return { position: out, count: out.length / 3, width: WORLD_W };
  };

  /** 造一片文字粒子云：从随机球面聚拢成字，再飞进树里。 */
  OT.makeWish = function (text, origin, treeSamples, opt) {
    const s = OT.sampleWish(text, opt);
    if (s.count === 0) return null;

    const n = s.count;
    const target = s.position;
    const start = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    const col = new Float32Array(n * 3);
    const tgt = new Float32Array(n * 3);

    const ox = origin ? origin.x : 0;
    const oy = origin ? origin.y : 0;
    const oz = origin ? origin.z : 0;
    const nt = treeSamples ? treeSamples.length / 3 : 0;

    const PAL = [
      [1.00, 0.87, 0.55],
      [0.80, 0.93, 1.00],
      [1.00, 0.78, 0.86],
      [0.86, 1.00, 0.86],
      [0.95, 0.88, 1.00],
    ];
    const pal = PAL[Math.floor(Math.random() * PAL.length)];

    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const r = 2.4 + Math.random() * 3.6;
      start[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      start[i * 3 + 1] = Math.cos(ph) * r * 0.75 + 1.1;
      start[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;

      // 归宿：树上随机一个点，换算成局部坐标
      if (nt > 0) {
        const k = (Math.random() * nt) | 0;
        tgt[i * 3] = treeSamples[k * 3] - ox;
        tgt[i * 3 + 1] = treeSamples[k * 3 + 1] - oy;
        tgt[i * 3 + 2] = treeSamples[k * 3 + 2] - oz;
      } else {
        tgt[i * 3] = target[i * 3];
        tgt[i * 3 + 1] = target[i * 3 + 1];
        tgt[i * 3 + 2] = target[i * 3 + 2];
      }

      seed[i] = Math.random();
      const w = 0.7 + Math.random() * 0.6;
      col[i * 3] = pal[0] * w;
      col[i * 3 + 1] = pal[1] * w;
      col[i * 3 + 2] = pal[2] * w;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(target, 3));
    geo.setAttribute('aStart', new THREE.Float32BufferAttribute(start, 3));
    geo.setAttribute('aTarget', new THREE.Float32BufferAttribute(tgt, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uMerge: { value: 0 },
        uFade: { value: 1 },
        uPixel: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uOrigin: { value: new THREE.Vector3(0, 0, 0) },
      },
      vertexShader: `
        uniform float uTime, uProgress, uMerge, uFade, uPixel;
        uniform vec3 uOrigin;
        attribute vec3 aStart, aColor, aTarget;
        attribute float aSeed;
        varying vec3 vCol;
        varying float vA;
        void main() {
          float t = clamp((uProgress - aSeed * 0.45) / 0.55, 0.0, 1.0);
          float e = 1.0 - pow(1.0 - t, 3.0);

          vec3 p = mix(aStart, position, e);
          p += uOrigin;

          // 聚拢后轻轻呼吸
          p.x += sin(uTime * 1.4 + aSeed * 18.0) * 0.018 * e;
          p.y += cos(uTime * 1.1 + aSeed * 23.0) * 0.018 * e;

          // 第二阶段：散开飞进树里
          float m = clamp(uMerge, 0.0, 1.0);
          float bow = sin(3.14159265 * m);
          vec3 home = aTarget + uOrigin;
          p = mix(p, home, smoothstep(0.0, 1.0, m));
          p += vec3(0.0, 0.75, 0.55) * bow * 0.55;
          p.x += sin(uTime * 5.0 + aSeed * 40.0) * 0.05 * bow;
          p.y += cos(uTime * 4.2 + aSeed * 31.0) * 0.05 * bow;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (0.7 + aSeed * 0.7) * uPixel * (21.0 / max(1.0, -mv.z))
                         * (0.4 + 0.6 * e) * (1.0 - 0.65 * m);
          gl_Position = projectionMatrix * mv;

          vCol = aColor;
          vA = uFade * (0.48 + 0.5 * e) * (1.0 - smoothstep(0.80, 1.0, m));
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
          gl_FragColor = vec4(vCol * 1.1, a * a * vA);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  };
})();
