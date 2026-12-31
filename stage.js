// ===== 首頁舞台：隨捲動演出的望遠鏡 =====
// 不需要任何函式庫。模型來自 model/telescope.js（由 scripts/build-model.js 產生）。
// 想調整某一幕的鏡頭，改下面的 SCENES 就好；每一幕對應 index.html 裡同名的 data-scene。
(() => {
  const stage = document.getElementById('stage');
  if (!stage) return;
  const wrap = stage.parentElement;
  const canvas = document.getElementById('scope');
  const flood = document.getElementById('flood');
  const big = document.getElementById('big');
  const Sky = window.Sky;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const mix = (a, b, t) => a + (b - a) * t;

  // ---------- 每一幕的狀態 ----------
  // yaw 自轉、pitch 俯仰、roll 傾斜（弧度）；focus 鏡頭對準的高度（公尺）；dist 距離；ox/oy 畫面位移
  // off/vis：各段的上下位移與可見度，順序 [主鏡座, 下桁架, 中段, 上桁架, 前段, 主鏡]
  // pts 星塵可見度；burst 星塵散開程度；wake 主鏡甦醒；key 主光；ray 光路；len 星軌長度；sky 星空亮度
  const BASE = {
    yaw: .5, pitch: .35, roll: 0, focus: 0, dist: 4.4, ox: 0, oy: 0,
    off: [0, 0, 0, 0, 0, 0], vis: [1, 1, 1, 1, 1, 1],
    pts: 0, burst: 0, wake: 1, key: 1, ray: 0, len: .16, sky: 1, cx: .7, cy: .62, bigA: 1, spin: 1
  };
  const lone = [0, 0, 0, 0, 0, 1];
  const SCENES = {
    hero:   { yaw: .4, pitch: .5, roll: -.62, focus: .08, dist: 3.7, ox: .2, oy: .16, big: '17.5″', len: .3, m: { ox: .06, oy: .26, dist: 4.6, roll: -.5 } },
    y1985:  { yaw: 1.3, pitch: .32, roll: -.12, focus: 0, dist: 4.5, ox: .36, vis: [0, 0, 0, 0, 0, 0], pts: 1, burst: .015, key: .5, len: .1, big: '1985', m: { ox: 0, oy: .34, dist: 5.6 } },
    y1986:  { yaw: 2.0, pitch: .95, roll: -.3, focus: -.8, dist: 1.75, ox: .4, vis: lone, pts: .25, burst: .9, wake: .25, key: .8, len: .05, big: '1986', m: { ox: 0, oy: .38, dist: 2.5 } },
    y1987:  { yaw: 2.6, pitch: 1.2, roll: -.15, focus: -.8, dist: 1.55, ox: .4, vis: lone, pts: 0, burst: 1.4, wake: .2, key: .7, len: .03, big: '1987', m: { ox: 0, oy: .38, dist: 2.3 } },
    sleep:  { yaw: 3.4, pitch: 1.36, roll: 0, focus: -.8, dist: 1.5, ox: .4, vis: lone, burst: 1.4, wake: 0, key: .07, sky: .06, len: 0, big: 'count', bigA: .8, m: { ox: 0, oy: .38, dist: 2.2 } },
    y2022:  { yaw: 4.2, pitch: 1.12, roll: .1, focus: -.8, dist: 1.12, ox: .34, vis: lone, burst: 1.4, wake: 1, key: 1.25, len: .5, big: '2022', m: { ox: 0, oy: .36, dist: 1.8 } },
    y2024:  { yaw: 5.4, pitch: .62, roll: -.1, focus: -.05, dist: 3.9, ox: .36, off: [-.05, .06, .2, .36, .52, 0], pts: .5, burst: .06, wake: 1, key: 1.1, len: .4, big: '2024', m: { ox: 0, oy: .34, dist: 5.6 } },
    flood:  { yaw: 6.2, pitch: 1.05, roll: 0, focus: -.2, dist: 2.4, ox: 0, wake: 1, key: 1.2, len: .9, big: '', m: { dist: 3.4 } },
    design: { yaw: 6.9, pitch: .3, roll: -.18, focus: 0, dist: 3.7, ox: .36, big: 'F/4.5', m: { ox: 0, oy: .32, dist: 5.4 } },
    front:  { yaw: 7.6, pitch: .62, roll: -.12, focus: .84, dist: 1.6, ox: .32, off: [-.4, -.35, -.3, -.22, 0, -.4], big: '×8', spin: .5, m: { ox: 0, oy: .36, dist: 2.7 } },
    middle: { yaw: 8.5, pitch: .5, roll: .08, focus: -.38, dist: 1.75, ox: .32, off: [-.42, -.3, 0, .3, .42, -.42], big: '6 cm', spin: .5, m: { ox: 0, oy: .36, dist: 3 } },
    rear:   { yaw: 9.4, pitch: .74, roll: 0, focus: -.72, dist: 1.75, ox: .32, off: [0, 0, .5, .8, 1, .36], vis: [1, 0, 0, 0, 0, 1], big: '×18', spin: .5, m: { ox: 0, oy: .36, dist: 2.9 } },
    light:  { yaw: 9.42, pitch: .1, roll: 0, focus: .12, dist: 4.7, ox: .3, ray: 1, big: '2000', spin: 0, m: { ox: 0, oy: .32, dist: 6.6 } }
  };
  const NUM = ['yaw', 'pitch', 'roll', 'focus', 'dist', 'ox', 'oy', 'pts', 'burst', 'wake', 'key', 'ray', 'len', 'sky', 'cx', 'cy', 'bigA', 'spin'];

  const els = [...wrap.querySelectorAll('[data-scene]')].map(el => ({
    el, name: el.dataset.scene, copy: el.querySelector('.copy'), a: 0, b: 0
  }));
  let vw = 0, vh = 0, mobile = false, floodEl = wrap.querySelector('[data-scene="flood"]'), floodTop = 0, floodH = 0, wrapTop = 0, wrapH = 0;

  function sceneState(name) {
    const s = SCENES[name] || {};
    return { ...BASE, ...s, ...(mobile ? s.m : {}) };
  }
  function layout() {
    vw = stage.clientWidth; vh = stage.clientHeight;
    mobile = vw < 820;
    const y = scrollY, top = el => el.getBoundingClientRect().top + y;
    wrapTop = top(wrap); wrapH = wrap.offsetHeight;
    for (const e of els) {
      const t = top(e.el), h = e.el.offsetHeight, slack = Math.max(0, h - vh);
      e.a = t + vh / 2; e.b = e.a + slack; // 這一幕「停住」的區間
      if (e.a > e.b) e.b = e.a;
      e.s = sceneState(e.name);
    }
    els[0].a = -1e6;
    floodTop = top(floodEl); floodH = floodEl.offsetHeight;
    fitBig();
  }

  // ---------- 背後的大字 ----------
  let bigText = null, bigShape = '';
  function fitBig() {
    if (!bigText) return;
    const span = big.firstElementChild;
    span.textContent = bigShape; big.style.fontSize = '200px';
    const w = span.offsetWidth || 1;
    span.textContent = bigText;
    big.style.fontSize = Math.min(200 * vw * .97 / w, vh * (mobile ? .6 : 1.02)) + 'px';
  }
  function setBig(t) {
    if (t === bigText) return;
    bigText = t; big.firstElementChild.textContent = t;
    const shape = t.replace(/\d/g, '0'); // 用同寬的 0 量寬度，數字跳動時大小不會變
    if (shape !== bigShape) { bigShape = shape; fitBig(); }
  }

  // ---------- WebGL ----------
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  const T = window.TELESCOPE;
  if (!gl || !T) document.documentElement.classList.add('no-3d');

  const VS_COMMON = `
    uniform mat3 uRot; uniform float uFocus, uDist, uBurst; uniform vec2 uShift, uLens; uniform float uOff[6];
    float hh(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
    vec4 project(vec3 v){
      float n = .05, f = 30.;
      return vec4(v.x * uLens.x + uShift.x * -v.z, v.y * uLens.y + uShift.y * -v.z,
                  (v.z * (f + n) + 2. * f * n) / (n - f), -v.z);
    }`;
  const FS_ENV = `
    uniform float uKey, uDay;
    float lobe(vec3 d, vec3 k, float w){ return exp((dot(d, k) - 1.) / w); }
    // 假想的攝影棚：左上主燈、右側紫色長條燈、下方紅光手電筒
    vec3 env(vec3 d, float rough){
      vec3 key = normalize(vec3(-.55, .62, .56)), rim = normalize(vec3(.92, .22, -.32)), low = normalize(vec3(-.45, -.8, .3)), back = normalize(vec3(-.8, .1, -.6));
      vec3 night = mix(vec3(.012,.010,.020), vec3(.05,.045,.075), d.y * .5 + .5);
      night += vec3(1.,.97,.92) * 2.6 * uKey * lobe(d, key, .04 + rough * .5);
      night += vec3(.62,.44,1.) * 2.4 * mix(.25, 1., uKey) * lobe(d, rim, .05 + rough * .35);
      night += vec3(.9,.9,1.) * .8 * uKey * lobe(d, back, .06 + rough * .4);
      night += vec3(1.,.16,.07) * .4 * uKey * lobe(d, low, .10 + rough * .4);
      vec3 day = mix(vec3(.20,.09,.42), vec3(.82,.72,1.), smoothstep(-.7, .8, d.y));
      day += vec3(1.) * 2.4 * lobe(d, key, .06 + rough * .5);
      day += vec3(1.,.92,1.) * 1.1 * lobe(d, rim, .06 + rough * .35);
      return mix(night, day, uDay);
    }`;

  let solid, points, rays, meshes = [], rayMesh, ready = false, readyAt = 0;
  const U = {};
  function program(name, vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
    U[name] = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name.replace('[0]', '');
      U[name][n] = gl.getUniformLocation(p, n);
    }
    return p;
  }

  function initGL() {
    solid = program('solid', `
      layout(location=0) in vec4 aPos; layout(location=1) in vec3 aNor;
      ${VS_COMMON}
      uniform float uScale;
      out vec3 vObj, vN, vV; out float vR, vUp; flat out int vMat, vGroup;
      void main(){
        int tag = int(aPos.w + .5); vGroup = tag / 8; vMat = tag - vGroup * 8;
        vec3 c = aPos.xyz * uScale;               // CAD 座標（公尺，Z 朝上）
        vObj = c;
        vec3 p = vec3(c.x, c.z + uOff[vGroup], -c.y);
        vec3 n = vec3(aNor.x, aNor.z, -aNor.y);
        vR = dot(normalize(vec2(c.x, c.y) + 1e-5), vec2(aNor.x, aNor.y)) * smoothstep(.05, .2, length(c.xy));
        vN = uRot * n; vUp = aNor.z;
        vec3 v = uRot * (p - vec3(0., uFocus, 0.)); v.z -= uDist;
        vV = v; gl_Position = project(v);
      }`, `
      in vec3 vObj, vN, vV; in float vR, vUp; flat in int vMat, vGroup;
      uniform mat3 uRot; uniform float uVis[6], uWake, uLen, uTime; out vec4 o;
      ${FS_ENV}
      ${window.SKY_GLSL}
      float n3(vec3 p){ p = floor(p); return fract(sin(dot(p, vec3(12.98, 78.23, 37.71))) * 43758.5453); }
      void main(){
        float vis = uVis[vGroup];
        if (vis < .999 && n3(vObj * 260.) * .97 + .03 > vis) discard;   // 溶解成星塵
        vec3 N = normalize(vN), V = normalize(-vV);
        if (dot(N, V) < 0.) N = -N;
        vec3 R = reflect(-V, N);
        float F = pow(1. - max(dot(N, V), 0.), 5.);
        vec3 c;
        if (vMat == 2) {
          bool top = vUp > .5;                       // 凹面與邊緣的環
          float rr = length(vObj.xy) / .2225;
          if (top) {
            // 鏡面：映出同一片星軌；沒醒來時蒙著灰
            // 用拋物面的公式算法線，倒影才不會被模型的三角形切碎
            vec3 M = reflect(-V, normalize(uRot * vec3(-vObj.x * .8, 1., vObj.y * .8)));
            vec2 q = vObj.xy * 2300. + M.xy * 260.;
            vec3 stars = trails(q, uLen, uTime * .012, 1.) * 1.7;
            float dust = .5 + .5 * n3(vObj * 900.) * n3(vObj * 210. + 3.);
            vec3 sleep = env(N, 1.) * vec3(.16,.15,.17) * dust + env(R, .35) * .10;
            float sheen = exp(-pow((q.x * .6 + q.y - 210.) / 130., 2.)) * .22;    // 斜斜一道反光
            vec3 glass = env(M, .06) * mix(.025, .7, uDay) + stars * (1. - uDay * .7) + vec3(.03,.018,.07) + vec3(.8,.75,1.) * sheen * (1. - uDay);
            c = mix(sleep, glass, uWake);
            c += vec3(.75,.62,1.) * smoothstep(.94, 1., rr) * (.12 + .7 * uWake) * mix(.25, 1., uKey);
          } else {
            c = env(R, .12) * .55 + vec3(.10,.09,.14) * (.3 + uWake);
          }
        } else if (vMat == 3) {
          c = env(R, .10) * .9;
        } else if (vMat == 1) {
          float weave = .7 + .3 * step(.5, fract((vObj.x + vObj.z) * 90.)) * step(.5, fract((vObj.y - vObj.z) * 90.));
          c = env(N, .9) * vec3(.035,.032,.045) + env(R, .16) * (.09 + .8 * F) * weave;
        } else {
          float ao = .5 + .5 * smoothstep(-1., .6, vR);
          c = (env(N, .8) * mix(.15, .26, uDay) + env(R, .15) * (.55 + .45 * F)) * vec3(.93,.94,1.) * ao;
        }
        c = 1. - exp(-c * 1.25);
        o = vec4(pow(c, vec3(1. / 2.2)), 1.);
      }`);

    points = program('points', `
      layout(location=0) in vec4 aPos;
      ${VS_COMMON}
      uniform float uScale, uTime, uDpr; out float vA; out float vH;
      void main(){
        int tag = int(aPos.w + .5); int g = tag / 8;
        vec3 c = aPos.xyz * uScale;
        float id = float(gl_VertexID % 65521);
        float a = hh(id), b = hh(id + 7.7), e = hh(id + 31.4);
        vec3 dir = normalize(vec3(a, b, e) - .5);
        vec3 p = vec3(c.x, c.z + uOff[g], -c.y) + dir * uBurst * (.25 + 1.6 * e) + vec3(0., uBurst * .35 * a, 0.);
        p += dir * .004 * sin(uTime * .8 + a * 6.28);
        vec3 v = uRot * (p - vec3(0., uFocus, 0.)); v.z -= uDist;
        vA = (.35 + .65 * e) * (.7 + .3 * sin(uTime * (1. + b * 2.) + a * 40.));
        vH = a;
        gl_Position = g == 5 ? vec4(2., 2., 2., 1.) : project(v);
        gl_PointSize = uDpr * (1.3 + 1.7 * e * e);
      }`, `
      in float vA, vH; uniform float uPts; out vec4 o;
      void main(){
        float d = length(gl_PointCoord - .5);
        float a = smoothstep(.5, .2, d) * vA * uPts;
        vec3 c = vH < .7 ? vec3(.74,.60,1.) : vec3(1.,.98,.95);
        o = vec4(c * a, a * .6);
      }`);

    // 半透明光束：正對視線處最厚、邊緣淡出；越接近焦點越濃
    rays = program('rays', `
      layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aK; // 路徑長, 濃度
      ${VS_COMMON}
      out vec3 vN, vV; out float vL, vA;
      void main(){
        vec3 v = uRot * (aPos - vec3(0., uFocus, 0.)); v.z -= uDist;
        vN = uRot * aNor; vV = v; vL = aK.x; vA = aK.y;
        gl_Position = project(v);
      }`, `
      in vec3 vN, vV; in float vL, vA; uniform float uRay, uTime; out vec4 o;
      void main(){
        float head = uRay * 5.2;
        float thick = abs(dot(normalize(vN), normalize(vV)));
        float a = vA * mix(.30, 1., thick);
        a *= smoothstep(head, head - .5, vL) * smoothstep(0., .75, vL);
        a *= .88 + .12 * sin((vL * 1.6 - uTime * .35) * 6.2832);   // 緩緩流動
        o = vec4(vec3(1., .16, .08) * a, a);
      }`);
  }

  // 依折角算出平滑法線：圓管變圓滑、稜角保持銳利
  function expand(chunk) {
    const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
    const v = new Int16Array(bytes(chunk.v)), ix = new Uint16Array(bytes(chunk.i));
    const nv = v.length / 4, nt = ix.length / 3;
    const fn = new Float32Array(nt * 3), area = new Float32Array(nt);
    const start = new Uint32Array(nv + 1);
    for (let t = 0; t < nt; t++) {
      const a = ix[t * 3] * 4, b = ix[t * 3 + 1] * 4, c = ix[t * 3 + 2] * 4;
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2];
      const wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z) || 1;
      fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; area[t] = l;
      for (let k = 0; k < 3; k++) start[ix[t * 3 + k] + 1]++;
    }
    for (let i = 0; i < nv; i++) start[i + 1] += start[i];
    const fill = start.slice(), adj = new Uint32Array(nt * 3);
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) adj[fill[ix[t * 3 + k]]++] = t;

    const P = [], N = [], out = new Uint32Array(nt * 3), seen = new Map();
    for (let t = 0; t < nt; t++) {
      const fx = fn[t * 3], fy = fn[t * 3 + 1], fz = fn[t * 3 + 2];
      for (let k = 0; k < 3; k++) {
        const i = ix[t * 3 + k];
        let x = 0, y = 0, z = 0;
        for (let q = start[i]; q < start[i + 1]; q++) {
          const s = adj[q], sx = fn[s * 3], sy = fn[s * 3 + 1], sz = fn[s * 3 + 2];
          if (fx * sx + fy * sy + fz * sz > .8) { x += sx * area[s]; y += sy * area[s]; z += sz * area[s]; }
        }
        const l = Math.hypot(x, y, z) || 1;
        const nx = Math.round(x / l * 127), ny = Math.round(y / l * 127), nz = Math.round(z / l * 127);
        const key = i * 16777216 + (nx + 128) * 65536 + (ny + 128) * 256 + nz + 128;
        let id = seen.get(key);
        if (id === undefined) {
          id = P.length / 4; seen.set(key, id);
          P.push(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]); N.push(nx, ny, nz, 0);
        }
        out[t * 3 + k] = id;
      }
    }
    // 星塵：依表面積平均撒點，輪廓才看得出是望遠鏡
    let total = 0; for (let t = 0; t < nt; t++) total += area[t];
    const S = [], step = total / (vw < 820 ? 22000 : 48000);
    for (let t = 0, acc = 0; t < nt; t++) {
      acc += area[t];
      while (acc > step) {
        acc -= step;
        let a = Math.random(), b = Math.random(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
        const i = ix[t * 3] * 4, j = ix[t * 3 + 1] * 4, k = ix[t * 3 + 2] * 4;
        for (let q = 0; q < 3; q++) S.push(v[i + q] + (v[j + q] - v[i + q]) * a + (v[k + q] - v[i + q]) * b);
        S.push(v[i + 3]);
      }
    }
    return { P: new Int16Array(P), N: new Int8Array(N), I: out, S: new Int16Array(S) };
  }

  function upload(m) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const buf = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); };
    buf(gl.ARRAY_BUFFER, m.P); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 0, 0);
    buf(gl.ARRAY_BUFFER, m.N); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 4, 0);
    buf(gl.ELEMENT_ARRAY_BUFFER, m.I);
    const dust = gl.createVertexArray(); gl.bindVertexArray(dust);
    buf(gl.ARRAY_BUFFER, m.S); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 0, 0);
    gl.bindVertexArray(null);
    meshes.push({ vao, n: m.I.length, dust, dustN: m.S.length / 4 });
  }

  // 真實光路：平行光 → F/4.5 拋物面主鏡 → 45° 副鏡 → 側面焦點
  function buildRays() {
    const f = 2.0, y0 = T.mirrorTop / 1000 - .2225 ** 2 / (4 * f), focus = [0, y0 + f, 0];
    const toView = a => [a[0], a[2], -a[1]];
    const n = toView(T.secondary.n), c = toView(T.secondary.c).map(v => v / 1000);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k = 2 * dot(focus.map((v, i) => v - c[i]), n);
    const image = focus.map((v, i) => v - k * n[i]);
    const R = .21, N = 72, data = [];
    const sub = (a, b) => a.map((v, i) => v - b[i]);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const path = i => {
      const t = i / N * Math.PI * 2, x = R * Math.cos(t), z = R * Math.sin(t);
      const hit = [x, y0 + R * R / (4 * f), z], d = sub(focus, hit);
      const k = dot(sub(c, hit), n) / dot(d, n);
      return [[x, 1.35, z], hit, hit.map((v, j) => v + d[j] * k), image];
    };
    // [起點, 終點, 起點濃度, 終點濃度, 起點路徑長, 終點路徑長]
    const l1 = 1.35 - y0, l2 = l1 + Math.hypot(...sub(c, [0, y0, 0])), l3 = l2 + Math.hypot(...sub(image, c));
    for (const [p, q, ka, kb, la, lb] of [[0, 1, .15, .15, 0, l1], [1, 2, .17, .42, l1, l2], [2, 3, .42, .85, l2, l3]]) {
      const normal = i => cross(sub(path(i)[q], path(i)[p]), sub(path(i + .5)[p], path(i - .5)[p]));
      for (let i = 0; i < N; i++) {
        const A = path(i), B = path(i + 1), nA = normal(i), nB = normal(i + 1);
        const v = [[A[p], nA, la, ka], [B[p], nB, la, ka], [B[q], nB, lb, kb], [A[q], nA, lb, kb]];
        for (const j of [0, 1, 2, 0, 2, 3]) data.push(...v[j][0], ...v[j][1], v[j][2], v[j][3]);
      }
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, z, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, z, gl.FLOAT, false, 32, o); });
    gl.bindVertexArray(null);
    rayMesh = { vao, n: data.length / 8 };
  }

  // 跑不順的電腦自動降低解析度，畫面流暢優先
  let dpr = 1, quality = 1, slow = 0, seen = 0;
  function pace(dt) {
    if (!ready || quality <= .5 || dt > 200) return;
    seen++; if (dt > 24) slow++;
    if (seen < 50) return;
    if (slow > 30) { quality *= .75; resizeGL(); if (Sky && Sky.setQuality) Sky.setQuality(quality); }
    seen = slow = 0;
  }
  function resizeGL() {
    dpr = Math.max(.75, Math.min(devicePixelRatio || 1, vw < 820 ? 1.75 : 1.6) * quality);
    const w = Math.round(vw * dpr), h = Math.round(vh * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }

  // ---------- 拖曳旋轉 ----------
  let drag = 0, dragV = 0, px = 0, py = 0, mx = 0, my = 0, down = null;
  wrap.addEventListener('pointerdown', e => {
    if (e.target.closest('a,button') || (e.pointerType === 'mouse' && e.target.closest('p,h1,h2,h3,dl'))) return;
    down = { x: e.clientX, id: e.pointerId };
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') { px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5; }
    if (down && e.pointerId === down.id) { const d = (e.clientX - down.x) * .008; down.x = e.clientX; drag += d; dragV = d; wrap.classList.add('dragging'); }
  }, { passive: true });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { down = null; wrap.classList.remove('dragging'); });

  // ---------- 每一格 ----------
  const cur = { ...BASE, off: [...BASE.off], vis: [...BASE.vis] };
  let first = true, spin = 0, lastT = 0, tone = '', activeScene = '';
  function target(mid) {
    let i = 0;
    while (i < els.length - 1 && mid > els[i].b) i++;
    let A = els[i], B = A, t = 0;
    if (mid < A.a && i > 0) { B = A; A = els[i - 1]; t = smooth(.12, .88, (mid - A.b) / (B.a - A.b)); }
    return { A, B, t };
  }
  function draw3D(s, now, day) {
    const a = s.yaw + spin + drag, ca = Math.cos(a), sa = Math.sin(a);
    const pt = s.pitch + my * .12, rl = s.roll + mx * .06;
    const cp = Math.cos(pt), sp = Math.sin(pt), cr = Math.cos(rl), sr = Math.sin(rl);
    // Rx(pitch) · Rz(roll) · Ry(yaw)，以行為主寫出再轉成 GL 的列順序
    const m = [cr * ca, -sr, cr * sa, cp * sr * ca + sp * sa, cp * cr, cp * sr * sa - sp * ca, sp * sr * ca - cp * sa, sp * cr, sp * sr * sa + cp * ca];
    const rot = new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]);
    const fy = 1 / Math.tan(.29), fx = fy / (vw / vh);
    const set = name => {
      const u = U[name];
      gl.uniformMatrix3fv(u.uRot, false, rot);
      gl.uniform1f(u.uFocus, s.focus); gl.uniform1f(u.uDist, s.dist);
      gl.uniform2f(u.uShift, s.ox, s.oy); gl.uniform2f(u.uLens, fx, fy);
      if (u.uOff) gl.uniform1fv(u.uOff, s.off);
      if (u.uScale) gl.uniform1f(u.uScale, T.scale / 1000);
      if (u.uTime) gl.uniform1f(u.uTime, reduce ? 0 : now / 1000);
      return u;
    };
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    if (s.vis.some(v => v > .004)) {
      gl.disable(gl.BLEND); gl.depthMask(true); gl.useProgram(solid);
      const u = set('solid');
      gl.uniform1fv(u.uVis, s.vis); gl.uniform1f(u.uWake, s.wake); gl.uniform1f(u.uKey, s.key);
      gl.uniform1f(u.uDay, day); gl.uniform1f(u.uLen, s.len);
      for (const g of meshes) { gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); }
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (s.pts > .01 && day < .5) {
      gl.useProgram(points); const u = set('points');
      gl.uniform1f(u.uBurst, s.burst); gl.uniform1f(u.uPts, s.pts); gl.uniform1f(u.uDpr, dpr);
      for (const g of meshes) { gl.bindVertexArray(g.dust); gl.drawArrays(gl.POINTS, 0, g.dustN); }
    }
    if (s.ray > .01) {
      gl.useProgram(rays); const u = set('rays');
      gl.uniform1f(u.uRay, s.ray);
      gl.bindVertexArray(rayMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, rayMesh.n);
    }
    gl.depthMask(true); gl.bindVertexArray(null);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const y = scrollY, dt = clamp(now - lastT, 0, 250); lastT = now;
    if (y > wrapTop + wrapH || document.hidden) { if (Sky) Sky.state.on = false; return; }

    pace(dt);
    const mid = y + vh / 2, { A, B, t } = target(mid);
    const k = first || reduce ? 1 : 1 - Math.exp(-dt * .0075);
    for (const n of NUM) cur[n] = mix(cur[n], mix(A.s[n], B.s[n], t), k);
    for (let i = 0; i < 6; i++) {
      cur.off[i] = mix(cur.off[i], mix(A.s.off[i], B.s.off[i], t), k);
      const v = mix(A.s.vis[i], B.s.vis[i], t);
      cur.vis[i] = mix(cur.vis[i], v, k);
      if (Math.abs(cur.vis[i] - v) < .03) cur.vis[i] = v; // 收尾時不留零星碎點
    }
    first = false;
    if (!reduce) spin += dt * .00009 * cur.spin;
    if (!down) { drag += dragV; dragV *= .94; }
    // 離開拖曳後慢慢回到原本的角度；光路那一幕需要正確的方位
    if (!down) { const home = Math.round(drag / 6.2832) * 6.2832; drag = mix(drag, home, .012); }
    if (cur.ray > .02) spin = mix(spin, Math.round(spin / 6.2832) * 6.2832, .06);
    mx = mix(mx, px, .05); my = mix(my, py, .05);

    // 紫光從主鏡炸開
    const f = clamp((y + vh * .72 - floodTop) / (floodH - vh * .28));
    const fr = f * f * (3 - 2 * f);
    flood.style.clipPath = `circle(${(fr * 120).toFixed(2)}% at 50% ${mobile ? 42 : 52}%)`;
    flood.style.visibility = f > 0 ? 'visible' : 'hidden';
    const day = smooth(.35, .75, f);
    const nt = f > .5 ? 'light' : 'dark';
    if (nt !== tone) { tone = nt; stage.dataset.tone = nt; dispatchEvent(new Event('tonechange')); }

    // 背後的大字：在兩幕之間換字
    const near = t < .5 ? A : B;
    if (near.name !== activeScene) { activeScene = near.name; stage.dataset.scene = activeScene; }
    let text = near.s.big || '';
    if (text === 'count') text = String(Math.round(mix(1988, 2021, clamp((mid - near.a) / (near.b - near.a || 1)))));
    setBig(text);
    const swap = A === B ? 1 : t < .5 ? smooth(.42, .12, t) : smooth(.58, .88, t);
    big.style.opacity = (swap * cur.bigA).toFixed(3);
    big.style.transform = `translate3d(0,${((t < .5 ? -t : 1 - t) * 14).toFixed(2)}vh,0)`;

    // 文字離開畫面中央時淡出，不和模型搶注意力
    for (const e of els) if (e.copy) {
      const dist = mid < e.a ? e.a - mid : mid > e.b ? mid - e.b : 0;
      const o = e === els[0] && y < 4 ? 1 : 1 - smooth(vh * .3, vh * .62, dist);
      if (e.o !== o) { e.o = o; e.copy.style.opacity = o.toFixed(3); }
    }

    if (Sky) {
      Sky.state.on = f < 1; Sky.state.len = cur.len; Sky.state.bright = cur.sky;
      Sky.state.cx = mobile ? .5 : cur.cx; Sky.state.cy = cur.cy;
      Sky.draw(now);
    }
    if (ready) {
      // 開場：星塵聚成望遠鏡
      const s = { ...cur, off: cur.off, vis: cur.vis };
      const intro = reduce ? 1 : clamp((now - readyAt) / 2600);
      if (intro < 1) {
        const g = 1 - Math.pow(1 - intro, 3);
        s.burst += (1 - g) * 1.5; s.pts = Math.max(s.pts, smooth(0, .15, intro) * smooth(1, .7, intro));
        const show = smooth(.45, 1, intro); s.vis = cur.vis.map(v => v * show);
        s.yaw -= (1 - g) * 1.2;
      }
      draw3D(s, now, day);
    }
  }

  layout();
  new ResizeObserver(() => { layout(); if (gl) resizeGL(); }).observe(wrap);
  addEventListener('resize', () => { layout(); if (gl) resizeGL(); });
  if (document.fonts) { document.fonts.ready.then(layout); document.fonts.load('200px "WDXL Lubrifont TC"', '17.5').then(fitBig).catch(() => {}); }
  requestAnimationFrame(frame);

  if (gl && T) {
    try {
      initGL(); resizeGL(); buildRays();
      // 分段處理，避免開頁時卡住
      const queue = [...T.chunks];
      (function next() {
        const c = queue.shift();
        if (!c) { ready = true; readyAt = performance.now(); document.documentElement.classList.add('has-3d'); return; }
        upload(expand(c)); setTimeout(next, 0);
      })();
    } catch (e) { console.error(e); document.documentElement.classList.add('no-3d'); }
    canvas.addEventListener('webglcontextlost', () => { ready = false; document.documentElement.classList.add('no-3d'); });
  }
})();
