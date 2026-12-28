/* eBay出品一覧（ebaylist）のデータ取得
   使い方：Chromeで https://www.ebay.com/sh/lst/active を開き、この中身をそのまま実行する。
   米国サイト（US $）・在庫1以上の出品だけを集め、ページ全体を JSON の文字だけに置き換える
   （get_page_text で読み取り、ebaylist/data.json に保存する）。読み取ったら同じURLを開き直して元に戻す。
   続けて、管理番号をまだ読んでいない出品の Item No. を読み、共有の行 __pages の auto-eb に足す（CLAUDE.md「管理番号」の「出品先」）。 */
(async () => {
  const items = [];
  for (let off = 0; off < 5000; off += 200) {
    const html = await fetch('/sh/lst/active?offset=' + off + '&limit=200', { credentials: 'include' }).then(r => r.text());
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const rows = [...doc.querySelectorAll('tbody tr')].filter(r => /\d{12}/.test(r.textContent));
    rows.forEach(r => {
      const g = c => r.querySelector('.shui-dt-column__' + c)?.textContent.replace(/\s+/g, ' ').trim() || '';
      const t = g('title');
      const price = (g('price').match(/US \$([\d,.]+)/) || [])[1];
      const qty = parseInt(g('availableQuantity')) || 0;
      if (!price || qty < 1) return;
      let ti = t.split('今すぐ買う')[0].trim();
      const h = ti.indexOf(ti.slice(0, 15), 5); if (h > 0) ti = ti.slice(0, h);
      ti = ti.replace(/\s*·.*$/, '').trim();
      const sd = new Date(g('scheduledStartDate').replace(/,\s*\d+:\d+.*$/, ''));
      const img = (r.querySelector('img')?.getAttribute('src') || '').match(/images\/g\/([^/]+)\//);
      items.push([(t.match(/\d{12}/) || [''])[0], ti, parseFloat(price.replace(/,/g, '')),
        parseInt(g('visitCount')) || 0, parseInt(g('watchCount')) || 0,
        isNaN(sd) ? '' : sd.getFullYear() + '-' + String(sd.getMonth() + 1).padStart(2, '0') + '-' + String(sd.getDate()).padStart(2, '0'),
        img ? img[1] : '']);
    });
    if (rows.length < 200) break;
  }
  const now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const json = JSON.stringify({ updated: now, f: ['id','t','p','v','w','s','img'], items });
  document.body.innerHTML = '<article><pre id="__ebl"></pre></article>';
  document.getElementById('__ebl').textContent = 'EBL_BEGIN' + json + 'EBL_END';
  return items.length + '件';
})();
