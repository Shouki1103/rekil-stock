/* 出品データ：業者の精算書（PDF）を読んで、落札・落札額・戻りを自動で振り分ける（2026-12-25 代表「精算書をアップロードしたら自動的に振り分け」）
   lines(pages) → parse(pages) → {auc:[オークションid], date, rows:[{key|uke|"" , name, sold(税込。0＝売れなかった)}], total(書類に書いてある売上合計・税込), full(売れなかった商品も載っている)}
   match(L, doc) → どの商品か。番号（箱番-枝番・受付番号）が合い、ブランドも矛盾しないものだけ自動。あやしいものは ask に入れて利用者に選んでもらう
   apply(L, doc, pairs, today) → 結果を入れる。tools/shuppin_results.cjs の apply と同じ決まり（自分で選んだ結果は上書きしない） */
(function(root){
  const nk = s => String(s == null ? "" : s).normalize("NFKC"), num = s => { const n = +nk(s).replace(/[,¥￥円\s]/g, ""); return isFinite(n) ? n : NaN; };
  const isN = s => /^[¥￥]?-?[\d,]+$/.test(nk(s).trim()), tax = n => Math.round(n * 1.1);
  function lines(page){ const L = [];
    [...page].sort((a, b) => b.y - a.y || a.x - b.x).forEach(t => { let l = L.find(l => Math.abs(l.y - t.y) < 2.5); if(!l) L.push(l = {y: t.y, c: []}); l.c.push({x: t.x, w: t.w || 0, s: nk(t.s)}); });
    L.forEach(l => { l.c.sort((a, b) => a.x - b.x); l.t = l.c.map(c => c.s).join(" "); }); return L; }
  const ymd = (y, m, d) => `${+y < 100 ? 2000 + +y : y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const date = (t, re) => { const m = re.exec(t); return m ? ymd(m[1], m[2], m[3]) : ""; };
  const near = (ls, i, x0, x1, dy) => ls.filter(l => Math.abs(l.y - ls[i].y) <= dy).sort((a, b) => b.y - a.y).map(l => l.c.filter(c => c.x >= x0 && c.x < x1).map(c => c.s).join(" ")).join(" ").replace(/\s+/g, " ").trim();

  function parse(pages){
    const P = pages.map(lines), all = nk(P.map(p => p.map(l => l.t).join("\n")).join("\n")), flat = all.replace(/[ \t]+/g, "");
    const D = {auc: [], date: "", rows: [], total: null, full: false, buyOnly: false};
    const each = f => P.forEach(ls => f(ls, ls.map(l => l.t.replace(/\s+/g, "")).join("\n")));
    if(/株式会社LUCE|日本流通勉強会/.test(flat)){ D.name = "JDS"; D.auc = ["jds", "jds_osaka"]; D.full = true;
      D.date = date(flat, /日付(\d{4})年(\d+)月(\d+)日/); const t = /売り合計金額\(全\d+件落札\)([\d,]+)円/.exec(flat); D.total = t ? num(t[1]) : null; let on = false;
      each((ls, s) => { if(/^(買い|落札|雑費|仕入).{0,2}明細/m.test(s)) on = false; else if(/売り明細/.test(s)) on = true; if(!on) return;
        ls.forEach((l, i) => { const k = l.c.find(c => c.x < 75 && /^[A-Za-z]?\d+\s*-\s*\d+$/.test(c.s)), v = l.c[l.c.length - 1]; if(!k || !isN(v.s)) return;
          D.rows.push({key: k.s.replace(/\s/g, ""), name: near(ls, i, 75, 385, 13), sold: num(v.s)}); }); }); }
    else if(/株式会社アプレ/.test(flat)){ D.name = "アプレ"; D.auc = ["apre"]; D.full = true; D.date = date(flat, /開催日:?(\d{2,4})年(\d+)月(\d+)日/);
      if(/売上明細/.test(flat)){ const t = /売上計([\d,]+)/.exec(flat); D.total = t ? num(t[1]) : null;
        each(ls => ls.forEach((l, i) => { const b = l.c.find(c => c.x > 40 && c.x < 66 && /^[A-Z]?\d+$/.test(c.s)), nm = l.c.find(c => c.x > 68 && c.x < 90); if(!b || !nm) return;
          const ed = c => c.x > 40 && c.x < 66 && /^\d+$/.test(c.s), j = ls.findIndex((m, z) => z > i && z < i + 5 && m.c.some(ed)); if(j < 0) return;
          const e = ls[j], v = ls.slice(i, j).map(m => m.c.find(c => c.x > 420 && c.x < 500 && (isN(c.s) || /引/.test(c.s)))).find(Boolean); if(!v) return;   /* 箱番の行 → 金額の行 → 行番の行 の順。金額がはさまらない行は付属品の続き */
          D.rows.push({key: b.s + "-" + e.c.find(ed).s, name: l.c.filter(c => c.x > 68 && c.x < 385).map(c => c.s).join(" "), sold: /引/.test(v.s) ? 0 : tax(num(v.s))}); })); }
      else D.buyOnly = true; }
    else if(/オークネットブランドオークション計算書/.test(flat)){ D.name = "オークネット"; D.auc = ["auknet"]; D.date = date(flat, /(\d{4})年(\d+)月(\d+)日計上分/);
      let sum = 0; each(ls => ls.forEach((l, i) => { const k = l.c.find(c => c.x < 80 && /^\d{3,4}-\d{4,6}$/.test(c.s)); if(!k) return;
        const g = ls.filter(m => m.y <= l.y + 1 && m.y > l.y - 24), n5 = g.map(m => m.c.filter(c => c.x > 240 && c.x < 530 && isN(c.s)).map(c => num(c.s))).filter(a => a.length === 5); if(!n5.length) return;
        const v = n5.length > 2 ? n5[2][0] : tax(n5[0][0]); if(!(v > 0)) return; sum += v; D.rows.push({key: k.s, uke: k.s, name: g.map(m => m.c.filter(c => c.x > 80 && c.x < 250).map(c => c.s).join(" ")).join(" "), sold: v}); }));
      D.total = sum; D.buyOnly = !D.rows.length; }
    else if(/ものばんく/.test(flat)){ D.name = "モノバンク"; D.auc = ["monobank"]; D.date = date(flat, /(\d{4})年(\d+)月(\d+)日/); const t = /売上金額\(全\d+件\)([\d,]+)円/.exec(flat); D.total = t ? num(t[1]) : null;
      const cut = []; each((ls, s) => { if(!/売上明細書/.test(s)) return; ls.forEach(l => { const k = l.c.findIndex(c => /^\d+-\d+$/.test(c.s)); if(k < 0) return; const ns = l.c.slice(k + 1).filter(c => isN(c.s)); if(!ns.length) return;
        const m = /(\d+)\/(\d+)/.exec(l.t); if(m && !cut.length) cut.push(m); D.rows.push({key: l.c[k].s, name: l.c.slice(k + 1).filter(c => !isN(c.s)).map(c => c.s).join(" "), sold: tax(num(ns[0].s))}); }); });
      if(cut[0] && D.date){ const y = +D.date.slice(0, 4), md = ymd(y, cut[0][1], cut[0][2]); D.date = md > D.date ? ymd(y - 1, cut[0][1], cut[0][2]) : md; } D.buyOnly = !D.rows.length; }
    else if(/日本オークション協会|JWAブランド大会/.test(flat)){ D.name = "JWA"; D.auc = ["jwa"]; D.date = date(flat, /第\d+回(\d{4})\/(\d+)\/(\d+)JWA/);
      const t = /売り金額\(税抜\)([\d,]+)/.exec(flat); D.total = t ? tax(num(t[1])) : null;
      each((ls, s) => { if(!/【売り?明細】/.test(s)) return; ls.forEach((l, i) => { const a = l.c.filter(c => c.x < 125 && /^\d+$/.test(c.s)); if(a.length < 3) return; const v = l.c.find(c => c.x > 430 && c.x < 495 && isN(c.s)); if(!v) return;
        D.rows.push({key: a[1].s + "-" + a[2].s, name: near(ls, i, 125, 375, 7), sold: tax(num(v.s))}); }); }); D.buyOnly = !D.rows.length; }
    else if(/JBAライブネット|K-ブランドオフ/.test(flat)){ D.name = "JBA"; D.auc = ["jba", "jba_tokei", "jba_houseki"]; D.date = date(flat, /開催日:?(\d{4})\/(\d+)\/(\d+)/) || date(flat, /(\d{4})\/(\d+)\/(\d+)/);
      const t = /売り合計金額([\d,]+?)(\d+)件/.exec(flat.replace(/(\d)\n/g, "$1 ")); const tl = P.flat().find(l => /売り合計金額/.test(l.t.replace(/\s/g, "")) && l.c.some(c => isN(c.s))); D.total = tl ? num(tl.c.find(c => isN(c.s)).s) : null;
      each((ls, s) => { if(!/売り明細/.test(s)) return; ls.forEach(l => { const k = l.c[0]; if(!k || !/^\d+\/\d+$/.test(k.s)) return; const v = l.c.find(c => c.x > 355 && isN(c.s)); if(!v) return;
        D.rows.push({key: k.s.replace("/", "-"), name: l.c.filter(c => c.x > 60 && c.x < 355).map(c => c.s).join(" "), sold: tax(num(v.s))}); }); }); D.buyOnly = !D.rows.length; }
    else if(/株式会社コメ兵/.test(flat)){ D.name = "コメ兵"; D.auc = ["komehyo"]; D.date = date(flat, /(\d{4})年(\d+)月(\d+)日Online/); const t = /出品利用[\s\S]*?合計額¥([\d,]+)/.exec(flat); D.total = t ? num(t[1]) : null;
      each((ls, s) => { if(!/(販売|出品)商品明細/.test(s) || /ご購入商品明細/.test(s)) return; ls.forEach((l, i) => { const k = l.c.find(c => /^\d+-\d+$/.test(c.s)); if(!k) return;
        const near1 = ls.filter(m => Math.abs(m.y - l.y) < 12), v = near1.flatMap(m => m.c).filter(c => c.x > k.x + 200 && isN(c.s) && num(c.s) >= 500).sort((a, b) => a.x - b.x)[0]; if(!v) return;
        D.rows.push({key: k.s, name: near(ls, i, k.x + 30, v.x - 40, 12), sold: tax(num(v.s))}); }); }); D.buyOnly = !D.rows.length && !!t && num(t[1]) === 0; }
    else if(/エコリング/.test(flat)){ D.name = "エコリング"; D.auc = /道具市/.test(flat) ? ["ecotre"] : ["ecooku", "ecotre"]; D.date = date(flat, /【(\d{4})年(\d+)月(\d+)日第/);
      const t = /売上額¥([\d,]+)¥([\d,]+)/.exec(flat); D.total = t ? num(t[1]) + num(t[2]) : null; let on = false;
      P.forEach(ls => ls.forEach((l, i) => { const s = l.t.replace(/\s/g, ""); if(/^</.test(s)) on = /<委託品売上>/.test(s); if(!on) return; const k = l.c.find(c => /^\d{6,}$/.test(c.s)); if(!k) return;
        const m = ls.filter(q => Math.abs(q.y - l.y) < 11 && q !== l).map(q => q.c.find(c => /^¥/.test(c.s))).filter(Boolean).map(c => num(c.s)); const own = l.c.find(c => /^¥/.test(c.s)); if(own) m.push(num(own.s)); if(!m.length) return;
        D.rows.push({key: "", name: l.c.filter(c => c.x > k.x + 100 && !/^¥/.test(c.s)).map(c => c.s).join(" ") || l.c.slice(1).map(c => c.s).join(" "), sold: m.length > 1 ? m[0] + m[1] : tax(m[0])}); }));
      D.buyOnly = !D.rows.length && D.total === 0; }
    if(!D.auc.length) return D;
    D.sum = D.rows.reduce((a, r) => a + r.sold, 0);
    /* 税抜→税込の1円の丸めはあり得るので、点数ぶんの差まで許す。それ以上ずれたら読み落としとみなす */
    D.exact = D.rows.length > 0 && D.total != null && Math.abs(D.sum - D.total) <= D.rows.filter(r => r.sold).length;
    if(D.rows.length === 0 && D.total === 0) D.buyOnly = true;
    return D; }

  const words = s => nk(s).toLowerCase().replace(/[^a-z0-9ぁ-んァ-ヶー一-龠é]+/g, " ").replace(/é/g, "e").split(" ").filter(w => w.length > 1);
  const KANA = {gucci: "グッチ", "louis vuitton": "ルイ", chanel: "シャネル", prada: "プラダ", hermes: "エルメス", dior: "ディオール", fendi: "フェンディ", loewe: "ロエベ", coach: "コーチ", celine: "セリーヌ", burberry: "バーバリー", chloe: "クロエ", miumiu: "miu", supreme: "シュプリーム", moncler: "モンクレール"};
  /* ブランドが明らかに違うときだけ false（書き方の違いは許す） */
  function brandOk(it, name){ const b = words(it.brand).join(" "), t = nk(name).toLowerCase().replace(/é/g, "e"); if(!b || !t.trim()) return true; if(b.split(" ").some(w => w.length > 2 && t.includes(w)) || t.replace(/\s/g, "").includes(b.replace(/\s/g, ""))) return true;
    for(const k in KANA) if(b.includes(k) && t.includes(KANA[k])) return true; if(/\blv\b/.test(t) && /vuitton/.test(b)) return true; return !Object.keys(KANA).some(k => t.includes(k) || t.includes(KANA[k])) && !/[a-z]{4,}/.test(t); }
  const sim = (it, name) => { const a = new Set(words([it.brand, it.name, it.model, it.kanri].join(" "))), b = new Set(words(name)); if(!a.size || !b.size) return 0; let n = 0; a.forEach(w => { if(b.has(w)) n++; }); return n / Math.min(a.size, b.size); };
  const strip = k => String(k || "").replace(/^[A-Za-z]+/, "").replace(/\b0+(?=\d)/g, "");
  function keysOf(L, A){ const a = A.AUC.find(x => x.id === L.auction) || {}, its = L.items || []; if(a.aucnet) return its.map(i => nk(i.uke).trim()); if(a.lotKey) return its.map(() => ""); if(A.canFix(a)) return A.assign(L, its).map(s => s.box === "" ? "" : strip(s.box) + "-" + s.eda); return its.map(i => i.box && i.eda ? strip(i.box) + "-" + i.eda : ""); }
  /* その回に出ていた商品だけを相手にする（1回目で落札した商品を、再出品の回の精算書に合わせない） */
  function match(L, D, A){ const its = L.items || [], ks = keysOf(L, A), d = A.nearRound(L, D.date), used = new Set(d === A.rounds(L)[0] ? [] : its.map((it, i) => it.res && A.roundRes(L, it, d) === null ? i : -1).filter(i => i >= 0)), pairs = [], ask = [];
    D.rows.forEach((r, n) => { const i = r.key ? ks.findIndex((k, x) => k && k === (r.uke ? r.key : strip(r.key)) && !used.has(x)) : -1; if(i < 0) return; if(!brandOk(its[i], r.name)){ ask.push({r, n, i, why: "番号は合うがブランドが違います"}); return; } used.add(i); pairs.push({i, r, n}); });
    const done = new Set([...pairs, ...ask].map(p => p.n)), hasKey = ks.some(Boolean);
    D.rows.forEach((r, n) => { if(done.has(n) || !r.sold) return;      /* 番号が無い業者は商品名で。はっきり1つに決まるときだけ自動 */
      const s = its.map((it, i) => ({i, v: used.has(i) ? -1 : sim(it, r.name), ok: brandOk(it, r.name) && !(num(it.price) > r.sold * 1.02)})).filter(x => x.v > 0 && x.ok).sort((a, b) => b.v - a.v);
      if(!hasKey && s[0] && s[0].v >= .75 && (!s[1] || s[1].v <= s[0].v - .2)){ used.add(s[0].i); pairs.push({i: s[0].i, r, n}); } else ask.push({r, n, i: s[0] && s[0].v >= .4 ? s[0].i : -1, why: r.key ? "リストに同じ番号がありません" : "どの商品か決めきれません"}); });
    return {pairs, ask, hit: pairs.length, soldHit: pairs.filter(p => p.r.sold).length}; }
  /* どのリストの精算書か。日付（開催日か再出品日）が合い、番号・商品名が一番合うもの */
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  function find(lists, D, A){ const tol = D.auc[0] === "auknet" ? 99 : D.auc[0] === "monobank" ? 4 : 1;
    let c = lists.filter(L => D.auc.includes(L.auction) && L.status !== "deleted" && (L.items || []).length && L.date).map(L => { const d = Math.min(...A.rounds(L).map(x => days(x, D.date))); return {L, d, m: match(L, D, A)}; }).filter(x => x.d <= tol).sort((a, b) => b.m.hit - a.m.hit || a.d - b.d);
    if(!c.length || !c[0].m.hit) return c.slice(0, 1);
    /* 同じ日の精算書には「前の回から流れた商品のリスト」と「その日が1回目のリスト」が一緒に載る。1行は一番合う1つのリストだけに入れ、どのリストにも無い行だけを確認に回す */
    c = c.filter(x => x.L.auction === c[0].L.auction && (D.auc[0] === "auknet" || x.d === c[0].d));
    const own = {}; c.forEach((x, k) => x.m.pairs.forEach(p => { const v = sim(x.L.items[p.i], p.r.name) + (p.r.uke ? 9 : 0); if(!own[p.n] || v > own[p.n].v) own[p.n] = {k, v}; }));
    const asked = new Set();
    c.forEach((x, k) => { x.m.pairs = x.m.pairs.filter(p => own[p.n].k === k); x.m.hit = x.m.pairs.length; });
    [...c].sort((a, b) => a.d - b.d).forEach(x => { x.m.ask = x.m.ask.filter(q => { if(own[q.n]) return false; const best = Math.max(...c.map(y => { const z = y.m.ask.find(w => w.n === q.n && w.i >= 0); return z ? 1 : 0; })); if(asked.has(q.n) || (best && q.i < 0)) return false; asked.add(q.n); return true; }); });
    const any = c.some(x => x.m.ask.length);
    /* その回に出ていたのに1点も載っていないリスト＝落札の行しか載らない精算書で全部流れた。合計が合い、日付がぴったりのときだけ一緒に扱う */
    return c.filter(x => x.m.hit || x.m.ask.length || (D.auc[0] !== "auknet" && D.exact && !any && x.d === 0)).map(x => ({...x, any})); }
  function apply(L, D, pairs, today, at, complete, A){ A = A || root.AUCS; const its = L.items, d = A.nearRound(L, D.date), first = d === A.rounds(L)[0], flow = A.flowRes(L, d), rd = it => A.rdOf(L, it);
    const st = {sold: 0, sum: 0, back: 0, relist: 0, keep: 0, diff: 0, unk: 0, d, next: A.nextRound(L, d)}, seen = new Set();
    /* 自分で選んだ結果は変えない。ただし前の回で「流れ」にした商品は、この回の結果を入れてよい */
    const user = it => it.resBy === "user" && it.res && !(it.res === "relist" && rd(it) < d);
    const set = (it, r) => { it.res = r; it.rd = d; it.resBy = "精算書"; it.resAt = at; delete it.seisanDiff; if(r !== "back") delete it.got; };
    /* この回で落札しなかった：次の回があれば「流れ（再出品へ）」、最後の回なら「戻り」 */
    const rest = it => { if(it.res && rd(it) > d) return; if((it.res === "sold" || it.res === "back") && rd(it) < d) return; if(user(it)){ st.keep++; return; } if(it.res === "sold" || it.got) return; set(it, flow); st[flow]++; };
    pairs.forEach(({i, r}) => { const it = its[i]; seen.add(i); if(!r.sold){ if(user(it) && rd(it) === d){ if(it.res === "sold"){ it.seisanDiff = "落札なし"; st.diff++; } else delete it.seisanDiff; st.keep++; } else rest(it); return; }
      const other = it.res === "sold" && rd(it) !== d;
      if(user(it) || other){ if(other || it.res !== "sold" || (num(it.sold) && num(it.sold) !== r.sold)){ it.seisanDiff = (other ? d.slice(5).replace("-", "/") + "に" : "") + "落札 " + r.sold.toLocaleString("ja-JP") + "円"; st.diff++; } else { delete it.seisanDiff; if(!num(it.sold)) it.sold = String(r.sold); } st.keep++; return; }
      set(it, "sold"); it.sold = String(r.sold); st.sold++; st.sum += r.sold; });
    if(complete){ its.forEach((it, i) => { if(seen.has(i)) return; if(!it.res && !first){ st.unk++; return; } rest(it); });   /* 1回目の結果が無い商品は、1回目で落札したのか流れたのか分からないので入れない */
      if(!first) L.relistDone = [...new Set([...(L.relistDone || []), d])]; }
    if(complete && !L.endAt && its.every(it => it.res)) L.endAt = at;
    L.resAuto = `${at} 精算書から自動入力（アップロード・${+d.slice(5, 7)}/${+d.slice(8)}の分）`; return st; }
  const api = {lines, parse, match, find, apply, brandOk, sim}; if(typeof module !== "undefined" && module.exports) module.exports = api; root.SEISAN = api;
})(typeof window !== "undefined" ? window : globalThis);
