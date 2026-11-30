// 支持我們頁：依 data/supporters.js 產生感謝名單
(function () {
  const S = window.SUPPORTERS;
  const box = document.getElementById('thanksList');
  if (!box) return;
  if (!S) { box.innerHTML = '<p class="data-error">感謝名單資料（data/supporters.js）格式有誤，請檢查逗號與引號。</p>'; return; }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const item = p => `<li><span class="t-name">${esc(p.name)}</span>${p.note ? `<span class="t-note">${esc(p.note)}</span>` : ''}</li>`;
  const block = (title, sub, list, cls) => list && list.length ? `
    <div class="t-block ${cls || ''}">
      <h3>${title}</h3>${sub ? `<p class="t-sub">${sub}</p>` : ''}
      <ul>${list.map(item).join('')}</ul>
    </div>` : '';

  // 支持者依 group 分組
  const groups = {};
  (S.supporters || []).forEach(p => { const g = p.group || '朋友'; (groups[g] = groups[g] || []).push(p); });
  const names = Object.keys(groups);

  box.innerHTML =
    `<div class="t-honor">
      ${block('最初的夢想者', '1985–1987', S.pioneers, 'gold')}
      ${block('讓鏡片重見天日', '2022', S.rediscovery, 'gold')}
      ${block('指導與協助', '', S.guidance)}
    </div>
    <div class="t-supporters">
      <h3>這一次的支持者</h3>
      ${names.length
        ? names.map(g => `<div class="t-group"><h4>${esc(g)}</h4><ul class="t-names">${groups[g].map(p =>
            `<li title="${esc(p.note)}">${esc(p.name)}${p.note ? `<small>${esc(p.note)}</small>` : ''}</li>`).join('')}</ul></div>`).join('')
        : `<div class="t-empty"><p>這裡還空著，等第一位支持者的名字。</p><a class="btn" href="#how">成為第一位支持者</a></div>`}
    </div>`;

  // 捐款連結還沒設定時，提示而不是打開空白頁
  const link = document.getElementById('donateLink');
  if (link && link.getAttribute('href') === '#') {
    link.addEventListener('click', e => { e.preventDefault(); link.textContent = '捐款連結即將公布'; });
  }
})();
