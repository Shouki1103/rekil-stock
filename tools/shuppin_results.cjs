/* 出品データ：オークション結果（落札・落札額・戻り）の自動入力（定期タスク「出品データ 結果の自動入力」用。2026-12-11 代表の希望）
   ボタンを押さなくても、Claude が ①精算書（出品者側の売上明細）で落札と落札額を入れ、②在庫/売上管理シートの売上と管理番号で答え合わせする。

   ① 対象を出す:   node tools/shuppin_results.cjs pending sheet.json [今日 YYYY-MM-DD]
      sheet.json = {"lists": シート「リスト」A:H の values, "items": シート「商品」A:G の values}
      → 標準出力に JSON：[{id, auction, aucName, date, relist, need: "seisan"|"relist"|"sheet", items:[{i, key, no, kanri, uke, brand, name, model, price, res, sold}]}]
        need=seisan：開催日を過ぎて、まだ結果が入っていない（精算書から入れる）
        need=relist：再出品日を過ぎて、再出品中の商品が残っている（その再出品回の精算書から入れる）
        need=sheet ：結果は入っているが、シートとの答え合わせがまだ（落札で管理番号のある商品）
        uploaded＝代表がアプリからアップロードした精算書（GoogleドライブのファイルID）。あれば、まずこれを読む（2026-12-25）
        key＝精算書と照らし合わせる番号（箱番-枝番／アプレは B箱番-行番／オークネットは受付番号／ほかは表の行番号 No.）
   ② 書き戻し:     node tools/shuppin_results.cjs apply sheet.json results.json [今日]
      results.json = [{id, source: "精算書"|"シート", complete: true/false, note: "どの書類から読んだか等",
                       items: [{i, res: "sold"|"back"|"relist", sold: 数字（落札額・税込）, sheet: 数字（シートの売上。答え合わせ用）}]}]
        round＝結果を入れる回の日付。その日付の精算書だけを読む。need=relist のときは results に relistDate: round を必ず付ける（2026-12-25）
        complete=true（精算書の全部を読めた）なら、精算書に無かった商品は自動で、次の回があれば「再出品（流れ）」、最後の回なら「戻り」。途中の回の res:"back" も「再出品」になる。
        利用者がアプリで自分で選んだ結果（resBy が "user"）は上書きしない。シートは落札額が空なら入れ、違えば sheetDiff に残す（上書きしない）。
      → 標準出力に [{range, value}]（商品!G○ と リスト!H○）。これを1件ずつ update_values で書く。ほかのセルは触らない。 */
const fs = require("fs"), path = require("path");
const A = require(path.join(__dirname, "..", "shuppin", "auc.js"));
const [, , mode, inp, arg3, arg4] = process.argv;
const sh = JSON.parse(fs.readFileSync(inp, "utf8"));
const today = (mode === "apply" ? arg4 : arg3) || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const num = v => { const n = +String(v ?? "").normalize("NFKC").replace(/[,円\s]/g, ""); return isFinite(n) ? n : 0; };
const NAME = {jds: "JDS【新宿】", jds_osaka: "JDS【大阪】", jwa: "JWA", apre: "アプレ", prime: "プライム", ecooku: "エコオク【ブランド】", ecotre: "エコトレ【道具】", auknet: "オークネット", monobank: "モノバンク", penguin: "ペンギン", komehyo: "コメ兵", starbuyers: "スターバイヤーズ", jba:"JBA【バッグ】", jba_tokei:"JBA【時計】", jba_houseki:"JBA【宝石】", revauc:"リバオク【バッグ】", revauc_tokei:"リバオク【時計】", revauc_jewelry:"リバオク【ジュエリー】", trefac: "トレファク"};

/* 商品：リストidごとに、順（B列）の順で、シートの行番号も控える */
const rowsOf = {};
(sh.items || []).forEach((r, k) => { if(k === 0 || !r[0]) return; let it = {}; try{ it = JSON.parse(r[6]); }catch(_){ return; }
  (rowsOf[r[0]] = rowsOf[r[0]] || []).push({ord: +r[1] || 0, row: k + 1, it}); });
