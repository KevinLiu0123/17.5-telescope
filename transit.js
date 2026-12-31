// ===== Qatar-7b 凌星：隨捲動重播一次真實觀測 =====
(() => {
  const box = document.getElementById('transit'), canvas = document.getElementById('transitCanvas');
  if (!box || !canvas) return;
  const ctx = canvas.getContext('2d'), out = document.getElementById('flux');
  const data = window.QATAR7B || [];
  const T0 = -.054, T1 = .063, F0 = .966, F1 = 1.026;      // 時間（天）與亮度的顯示範圍
  const RP = .113, B = .45;                                // 行星半徑、掠過位置（以恆星半徑為 1）

  // 亮度 = 1 − 被行星遮住的面積（含周邊減光）。參數調到與原圖的擬合曲線相符
  const model = t => {
    const z = Math.hypot(B, t / .0365 * Math.sqrt((1 + RP) ** 2 - B * B));
    if (z >= 1 + RP) return 1;
    let cover = 1;
    if (z > 1 - RP) {
      const a = Math.acos((z * z + RP * RP - 1) / (2 * z * RP)), b = Math.acos((z * z + 1 - RP * RP) / (2 * z));
      const k = Math.sqrt(Math.max(0, 4 * z * z - (1 + z * z - RP * RP) ** 2)) / 2;
      cover = (RP * RP * a + b - k) / (Math.PI * RP * RP);
    }
    const mu = Math.sqrt(Math.max(0, 1 - Math.min(z, .98) ** 2)), u = .4;
    return 1 - RP * RP * cover * (1 - u * (1 - mu)) / (1 - u / 3);
  };

  let w = 0, h = 0, dpr = 1, last = -1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr; last = -1; tick();
  }

  function draw(p) {
    const t = T0 + (T1 - T0) * p, m = w < 820;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07060a'; ctx.fillRect(0, 0, w, h);

    // 恆星與行星
    const R = m ? Math.min(w * .36, h * .17) : Math.min(w * .21, h * .33);
    const cx = m ? w * .5 : w * .73, cy = m ? h * .53 : h * .35;
    const halo = ctx.createRadialGradient(cx, cy, R * .9, cx, cy, R * 2.1);
    halo.addColorStop(0, 'rgba(255,214,170,.28)'); halo.addColorStop(1, 'rgba(255,190,150,0)');
    ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(.6, '#ffeccb'); g.addColorStop(.88, '#ffcf95'); g.addColorStop(1, '#f09a5c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    const px = cx + t / .0365 * R * Math.sqrt((1 + RP) ** 2 - B * B), py = cy + B * R;
    ctx.fillStyle = '#07060a'; ctx.beginPath(); ctx.arc(px, py, RP * R, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(177,140,255,.75)'; ctx.lineWidth = 1.5; ctx.stroke();

    // 光變曲線
    const top = m ? h * .72 : h * .60, bot = m ? h * .90 : h * .93;
    const X = v => (v - T0) / (T1 - T0) * w, Y = f => bot - (f - F0) / (F1 - F0) * (bot - top);
    ctx.strokeStyle = 'rgba(243,240,250,.22)'; ctx.lineWidth = 1; ctx.setLineDash([2, 7]);
    ctx.beginPath(); ctx.moveTo(0, Y(1)); ctx.lineTo(w, Y(1)); ctx.stroke(); ctx.setLineDash([]);
    for (const [dt, f] of data) {
      const seen = dt <= t, fresh = seen ? Math.max(0, 1 - (t - dt) / .006) : 0;
      ctx.fillStyle = seen ? `rgba(${fresh > 0 ? '255,255,255' : '177,140,255'},${.8 + fresh * .2})` : 'rgba(177,140,255,.13)';
      ctx.beginPath(); ctx.arc(X(dt), Y(f), (m ? 1.8 : 3.2) + fresh * 3, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#ff5a3c'; ctx.lineWidth = m ? 2.5 : 4; ctx.lineJoin = 'round'; ctx.beginPath();
    for (let i = 0; i <= 240; i++) { const v = T0 + (t - T0) * i / 240; i ? ctx.lineTo(X(v), Y(model(v))) : ctx.moveTo(X(v), Y(model(v))); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,90,60,.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, py + RP * R + 6); ctx.lineTo(X(t), Y(model(t)) - 8); ctx.stroke();
    ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(X(t), Y(model(t)), m ? 5 : 8, 0, 7); ctx.fill();
    out.textContent = (model(t) * 100).toFixed(1) + '%';
  }

  let queued = false;
  function tick() {
    queued = false;
    const r = box.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p = Math.min(1, Math.max(0, (-r.top + h * .25) / (r.height - h * .9)));
    if (Math.abs(p - last) > .0002) { last = p; draw(p); }
  }
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(tick); } }, { passive: true });
  new ResizeObserver(resize).observe(canvas);
  resize(); draw(0);
})();
