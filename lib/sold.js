/* ReKiL 共通：売れた商品（ピックアップ待ち）を集める（2026-12-29 代表「メールで届く売れた商品を、支払いされたら勝手にピックアップ待ちに」）
   もと（どれも「ReKiL 出品データ」シートの共有の行。計算するだけで、ここからは何も書かない）：
   ・__sold … 売れたメールから入れた物。書くのは heibai/apps-script.gs の picks_（つなぐまでは予定タスク）だけ。アプリは書かない
       {id:"mc"+m番号 か "eb"+注文番号, s:"mc"|"eb", l:出品番号（決まらない時は空）, t:商品名, p:"¥24,800", o:eBayの注文番号, im:写真, no:出品ページに書いてあった管理番号, at:売れた時刻ms, due:"1/4", upd}
   ・__soldx … アプリで押した内容 {id:（__sold の id）, done:時刻, cancel:1, by, no:手で入れた番号}・{id:"n:"+番号, s:手で選んだ販売先}
       行を分けているのは、メールの見張りとアプリの保存がぶつからないようにするため
   ・番号は、手で入れた番号 → 画面から結び付けた番号（__pages） → 出品ページに書いてある番号（__sold の no・__pageseb・__pagesmc）の順。似た商品名では決めない
   pending(lists, stock) stock＝[{id,no,name,rack,soldAt}]（ReKiL Stock の商品）
     → [{key, sid:棚の商品のid, rec, no, name, rack, site, at, price, url, order, img, due}] */
(function(root){
  const N = v => String(v ?? "").normalize("NFKC").toUpperCase().replace(/\s+/g, ""), NAME = {mc:"メルカリ", eb:"eBay"};   /* ほかの販路を足すときは、__sold の記録に site:"販路の名前" と url を入れるだけで、アプリに自動で出る（2027-01-01） */
  const recs = (L, id) => (((L || []).find(l => l.id === id) || {}).recs || []).filter(r => !r.del);
  function pending(L, stock){
    const X = new Map(recs(L, "__soldx").map(r => [r.id, r])), own = new Map(), auto = {}, byNo = new Map(), out = [], used = new Set(), site = new Map();
    recs(L, "__pages").forEach(r => (r.L || []).forEach(x => own.set(x.s + x.id, r.no)));
    [["eb", "__pageseb", "auto-eb"], ["mc", "__pagesmc", "auto-mc"]].forEach(([s, row, id]) => auto[s] = (recs(L, row).find(r => r.id === id) || {}).m || {});
    (stock || []).forEach(v => { if(v.no) byNo.set(N(v.no), v); });
    recs(L, "__sold").sort((a, b) => a.at - b.at).forEach(r => {
      const x = X.get(r.id) || {}, C = [x.no, own.get(r.s + r.l), r.no, (auto[r.s] || {})[r.l]].filter(v => /\d{3,}/.test(String(v || ""))), v = C.map(c => byNo.get(N(c))).find(v => v && !used.has(v.id)), no = v ? v.no : C[0] || "";
      if(no) site.set(N(no), r.s); if(x.done) return; if(v) used.add(v.id);
      out.push({key:r.id, sid:v ? v.id : "", rec:r, no, name:(v && v.name) || r.t || "", rack:v ? v.rack || "" : "", site:r.site || NAME[r.s] || r.s || "", at:r.at, price:r.p || "", due:r.due || "", url:/^https:\/\//.test(r.url || "") ? r.url : r.l && NAME[r.s] ? (r.s === "mc" ? "https://jp.mercari.com/item/" : "https://www.ebay.com/itm/") + r.l : "", order:r.o ? "https://www.ebay.com/mesh/ord/details?orderid=" + encodeURIComponent(r.o) : "",
        img:r.s === "mc" ? (r.l ? "https://static.mercdn.net/c!/w=240/thumb/photos/" + r.l + "_1.jpg" : "") : r.im && r.s === "eb" ? "https://i.ebayimg.com/images/g/" + r.im + "/s-l225.jpg" : ""}); });
    (stock || []).forEach(v => { if(!v.soldAt || used.has(v.id)) return; const k = N(v.no), h = X.get("n:" + k), s = (h && h.s) || NAME[site.get(k)] || "";
      out.push({key:"n:" + k, sid:v.id, rec:null, no:v.no, name:v.name || "", rack:v.rack || "", site:s, at:v.soldAt, price:"", due:"", url:"", order:"", img:""}); });
    return out;
  }
  root.RekilSold = {pending, N};
  if(typeof module !== "undefined" && module.exports) module.exports = root.RekilSold;
})(typeof window !== "undefined" ? window : globalThis);