Object.values(rowsOf).forEach(a => a.sort((x, y) => x.ord - y.ord));
const lists = (sh.lists || []).map((r, k) => { if(k === 0 || !r[0] || String(r[0]).startsWith("__")) return null; let m = {}; try{ m = JSON.parse(r[7]); }catch(_){ return null; }
  m.id = String(r[0]); const its = rowsOf[m.id] || []; m.items = its.map(x => x.it); m._rows = its.map(x => x.row); m._row = k + 1; return m; }).filter(Boolean);

function keys(L){ const a = A.AUC.find(x => x.id === L.auction) || {}, its = L.items || [];
  if(a.aucnet) return its.map(it => String(it.uke || ""));
  if(a.lotKey) return its.map(() => "");   /* コメ兵：精算書はロットNoで、申込箱番とは別の番号。商品名・ブランドで合わせる */
  if(A.canFix(a)){ const sl = A.assign(L, its); return sl.map(s => s.box === "" ? "" : (a.seqBox ? "B" + String(s.box).replace(/^[A-Za-z]+/, "") : s.box) + "-" + s.eda); }
  return A.posOf(its).map(p => "No." + (p + 1)); }
const stamp = () => { const d = new Date(Date.now() + 9 * 3600e3).toISOString(); return d.slice(5, 10).replace("-", "/") + " " + d.slice(11, 16); };
/* 開催日・再出品日ごとの「回」の決まりは shuppin/auc.js の rounds / roundRes / flowRes（アプリと同じ。2026-12-25） */
const relistPending = L => (L.items || []).some(it => it.res === "relist");
const pastRelist = L => (L.relist || []).filter(d => d < today).sort();
/* 結果待ちの商品がある、一番早い再出品の回（開催済みだけ） */
const dueRelist = L => pastRelist(L).find(d => (L.items || []).some(it => it.res === "relist" && A.roundRes(L, it, d) === "")) || "";

if(mode === "pending"){
  const out = [];
  for(const L of lists){
    if(L.auction === "yahoo") continue;   /* ヤフオクは精算書がない。結果は利用者が入れる（2026-12-25） */
    if(L.status !== "done" || !L.date || L.date >= today || !(L.items || []).length) continue;
    const its = L.items, need = !L.endAt && its.some(it => !it.res) ? "seisan"
      : relistPending(L) && dueRelist(L) ? "relist"
      : its.some(it => it.res === "sold" && it.kanri && !it.sheetAt) ? "sheet" : "";
    if(!need) continue;
    const ks = keys(L);
    out.push({id: L.id, auction: L.auction, aucName: L.aucName || NAME[L.auction] || L.auction, date: L.date, relist: L.relist || [], relistDone: L.relistDone || [], need, round: need === "relist" ? dueRelist(L) : L.date, uploaded: L.seisanUp || [],
      items: its.map((it, i) => ({i, key: ks[i], no: i + 1, kanri: it.kanri || "", uke: it.uke || "", brand: it.brand || "", name: it.name || "", model: it.model || "", price: num(it.price), res: it.res || "", sold: num(it.sold), resBy: it.resBy || ""}))
        .filter(x => need === "relist" ? its[x.i].res === "relist" && A.roundRes(L, its[x.i], dueRelist(L)) === "" : true)});
  }
  console.log(JSON.stringify(out, null, 1)); process.exit(0);
}

