/* ReKiL 共通：管理番号 → どこに出品しているか（2026-12-28 代表「QRを読み込むと何処で出品してるかわかる、eBayやメルカリの各出品ページに飛べるように」）
   表示のたびに集めるだけ。出品データ・併売管理などの元のデータは書き換えない。
   もと：
   ①「ReKiL 出品データ」シートの共有の行「__pages」（{id:"p:"+番号, no, L:[{s:"eb"|"mc"|"etc", id, u}]}＝画面から結び付けた物。L が空なら外した印）
   ② 行「__pageseb」の {id:"auto-eb", m:{商品番号:出品ページに書いてある管理番号}}・行「__pagesmc」の {id:"auto-mc", m:{…}}・{id:"new-mc", m:{商品番号:[商品名, 値段, 見つけた日]}}
      ＝毎日の予定タスクが出品ページを読んで書く（アプリは読むだけ。①と行を分けて、書き込みがぶつからないようにしている）
   ・昔の番号（P261115-3342 など）で出品している商品は、①で1度結び付けると、その出品ページに書いてある番号も同じ商品の番号として扱う。再出品で商品番号が変わっても、番号が同じなので自動でつながる
   ③ 併売管理（__heibai の code・m・e）④ 出品データの商品（rno・kanri・mlink）
   出品中かどうか・値段は ebaylist/data.json と heibai/mercari.json で見る（取り込んだ日時も出す）
   管理番号と商品の対応は公開リポジトリに置かない（①②は共有シートだけ）。番号は全体が同じ時だけ結び付ける（似た番号では結び付けない） */
