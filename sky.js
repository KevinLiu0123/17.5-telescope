// ===== 星軌背景（所有頁面共用）=====
// 用 WebGL 在 <canvas id="sky"> 畫出繞著天極旋轉的星星。len 是「曝光時間」：0 是點，越大星軌越長。
// 首頁的望遠鏡主鏡也用同一段 GLSL，所以鏡面映出的是同一片天空。
window.SKY_GLSL = `
float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 starTint(float h){
  return h < .55 ? vec3(.86,.89,1.) : h < .8 ? vec3(1.,.97,.9) : h < .94 ? vec3(.78,.68,1.) : vec3(1.,.62,.42);
}
// p：以天極為原點的像素座標，len：星軌弧長（弧度），rot：目前旋轉角
vec3 trails(vec2 p, float len, float rot, float gain){
  float r = length(p), a = atan(p.y, p.x) - rot;
  vec3 col = vec3(0.);
  for (int L = 0; L < 3; L++){
    float fl = float(L);
    float gap = 5. + fl * 6.;
    float ring = floor(r / gap);
    float slots = 6.;
    float seg = 6.2831853 / slots;
    float u = a / seg, id = floor(u);
    // 星軌可能從前一格延伸過來，所以連同前一格一起檢查
    for (int k = 0; k < 2; k++){
      float s = mod(id - float(k), slots);
      vec2 key = vec2(ring + fl * 531.7, s + 3.1);
      float h = h1(key), m = h1(key + 17.3), j = h1(key + 71.9);
      if (m < .18) continue;
      float start = (id - float(k) + h) * seg;
      float d = a - start;
      float L1 = min(len * (.75 + .5 * j), seg);
      float out1 = max(max(-d, d - L1), 0.) * r;
      float rr = (ring + .25 + .5 * j) * gap;
      float mag = pow(m, 9.);
      float w = .45 + mag * (1.1 + fl * .35);
      float dist = length(vec2(r - rr, out1));
      float body = smoothstep(w + .75, max(w - .75, 0.), dist);
      float along = L1 > .001 ? mix(.45, 1., clamp(d / L1, 0., 1.)) : 1.;
      col += starTint(j) * body * along * (.16 + .95 * mag) * gain;
      col += starTint(j) * mag * mag * exp(-dist * .28) * .3 * gain * along;
    }
  }
  return col;
}`;

window.Sky = (() => {
  const canvas = document.getElementById('sky');
  if (!canvas) return null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  // 頁面可以改這些值；cx、cy 是天極在畫面上的位置（0–1，左下為原點）
  const state = { len: .16, bright: 1, cx: .72, cy: .62, on: true };
  if (!gl) return { state, draw() {}, setQuality() {} };

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, `#version 300 es
    void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform vec2 uRes, uPole; uniform float uDpr, uLen, uRot, uBright;
    out vec4 o;
    ${window.SKY_GLSL}
    void main(){
      vec2 uv = gl_FragCoord.xy / uRes;
      vec3 c = vec3(.026,.022,.040) + vec3(.050,.030,.085) * pow(1. - uv.y, 2.5) * uBright;
      c += trails((gl_FragCoord.xy - uPole) / uDpr, uLen, uRot, uBright);
      o = vec4(c, 1.);
    }`));
  gl.linkProgram(prog); gl.useProgram(prog);
  const U = n => gl.getUniformLocation(prog, n);
  const u = { res: U('uRes'), pole: U('uPole'), dpr: U('uDpr'), len: U('uLen'), rot: U('uRot'), bright: U('uBright') };

  let dpr = 1, quality = 1, dirty = true;
  function resize() {
    dpr = Math.max(.75, Math.min(devicePixelRatio || 1, 1.2) * quality);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let last = '';
  function draw(now) {
    if (!state.on) return;
    const rot = reduce ? 0 : now * 0.0000105;
    const key = [state.len, state.bright, state.cx, state.cy].map(v => v.toFixed(4)).join();
    if (reduce && !dirty && key === last) return;
    last = key; dirty = false;
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform2f(u.pole, state.cx * canvas.width, state.cy * canvas.height);
    gl.uniform1f(u.dpr, dpr);
    gl.uniform1f(u.len, state.len);
    gl.uniform1f(u.rot, rot);
    gl.uniform1f(u.bright, state.bright);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // 首頁由 stage.js 控制繪製時機；其他頁面自己跑
  if (!document.getElementById('stage')) {
    state.bright = .5;
    (function loop(now) { draw(now); requestAnimationFrame(loop); })(0);
  }
  return { state, draw, setQuality(q) { quality = q; resize(); } };
})();