if(mode === "apply"){
  const res = JSON.parse(fs.readFileSync(arg3, "utf8")), ups = [];
  for(const R of res){
    const L = lists.find(l => l.id === R.id); if(!L) continue;
    const its = L.items, changed = new Set(), at = stamp(), src = R.source || "精算書";
    /* relistDate の付け忘れ対策：1回目の結果が全部入っていて結果待ちの再出品の回があれば、その回とみなす */
    const d = R.relistDate || (src !== "シート" && its.every(it => it.res) && dueRelist(L)) || L.date, flow = A.flowRes(L, d), rd = it => A.rdOf(L, it);
    const user = it => it.resBy === "user" && it.res && !(it.res === "relist" && rd(it) < d);
    for(const x of R.items || []){ const it = its[x.i]; if(!it) continue;
      if(src === "シート"){
        const v = num(x.sheet); if(!v) continue; it.sheetAt = at;
        if(!num(it.sold) && it.res === "sold"){ it.sold = String(v); it.soldBy = "シート"; delete it.sheetDiff; }
        else if(num(it.sold) && num(it.sold) !== v) it.sheetDiff = String(v); else delete it.sheetDiff;
        changed.add(x.i); continue; }
      if(user(it)){ /* 自分で選んだ結果は上書きしない。精算書と違えば印だけ付ける */
        const say = (x.res || "sold") === "sold" ? "落札" + (num(x.sold) ? " " + num(x.sold).toLocaleString("ja-JP") + "円" : "") : x.res === "back" ? "戻り" : "再出品";
        if((x.res || "sold") !== it.res || (it.res === "sold" && num(x.sold) && num(it.sold) && num(x.sold) !== num(it.sold))){ it.seisanDiff = say; changed.add(x.i); } else if(it.seisanDiff){ delete it.seisanDiff; changed.add(x.i); }
        continue; }
      if(it.res && it.res !== "relist" && rd(it) !== d){ if((x.res || "sold") === "sold"){ it.seisanDiff = `${d}に落札`; changed.add(x.i); } continue; }   /* ほかの回で落札・戻りになった商品 */
      if(it.res === "relist" && rd(it) > d && (x.res || "sold") !== "sold") continue;
      it.res = (x.res || "sold") === "sold" ? "sold" : flow; it.rd = d; if(it.res === "sold" && x.sold != null && num(x.sold)) it.sold = String(num(x.sold));
      if(it.res !== "back") delete it.got; it.resBy = src; it.resAt = at; changed.add(x.i); }
    if(src !== "シート" && R.complete){
      /* 精算書に無かった商品：次の回があれば「再出品（流れ）」、最後の回なら「戻り」。その回に出ていない商品・1回目の結果が無い商品は触らない */
      its.forEach((it, i) => { if(user(it) || (R.items || []).some(x => x.i === i) || A.roundRes(L, it, d) !== "") return;
        it.res = flow; it.rd = d; it.resBy = src; it.resAt = at; changed.add(i); });
      if(!L.endAt && its.every(it => it.res)) L.endAt = at;
      if(d !== L.date) L.relistDone = [...new Set([...(L.relistDone || []), d])];
    }
    if(src !== "シート" && R.complete) delete L.seisanUp;   /* アップロード分は読み終えた */
    if(src !== "シート") L.resAuto = `${at} ${src}から自動入力${R.note ? "（" + R.note + "）" : ""}`;
    else L.sheetAuto = `${at} 在庫/売上管理シートと答え合わせ`;
    /* 返送チェックOKの判定（アプリと同じ：戻りが0点なら OK） */
    const back = its.filter(it => it.res === "back"), got = back.filter(it => it.got).length, cnt = L.gotCnt === "" || L.gotCnt == null ? null : +L.gotCnt;
    const ok = !!L.endAt && its.every(it => it.res) && got === back.length && (back.length === 0 || cnt === back.length);
    if(ok && !L.okAt) L.okAt = at; else if(!ok && L.okAt) delete L.okAt;
    L.updated = Date.now();
    changed.forEach(i => ups.push({range: `商品!G${L._rows[i]}`, value: JSON.stringify(its[i])}));
    const meta = Object.assign({}, L); ["items", "_rows", "_row"].forEach(k => delete meta[k]);
    ups.push({range: `リスト!H${L._row}`, value: JSON.stringify(meta)});
  }
  console.log(JSON.stringify(ups)); process.exit(0);
}
console.error("mode は pending か apply"); process.exit(1);
