/* eBay出品一覧（ebaylist）の「売れた商品」データ取得
   使い方：Chromeで https://www.ebay.com/sh/ord/?filter=status:ALL_ORDERS を開き、この中身をそのまま実行する。
   今年（CURRENTYEAR）と去年（PREVIOUSYEAR）の注文を全部集め、キャンセル・全額返金・鑑定機関から返送 を除いて、
   ページを JSON の文字だけに置き換える（get_page_text で EBL_BEGIN〜EBL_END を読み取り、ebaylist/sold.json に保存）。
   既存の sold.json にあって今回取れなかった（古い年の）商品は、保存のときに残して足し合わせる（商品番号で重複を除く）。
   読み取ったら同じURLを開き直して元に戻す。 */
(async () => {
  const M = {Jan:1,Feb:2,Mar:3,Apr:4,May:5,Jun:6,Jul:7,Aug:8,Sep:9,Oct:10,Nov:11,Dec:12};
  const EX = ['キャンセル済み','返金済み','鑑定機関から返送されました'];
  const Y = new Date(Date.now() + 9 * 3600e3).getUTCFullYear();
  const all = [], seen = new Set();
  for (const [tr, yr] of [['CURRENTYEAR', Y], ['PREVIOUSYEAR', Y - 1]]) {
    let last = {d: '', st: ''};
    for (let off = 0; off < 5000; off += 200) {
      const h = await fetch('/sh/ord/?filter=status:ALL_ORDERS,timerange:' + tr + '&limit=200&offset=' + off, {credentials: 'include'}).then(r => r.text());
      const d = new DOMParser().parseFromString(h, 'text/html');
      const rows = [...d.querySelectorAll('tbody tr')].filter(r => r.querySelector('.item-itemID'));
      let added = 0;
      rows.forEach(r => {
        const td = r.querySelectorAll('td');
        const id = r.querySelector('.item-itemID').textContent.trim();
        const ord = (r.querySelector('.tooltip__host')?.textContent || '').trim();
        const st0 = (td[1]?.querySelector('.sh-bold')?.textContent || '').trim().replace(/\s*(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d+.*/, '');
        const dt = (td[6]?.querySelector('.sh-default')?.textContent || '').trim().match(/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})(?:, (\d{4}))?/);
        const ds = dt ? (dt[3] || yr) + '-' + String(M[dt[1]]).padStart(2, '0') + '-' + String(dt[2]).padStart(2, '0') : '';
        if (ds) last = {d: ds, st: st0};
        const k = (ord || last.d) + id; if (seen.has(k)) return; seen.add(k); added++;
        const st = ds ? st0 : last.st, date = ds || last.d;
        if (EX.includes(st)) return;
        const img = (r.querySelector('img')?.getAttribute('src') || '').match(/images\/g\/([^/]+)\//);
        const t = (r.querySelector('.item-title')?.textContent || r.querySelector('a[href*="/itm/"]')?.textContent || '').trim();
        const p = parseFloat(((td[4]?.querySelector('.price-column-item')?.textContent || '').match(/\$([\d,.]+)/) || [])[1]?.replace(/,/g, '') || 0);
        all.push([id, t, p, date, img ? img[1] : '', st]);
      });
      if (!added) break;
    }
  }
  const now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  const json = JSON.stringify({updated: now, f: ['id','t','p','s','img','st'], items: all});
  document.body.innerHTML = '<article><pre id="__ebl"></pre></article>';
  document.getElementById('__ebl').textContent = 'EBL_BEGIN' + json + 'EBL_END';
  return all.length + '件';
})();
