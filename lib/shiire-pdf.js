/* ReKiL 共通：業者オークションの請求書・精算書（PDF）から「買った商品」を読む（2026-12-28 代表「精算書から仕入を自動記帳」）
   売った側は shuppin/seisan.js。こちらは買った側だけを見る。
   ・ShiirePdf.pages(file)  … PDF → ページごとの文字と位置（pdf.js は使う時だけ読み込む）
   ・ShiirePdf.parse(pages) … {shop, src（仕入先の書き方。例 大吉261103・エコリング872・オークネット891）, date（開催日）,
        rows:[{key（箱番など）, name, price（税抜）, fee（税抜）, cost（税込の仕入値）}],
        sum（読めた合計・税込）, total（書類に書いてある 商品＋手数料 の合計・税込）, ok（合計が一致）, other（会費など、仕入値に入れない分・税込）}
   ・仕入値＝（落札額＋手数料）×消費税。会費・送料・撮影料は入れない（代表の決まり）
   ・ok が true にならない書類は、読み落としの可能性があるので必ず画面で知らせる。黙って記帳しない */
(function(root){
  const nk = s => String(s == null ? "" : s).normalize("NFKC"), num = s => { const n = +nk(s).replace(/[,¥￥円\s()▲]/g, ""); return isFinite(n) ? n : NaN; };
  const isN = s => /^[(]?[¥￥]?\s*[\d,]+[)]?$/.test(nk(s).trim()), p2 = n => String(n).padStart(2, "0");
  const ymd = (y, m, d) => `${+y < 100 ? 2000 + +y : y}-${p2(m)}-${p2(d)}`, dt = (t, re) => { const m = re.exec(t); return m ? ymd(m[1], m[2], m[3]) : ""; };
  const y6 = d => d.slice(2).replace(/-/g, "");
  function lines(pg){ const L = []; [...pg].sort((a, b) => b.y - a.y || a.x - b.x).forEach(t => { let l = L.find(l => Math.abs(l.y - t.y) < 2.5); if(!l) L.push(l = {y:t.y, c:[]}); l.c.push({x:t.x, y:t.y, w:t.w || 0, s:nk(t.s).trim()}); }); L.forEach(l => { l.c.sort((a, b) => a.x - b.x); l.t = l.c.map(c => c.s).join("").replace(/\s+/g, ""); }); return L; }
  /* 文字のかたまりをつなぐ。すき間があるところだけ空白を入れる（文字がバラバラに入っているPDFがあるため） */
  function join(C){ const R = []; C.forEach(c => { let r = R.find(r => Math.abs(r.y - c.y) < 2.5); if(!r) R.push(r = {y:c.y, c:[]}); r.c.push(c); }); R.sort((a, b) => b.y - a.y);
    return R.map(r => { r.c.sort((a, b) => a.x - b.x); let o = "", e = null; r.c.forEach(c => { o += (e !== null && c.x - e > 2.2 ? " " : "") + c.s; e = c.x + c.w; }); return o; }); }
  /* 表を読む。key：行の目印、name・price・fee：左右の位置、up/dn：目印から上下どこまでを1行とみるか */
  function table(ls, a, b, o){ const S = ls.slice(a, b), K = []; S.forEach(l => { const k = o.key(l); if(k) K.push({y:l.y + (o.shift || 0), k, l}); });
    const own = K.map(() => []); S.forEach(l => l.c.forEach(c => { let best = -1, d = 1e9; K.forEach((k, i) => { const v = c.y - k.y; if(v > (o.up || 14) || -v > (o.dn || 14)) return; if(Math.abs(v) < d){ d = Math.abs(v); best = i; } }); if(best >= 0) own[best].push(c); }));
    return K.map((k, i) => { const C = own[i], inX = r => C.filter(c => c.x >= r[0] && c.x < r[1]), n = r => { const v = inX(r).filter(c => isN(c.s)).sort((x, y) => Math.max(0, x.y - k.y) - Math.max(0, y.y - k.y) || y.y - x.y).map(c => num(c.s)); return v; };
      const nm = inX(o.name).filter(c => !o.nf || o.nf(c, k)), jn = v => join(v).join(o.glue == null ? "" : o.glue);
      return {key:k.k, name:o.cols ? jn(nm.filter(c => c.x < o.cols)) + " " + jn(nm.filter(c => c.x >= o.cols)) : jn(nm), ps:n(o.price), fs:o.fee ? n(o.fee) : [], y:k.y}; }); }
  const cut = s => s.replace(/表記サイズ.*$/, "").replace(/\s*[(（]\d+_\d+[)）]\s*/g, "").replace(/\s+/g, " ").trim();
  const COLD = {};   // 列の位置は各社の書類から（2026-11〜12 の実物で確認）
  function parse(P0){
    const P = P0.map(lines), all = P.map(p => p.map(l => l.t).join("\n")).join("\n"), D = {shop:"", src:"", date:"", rows:[], total:null, other:0, note:""}, at = (re, g = 1) => { const m = re.exec(all); return m ? num(m[g]) : null; };
    const sec = (re, end, f) => P.forEach(ls => { const a = ls.findIndex(l => re.test(l.t)); if(a < 0) return; let b = end ? ls.findIndex((l, i) => i > a && end.test(l.t)) : -1; if(b < 0) b = ls.length; f(ls, a + 1, b); });
    const push = (R, pf) => R.forEach(r => { const [p, f, c] = pf(r); if(!(p > 0)) return; D.rows.push({key:r.key, name:cut(r.name), price:p, fee:f || 0, cost:c || Math.round((p + (f || 0)) * 1.1)}); });

    if(/株式会社エンパワー|注文明細表/.test(all)){ D.shop = "大吉"; D.date = dt(all, /(\d{4})年(\d+)月(\d+)日開催/) || dt(all, /(\d{4})年(\d+)月(\d+)日/);
      P.forEach(ls => { let bx = [57, 76], r = table(ls, 0, ls.length, {key:l => { const n = l.c.find(c => c.x < 50 && /^\d{1,3}$/.test(c.s)), v = l.c.find(c => c.x > 430 && c.x < 500 && isN(c.s)); return n && v ? n.s : ""; }, name:[140, 430], price:[430, 505], fee:[505, 575], up:16, dn:9, nf:(c, k) => c.y > k.y + 1 || (c.y >= k.y - 1.5 && !/^\d+$/.test(c.s))});
        r.forEach(q => { const L = ls.filter(l => l.y > q.y - 9 && l.y < q.y + 12), C = L.flatMap(l => l.c), b = C.find(c => /^[A-Z]\d+(\s+\d+)?$/.test(c.s) && c.x < 80), e = C.filter(c => c.x > 78 && c.x < 100 && /^\d{1,3}$/.test(c.s)).sort((x, y) => Math.abs(x.y - (b ? b.y : q.y)) - Math.abs(y.y - (b ? b.y : q.y)))[0]; q.key = b ? b.s.replace(/\s+/, "-") + (e ? "-" + e.s : "") : ""; });
        push(r, q => [q.ps[0], q.fs[0]]); });
      /* 合計は「請求書」のほうに書いてある（明細書だけだと、番号が抜けていないことだけ確かめる） */
      const t = [...all.matchAll(/小計10%対象([\d,]+)円/g)].map(m => num(m[1])); if(t.length) D.total = Math.round(t.reduce((a, b) => a + b, 0) * 1.1); D.other = Math.round((at(/参加費([\d,]+)円/) || 0) * 1.1); if(!t.length) D.note = "大吉は明細書に合計が載っていません。同じ回の「請求書」PDFも一緒に選ぶと、合計まで確かめられます。"; }
    else if(/株式会社エコリング/.test(all)){ const n = /第(\d+)回/.exec(all); D.shop = "エコリング"; D.date = dt(all, /【(\d{4})年(\d+)月(\d+)日第/); D.src = "エコリング" + (n ? n[1] : ""); if(/道具市/.test(all)) D.shop = "エコリング（道具市）";
      sec(/<オークション落札>/, /<委託品売上>|<その他手数料>/, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c.find(c => /^\d{10,}$/.test(c.s)); return k ? k.s : ""; }, name:[165, 392], price:[392, 445], fee:[445, 498], up:12, dn:9}), r => [Math.max(...r.ps), Math.max(...r.fs), r.ps.length > 1 && r.fs.length > 1 ? r.ps[0] + r.ps[1] + r.fs[0] + r.fs[1] : 0]));
      const m = /落札額¥([\d,]+)¥([\d,]+)\n落札手数料¥([\d,]+)¥([\d,]+)/.exec(all); if(m) D.total = [1, 2, 3, 4].reduce((s, i) => s + num(m[i]), 0); }
    else if(/株式会社コメ兵/.test(all)){ D.shop = "コメ兵"; D.date = dt(all, /(\d{4})年(\d+)月(\d+)日Online/);
      sec(/ご購入商品明細/, null, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c.find(c => c.x > 55 && c.x < 98 && /^\d+-\d+$/.test(c.s)); return k ? k.s : ""; }, shift:5, name:[160, 355], price:[420, 468], fee:[468, 512], up:14, dn:12, glue:" ", nf:(c, k) => c.y > k.y + 2}), r => [r.ps[0], r.fs[0]]));
      const m = /E:落札金額[\s\S]*?合計額¥([\d,]+)¥([\d,]+)¥([\d,]+?)3?¥/.exec(all); if(m){ D.total = num(m[1]) + num(m[2]); D.other = num(m[3]); } }
    else if(/株式会社アプレ/.test(all)){ D.shop = "アプレ"; D.date = dt(all, /開催日:?(\d{2,4})年(\d+)月(\d+)日/);
      sec(/^落札明細$/, null, (ls, a, b) => { const r = table(ls, a, b, {key:l => { const n = l.c.find(c => c.x < 48 && /^\d+$/.test(c.s)), v = l.c.find(c => c.x > 425 && c.x < 505 && isN(c.s)); return n && v ? n.s : ""; }, name:[68, 300], price:[425, 505], fee:[505, 575], up:10, dn:12});
        r.forEach(q => { const C = ls.filter(l => Math.abs(l.y - q.y) < 11).flatMap(l => l.c).filter(c => c.x >= 48 && c.x < 68 && /^[A-Z]?\d+$/.test(c.s)).sort((x, y) => y.y - x.y); q.key = C.map(c => c.s).join("-"); }); push(r, q => [q.ps[0], q.fs[0]]); });
      let t = 0; [...all.matchAll(/総計([\d,]+)/g)].forEach(m => t = t || num(m[1])); const L = [...all.matchAll(/^落札([\d,]+)$/gm)]; D.total = null; P.forEach(ls => ls.forEach(l => { if(/^落札/.test(l.t) && l.c.filter(c => isN(c.s)).length === 5) D.total = (D.total || 0) + num(l.c[l.c.length - 1].s); })); if(D.total == null) D.total = t || null; D.other = at(/その他費用計([\d,]+)/) || 0; }
    else if(/オークネットブランドオークション計算書/.test(all)){ D.shop = "オークネット"; D.date = dt(all, /(\d{4})年(\d+)月(\d+)日計上分/); let no = "";
      P.forEach(ls => { const K = ls.filter(l => l.c.some(c => c.x < 60 && /^\d{3,4}-\d{4,6}$/.test(c.s)) || l.c.some(c => c.x > 75 && c.x < 100 && /配送費|送料/.test(c.s)));
        const r = table(ls, 0, ls.length, {key:l => { const k = l.c.find(c => c.x < 60 && /^\d{3,4}-\d{4,6}$/.test(c.s)); return k ? k.s : ""; }, shift:-9, name:[80, 245], price:[350, 405], fee:[405, 450], up:10.5, dn:10.9, glue:" "});
        push(r, q => { const a = [...q.ps].sort((x, y) => y - x), b = [...q.fs].sort((x, y) => y - x); if(!(a[0] > 0)) return [0]; no = q.key.split("-")[0]; return [a[1] || a[0], b[1] || 0, a[0] + (b[0] || 0)]; }); });
      if(no) D.src = "オークネット" + no;
      /* 請求の合計＝商品＋手数料＋その他（配送費など）。その他は仕入値に入れない */
      const m = /小計<10%対象>¥([\d,]+)¥([\d,]+)¥([\d,]+)/.exec(all); let oth = 0; P.forEach(ls => ls.forEach((l, i) => { const N = l.c.filter(c => c.x > 245 && c.x < 500 && isN(c.s)); if(N.length !== 5 || /計/.test(l.t)) return; const nx = ls.slice(i + 1, i + 6).map(q => q.c.filter(c => c.x > 245 && c.x < 500 && isN(c.s))).filter(n => n.length === 5).slice(0, 2), pv = ls.slice(Math.max(0, i - 5), i).map(q => q.c.filter(c => c.x > 245 && c.x < 500 && isN(c.s))).filter(n => n.length === 5); if(num(N[4].s) > 0 && nx.length === 2 && Math.abs(num(nx[1][4].s) - num(N[4].s) - num(nx[0][4].s)) < 1 && num(nx[0][4].s) === Math.floor(num(N[4].s) * .1 + 1e-6)) oth += num(nx[1][4].s); }));
      if(m){ D.other = oth; D.total = num(m[3]) - oth; } }
    else if(/ものばんく/.test(all)){ D.shop = "モノバンク"; const y = dt(all, /(\d{4})年(\d+)月(\d+)日/), m0 = /(\d+)月(\d+)日(?:-\d+日)?落札分/.exec(all); D.date = m0 ? ymd(+y.slice(0, 4) - (+m0[1] > +y.slice(5, 7) ? 1 : 0), m0[1], m0[2]) : y;
      sec(/^御買上明細書/, null, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c.find(c => c.x > 140 && c.x < 200 && /^\d+-\d+$/.test(c.s)); return k ? k.s : ""; }, name:[200, 470], price:[470, 540], fee:[540, 600], up:4, dn:4, glue:" ", nf:c => !isN(c.s)}), r => [r.ps[0], r.fs[0]]));
      D.rows.forEach(r => { const m = /^(.*?)\s*([A-Z][A-Za-z&. ]+)$/.exec(r.name); if(m) r.name = m[2].trim() + m[1].replace(/[‧・]/g, "").trim(); });
      const b = at(/御買上金額\(全\d+件\)▲?([\d,]+)円/), f = at(/手数料合計▲?([\d,]+)円/); if(b != null) D.total = b + (f || 0); D.other = at(/雑費合計▲?([\d,]+)円/) || 0; }
    else if(/日本オークション協会|JWAブランド大会/.test(all)){ D.shop = "JWA"; D.date = dt(all, /第\d+回(\d{4})\/(\d+)\/(\d+)JWA/) || dt(all, /(\d{4})年(\d+)月(\d+)日/);
      sec(/【買い?明細】/, /買い合計件数/, (ls, a, b) => { const r = table(ls, a, b, {key:l => { const v = l.c.filter(c => c.x < 125 && /^\d+$/.test(c.s)); return v.length >= 3 ? v[1].s + "-" + v[2].s : ""; }, name:[165, 376], price:[430, 494], fee:[515, 580], up:8, dn:8}); push(r, q => [q.ps[0], q.fs[0]]); });
      const b = at(/買い金額\(税抜\)([\d,]+)/), i = all.indexOf("買い金額(税抜)"), f = i < 0 ? null : (m => m ? num(m[1]) : 0)(/手数料\(税抜\)([\d,]+)/.exec(all.slice(i))); if(b != null) D.total = Math.round((b + (f || 0)) * 1.1); D.other = at(/調整金額\(税込\)([\d,]+)/) || 0; }
    else if(/JBAライブネット|K-ブランドオフ/.test(all)){ D.shop = "JBA"; D.date = dt(all, /開催日:?(\d{4})\/(\d+)\/(\d+)/) || dt(all, /(\d{4})\/(\d+)\/(\d+)/);
      sec(/【買い?明細】/, /買い合計金額/, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c[0]; return k && /^\d+\/\d+$/.test(k.s) ? k.s.replace("/", "-") : ""; }, name:[135, 310], price:[355, 410], fee:[410, 480], up:6, dn:6}), r => [r.ps[0], r.fs[0]]));
      const b = /買い合計金額([\d,]+?)(\d+)件/.exec(all), g = re => { for(const p of P) for(const l of p) if(re.test(l.t)){ const c = l.c.find(c => isN(c.s)); if(c) return num(c.s); } return null; }; const x = g(/^買い合計金額/), f = g(/^落札手数料/); if(x != null) D.total = x + (f || 0); }
    else if(/PrimeAuction|株式会社JPA/i.test(all)){ D.shop = "プライム"; const c = dt(all, /作成日時:?(\d{4})-(\d{2})-(\d{2})/); D.date = c; if(c){ const d = +c.slice(8), t = d >= 29 ? 29 : d >= 15 ? 15 : 29, m = d >= 15 ? +c.slice(5, 7) : (+c.slice(5, 7) + 10) % 12 + 1; D.date = ymd(+c.slice(0, 4) - (d < 15 && m === 12 ? 1 : 0), m, t); }
      sec(/^仕入明細票$/, null, (ls, a, b) => { const r = table(ls, a, b, {key:l => { const n = l.c.find(c => c.x < 60 && /^\d{1,3}$/.test(c.s)); return n ? n.s : ""; }, name:[188, 384], price:[500, 575], up:11, dn:11}); r.forEach(q => { const C = ls.filter(l => Math.abs(l.y - q.y) < 9).flatMap(l => l.c).filter(c => c.x >= 60 && c.x < 88 && /^-?\d+-?$/.test(c.s)).sort((x, y) => y.y - x.y); q.key = C.map(c => c.s.replace(/-/g, "")).join("-"); }); push(r, q => [q.ps[0], Math.round(q.ps[0] * .08)]); });
      const b = /小計1>([\d,]+)/.exec(all), f = /手数料([\d,]+)/.exec(all); if(b) D.total = Math.round((num(b[1]) + (f ? num(f[1]) : 0)) * 1.1); D.other = Math.round((at(/会費([\d,]+)/) || 0) * 1.1); }
    else if(/STAYGOLD|リバオク/.test(all)){ D.shop = "リバオク"; D.date = dt(all, /取引年月日(\d{4})年(\d+)月(\d+)日/);
      sec(/御落札商品一覧$/, /御出品商品一覧/, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c.find(c => c.x > 48 && c.x < 98 && /^\d{2,}$/.test(c.s)); return k && l.c.some(c => c.x > 450 && isN(c.s)) ? k.s : ""; }, name:[98, 335], price:[450, 525], fee:[525, 590], up:9, dn:9}), r => [r.ps[0], r.fs[0]]));
      const s = at(/小計3=?\(1\+2\)¥([\d,]+)/); if(s != null) D.total = Math.round(s * 1.1); }
    else if(/STARBUYERSAUCTION|バリュエンスジャパン/.test(all)){ D.shop = "スターバイヤーズ"; D.date = dt(all, /\((\d{4})\/(\d+)\/(\d+)\)/);
      sec(/^商品明細/, null, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c.find(c => c.x < 60 && /^[A-Z]{2}\d+-\d+$/.test(c.s)); return k ? k.s : ""; }, shift:-4, name:[165, 255], price:[325, 375], fee:[395, 440], up:13, dn:13, nf:c => !/RFID/.test(c.s)}), r => [Math.max(...r.ps), Math.max(...r.fs), r.ps[1] != null && r.fs[1] != null ? r.ps[0] + r.fs[0] + r.ps[1] + r.fs[1] : 0]));
      const s = at(/ご精算額[\s\S]*?¥([\d,]+)/); let fee = 0; P[0] && P[0].forEach((l, i) => { if(/^配送:?\d/.test(l.t) && !fee){ const c = l.c.filter(c => isN(c.s)); fee = num(c[c.length - 1].s); } }); D.other = Math.round(fee * 1.1); if(s != null) D.total = s - D.other; }
    else if(/株式会社LUCE|日本流通勉強会/.test(all)){ D.shop = "JDS"; D.date = dt(all, /日付(\d{4})年(\d+)月(\d+)日/);
      sec(/^落札明細$/, null, (ls, a, b) => push(table(ls, a, b, {key:l => { const k = l.c.find(c => c.x < 75 && /^[A-Za-z]?\d+\s*-\s*\d+$/.test(c.s)); return k ? k.s.replace(/\s/g, "") : ""; }, name:[75, 342], cols:160, price:[375, 425], fee:[465, 500], up:14, dn:14}), r => { const l = ls.find(l => Math.abs(l.y - r.y) < 2), v = l && l.c.filter(c => isN(c.s)).pop(); return [r.ps[0], r.fs[0], v ? num(v.s) : 0]; }));
      const g = re => { for(const p of P) for(const l of p) if(re.test(l.t)){ const m = l.t.match(/([\d,]+)円/); if(m) return num(m[1].replace(/^\d{1,2}(?=\d{1,3},)/, x => x)); } return null; }; const N = re => { for(const p of P) for(const l of p) if(re.test(l.t)){ const c = l.c.filter(c => /^[\d,]+\s*円?$/.test(c.s) && /[,\d]/.test(c.s) && c.x > 250); if(c.length) return num(c[0].s); } return null; }; const x = N(/^3買い合計金額/), f = N(/^4買い手数料/); if(x != null) D.total = x + (f || 0); }
    else if(/ペンギンオークション/.test(all)){ D.shop = "ペンギン"; D.date = dt(all, /(\d{4})-(\d+)-(\d+)/); D.date = D.date; const b = at(/貴社買¥([\d,]+)/); D.total = b == null ? null : Math.round((b + (at(/買い手数料¥([\d,]+)/) || 0)) * 1.1); if(D.total) D.note = "ペンギンの仕入明細はまだ実物で確認できていません。商品を手で入れてください。"; }
    else return D;
    if(!D.src && D.date) D.src = D.shop.replace(/（.*/, "") + y6(D.date);
    D.sum = D.rows.reduce((a, r) => a + r.cost, 0);
    D.ok = D.total != null && Math.abs(D.sum - D.total) <= Math.max(1, D.rows.length);
    /* 1円の丸めは最後の行で合わせる（記帳の合計＝請求書） */
    if(D.ok && D.rows.length && D.sum !== D.total){ D.rows[D.rows.length - 1].cost += D.total - D.sum; D.sum = D.total; }
    return D; }
  const PJ = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/"; let lib = null;
  const load = () => lib || (lib = new Promise((ok, ng) => { if(root.pdfjsLib) return ok(root.pdfjsLib); const x = document.createElement("script"); x.src = PJ + "build/pdf.min.js"; x.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = PJ + "build/pdf.worker.min.js"; ok(pdfjsLib); }; x.onerror = () => { lib = null; ng(new Error("PDFを読む部品を読み込めませんでした。電波を確認してください")); }; document.head.appendChild(x); }));
  async function pages(file){ const L = await load(), pdf = await L.getDocument({data:await file.arrayBuffer(), cMapUrl:PJ + "cmaps/", cMapPacked:true}).promise, out = []; for(let i = 1; i <= pdf.numPages; i++){ const c = await (await pdf.getPage(i)).getTextContent(); out.push(c.items.filter(t => t.str.trim()).map(t => ({x:t.transform[4], y:t.transform[5], w:t.width, s:t.str}))); } return out; }
  /* 点数で割る（まとめ箱）。端数は上から1円ずつ */
  const split = (n, k) => { const b = Math.floor(n / k); return Array.from({length:k}, (_, i) => b + (i < n - b * k ? 1 : 0)); };
  const X = {parse, pages, split, lines}; if(typeof module !== "undefined" && module.exports) module.exports = X; root.ShiirePdf = X;
})(typeof window !== "undefined" ? window : globalThis);
