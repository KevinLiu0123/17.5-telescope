// 把 model/ota.glb 轉成網站用的 model/telescope.js
//   node scripts/build-model.js
// 會把整支鏡筒拆成一個個零件，並依位置與形狀標上「屬於哪一段」與「什麼材質」，
// 網頁才能讓各段分開、讓主鏡單獨留下來。CAD 改版後，更新 ota.glb 再跑一次即可。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

// ---------- 讀 GLB ----------
const file = fs.readFileSync(path.join(root, 'model/ota.glb'));
const jsonLen = file.readUInt32LE(12);
const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLen));
const binStart = 20 + jsonLen + 8;
const prim = gltf.meshes[0].primitives[0];
function accessor(i, Type, width) {
  const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView];
  const start = binStart + (v.byteOffset || 0) + (a.byteOffset || 0);
  return new Type(Uint8Array.from(file.subarray(start, start + a.count * width * 4)).buffer);
}
const idx = accessor(prim.indices, Uint32Array, 1);
const pos = accessor(prim.attributes.POSITION, Float32Array, 3);
const nVert = pos.length / 3;

// ---------- 找出相連的零件 ----------
const parent = Uint32Array.from({ length: nVert }, (_, i) => i);
const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
for (let i = 0; i < idx.length; i += 3) {
  parent[find(idx[i])] = find(idx[i + 1]);
  parent[find(idx[i + 1])] = find(idx[i + 2]);
}
const parts = new Map();
for (let i = 0; i < nVert; i++) {
  const r = find(i);
  if (!parts.has(r)) parts.set(r, { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], verts: [], tris: [] });
  const p = parts.get(r);
  p.verts.push(i);
  for (let k = 0; k < 3; k++) {
    p.min[k] = Math.min(p.min[k], pos[i * 3 + k]);
    p.max[k] = Math.max(p.max[k], pos[i * 3 + k]);
  }
}
for (let i = 0; i < idx.length; i += 3) parts.get(find(idx[i])).tris.push(idx[i], idx[i + 1], idx[i + 2]);

// ---------- 分段與材質 ----------
// 段 group：0 主鏡座  1 下桁架  2 中段  3 上桁架  4 前段  5 主鏡
// 材質 mat：0 鋁合金  1 碳纖維  2 主鏡  3 副鏡
const near = (a, b, tol) => Math.abs(a - b) < tol;
const list = [...parts.values()].map(p => {
  const size = p.max.map((v, k) => v - p.min[k]);
  const z = (p.max[2] + p.min[2]) / 2;
  let group = z > 690 ? 4 : z > -245 ? 3 : z > -511 ? 2 : z > -790 ? 1 : 0;
  let mat = 0;
  if (near(size[0], 445, 3) && near(size[2], 39, 4)) { group = 5; mat = 2; }
  else if (near(size[2], 144, 3) && size[0] < 130) mat = 3;
  else if (size[2] > 340) mat = 1;                                   // 碳纖維管
  else if (group === 2 && near(size[2], 200, 3) && Math.max(size[0], size[1]) > 60) mat = 1; // 中段側板
  return { ...p, group, mat };
});
if (list.filter(p => p.mat === 2).length !== 1) throw new Error('找不到主鏡，請檢查尺寸判斷條件');

// ---------- 副鏡鏡面的朝向（光路圖要用） ----------
const sec = list.find(p => p.mat === 3);
const bins = new Map();
for (let i = 0; i < sec.tris.length; i += 3) {
  const [a, b, c] = [0, 1, 2].map(k => [0, 1, 2].map(j => pos[sec.tris[i + k] * 3 + j]));
  const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const len = Math.hypot(...n); if (!len) continue;
  const key = n.map(v => (v / len).toFixed(1)).join();
  const e = bins.get(key) || { area: 0, n: [0, 0, 0], c: [0, 0, 0] };
  e.area += len;
  for (let k = 0; k < 3; k++) { e.n[k] += n[k]; e.c[k] += (a[k] + b[k] + c[k]) / 3 * len; }
  bins.set(key, e);
}
const face = [...bins.values()].filter(e => e.n[2] / e.area < -0.5 && e.n[2] / e.area > -0.9).sort((a, b) => b.area - a.area)[0];
const secondary = { n: face.n.map(v => +(v / face.area).toFixed(4)), c: face.c.map(v => +(v / face.area).toFixed(2)) };

// ---------- 打包：int16 座標 + uint16 索引（每塊不超過 65535 點） ----------
const SCALE = 32000 / 920;
const chunks = [];
let cur = null;
for (const p of list) {
  if (!cur || cur.v.length / 4 + p.verts.length > 65535) chunks.push(cur = { v: [], i: [] });
  const base = cur.v.length / 4, map = new Map();
  p.verts.forEach((v, k) => {
    map.set(v, base + k);
    cur.v.push(...[0, 1, 2].map(j => Math.round(pos[v * 3 + j] * SCALE)), p.group * 8 + p.mat);
  });
  for (const t of p.tris) cur.i.push(map.get(t));
}
const b64 = a => Buffer.from(a.buffer).toString('base64');
const mirror = list.find(p => p.mat === 2);
const out = {
  scale: 1 / SCALE,
  mirrorTop: +mirror.max[2].toFixed(2),
  secondary,
  chunks: chunks.map(c => ({ v: b64(Int16Array.from(c.v)), i: b64(Uint16Array.from(c.i)) }))
};
const dest = path.join(root, 'model/telescope.js');
fs.writeFileSync(dest, '// 由 scripts/build-model.js 產生，請勿手動修改\nwindow.TELESCOPE=' + JSON.stringify(out) + ';\n');
console.log(`${list.length} 個零件、${idx.length / 3} 個三角形、${chunks.length} 塊 → ${(fs.statSync(dest).size / 1e6).toFixed(2)} MB`);
console.log('副鏡', JSON.stringify(secondary), '主鏡頂面 z =', out.mirrorTop);
