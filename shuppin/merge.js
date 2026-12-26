/* 出品データ：保存がぶつかったときの合わせ方（2026-12-25 代表「キャンセルしたのが反映されてない」「今後もないように」）
   base＝この端末が最後に受け取った内容、mine＝この端末の今の内容、theirs＝データ側の最新。
   この端末で変えたところだけを最新に重ねる。古い一覧を持った端末が、ほかの端末や Claude の変更をまるごと消さないため。 */
(function(root){
  const empty = v => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length) || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length);
  const canon = v => { if(empty(v)) return ""; if(Array.isArray(v)) return JSON.stringify(v.map(canon)); if(typeof v === "object") return "{" + Object.keys(v).sort().filter(k => !empty(v[k])).map(k => k + ":" + canon(v[k])).join(",") + "}"; return JSON.stringify(String(v)); };
  const same = (a, b) => canon(a) === canon(b);
  const SKIP = new Set(["items", "updated"]);
  const strip = L => { const o = {}; Object.keys(L || {}).forEach(k => { if(k !== "updated") o[k] = L[k]; }); return o; };
  const sameList = (a, b) => same(strip(a), strip(b));
  /* 欄ごと：この端末で変えた欄だけ mine、ほかは theirs */
  function fields(b, m, t, skip){
    const o = {}; new Set([...Object.keys(t || {}), ...Object.keys(m || {})]).forEach(k => {
      if(skip && skip.has(k)) return; const mv = (m || {})[k], v = same(mv, (b || {})[k]) ? (t || {})[k] : mv; if(v !== undefined) o[k] = v; }); return o; }
  const boxed = i => !empty(i.box) && !empty(i.eda);
  /* 商品の見分け方：①商品ごとの固有の番号 iid（2026-12-26 から、商品を足したときに必ず付く）②箱番-枝番 ③iid の無い前からの商品は、減っていなければ並び順、減っていれば中身。
     ブランドや商品名では「別の商品」と決めない。入力途中の「FENDI」と「FENDI トート」が別の商品になって増えたため（2026-12-26 オークネットで発生） */
  function keyer(b, m, t){
    const old = l => l.filter(i => !i.iid).length, pos = old(m) >= old(b) && old(t) >= old(b);
    return items => { const n = {}; let q = 0; return items.map(i => { const x = i.iid ? -1 : q++; let k = i.iid ? "i:" + i.iid : boxed(i) ? "b:" + i.box + "-" + i.eda : pos ? "p:" + x : "c:" + (i.uke || i.kanri || i.mlink || [i.brand, i.name, i.model].join("|"));
      n[k] = (n[k] || 0) + 1; return n[k] > 1 ? k + "#" + n[k] : k; }); }; }
  const other = (a, b) => !same([a.brand, a.name], [b.brand, b.name]);
  function items(b, m, t){
    b = b || []; m = m || []; t = t || []; const K = keyer(b, m, t), kb = K(b), km = K(m), kt = K(t);
    const B = new Map(kb.map((k, i) => [k, b[i]])), M = new Map(km.map((k, i) => [k, m[i]])), T = new Map(kt.map((k, i) => [k, t[i]]));
    const order = same(kb, kt) ? [...km, ...kt.filter(k => !M.has(k))] : [...kt, ...km.filter(k => !T.has(k))]; const out = [];
    order.forEach(k => { const x = B.get(k), y = M.get(k), z = T.get(k);
      if(x){ if(!y || !z) return; out.push(fields(x, y, z)); }           // どちらかで外した商品は外れたまま
      else if(y && z){ if(same(y, z)) out.push({...z}); else if(!y.iid && other(y, z)) out.push({...z}, {...y}); else out.push(fields({}, y, z)); }   // 別の商品が同じ番号に入ったら両方残す
      else out.push({...(y || z)}); });
    return out; }
  function merge(base, mine, theirs){ if(!base || !theirs) return mine; const o = fields(base, mine, theirs, SKIP); o.items = items(base.items, mine.items, theirs.items); o.updated = Math.max(mine.updated || 0, theirs.updated || 0); return o; }
  /* 画面が持っている物（L・商品）はそのまま使い、中身だけ入れ替える（写真の送信中や表が指している商品を見失わないため） */
  function into(L, next){
    const a = L.items || [], b = next.items || [], K = keyer([], a, b), P = new Map(K(a).map((k, i) => [k, a[i]])), put = (o, n) => { Object.keys(o).forEach(k => { if(!(k in n)) delete o[k]; }); return Object.assign(o, n); };
    const its = K(b).map((k, i) => { const o = P.get(k); return o ? put(o, b[i]) : b[i]; }); put(L, {...next, items: its}); return L; }
  const api = {merge, into, same, sameList}; if(typeof module !== "undefined" && module.exports) module.exports = api; root.SMERGE = api;
})(typeof window !== "undefined" ? window : globalThis);
