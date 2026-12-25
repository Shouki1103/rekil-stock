/* eBay「値段のテコ入れ」リスト用：カート表示の有無と管理番号（Item No.）を集める（2026-12-26 代表依頼）
   使い方：Chromeで下の2つを順番に実行する（IDS は ebaylist/data.json の商品番号の配列に置き換える）。裏で動くので、1分おきに状態を見る。
   ① https://www.ebay.com/robots.txt を開いて __teko(IDS,"cart")   … ログインなしの見え方で商品ページを読む（自分のアカウントではカート表示が出ないため）
   ② https://itm.ebaydesc.com/itmdesc/商品番号 を開いて __teko(IDS,"no") … 説明欄の「Item No.」を読む
   状態：__tekoS.done / __tekoS.total、結果：JSON.stringify(__tekoS.out)
   cart の値："あり：…"（表示の文）／"なし"／"確認できず"（読めなかった。「なし」と扱わない）
   ・1件ずつ、2〜5秒のランダムな間隔で読む。確認ページ（Pardon Our Interruption）や失敗が3件続いたら止める（__tekoS.stop に理由） */
const __tekoCart = html => {
  if (/Pardon Our Interruption|splashui\/challenge/i.test(html) || !/Add to cart|x-price-primary|Buy It Now/i.test(html)) return '確認できず';
  const t = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ');
  const m = t.match(/\bin (?:over |more than )?\d[\d,]* (?:other )?(?:(?:people|person|shopper)(?:'s|s')? )?carts?\b/i)
    || t.match(/\b\d[\d,]* (?:other )?(?:people|person|shoppers?|others) (?:have|has|had)\b[^.]{0,60}\bcarts?\b/i);
  return m ? 'あり：' + m[0].trim() : 'なし';
};
const __tekoNo = html => {
  const d = new DOMParser().parseFromString(html, 'text/html');
  for (const r of d.querySelectorAll('tr')) { const c = [...r.children].map(x => x.textContent.replace(/\s+/g, ' ').trim()); if (/Item No\.?$/i.test(c[0] || '') && c[1]) return c[1]; }
  return (d.body.textContent.match(/Item No\.?\s*[:：]?\s*([A-Z0-9]+-\d+)/i) || [])[1] || '確認できず';
};
async function __teko(ids, mode) {
  const S = window.__tekoS = { total: ids.length, done: 0, out: {}, stop: '' }; let bad = 0;
  for (const id of ids) {
    let v = '確認できず';
    try {
      const u = mode === 'cart' ? '/itm/' + id : '/itmdesc/' + id;
      const r = await fetch(u, { credentials: 'omit', cache: 'no-store' });
      if (r.ok) { const h = await r.text(); v = mode === 'cart' ? __tekoCart(h) : __tekoNo(h); }
    } catch (e) {}
    S.out[id] = v; S.done++;
    bad = v === '確認できず' ? bad + 1 : 0;
    if (bad >= 3) { S.stop = '続けて3件読めなかったので止めました'; return; }
    await new Promise(f => setTimeout(f, 2000 + Math.random() * 3000));
  }
  S.stop = '完了';
}
