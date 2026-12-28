/* ReKiL 共通：管理番号 → どこに出品しているか（2026-12-28 代表「QRを読み込むと何処で出品してるかわかる、eBayやメルカリの各出品ページに飛べるように」）
   表示のたびに集めるだけ。出品データ・併売管理などの元のデータは書き換えない。
   もと：
   ①「ReKiL 出品データ」シートの共有の行「__pages」（{id:"p:"+番号, no, L:[{s:"eb"|"mc"|"etc", id, u}]}＝画面から結び付けた物。L が空なら外した印）
   ② 同じ行の {id:"auto-eb", m:{商品番号:管理番号}}・行「__pagesmc」の {id:"auto-mc", m:{…}}＝Claudeが出品ページの管理番号を読んだ物
   ③ 併売管理（__heibai の code・m・e）④ 出品データの商品（rno・kanri・mlink）
   出品中かどうか・値段は ebaylist/data.json と heibai/mercari.json で見る（取り込んだ日時も出す）
   管理番号と商品の対応は公開リポジトリに置かない（①②は共有シートだけ）。番号は全体が同じ時だけ結び付ける（似た番号では結び付けない） */
(function(){
  const S = v => String(v ?? "").trim(), N = v => S(v).normalize("NFKC").toUpperCase().replace(/\s+/g, ""), first = v => N(S(v).normalize("NFKC").split(/\s+/)[0]);
  const mid = u => { const m = /(?:^|\/)(m\d{8,13})(?:\D|$)/i.exec(S(u).normalize("NFKC")); return m ? m[1].toLowerCase() : ""; };
  const parse = t => { t = S(t).normalize("NFKC"); const m = mid(t); if(m) return {s:"mc", id:m}; const e = /ebay\.[a-z.]+\/(?:[^\s?#]*\/)?itm\/(?:[^\/\s?#]+\/)?(\d{12})(?!\d)/i.exec(t) || /^(\d{12})$/.exec(t); if(e) return {s:"eb", id:e[1]};
    const u = (/https:\/\/[^\s"'<>]+/i.exec(t) || [])[0]; if(!u) return null; try{ const h = new URL(u); return h.username || h.password ? null : {s:"etc", id:h.href, u:h.href}; }catch(_){ return null; } };
  const url = x => x.s === "eb" ? "https://www.ebay.com/itm/" + x.id : x.s === "mc" ? "https://jp.mercari.com/item/" + x.id : x.u || x.id;
  const site = x => { if(x.s === "eb") return "eBay"; if(x.s === "mc") return "メルカリ"; const h = new URL(url(x)).hostname.replace(/^www\./, ""); return /auctions\.yahoo/.test(h) ? "ヤフオク" : /paypayfleamarket/.test(h) ? "Yahoo!フリマ" : /fril\.jp|rakuma/.test(h) ? "ラクマ" : /catawiki/.test(h) ? "Catawiki" : h; };
  let P = null, Q = null, D = {eb:null, mc:null}, at = 0, busy = null; const cb = new Set(), fire = () => cb.forEach(f => f());
  const start = () => { if(P || !window.RekilShare) return; P = RekilShare("__pages", {onChange:fire}); Q = RekilShare("__pagesmc", {onChange:fire}); };
  /* 出品中の一覧（1分以内は読み直さない） */
  async function lists(){ if(Date.now() - at < 6e4) return D; if(busy) return busy; const g = async (k, u) => { const ac = new AbortController(), t = setTimeout(() => ac.abort(), 20000); try{ const j = await (await fetch(u + "?v=" + Date.now(), {cache:"no-store", signal:ac.signal})).json(); D[k] = {at:S(j.updated), m:new Map(j.items.map(i => [String(i[0]), {t:i[1], p:i[2], im:i[6] || ""}]))}; }catch(_){}finally{ clearTimeout(t); } };
    busy = Promise.all([g("eb", "../ebaylist/data.json"), g("mc", "../heibai/mercari.json")]).then(() => { if(D.eb && D.mc) at = Date.now(); busy = null; fire(); return D; }); return busy; }
  const put = no => "p:" + N(no), mine = no => { const r = P && P.get(put(no)); return (r && r.L) || []; };
  const LS = () => (P && P.lists()) || [];
  /* → {pages:[{s,id,url,site,title,price,on:true|false|null,at,own}], auc:[{name,date,st,lid}]} */
  function find(no){ const k = N(no), O = new Map(), add = (s, id, o) => { if(!id) return; const q = s + id; O.set(q, {...(O.get(q) || {}), s, id, ...o}); }, auc = []; if(!k) return {pages:[], auc};
    const eb = P && P.get("auto-eb"), mc = Q && Q.get("auto-mc"); Object.entries((eb && eb.m) || {}).forEach(([i, v]) => { if(N(v) === k) add("eb", i, {}); }); Object.entries((mc && mc.m) || {}).forEach(([i, v]) => { if(N(v) === k) add("mc", i, {}); });
    LS().forEach(L => { if(L.id === "__heibai"){ (L.items2 || []).forEach(x => { if(x.del || N(x.code) !== k) return; add("mc", mid(x.m), {}); if(/^\d{12}$/.test(S(x.e))) add("eb", S(x.e), {}); }); return; }
      if(S(L.id).startsWith("__") || L.status === "deleted" || L.status === "cfg") return;
      (L.items || []).forEach(it => { if(N(it.rno) !== k && first(it.kanri) !== k) return; add("mc", mid(it.mlink), {}); if(S(it.yurl) && /^https:\/\//i.test(S(it.yurl))) add("etc", S(it.yurl), {u:S(it.yurl)});
        const d = S(it.rd) || S(L.date), nx = (L.relist || []).slice().sort().find(x => x > d), st = it.res === "sold" ? "落札" : it.res === "back" ? "戻り" : it.res === "relist" ? "再出品" : L.status === "done" ? "出品中" : "準備中";
        auc.push({name:L.aucName || (window.MLINK && MLINK.AC[L.auction]) || S(L.auction), date:it.res === "relist" && nx ? nx : d, st, lid:L.id}); }); });
    mine(no).forEach(x => add(x.s, x.id, {u:x.u, own:1}));
    const pages = [...O.values()].map(x => { const T = D[x.s], h = T && T.m.get(x.id); return {...x, url:url(x), site:site(x), title:h ? h.t : "", price:h ? (x.s === "eb" ? "$" : "¥") + Number(h.p).toLocaleString() : "", on:T ? !!h : null, at:T ? T.at : ""}; }).sort((a, b) => (b.on === true) - (a.on === true));
    return {pages, auc:auc.sort((a, b) => a.date < b.date ? 1 : -1)}; }
  /* 1つの出品ページは1つの番号だけ。ほかの番号に付いていたら番号を返す */
  const other = (no, x) => { const r = P && P.all().find(r => r.L && r.id !== put(no) && r.L.some(y => y.s === x.s && y.id === x.id)); return r ? r.no : ""; };
  const add = (no, x) => { const L = mine(no); if(!P || L.some(y => y.s === x.s && y.id === x.id)) return; P.put(put(no), {no:N(no), L:[...L, {s:x.s, id:x.id, ...(x.u ? {u:x.u} : {})}]}); };
  const del = (no, x) => { if(P) P.put(put(no), {no:N(no), L:mine(no).filter(y => !(y.s === x.s && y.id === x.id))}); };
  const thumb = x => x.s === "eb" ? (x.im ? "https://i.ebayimg.com/images/g/" + x.im + "/s-l225.jpg" : "") : "https://static.mercdn.net/c!/w=240/thumb/photos/" + x.id + "_1.jpg";
  const search = f => { const o = []; ["eb", "mc"].forEach(s => { if(D[s]) for(const [id, h] of D[s].m) if(f(h.t, id)) o.push({s, id, ...h}); }); return o; };
  window.RekilListing = {start, lists, find, add, del, other, parse, thumb, search, on:f => cb.add(f), ready:() => !!(P && P.lists()), refresh(){ start(); lists(); }};
})();
