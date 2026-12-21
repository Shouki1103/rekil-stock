/* eBay Seller Hub の注文一覧から [注文番号, 商品ID, 送り状番号, 真贋保証1/0, 状態の先頭] を集める（tools/ebay_zeiri.py の orders_trk.json 用）。
   使い方：Chromeで https://www.ebay.com/sh/ord/?filter=status:ALL_ORDERS を開き、この中身を実行。
   結果は window.__ord に入る。base64 にして get_page_text で読み取り（CLAUDE.md の大きいデータの受け渡しと同じ）、orders_trk.json に保存。 */
(async () => {
  const out = [], seen = new Set();
  for (const tr of ['CURRENTYEAR', 'PREVIOUSYEAR']) {
    for (let off = 0; off < 5000; off += 200) {
      const h = await fetch('/sh/ord/?filter=status:ALL_ORDERS,timerange:' + tr + '&limit=200&offset=' + off, {credentials: 'include'}).then(r => r.text());
      const d = new DOMParser().parseFromString(h, 'text/html');
      const rows = [...d.querySelectorAll('tbody tr')].filter(r => r.querySelector('.item-itemID'));
      let add = 0, lastOrd = '';
      rows.forEach(r => {
        const t = r.innerText.replace(/\s+/g, ' ');
        const m = t.match(/for order number (\d{2}-\d{5}-\d{5})/); const ord = m ? m[1] : lastOrd; if (m) lastOrd = ord;
        const id = r.querySelector('.item-itemID').textContent.trim(); const k = ord + '|' + id;
        if (seen.has(k)) return; seen.add(k); add++;
        const trk = ((t.match(/Tracking: ([A-Z0-9]+)/) || [])[1] || '').replace(/ZIP$/, '');
        out.push([ord, id, trk, /Authenticity Guarantee/.test(t) ? 1 : 0, t.slice(0, 30)]);
      });
      if (!add) break;
    }
  }
  window.__ord = out;
  return out.length + '件（送り状番号あり ' + out.filter(o => o[2]).length + '件）';
})();