(function(){
  const S = v => String(v ?? "").trim(), NC = new Map(), N = v => { const k = S(v); let o = NC.get(k); if(o === undefined){ if(NC.size > 3e4) NC.clear(); NC.set(k, o = k.normalize("NFKC").toUpperCase().replace(/\s+/g, "")); } return o; },   /* 何千点もまとめて探す時に遅くならないよう、1度直した番号は覚えておく */
     first = v => N(S(v).normalize("NFKC").split(/\s+/)[0]);
  const mid = u => { const m = /(?:^|\/)(m\d{8,13})(?:\D|$)/i.exec(S(u).normalize("NFKC")); return m ? m[1].toLowerCase() : ""; };
  const parse = t => { t = S(t).normalize("NFKC"); const m = mid(t); if(m) return {s:"mc", id:m}; const e = /ebay\.[a-z.]+\/(?:[^\s?#]*\/)?itm\/(?:[^\/\s?#]+\/)?(\d{12})(?!\d)/i.exec(t) || /^(\d{12})$/.exec(t); if(e) return {s:"eb", id:e[1]};
    const u = (/https:\/\/[^\s"'<>]+/i.exec(t) || [])[0]; if(!u) return null; try{ const h = new URL(u); return h.username || h.password ? null : {s:"etc", id:h.href, u:h.href}; }catch(_){ return null; } };
  const url = x => x.s === "eb" ? "https://www.ebay.com/itm/" + x.id : x.s === "mc" ? "https://jp.mercari.com/item/" + x.id : x.u || x.id;
  const site = x => { if(x.s === "eb") return "eBay"; if(x.s === "mc") return "メルカリ"; const h = new URL(url(x)).hostname.replace(/^www\./, ""); return /auctions\.yahoo/.test(h) ? "ヤフオク" : /paypayfleamarket/.test(h) ? "Yahoo!フリマ" : /fril\.jp|rakuma/.test(h) ? "ラクマ" : /catawiki/.test(h) ? "Catawiki" : h; };
  let P = null, Q = null, E = null, D = {eb:null, mc:null}, at = 0, busy = null; const cb = new Set(), fire = () => cb.forEach(f => f());
  const start = () => { if(P || !window.RekilShare) return; P = RekilShare("__pages", {onChange:fire}); Q = RekilShare("__pagesmc", {onChange:fire}); E = RekilShare("__pageseb", {onChange:fire}); };
  const maps = () => ({eb:((E && E.get("auto-eb")) || {}).m || {}, mc:((Q && Q.get("auto-mc")) || {}).m || {}}), noOf = x => S((maps()[x.s] || {})[x.id]);
  /* メルカリの一覧（取り込んだ日）より後に見つけた新しい出品も足して見る */
  const mcNew = () => { const o = ((Q && Q.get("new-mc")) || {}).m || {}, a = D.mc ? D.mc.at.slice(0, 10) : ""; return Object.entries(o).filter(([i, v]) => v[2] >= a && !(D.mc && D.mc.m.has(i))).map(([i, v]) => [i, {t:v[0], p:v[1], im:"", d:v[2]}]); };
  /* 出品中の一覧（1分以内は読み直さない） */
  async function lists(){ if(Date.now() - at < 6e4) return D; if(busy) return busy; const g = async (k, u) => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000); try{ const j = await (await fetch(u + "?v=" + Date.now(), {cache:"no-store", signal:ac.signal})).json(); D[k] = {at:S(j.updated), m:new Map(j.items.map(i => [String(i[0]), {t:i[1], p:i[2], im:i[6] || ""}]))}; }catch(_){}finally{ clearTimeout(t); } };
    busy = Promise.all([g("eb", "../ebaylist/data.json"), g("mc", "../heibai/mercari.json")]).then(() => { if(D.eb && D.mc) at = Date.now(); busy = null; fire(); return D; }); return busy; }
  const put = no => "p:" + N(no), mine = no => { const r = P && P.get(put(no)); return (r && r.L) || []; };
  const LS = () => (P && P.lists()) || [];
  /* → {pages:[{s,id,url,site,title,price,on:true|false|null,at,own}], auc:[{name,date,st,lid}]} */
  function find(no){ const k = N(no), O = new Map(), add = (s, id, o) => { if(!id) return; const q = s + id; O.set(q, {...(O.get(q) || {}), s, id, ...o}); }, auc = [], M = maps(); if(!k) return {pages:[], auc};
    const K = new Set([k]); mine(no).forEach(x => { const o = N(noOf(x)); if(/\d{3,}/.test(o)) K.add(o); });   // 結び付けた出品ページに書いてある番号（昔の番号）も同じ商品
    ["eb", "mc"].forEach(t => Object.entries(M[t]).forEach(([i, v]) => { if(K.has(N(v))) add(t, i, {}); }));
    LS().forEach(L => { if(L.id === "__heibai"){ (L.items2 || []).forEach(x => { if(x.del || !K.has(N(x.code))) return; add("mc", mid(x.m), {}); if(/^\d{12}$/.test(S(x.e))) add("eb", S(x.e), {}); }); return; }
      if(S(L.id).startsWith("__") || L.status === "deleted" || L.status === "cfg") return;
      (L.items || []).forEach(it => { if(!K.has(N(it.rno)) && !K.has(first(it.kanri))) return; add("mc", mid(it.mlink), {}); if(S(it.yurl) && /^https:\/\//i.test(S(it.yurl))) add("etc", S(it.yurl), {u:S(it.yurl)});
        const d = S(it.rd) || S(L.date), nx = (L.relist || []).slice().sort().find(x => x > d), st = it.res === "sold" ? "落札" : it.res === "back" ? "戻り" : it.res === "relist" ? "再出品" : L.status === "done" ? "出品中" : "準備中";
        auc.push({name:L.aucName || (window.MLINK && MLINK.AC[L.auction]) || S(L.auction), date:it.res === "relist" && nx ? nx : d, st, lid:L.id}); }); });
    mine(no).forEach(x => add(x.s, x.id, {u:x.u, own:1}));
    const nw = new Map(mcNew()), pages = [...O.values()].map(x => { const T = D[x.s], h = (T && T.m.get(x.id)) || (x.s === "mc" && nw.get(x.id)); return {...x, url:url(x), site:site(x), title:h ? h.t : "", price:h ? (x.s === "eb" ? "$" : "¥") + Number(h.p).toLocaleString() : "", on:T ? !!h : null, at:h && h.d ? h.d : T ? T.at : "", no:noOf(x)}; }).filter(x => x.on !== false || x.own || ![...O.values()].some(y => y.s === x.s && y.id !== x.id && D[x.s].m.has(y.id))).sort((a, b) => (b.on === true) - (a.on === true));
    return {pages, auc:auc.sort((a, b) => a.date < b.date ? 1 : -1)}; }
  /* 1つの出品ページは1つの番号だけ。ほかの番号に付いていたら番号を返す */
  const other = (no, x) => { const r = P && P.all().find(r => r.L && r.id !== put(no) && r.L.some(y => y.s === x.s && y.id === x.id)); return r ? r.no : ""; };
  const add = (no, x) => { const L = mine(no); if(!P || L.some(y => y.s === x.s && y.id === x.id)) return; P.put(put(no), {no:N(no), L:[...L, {s:x.s, id:x.id, ...(x.u ? {u:x.u} : {})}]}); };
  const del = (no, x) => { if(P) P.put(put(no), {no:N(no), L:mine(no).filter(y => !(y.s === x.s && y.id === x.id))}); };
  const thumb = x => x.s === "eb" ? (x.im ? "https://i.ebayimg.com/images/g/" + x.im + "/s-l225.jpg" : "") : "https://static.mercdn.net/c!/w=240/thumb/photos/" + x.id + "_1.jpg";
  const search = f => { const o = []; ["eb", "mc"].forEach(s => { if(D[s]) for(const [id, h] of D[s].m) if(f(h.t, id, noOf({s, id}))) o.push({s, id, ...h, no:noOf({s, id})}); if(s === "mc") mcNew().forEach(([id, h]) => { if(f(h.t, id, noOf({s, id}))) o.push({s, id, ...h, no:noOf({s, id})}); }); }); return o; };
  /* 仕入先（大吉260817）と番号の頭（D260817-）が同じ＝同じ回の仕入。候補を先に出すだけで、自動では結び付けない */
  const HEAD = {大吉:"D", オークネット:"O", エコリング:"E", アプレ:"A", プライム:"P", コメ兵:"K", スターバイヤーズ:"S", モノバンク:"M", 浜屋:"H", JWA:"JWA", JBA:"JBA", JDS:"JDS"};
  const same = (shop, no) => { const m = /^(.+?)(\d{3,6})$/.exec(S(shop).normalize("NFKC")), h = m && HEAD[m[1]]; return !!h && N(no).startsWith(h + m[2] + "-"); };
  /* まとめて出す時（棚卸表など）：全部を読み終わるまで待つ。読めなかった物があれば false */
  const load = async () => { start(); if(!P) return false; const X = [P, Q, E], old = X.map(s => s.lists()), fresh = () => X.every((s, i) => s.lists() && s.lists() !== old[i]); await Promise.all([lists(), ...X.map(s => s.pull())]); for(let i = 0; i < 12 && !fresh(); i++) await new Promise(o => setTimeout(o, 250)); return fresh() && !!(D.eb && D.mc); };
  window.RekilListing = {load, asOf:() => ({eb:D.eb ? D.eb.at : "", mc:D.mc ? D.mc.at : ""}), start, lists, find, add, del, other, parse, thumb, search, same, on:f => cb.add(f), ready:() => !!(P && P.lists()), refresh(){ start(); lists(); }};
})();
