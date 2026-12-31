// ===== 導覽列 =====
const nav = document.getElementById('nav');
const toggle = document.getElementById('navToggle');
const stageWrap = document.querySelector('.stage-wrap');
const tones = [...document.querySelectorAll('main > [data-tone]')];
function updateNav() {
  nav.classList.toggle('scrolled', scrollY > 40 || !stageWrap);
  if (!stageWrap) return;
  // 導覽列的顏色跟著它底下的區塊走
  const inStage = stageWrap.getBoundingClientRect().bottom > 34;
  const under = tones.find(s => { const r = s.getBoundingClientRect(); return r.top <= 34 && r.bottom > 34; });
  const tone = inStage ? document.getElementById('stage').dataset.tone : under ? under.dataset.tone : 'dark';
  nav.classList.toggle('light', tone === 'light');
  nav.classList.toggle('clear', inStage);
}
addEventListener('scroll', updateNav, { passive: true });
addEventListener('tonechange', updateNav);
updateNav();

function closeMenu() { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', nav.classList.toggle('open')));
document.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', closeMenu));
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

// ===== 經費長條圖（資料來自計畫書第六章）=====
const budget = [
  ['赤道儀', 210800],
  ['鏡筒材料與加工', 150000],
  ['冷卻相機', 145000],
  ['濾鏡與濾鏡盤', 63000],
  ['預備金', 60000],
  ['彗差修正鏡', 56000],
  ['導星系統', 21000],
  ['對焦座＋馬達', 12000],
  ['雜支與備品', 10000],
  ['光軸調整器', 7000],
  ['遮光罩', 2000]
];
const barsEl = document.getElementById('budgetBars');
if (barsEl) {
  const max = Math.max(...budget.map(b => b[1]));
  barsEl.innerHTML = budget.map(([name, amt]) => `
    <div class="bar-row"><span class="bar-fill" style="--w:${(amt / max * 100).toFixed(1)}%"></span>
      <span>${name}</span><span class="amt">${amt.toLocaleString('zh-TW')}</span></div>`).join('');

  // 捲到時才長出來；總預算的數字同時跳動
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    barsEl.classList.add('wait');
    new IntersectionObserver((entries, io) => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      barsEl.classList.remove('wait');
      document.querySelectorAll('.budget [data-count]').forEach(countUp);
    }, { threshold: .05 }).observe(barsEl.parentElement);
  }
}
function countUp(el) {
  const target = parseFloat(el.dataset.count), start = performance.now();
  (function step(now) {
    const p = Math.min(Math.max((now - start) / 1400, 0), 1);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString('zh-TW');
    if (p < 1) requestAnimationFrame(step);
  })(start);
}

document.getElementById('year').textContent = new Date().getFullYear();
