/* ReKiL 出品データ：オークションごとの雛形の書き方
   雛形を追加・変更するときはここだけ直す（tpl/ に雛形ファイルを置く） */
(function(root){
const S = v => String(v ?? "").trim();
const num = v => { const n = +String(v ?? "").replace(/[,，円\s]/g, "").normalize("NFKC"); return isFinite(n) && String(v ?? "").trim() !== "" ? n : ""; };
const join = (...a) => a.map(S).filter(Boolean).join(" ");
/* 付属品「保存袋/箱」→ 品名のあとに「保存袋/箱付属」（例：バッグ 保存袋/箱付属） */
const accTxt = a => { const t = S(a).split(/[\/／、,，・\s]+/).filter(Boolean); return t.length ? t.join("/") + "付属" : ""; };
/* エコリングはカンマ・ダブルクォート・＆・改行が使えない */
/* エコリングの商品名：商品名の後に半角スペース、その後に付属品をまとめて（例：LOUIS VUITTONバッグ 箱/保存袋付属） */
const ecoName = it => { const nm = join(it.brand, it.name, it.model), ac = accTxt(it.acc); return nm && ac ? nm + " " + ac : nm || ac; };
const ecoSafe = v => S(v).replace(/[\r\n]+/g, " ").replace(/[,，]/g, " ").replace(/["＂]/g, "").replace(/[＆&]/g, "and").replace(/\s{2,}/g, " ");
/* 最初に作成依頼した日（yyyy-mm-dd）。無ければリストを作った日、それも無ければ今日 */
const reqDay = L => { if(!L) return today(); if(L.reqFirst) return L.reqFirst;
  const m = /^(\d{2})\/(\d{2})/.exec(S(L.reqAt)); if(m && L.created) return `${L.created.slice(0,4)}-${m[1]}-${m[2]}`;   // 前からある依頼（日付だけ記録）
  return L.created || today(); };
const md = d => { if(!d) return ""; const x = new Date(d + "T00:00:00"); return `${x.getMonth()+1}月${x.getDate()}日`; };
const ymdJa = d => { const x = new Date(d + "T00:00:00"); return `${x.getFullYear()}年${String(x.getMonth()+1).padStart(2,"0")}月${String(x.getDate()).padStart(2,"0")}日`; };
const today = () => new Date(Date.now() + 9*3600e3).toISOString().slice(0,10);
/* 箱番の入力「231,233」→ 10点ずつ順に割り当て */
const boxList = s => S(s).normalize("NFKC").split(/[\s,、・\/.。;]+/).filter(Boolean);
const boxOf = (L, i, per = 10) => { const b = boxList(L.boxes); const k = Math.floor(i / per); return {box: b[k] !== undefined ? (num(b[k]) !== "" ? num(b[k]) : b[k]) : "", eda: b.length ? (i % per) + 1 : ""}; };
/* 箱番・枝番の割り当て。商品に箱番（it.box・it.eda）を指定したものはそのまま、残りは空いている所に順に入れる（重複しない） */
const PER = 10;
const boxVal = v => { const s = S(v).normalize("NFKC").toUpperCase(); return num(s) !== "" ? num(s) : s; };
/* アプレの箱番は「B165」と入れても数字（165）として扱う */
const bvOf = L => L && L.auction === "apre" ? v => boxVal(S(v).normalize("NFKC").replace(/^[A-Za-z]+/, "")) : boxVal;
const slotKey = (b, e) => String(b) + "-" + e;
/* 箱番のないオークションで、各商品を表の何行目に置くか。it.row（表で入力した行）があればその行、無いものは空いている行に上から順に */
function posOf(items){ const used = new Set(), out = [];
  items.forEach((it, j) => { const r = Number(it.row); if(Number.isInteger(r) && r >= 0 && !used.has(r)){ out[j] = r; used.add(r); } });
  let p = 0; items.forEach((it, j) => { if(out[j] !== undefined) return; while(used.has(p)) p++; out[j] = p; used.add(p); });
  return out; }
/* 商品の番号（No.）。箱番のないオークションは表・Excelの行の番号そのまま。途中の商品を外しても繰り上げない（下げ札に No. を書いているため。2026-12-26 代表） */
const isRow = L => { const a = AUC.find(x => x.id === (L || {}).auction); return !!a && !canFix(a) && !a.aucnet && !a.yahoo; };
const noOf = (L, i) => (isRow(L) ? posOf(L.items || [])[i] : i) + 1;
/* 今の番号を商品に固定する（エコリング。商品を外す・足す直前に呼ぶ）。戻り値＝次に足す商品の行 */
function pinRows(L){ if(!isRow(L) || !(String(L.auction).startsWith("eco") || AUC.find(x => x.id === L.auction).pinNo)) return null; const its = L.items || [], ps = posOf(its); its.forEach((it, i) => { it.row = ps[i]; }); return its.length ? Math.max(...ps) + 1 : 0; }
/* コメ兵：種類ごと（バッグ・小物）にExcelと申込箱番が別。1つのリストに混ぜて入れても、種類の順に分け、違う種類を同じ箱に入れない */
const kindOf = (a, it) => { const s = shapeOf(a, it), k = (a.kinds || []).find(k => k.shapes.includes(s)); return k ? k.key : "etc"; };
/* 品名の種類：選んであればそれ、空なら商品名からはっきり分かるものだけ（分からなければ空。表示・Excelのたびに決め、保存はしない） */
const SHAPE_KW = [[/チェーンウォレット|ウォレットチェーン|ウォレットオン/, "チェーンウォレット"], [/キーケース/, "キーケース"], [/キーリング|キーホルダー|チャーム/, "キーホルダー/チャーム"], [/カードケース|名刺入れ|パスケース/, "カードケース/名刺入れ"],
  [/財布|コインケース|ウォレット|札入れ/, "財布/コインケース"], [/サングラス|メガネ|眼鏡/, "サングラス/アイウェア"], [/ベルト(?!バッグ)/, "ベルト"], [/マフラー|スカーフ|バンダナ/, "スカーフ/バンダナ/マフラー"], [/ストール|ショール(?!ダー)/, "ストール/ショール"], [/ネクタイ/, "ネクタイ"], [/化粧ポーチ|コスメポーチ/, "化粧ポーチ"],
  [/リュック|バックパック/, "リュック/バックパック"], [/ボディバッグ|ウエストバッグ|ベルトバッグ/, "ボディバッグ/ウエストバッグ"], [/クラッチ/, "クラッチバッグ/ミニバッグ"], [/ビジネスバッグ|セカンドバッグ|ブリーフケース/, "ビジネスバッグ/セカンドバッグ"], [/キャリー|ボストン/, "キャリーケース/旅行用バッグ"],
  [/トート/, "トートバッグ"], [/ショルダー|クロスボディ/, "ショルダーバッグ/クロスボディバッグ"], [/ハンドバッグ/, "ハンドバッグ"], [/ポーチ/, "ポーチ"]];
const shapeOf = (a, it) => { const s = S(it && it.shape); if(s || !a || !a.kinds) return s; const t = S(it && it.name).normalize("NFKC"), h = SHAPE_KW.find(k => k[0].test(t)); return h ? h[1] : ""; };
function assignKinds(a, L, items, out, used, list, per){ const own = {};
  items.forEach((it, i) => { if(out[i] && own[out[i].box] === undefined) own[out[i].box] = kindOf(a, it); });
  for(const kd of a.kinds.map(k => k.key).concat("etc")) items.forEach((it, i) => { if(out[i] || kindOf(a, it) !== kd) return;
    for(const b of list){ if(own[b] !== undefined && own[b] !== kd) continue;
      for(let e = 1; e <= per; e++) if(!used.has(slotKey(b, e))){ own[b] = kd; used.add(slotKey(b, e)); out[i] = {box: b, eda: e}; return; } }
    out[i] = {box: "", eda: ""}; });
  return out; }
/* 作るExcelの分け方。種類で分けないオークションは [null]（1つ） */
const parts = (L, items) => { const a = AUC.find(x => x.id === L.auction); if(!a || !a.kinds) return [null]; const r = a.kinds.filter(k => items.some(it => kindOf(a, it) === k.key)); return r.length ? r : [a.kinds[0]]; };
function assign(L, items, per = PER){
  /* JBA：箱番の付いていない商品は、ルイヴィトンは700〜の箱、ほかは700より前の箱に順に入れる */
  if(L && L.auction === "jba" && !L._k){ const all = boxList(L.boxes), out = [];
    for(const lv of [false, true]){ const idx = items.map((_, i) => i).filter(i => (boxVal(items[i].box) !== "" && +S(items[i].eda).normalize("NFKC") >= 1 ? jbaLv(boxVal(items[i].box)) : isLv(items[i])) === lv);
      assign({auction: "jba", _k: 1, boxes: all.filter(b => jbaLv(boxVal(b)) === lv).join(",")}, idx.map(i => items[i]), per).forEach((x, n) => { out[idx[n]] = x; }); }
    return out; }
  const bv = bvOf(L), list = boxList(L.boxes).map(bv), used = new Set(), out = [];
  items.forEach((it, i) => { const b = bv(it.box), e = +S(it.eda).normalize("NFKC");
    if(b !== "" && e >= 1){ out[i] = {box: b, eda: e, fixed: true}; used.add(slotKey(b, e)); } });
  { const a = AUC.find(x => x.id === (L || {}).auction); if(a && a.kinds) return assignKinds(a, L, items, out, used, list, per); }
  let k = 0, e = 1; const step = () => { e++; if(e > per){ k++; e = 1; } };
  items.forEach((it, i) => { if(out[i]) return;
    while(k < list.length && used.has(slotKey(list[k], e))) step();
    if(k < list.length){ out[i] = {box: list[k], eda: e}; used.add(slotKey(list[k], e)); step(); } else out[i] = {box: "", eda: ""}; });
  return out;
}
/* 箱番順（入力した箱番の順→そのほか→箱番なし）の並び。返り値は items の番号の配列 */
function order(L, items, slots){
  const list = boxList(L.boxes).map(bvOf(L)), rk = b => { if(b === "") return 1e9; const k = list.indexOf(b); return k >= 0 ? k : 1e6; };
  return items.map((_, i) => i).sort((x, y) => { const a = slots[x], b = slots[y];
    return rk(a.box) - rk(b.box) || (rk(a.box) === 1e6 ? String(a.box).localeCompare(String(b.box), "ja", {numeric: true}) : 0) || (a.eda || 0) - (b.eda || 0) || x - y; });
}
/* アプレの箱番：雛形の式（先頭箱番から連番）は飛び番に合わないので、各箱の1行目に箱番号を直接入れる。入力した箱番（例：165,185）を上から10行ずつ。区分はB固定。箱番が足りない行は空 */
const apreBoxes = L => boxList(L.boxes).map(x => { const m = /(\d+)/.exec(x); return m ? +m[1] : null; }).filter(x => x !== null);
/* 箱番を連番ごとのかたまりに分ける（165,185,186 → [165] [185,186]）。アプレは連番でないとエラーになるので、かたまりごとに別シートにする */
const runs = list => { const out = []; list.forEach(b => { const g = out[out.length - 1]; if(g && b === g[g.length - 1] + 1) g.push(b); else out.push([b]); }); return out; };
const apreBox = (L, n) => { const b = apreBoxes(L)[Math.floor(n / PER)]; return b === undefined ? "" : "B" + b; };
/* 箱番を個別に指定できるオークション（アプレも：表で箱番の行に入れた商品はその箱に入る） */
const canFix = a => !!(a && a.boxes);

/* プライムのブランドは決められた一覧から選ぶ（ない場合は「その他(other)」にして商品名の先頭にブランド名） */
const PRIME_BRANDS = ["ルイヴィトン(LOUIS VUITTON)","シャネル(CHANEL)","エルメス(Hermès)","グッチ(GUCCI)","セリーヌ(CELINE)","バレンシアガ(BALENCIAGA)","コーチ(Coach)","プラダ(PRADA)","ディオール(Dior)","クリスチャン ディオール(Christian Dior)","フェンディ(FENDI)","ロエベ(LOEWE)","サンローラン(Saint Laurent)","イヴ・サンローラン(Yves Saint Laurent)","ジバンシィ(GIVENCHY)","ボッテガヴェネタ(BOTTEGA VENETA)","クロエ(chloe)","サルヴァトーレ フェラガモ(Salvatore Ferragamo)","クリスチャン ルブタン(Christian Louboutin)","ヴァレンティノ(Valentino)","ベルルッティ(Berluti)","ゴヤール(GOYARD)","ミュウミュウ(MiuMiu)"];
const key = s => S(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function primeBrand(b){
  const k = key(b); if(!k) return {brand: "", other: false};
  /* プライムの一覧から選んだ名前はそのまま。「その他(other)」を選んだときは商品名にブランドを書いてもらう */
  const ex = PRIME_BRANDS.find(x => x.normalize("NFKC") === S(b).normalize("NFKC")); if(ex) return {brand: ex, other: false};
  if(/^その他/.test(S(b))) return {brand: "その他(other)", other: false};
  const alias = {LOUISVUITTON:"LOUISVUITTON", VUITTON:"LOUISVUITTON", LV:"LOUISVUITTON", DIOR:"CHRISTIANDIOR", YSL:"YVESSAINTLAURENT", SAINTLAURENTPARIS:"SAINTLAURENT", FERRAGAMO:"SALVATOREFERRAGAMO", BOTTEGA:"BOTTEGAVENETA", LOUBOUTIN:"CHRISTIANLOUBOUTIN", VALENTINOGARAVANI:"VALENTINO"};
  const want = alias[k] || k;
  const hit = PRIME_BRANDS.find(x => key((/\(([^)]*)\)/.exec(x) || [])[1]) === want);
  return hit ? {brand: hit, other: false} : {brand: "その他(other)", other: true};
}

/* リバオク：どのシートに入れるか・商品名の最後の形（トートバッグなど）を「形状」の列へ・ブランドはカタカナ */
const REVA_BAG = /バッグ|BAG|トート|ショルダー|リュック|バックパック|ポシェット/i;
const REVA_KOMONO = /財布|ウォレット|ポルトフォイユ|ポルトモネ|ジッピー|コインケース|小銭入れ|札入れ|カードケース|名刺入れ|パスケース|定期入れ|キーケース|キーホルダー|キーリング|チャーム|手帳|アジェンダ|シガレット|ポーチ|サングラス|メガネ|眼鏡|ベルト|ストール|マフラー|スカーフ|ネックレス|ペンダント|ブレスレット|バングル|指輪|(?<![ァ-ヺー])リング|ピアス|イヤリング|ブローチ|小物/;
const revaSheet = it => it.betten ? "betten" : REVA_KOMONO.test(S(it.name)) && !REVA_BAG.test(S(it.name)) ? "komono" : "bag";
const REVA_SHAPE = /^(.*?)[\s　]*((?:[2-4２-４]\s?WAY\s*)?(?:(?:トート|ショルダー|ハンド|ボストン|ボディ|ウエスト|クラッチ|セカンド|ビジネス|メッセンジャー|ワンショルダー|クロスボディ|バケット)?バッグ|リュックサック|リュック|バックパック|ブリーフケース)|(?:二つ折り|三つ折り|ラウンドファスナー)?(?:長|コンパクト)?財布|コインケース|カードケース|名刺入れ|パスケース|キーケース|ポーチ|マフラー|ストール|スカーフ|ベルト|ネックレス|ブレスレット)$/i;
const revaName = v => { const m = REVA_SHAPE.exec(S(v)); return m ? {model: S(m[1]), shape: S(m[2])} : {model: S(v), shape: ""}; };
const revaKana = b => { const B = root.BRANDEN || (typeof require !== "undefined" ? require("./brand.js") : null), z = v => S(v).normalize("NFKC").toLowerCase().replace(/[\s.]/g, ""), k = z(b), m = B && B.MAP.find(x => z(x[0]) === k); return m && m[1] ? m[1].replace(/・/g, "") : S(b); };
/* 「ラムスキン GD金具」→ 素材と金具に分ける */
const revaKanagu = v => { const t = S(v).split(/[\s　・\/／、,]+/).filter(Boolean); return [t.filter(x => !/金具/.test(x)).join("　"), t.filter(x => /金具/.test(x)).join("　")]; };
const accSp = v => S(v).split(/[\/／、,，・\s]+/).filter(Boolean).join("　");
/* リバオクの3つの大会で同じところ */
const REVA_NOTE = "リバオクの出品の流れ：①電話（03-6434-1078）・LINE・メールで、大会日と点数・箱数（1箱10点まで）を予約 → ②この出品リスト（Excel）を送る → ③商品に「仮番」と同じ番号のタグかメモを付け、元払いで発送 → ④番号（LOT）が決まるとリストが届くので、間違いがないか確かめる。";
const REVA_END = "年末年始などは締切が変わるので、公式の出品方法で確かめてください。落札見込み1万円以上の商品だけ、指値も1万円から。スタート価格は商品ごとに入れます（20万円以上は1万円単位、20万円未満は千円単位。空ならExcelも空）。ブランドはExcelではカタカナになります。ダメージ・足りない付属品は必ず書いてください（書いていないと後交渉の対象）。不落札は1点1,100円（税込）と返送料がかかり、次の大会への再出品は大会の翌日までに申し込みます。";
const reva = o => Object.assign({ hp: "リバオク", ext: "xlsx", first: 8, max: 60, pinNo: true, noLabel: "仮番", formLabel: true, reva: true,
  clear: Object.values(o.sheets).map(n => [n, "A", "P", 8, 67]), ranks: ["N", "S", "A", "B", "C"].map(r => [r, ""]),
  mail: "brauc@staygold-sg.com", subject: L => `${md(L.date)} リバオク ${o.taikai} 委託出品リスト（合同会社ReKiL）`,
  send: {line: true, how: "メール（brauc@staygold-sg.com）か、公式LINEで送ってください。リストと商品は、どちらも到着締切までに届くようにします。"},
  links: [{url: "https://reva-auc.com/how-to-sell/", label: "📄 リバオク出品方法（公式）"}], splitAlways: true,
  split: async (book, sh0, L, items) => { const ps = posOf(items), n = {}, d = L.date && new Date(L.date + "T00:00:00");
    for(const [k, name] of Object.entries(o.sheets)){ const sh = await book.sheet(name); sh.clear("T", "T", 8, 67); sh.set(o.co, "合同会社ReKiL"); if(o.inv) sh.set(o.inv, "T7080003003440"); if(d) sh.set(o.dates ? o.dates[k] : o.date, `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}　${o.taikai}`); }
    for(const j of items.map((_, i) => i).sort((x, y) => ps[x] - ps[y])){ const k = o.pick(items[j]), r = 8 + (n[k] = (n[k] ?? -1) + 1), sh = await book.sheet(o.sheets[k]);
      for(const [c, v] of Object.entries(o.cells(items[j], ps[j] + 1, k))) sh.set(c + r, v); } } }, o, {note: REVA_NOTE + o.note + REVA_END});
/* モノバンクの中分類（カテゴリー中分類リスト。ブランドオークションで使うもの）。「カテゴリー>中分類」 */
const MONO_CATS = [["バッグ・ポーチ", ["バッグ・ポーチ"]],
  ["財布・小物類", ["財布","コインケース","シガレットケース","キーケース・キーリング","手帳カバー","カードケース・名刺入れ","トラベルケース","ストラップ","その他"]],
  ["衣類・靴", ["ブランド衣類","靴","スカーフ・マフラー","ベルト","サングラス","帽子","毛皮類","着物類","その他"]],
  ["ロット", ["バッグ・ポーチ","財布・小物類","衣類・靴","その他"]]].flatMap(([c, l]) => l.map(x => c + ">" + x));
/* 中分類を選んでいない商品は商品名から決める（表には「自動：」と出す。保存はしない） */
const MONO_RULE = [[/コインケース|小銭入/, "財布・小物類>コインケース"], [/カードケース|名刺入|パスケース|定期入/, "財布・小物類>カードケース・名刺入れ"], [/キーケース|キーリング|キーホルダー/, "財布・小物類>キーケース・キーリング"], [/シガレット/, "財布・小物類>シガレットケース"], [/手帳/, "財布・小物類>手帳カバー"], [/財布|ウォレット(?!バッグ|チェーン|オン)/, "財布・小物類>財布"],
  [/バッグ|ポーチ|リュック|バックパック|ボストン|クラッチ|トート|ショルダー/, "バッグ・ポーチ>バッグ・ポーチ"],
  [/スニーカー|パンプス|ブーツ|サンダル|ローファー|シューズ|ミュール|靴/, "衣類・靴>靴"], [/マフラー|スカーフ|ストール|ショール/, "衣類・靴>スカーフ・マフラー"], [/ベルト/, "衣類・靴>ベルト"], [/サングラス/, "衣類・靴>サングラス"], [/帽子|キャップ|ハット|ニット帽|ビーニー/, "衣類・靴>帽子"], [/毛皮|ファーコート/, "衣類・靴>毛皮類"],
  [/ジャケット|コート|シャツ|ニット|セーター|パンツ|スカート|ワンピース|ブルゾン|パーカー|デニム|カーディガン|ブラウス|スウェット|ダウン/, "衣類・靴>ブランド衣類"]];
const monoCat = it => { const c = S(it && it.mcat); if(c) return c; const n = S(it && it.name).normalize("NFKC"), h = n && MONO_RULE.find(r => r[0].test(n)); return h ? h[1] : "バッグ・ポーチ>バッグ・ポーチ"; };
/* Shift_JIS のバイト列にする（モノバンクの雛形CSVと同じ文字コード）。使えない文字は「?」 */
let SJ = null;
function sjisMap(){ if(SJ) return SJ; SJ = new Map(); const d = new TextDecoder("shift_jis", {fatal: true}); const put = b => { try{ const c = d.decode(new Uint8Array(b)); if([...c].length === 1 && !SJ.has(c)) SJ.set(c, b); }catch(_){} };
  for(let i = 0; i < 0x80; i++) SJ.set(String.fromCharCode(i), [i]); for(let i = 0xA1; i <= 0xDF; i++) put([i]);
  for(let h = 0x81; h <= 0xFC; h++){ if(h > 0x9F && h < 0xE0) continue; if(h >= 0xF0 && h < 0xFA) continue; for(let l = 0x40; l <= 0xFC; l++) if(l !== 0x7F) put([h, l]); }
  [["〜", "～"], ["−", "－"], ["—", "―"], ["‖", "∥"]].forEach(([a, b]) => { if(!SJ.has(a) && SJ.has(b)) SJ.set(a, SJ.get(b)); });
  return SJ; }
const sjisNg = t => { const m = sjisMap(); return [...new Set([...S(t)].filter(c => !m.has(c)))]; };
const sjis = t => { const m = sjisMap(), o = []; for(const c of t) o.push(...(m.get(c) || [63])); return new Uint8Array(o); };
const MONO_HEAD = ["box_id,box_no,category,subcategory,brand,quantity,grade,model_number,line,model1,material,color,serial_number,size,price,minimum_price,accessory_comment,misc,comment,seller_note", "箱番,枝番,カテゴリー,中分類,ブランド,個数,ランク,型番,ライン,モデル,素材,色,個体番号,サイズ,参考定価,指値,付属品,商品情報,程度詳細,メモ"];
const csvQ = v => { const t = String(v ?? "").replace(/[\r\n]+/g, " "); return /[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
/* 1行＝20列。空の行は書かない。参考定価・メモは空欄（管理番号は表だけ） */
const monoRow = (it, b) => { const [c, s] = monoCat(it).split(">"); return [b.box, b.eda, c, s, S(it.brand), num(it.qty) || 1, S(it.rank) || (c === "ロット" ? "F" : ""), S(it.model), S(it.line), S(it.name), S(it.material), S(it.color), S(it.serial), S(it.size), "", num(it.price), S(it.acc), S(it.name), S(it.damage), ""]; };
function monoCsv(L, items){ const sl = assign(L, items), t = MONO_HEAD.concat(order(L, items, sl).map(i => monoRow(items[i], sl[i]).map(csvQ).join(","))).join("\r\n") + "\r\n", u = sjis(t);
  return {text: t, save: async type => type === "nodebuffer" ? Buffer.from(u) : new Blob([u], {type: "text/csv"})}; }

/* ペンギンのカテゴリ（雛形のプルダウンと同じ文字）。選んでいなければ商品名から決める。バッグ・財布の言葉があればそちらを優先（「デニム トートバッグ」など） */
const PEN_CATS = ["バッグ・財布", "時計", "宝石・ジュエリー", "アパレル・シューズ"];
function penCat(it){ if(PEN_CATS.includes(S(it.cat))) return S(it.cat); const t = S(it.name).normalize("NFKC").replace(/キーリング/g, "");
  if(/バッグ|バック|財布|ウォレット|ポーチ|トート|ショルダー|リュック|ケース|クラッチ|ボストン/.test(t)) return PEN_CATS[0];
  if(/時計|ウォッチ/.test(t)) return PEN_CATS[1];
  if(/リング|指輪|ネックレス|ペンダント|ピアス|ブレスレット|バングル|ブローチ/.test(t)) return PEN_CATS[2];
  if(/ジャケット|コート|ニット|セーター|シャツ|パンツ|スカート|ワンピース|ドレス|ブルゾン|カーディガン|パーカー|ダウン|ブラウス|スニーカー|パンプス|ブーツ|サンダル|ローファー|シューズ|靴/.test(t)) return PEN_CATS[3];
  return PEN_CATS[0]; }
/* JBAライブ：箱番号700〜はルイヴィトン専用（シートも別） */
const JBA_SH = ["その他原本（1～）", "LV原本（700～）"];
const jbaLv = b => +b >= 700;
const isLv = it => /^(LOUISVUITTON|LV|VUITTON)$/.test(String((it || {}).brand || "").normalize("NFKC").toUpperCase().replace(/[^A-Z]/g, "")) || /ヴィトン|ビトン/.test(S((it || {}).brand));

const JBA_FLOWS = [
      {t: "👜 バッグ（ライブ）", p: ["開催：毎週木曜", "到着期限：開催日の12日前（前々週の土曜）。年末年始などは変わるので日程で確認", "申込：「バッグ・LV○点・LV以外○点・セット品○点」と伝える。1箱10点まで", "出品表：「表で入力・Excel」から作れる。ルイヴィトン（箱番号700〜）とほかのブランドは、自動で別のシートに分かれる → maillive@brandauction.jp", "送り先：金沢（発送先「JBA【ライブ バッグ・時計】」）", "指値：1万円から。指値なし（0）はついた金額で売れる", "手数料：3％＋出品料1品500円（税別）"]},
      {t: "⌚ 時計（ライブ）", p: ["開催：月1回、第3月曜", "到着期限：開催日の5日前", "申込：「時計○点」と伝える", "出品表：時計・宝石用（バッグ用とは別）。オークションで「JBA【時計】」を選ぶと「表で入力・Excel」で作れる。1シート1箱（10点）→ maillive@brandauction.jp", "送り先：金沢（バッグと同じ。発送先「JBA【ライブ バッグ・時計】」）", "指値：1万円から。セットの点数に上限なし", "手数料：3％＋出品料1品500円（税別）"]},
      {t: "💎 宝石（ライブ）", p: ["開催：月2回、第2・第3月曜", "到着期限：開催日の5日前", "出品表：オークションで「JBA【宝石】」を選ぶと「表で入力・Excel」で作れる。1シート1箱（10点）→ maillive@brandauction.jp", "送り先：東京（バッグ・時計と違う。発送先「JBA【ライブ 宝石】」）", "指値：1万円から。セットの点数に上限なし", "ダイヤのルースは4C入りのソーティングか鑑定書を付ける。ノーブランドのジュエリーは金性をそろえる", "合成ダイヤ（CVD・LGD）・象牙・枝サンゴなどは出せない", "手数料：3％＋出品料1品500円（税別）"]},
      {t: "👕 衣類・靴（ライブ）", p: ["出せるブランド：ルイ・ヴィトン、シャネル、エルメス、バーバリー、グッチ、ディオール、フェンディ、モンクレール、プラダ、サンローラン、セリーヌ、バレンシアガ、ボッテガ・ヴェネタ、ドルチェ＆ガッバーナ、ミュウミュウ、クリスチャン・ルブタン、タトラス、ヘルノ（セットも同じ）", "ほかのブランドは、先に問い合わせて了承をもらう。対象外の物は返送される", "どの大会・送り先・出品表になるかは公式に書いていないので、箱番号をもらうときに確認する"]},
      {t: "🧣 小物（ライブ）", p: ["サングラス・帽子・スカーフなどは、上のブランド以外でも出せる", "出せるか・どの大会になるかは、公式LINEか電話で先に確認する"]},
      {t: "📦 セット品（ライブ）", p: ["1つの番号にまとめるのは原則3点まで（付属品だけなら10点まで、宝石・時計は上限なし）", "1点で2万円以上になりそうな商品は、セットにせず1点で出す"]},
      {t: "🏢 東京会場（宝石・時計・バッグ）", u: ["https://www.brandauction.jp/upload_file?id=2478", "⬇ 出品表（東京会場）"], p: ["ライブとは会費が別。会員かどうか確認してから使う", "開催：毎月17日（バッグ）と月末（宝石・バッグは入札、時計は手競り）", "到着期限：開催日の6日前。受付は、17日の大会が前月27日〜11日、月末の大会が12日〜月末の6日前", "申込：公式LINEか電話 03-6206-4820", "出品表：東京用 → tokyo@brandauction.jp。印刷して荷物にも入れる", "送り先：発送先「JBA【東京会場】」。午前指定で送る", "指値：1万円から。衣類・靴は12ブランドだけ（ライブより少ない）", "同じ箱番号の商品は1つの段ボールにまとめ、付属品も一緒に入れる"]},
      {t: "🏢 金沢会場（宝石・時計・バッグ）", u: ["https://www.brandauction.jp/upload_file?id=2477", "⬇ 出品表（金沢会場）"], p: ["ライブとは会費が別。会員かどうか確認してから使う", "開催：毎月7日（宝石）・8日（時計）・9日（バッグ）", "受付：毎月11日〜月末の3日前", "申込：公式LINEか電話 076-292-0057", "出品表：金沢用 → kanazawa@brandauction.jp。印刷して荷物にも入れる", "送り先：発送先「JBA【金沢会場】」（4F。ライブの5Fとは別）。午前指定で送る", "タグは表と裏の両方に書く", "指値：5万円から", "服・靴・帽子・手袋などの衣料品、割れ物、香水は出せない（エルメス・シャネル・ルイヴィトンのスカーフ・ツイリー・マフラーは出せる）"]}];
const JBA_LINKS = [{url: "https://www.brandauction.jp/calender.php", label: "📅 開催日・到着期限"},
      {url: "https://www.brandauction.jp/process_html/live.html", label: "📄 出品までの流れ（公式）"}];
/* JBAの時計・宝石（代表が送った出品表 format_net_watch.xls、2026-12-31）：1シート＝1箱（10点）。箱が2つ以上なら同じシートを複製して箱ごとに分ける。
   箱番号は B8、会員No. は C1、会社名は C5、大会日は K3 */
const jt = v => S(v).replace(/[\r\n]+/g, " "), jn = v => { const t = S(v).normalize("NFKC").replace(/(g|ct)$/i, "").trim(); return /^\d+(\.\d+)?$/.test(t) ? +t : jt(v); }, jacc = v => S(v).split(/[\/／、,，・\s]+/).filter(Boolean).join("・");
const jbaTH = o => Object.assign({ hp: "JBA", file: "tpl/jba_tokei_houseki.xlsx", ext: "xlsx", first: 11, clear: [], jbaTH: true, formLabel: true, boxes: "箱番号（JBAから取得した番号。例：30,31）",
  mail: "maillive@brandauction.jp", subject: L => `${md(L.date)} JBAライブ ${o.taikai}大会 出品表（会員No.10375 合同会社ReKiL）`,
  send: {how: "Excelのまま maillive@brandauction.jp へメールに添付して送ってください。"}, flows: JBA_FLOWS, links: JBA_LINKS, splitAlways: true,
  split: async (book, sh0, L, items) => { const bx = boxList(L.boxes).map(boxVal), sl = assign(L, items), pages = bx.map(b => ({b, r: {}})), rest = [], d = L.date && new Date(L.date + "T00:00:00");
    items.forEach((it, i) => { const s = sl[i], k = s.box === "" ? -1 : bx.indexOf(s.box); if(k >= 0 && s.eda >= 1 && s.eda <= PER) pages[k].r[s.eda - 1] = it; else rest.push(it); });
    for(let i = 0; i < rest.length; i += PER) pages.push({b: "", r: Object.assign({}, rest.slice(i, i + PER))});
    if(!pages.length) pages.push({b: "", r: {}});
    const nm = k => k ? `${o.sheet}（${k + 1}）` : o.sheet; for(let k = 1; k < pages.length; k++) await book.copySheet(o.sheet, nm(k), nm(k - 1), true);
    for(const [k, p] of pages.entries()){ const sh = await book.sheet(nm(k)); sh.set("C1", 10375); sh.set("C5", "合同会社ReKiL"); sh.set("B8", p.b); if(d) sh.set("K3", `${d.getFullYear()}年　${d.getMonth()+1}月　${d.getDate()}日大会`);
      for(const [n, it] of Object.entries(p.r)) for(const [c, v] of Object.entries(o.row(it))) sh.set(c + (11 + +n), v); }
    await book.activate(o.sheet); } }, o, {note: o.note + "\n①公式LINEか電話（076-220-6028、10〜19時）で点数を伝えて箱番号をもらう\n②「表で入力・Excel」で出品表を作り、メールで送る（箱ごとにシートが分かれる）\n③JBAタグに箱番号と枝番号（1〜10）を書いて付ける\n④発送する\nほかの商材・会場の流れは下から開けます。"});

const AUC = [
  { id: "jds", name: "JDS【新宿】", hp: "JDS", file: "tpl/jds.xlsx", ext: "xlsx", sheet: "出品商品_テンプレート", first: 2,
    clear: [["出品商品_テンプレート", "A", "Z", 2, 2000]],
    fields: ["rank", "model", "acc", "damage", "kanri", "betten"], boxes: "箱番（予約した番号。例：231,233）",
    /* 商品状態はプルダウン（JDSの区分） */
    ranks: [["N","新品・未使用品"],["NR","展示新品"],["S","新品同様"],["SA","数回程度の使用感"],["A","コンディションの良い中古品"],["AB","AとBの中間程度の中古品"],["B","使用感の多い中古品"],["BC","ジャンク品"]],
    betten: "高額商品などで別展示を希望する（備考に「別展示希望」と入ります）",
    mail: "", subject: L => `${md(L.date)}開催分 出品リスト`,
    send: {url: "https://auc.luce-inter.jp/itemlist/", label: "JDSの出品リストページを開く", how: "ダウンロードしたファイルを、JDSの出品リストページからアップロードしてください。"},
    note: "出品者ID 1062 は自動で入ります。箱番1つに枝番1〜10。品名にダメージ（破れ・ひび割れ・金具不良など）を書かないと返品対象になることがあります。売り切りは指値0。",
    row: (it, i, L, b) => { return { A: 1062, C: b.box, D: b.eda, G: S(it.brand) || (it.set ? "SET" : ""),
      H: join(it.name, it.model, accTxt(it.acc), it.damage), I: S(it.rank), S: num(it.price), U: S(it.kanri), V: it.betten ? "別展示希望" : "" }; },
    blankRow: (box, eda) => ({A: 1062, C: box, D: eda}) },

  { id: "jwa", name: "JWA", hp: "JWAオークション", file: "tpl/jwa.xlsx", ext: "xlsx", sheet: "データ用", first: 7,
    clear: [["データ用", "A", "Q", 7, 2000]],
    fields: ["model", "material", "serial", "acc", "betten", "kanri"], boxes: "箱番号（例：31）",
    /* 表で入力：品名とシリアルの列は出さず、素材の列を「詳細・素材・シリアル」にする（代表の指示 2026-12-09。Excelの雛形の列に合わせる） */
    tableHide: ["name", "serial"], tableLabel: {material: "詳細・素材・シリアル"},
    mail: "info@jwa29.jp", subject: L => `${md(L.date)} JWAブランド大会 出品リスト`,
    send: {how: "データ入力後、PDFにせずExcelファイルのまま info@jwa29.jp 宛にメール、または公式LINEで送ってください。"},
    note: "指値は50,000円以上が目安。高額・大型・壊れやすいものは別展。",
    /* 大会日＝出品リストの開催日（オークション出品日）。会員No.・会社名・交渉担当者・交渉担当TELは固定（代表の指示 2026-12-09） */
    head: (sh, L) => { if(L.date){ const d = new Date(L.date + "T00:00:00");
        sh.set("A2", `大会日：　　　　${String(d.getFullYear()).slice(2)}年　　　　${d.getMonth()+1}月　　${d.getDate()}日　　　　`); }
      sh.set("A3", "会員Ｎo.400301713"); sh.set("G3", "合同会社ReKiL"); sh.set("D3", "櫻井"); sh.set("D4", "09075150197"); },
    row: (it, i, L, b) => { return { A: b.box, B: b.eda, C: S(it.brand), D: S(it.model),
      G: join(it.name, it.material, it.serial, it.damage), H: S(it.acc).replace(/[、,，・\s]+/g, "/"), L: num(it.price), O: it.betten ? "希望" : "" }; } },

  { id: "apre", name: "アプレ", hp: "アプレ", file: "tpl/apre.xlsm", ext: "xlsm", sheet: "入力欄 (3)", first: 6, max: 500,
    clear: [["入力欄 (3)", "E", "L", 6, 505], ["入力欄 (3)", "N", "N", 6, 505], ["入力欄 (2)", "E", "L", 6, 505], ["入力欄 (2)", "N", "N", 6, 505]],
    /* 実際の書き方に合わせる（代表の指示 2026-12-09）：商品名に「品名＋型番＋ダメージ＋/付属品付属」をまとめ、付属品・備考の欄に管理番号。ランク・ライン・カラー・素材は空欄 */
    /* 表は 通し番号・箱番号・行番・ブランド名・商品名・付属品・備考・保留交渉可否（可で固定）・指値。ライン・品番・カラー・素材・ランクは表に出さずExcelでは空欄（代表の指示 2026-12-09） */
    fields: ["acc", "kanri"], tableOrder: ["brand", "name", "acc", "hold", "price", "kanri"], seqBox: true, holdFixed: true, tableLabel: {name: "商品名", acc: "付属品・備考", hold: "保留交渉可否", price: "指値"}, boxes: "箱番（区分はB固定。数字だけ。複数なら 例：165,185）", month: true,
    mail: "", subject: L => `${md(L.date)} アプレオークション 出品リスト`,
    send: {url: "https://auction.apre-g.com/form/apre_up.php", label: "アプレの送信フォームを開く", how: "ダウンロードしたファイルを、アプレの送信フォームで対象日を選んで送ってください。"},
    note: "区分はB固定です。表で箱番の行に入れた商品は、その箱のシートのその行番に入ります。箱番が連番でないときは、Excelで連番ごとにシートを分けます（入力欄 (3)・入力欄 (2)・入力欄 (4)…、それぞれに先頭箱番と申請箱数）。出品月は選んだ月（未選択なら開催日の月）が入ります。付属品・備考の欄に付属品（例：箱/保存袋付属）、保留交渉は「可」で固定です。",
    /* 区分はB固定。出品月は選んだ出品月（未選択なら開催日の月）（代表の指示 2026-12-09） */
    head: (sh, L, n) => { const bx = apreBoxes(L);
      sh.set("C3", "B"); if(bx.length) sh.set("D3", bx[0]);
      sh.set("F3", bx.length || Math.max(1, Math.ceil(n / 10)));
      const mo = S(L.month) || (L.date ? `${new Date(L.date + "T00:00:00").getMonth()+1}月` : "");
      if(mo) sh.set("I3", mo); },
    /* 箱番号は飛び番（165,185）にも合うよう、各行に直接入れる */
    /* 箱番が連番でないときは、連番のかたまりごとにシートを分ける。1つ目＝入力欄 (3)、2つ目＝入力欄 (2)、3つ目からは入力欄 (4)…を複製して作る。
       それぞれのシートに先頭箱番・申請箱数（そのシートの箱の数）・出品月を入れる（代表の指示 2026-12-09・アプレだけ） */
    /* 表で箱番の行に入れた商品は、その箱のシートのその行番に入れる（B165の行→B165のシート、B185の行→B185のシート）。
       商品が1点もない箱のかたまりはシートに書かない。箱番の付かない商品は書かない（出す前に知らせる）（代表の指示 2026-12-09） */
    split: async (book, sh0, L, items) => { const all = runs(apreBoxes(L)), sl = assign(L, items), mo = S(L.month) || (L.date ? `${new Date(L.date + "T00:00:00").getMonth()+1}月` : "");
      const used = new Set(sl.map(x => x.box).filter(b => b !== "")), gs = all.filter(g => g.some(b => used.has(b)));
      const shs = [sh0]; for(let g = 1; g < gs.length; g++) shs.push(g === 1 ? await book.sheet("入力欄 (2)") : await book.copySheet("入力欄 (3)", `入力欄 (${g + 2})`, g === 2 ? "入力欄 (2)" : `入力欄 (${g + 1})`));
      /* 雛形に残っている箱番号（式で出る B166… や入力欄 (2) の前回分）は全部消し、今回登録した箱番号だけを書く（代表の指示 2026-12-09） */
      const wipe = sh => { for(let r = 6; r <= 505; r += PER) sh.set("C" + r, ""); };
      for(const sh of shs) wipe(sh);
      if(gs.length < 2){ const s2 = await book.sheet("入力欄 (2)"); wipe(s2); for(const c of ["C3", "D3", "F3", "I3"]) s2.set(c, ""); }
      if(!gs.length){ for(const c of ["D3", "F3"]) sh0.set(c, ""); }
      gs.forEach((bx, g) => { const sh = shs[g];
        sh.set("C3", "B"); sh.set("D3", bx[0]); sh.set("F3", bx.length); if(mo) sh.set("I3", mo);
        bx.forEach((b, p) => sh.set("C" + (6 + p * PER), "B" + b)); });
      items.forEach((it, i) => { const b = sl[i]; if(b.box === "") return; const g = gs.findIndex(x => x.includes(b.box)); if(g < 0) return;
        const p = gs[g].indexOf(b.box), r = 6 + p * PER + (b.eda - 1);
        const cells = { E: S(it.brand), G: join(it.name, it.line, it.model, it.color, it.material, it.damage), L: accTxt(it.acc), M: "可", N: num(it.price) };
        for(const [c, v] of Object.entries(cells)) shs[g].set(c + r, v, {keepFormula: true}); }); },
    overwrite: ["C"], row: (it, i, L) => ({ ...(i % PER === 0 ? {C: apreBox(L, i)} : {}), D: i % PER + 1, E: S(it.brand), G: join(it.name, it.line, it.model, it.color, it.material, it.damage), L: accTxt(it.acc), M: "可", N: num(it.price) }) },

  { id: "prime", name: "プライム", hp: "プライムオークション", file: "tpl/prime.xlsx", ext: "xlsx", sheet: "ブランド", first: 9,
    clear: [["ブランド", "B", "P", 9, 9716]],
    fields: ["rank", "line", "model", "serial", "material", "color", "acc", "damage", "kanri"], boxes: "箱番（例：166,167）",
    /* 表はプライムの雛形と同じ項目・同じ並び（代表の指示 2026-12-09）：箱番・枝番・ブランド・モデル/商品名・ライン・型番・シリアル・素材・カラー・付属品・その他・ランク・指値(円)・管理番号 */
    /* 表ではライン・型番・シリアル・素材・カラー・その他・ランク・開始価格は出さない（Excelの列はそのまま。代表の指示 2026-12-09） */
    tableOrder: ["brand", "name", "acc", "price", "kanri"],
    tableLabel: {brand: "ブランド", name: "モデル/商品名", model: "型番", damage: "その他", rank: "ランク", price: "指値(円)"},
    brandList: PRIME_BRANDS.slice(), tableWidth: {brand: 200, name: 300},
    /* 送り方は2通り：メール info@japan-prime-auction.co.jp か、LINEで直接（代表の指示 2026-12-09） */
    mail: "info@japan-prime-auction.co.jp", subject: L => `${md(L.date)} プライムオークション 出品リスト`,
    send: {line: true, how: "メール（info@japan-prime-auction.co.jp）か、LINEで直接リストを送ってください。メールはファイルをダウンロードして添付。LINEはスマホなら「共有」→ LINE を選ぶと、ファイルをそのままプライムのトークに送れます（PCはダウンロードしてLINEに添付）。"},
    note: "ブランドはプライムの一覧から選べます（タップで候補）。一覧にないブランドを打つと「その他(other)」になり、モデル/商品名の先頭にブランド名が入ります。",
    /* 大会名の日付＝オークション出品日（リストの開催日）。雛形に残っている前回の日付は使わない（代表の指示 2026-12-09） */
    head: (sh, L) => { sh.set("D5", L.date ? `${md(L.date)}　ブランド大会` : "　月　日　ブランド大会"); },
    row: (it, i, L, b) => { const pb = primeBrand(it.brand); return { B: b.box, C: b.eda, D: pb.brand,
      E: pb.other ? join(it.brand, it.name) : S(it.name), F: S(it.line), G: S(it.model), H: S(it.serial), I: S(it.material), J: S(it.color),
      K: S(it.acc), L: S(it.damage), M: S(it.rank), O: num(it.price), P: S(it.kanri) }; } },

  { id: "ecooku", name: "エコオク【ブランド】", hp: "エコリング", relist: {every: 7, max: 2}, file: "tpl/ecooku.xlsx", ext: "xlsx", sheet: "委託者入力シート", first: 20,
    clear: [["委託者入力シート", "B", "E", 20, 1019], ["委託者入力シート", "C", "C", 10, 12]],
    fields: ["model", "acc", "damage", "kanri"], tracking: true,
    /* 表：商品NO・商品名・付属品・指値・ダメージ・備考・管理番号（管理番号は表だけ。Excelのメモ欄には入れない）（代表の指示 2026-12-09） */
    tableOrder: ["name", "acc", "price", "damage", "kanri"], noLabel: "商品NO", pdfHide: ["box", "rank", "brand"], noBrand: true,
    mail: "", subject: L => `${md(L.date)} エコリング ブランド市 委託出品依頼書`,
    note: "カンマ・ダブルクォート・＆・改行は自動で取り除きます。付属品は商品名の後ろに「箱/保存袋付属」の形で付きます。管理番号は表だけ（Excelには入りません）。追跡番号は入れればExcelに反映、空ならExcelに手入力。年月日は最初に作成依頼した日、ご希望開催日は出品日が入ります。",
    /* 会社名・業者ID・評価額サービスは固定。年月日＝最初に作成依頼した日、追跡番号＝アプリに入れたもの（空なら手入力用に空欄）、ご希望開催日＝出品日（代表の指示 2026-12-09） */
    head: (sh, L) => { sh.set("C7", "合同会社ReKiL"); sh.set("C8", 10992); sh.set("C9", "なし");
      sh.set("C10", XLd(reqDay(L))); { const t = S(L.tracking).replace(/[-\s]/g, ""); if(t) sh.set("C11", /^\d{1,15}$/.test(t) ? Number(t) : S(L.tracking)); } if(L.date) sh.set("C12", XLd(L.date)); },
    row: it => ({ B: ecoSafe(ecoName(it)), C: num(it.price), D: ecoSafe(it.damage) }) },

  { id: "ecotre", name: "エコトレ【道具】", hp: "エコリング", relist: {every: 7, max: 2}, file: "tpl/ecotre.xlsx", ext: "xlsx", sheet: "委託者入力シート", first: 20,
    clear: [["委託者入力シート", "B", "E", 20, 1019], ["委託者入力シート", "C", "C", 10, 13]],
    fields: ["model", "acc", "damage", "kanri"], tracking: true, area: true,
    /* 表：商品NO・商品名・付属品・指値・ダメージ・備考・管理番号（管理番号は表だけ。Excelのメモ欄には入れない）（代表の指示 2026-12-09） */
    tableOrder: ["name", "acc", "price", "damage", "kanri"], noLabel: "商品NO", pdfHide: ["box", "rank", "brand"], noBrand: true,
    mail: "", subject: L => `${md(L.date)} エコリング 道具市 委託出品依頼書`,
    note: "販売希望エリア（関東／関西）を選んでください。カンマ・＆・改行は自動で取り除きます。付属品は商品名の後ろに「箱/保存袋付属」の形で付きます。管理番号は表だけ（Excelには入りません）。追跡番号は入れればExcelに反映、空ならExcelに手入力。年月日は最初に作成依頼した日、ご希望開催日は出品日が入ります。",
    /* エコオクと同じ：会社名・業者IDは固定、年月日＝最初に作成依頼した日、追跡番号＝アプリに入れたもの（空なら手入力用に空欄）、ご希望開催日＝出品日（代表の指示 2026-12-09） */
    head: (sh, L) => { sh.set("C8", "合同会社ReKiL"); sh.set("C9", 10992); sh.set("C10", ymdJa(reqDay(L))); sh.set("C11", L.area || "関東");
      { const t = S(L.tracking).replace(/[-\s]/g, ""); if(t) sh.set("C12", /^\d{1,15}$/.test(t) ? Number(t) : S(L.tracking)); } if(L.date) sh.set("C13", XLd(L.date)); },
    row: it => ({ B: ecoSafe(ecoName(it)), C: num(it.price), D: ecoSafe(it.damage) }) },
];
/* Googleドライブの保存先（仕入/各業者/出品依頼）とファイル名（今までの名前の付け方に合わせる）。c=作成日YYMMDD、k=開催日YYMMDD */
const DRIVE = {
  trefac:    {folder: "1IYMis6a7-73ubQTlpiziCALs2ejnKGfD", name: (c, k) => `${c}_${k}トレファク出品申請書`},
  revauc:    {folder: "17sg025h8e6N8f-TkGUfp3Ine2D-J9w7H", name: (c, k) => `${c}_${k}リバオク出品リスト（バッグ）`},
  revauc_tokei:   {folder: "17sg025h8e6N8f-TkGUfp3Ine2D-J9w7H", name: (c, k) => `${c}_${k}リバオク出品リスト（時計）`},
  revauc_jewelry: {folder: "17sg025h8e6N8f-TkGUfp3Ine2D-J9w7H", name: (c, k) => `${c}_${k}リバオク出品リスト（ジュエリー）`},
  komehyo:   {folder: "1CkQzZMs1Arwd55iuSoQJ12IXHvpCgx4R", name: (c, k) => `${c}_${k}コメ兵出品リスト`},
  jds:       {folder: "1VScobgV7uaOpzYEpQCAD2G4928magMIC", name: (c, k) => `${c}_${k}新宿開催分JDS出品依頼書`},
  jds_osaka: {folder: "1VScobgV7uaOpzYEpQCAD2G4928magMIC", name: (c, k) => `${c}_${k}大阪開催分JDS出品依頼書`},
  jwa:       {folder: "19sIuSbSESyBjJfzl0816OBCZJreoTUJh", name: (c, k) => `${c}_${k}JWA出品リスト`},
  apre:      {folder: "1OSuvGMlGykLnh7PxoJTuO_B-b5wppM4s", name: (c, k) => `${c}_${k}アプレ出品リスト(ブランド)`},
  prime:     {folder: "13wyBiv6mlCuFtbPfUjAl3cWH53CE1YGH", name: (c, k) => `${c}_${k}出品分依頼書`},
  ecooku:    {folder: "19HirMw5RXx6HpgkDeeGImT8KyDDIGqHK", name: (c, k) => `${c}_エコオク_${k}出品依頼リスト`},
  ecotre:    {folder: "19HirMw5RXx6HpgkDeeGImT8KyDDIGqHK", name: (c, k) => `${c}_エコトレ_${k}出品依頼リスト`},
  penguin:   {folder: "1p93JWNshTYCkm1pXUM21UtAfvKL6xU_d", name: (c, k) => `${c}_ペンギンオークション_${k}出品リスト`},
  jba:       {folder: "1xEIObFqbREP3sX_nG1h57wFUp1K8Qt3_", name: (c, k) => `${c}_${k}JBA出品表（バッグ）`},
  jba_tokei:   {folder: "1xEIObFqbREP3sX_nG1h57wFUp1K8Qt3_", name: (c, k) => `${c}_${k}JBA出品表（時計）`},
  jba_houseki: {folder: "1xEIObFqbREP3sX_nG1h57wFUp1K8Qt3_", name: (c, k) => `${c}_${k}JBA出品表（宝石）`},
};
DRIVE.monobank = {folder: "1hAdei-St9-BDcxTFcs4VZ9jazg3nYhxy", name: (c, k) => `${c}_${k}モノバンク出品依頼リスト`};
/* JDS【大阪】は JDS【新宿】と同じ雛形 */
AUC.splice(1, 0, Object.assign({}, AUC[0], {id: "jds_osaka", name: "JDS【大阪】"}));
/* Excelの雛形がないオークション（一覧の管理・発送先・荷札だけ使う） */
/* コメ兵のブランドの書き方（サイトの一覧と同じ名前に直す。一覧にない物はそのまま） */
const KOME_BR = {DIOR: "Christian Dior", CHRISTIANDIOR: "Christian Dior", YVESSAINTLAURENT: "SAINT LAURENT", YSL: "SAINT LAURENT", SAINTLAURENTPARIS: "SAINT LAURENT", SAINTLAURENT: "SAINT LAURENT", FERRAGAMO: "SALVATORE FERRAGAMO", SALVATOREFERRAGAMO: "SALVATORE FERRAGAMO", MIUMIU: "MIU MIU", BOTTEGA: "BOTTEGA VENETA", LV: "LOUIS VUITTON", VUITTON: "LOUIS VUITTON"};
["LOUIS VUITTON","HERMES","CHANEL","GUCCI","BALENCIAGA","BOTTEGA VENETA","CELINE","COACH","FENDI","GOYARD","JIMMY CHOO","LOEWE","PRADA"].forEach(b => { KOME_BR[key(b)] = b; });
const komeBrand = b => KOME_BR[key(b)] || S(b);
const NOXL = {fields: ["rank", "model", "acc", "damage", "kanri"], noXl: true, note: "このオークションはExcelの雛形がありません。商品の一覧・発送先・荷札の印刷に使えます。"};
AUC.push(
  /* オークネットはサイトの「商品登録」から1点ずつ在庫登録する。Claudeが登録して受付番号を控える */
  { id: "auknet", name: "オークネット", hp: "オークネット", noXl: true, aucnet: true,
    fields: ["uke", "line", "shape", "model", "comment", "accyn", "acc", "kanri"],
    note: "入力が終わったら「オークネットに登録（Claudeに依頼）」を押し、チャットで「オークネット登録して」と送ってください。Claudeが売りメニュー→商品登録で在庫登録し、受付番号を各商品に控えてから祥貴へ指値登録を依頼します。" },
  /* モノバンク（2026-12-30 代表「マニュアルから確認して出品データに登録」）：マイページの「CSVインポート」で一括登録する。項目・決まりは出品申請機能マニュアル（2025年10月改正版）とブランド用CSV */
  { id: "monobank", name: "モノバンク", hp: "ものバンク", csv: true, ext: "csv", mcats: MONO_CATS, catOf: monoCat,
    fields: ["mcat", "qty", "rank", "model", "line", "color", "material", "serial", "size", "acc", "damage", "kanri"], boxes: "箱番（予約した番号。予約なしは1から順に。例：1,2）",
    ranks: [["N","新品"],["S","未使用（会員申告）"],["SA","未使用だが保証なし・微細な難"],["A","使用感はあるが良い状態"],["AB","使用感あり"],["B+","傷汚れあり（やや良い）"],["B","傷汚れあり"],["B-","外観に影響が出そう"],["BC","外観に影響あり"],["C","通常使用に支障"],["D","ジャンク"],["F","山・ロット"]],
    itemHint: "ブランドは英語で。モノバンクの一覧にないブランドは、商品名にブランド名も入れてください。中分類は空なら商品名から自動で決まります。",
    tableOrder: ["mcat", "brand", "name", "model", "rank", "qty", "acc", "damage", "price", "kanri"], tableLabel: {name: "モデル・商品名", rank: "程度ランク", damage: "程度詳細"},
    mail: "", subject: L => `${md(L.date)} モノバンク ブランドオークション 出品リスト`,
    send: {url: "https://auction.mekiki.ai/auction", label: "モノバンクを開く", how: "マイページ → 出品申請一覧 →「+新規申請」→「ブランド」→「出品申請画面へ」→「CSVインポート」でこのファイルを選んで「取り込む」。箱番を予約したときは「予約分申請」から進みます。赤字のエラーがなくなったら「登録する」→「出品申請する」（確定すると直せません。迷うときは「下書きに保存する」）。"},
    note: "ブランドオークション用です（時計・ジュエリー・道具は別のCSV）。1箱10点まで。バッグ・小物・衣類は同じ箱に混ぜません（バッグはDAY1、小物・衣類はDAY2）。指値は1,000円以上・500円単位。札に「箱番-枝番」（例 123-1）を書いて商品に付け、出品受付期日までに下関へ必着（元払い）。象牙、ブランドのロゴを使ったノンブランド品は出品できません。引き手数料500円は、入札なしか最終価格5,000円未満のときだけ。" },
  /* ペンギン（2026-12-30 代表「出品データに登録、マニュアルから確認して」）：Drive「仕入/ペンギン/出品依頼」の出品リスト原紙と、公式の参加者注意事項（2026-11-06施行）に合わせる。
     開催日・大会番号は原紙の指定どおり「未記入で提出」のまま。備考の列が無いので型番・ダメージは商品名の後ろに付ける。発送先は 2026-12-10 に代表が送った新しい宛先 */
  { id: "penguin", name: "ペンギン", hp: "ペンギン", file: "tpl/penguin.xlsx", ext: "xlsx", sheet: "出品リスト", first: 5, max: 499,
    clear: [["出品リスト", "B", "C", 5, 503], ["出品リスト", "E", "H", 5, 503]],
    fields: ["cat", "model", "acc", "damage", "kanri"], boxes: "箱番号（予約した番号。例：295,296）", cats: PEN_CATS,
    tableOrder: ["cat", "brand", "name", "model", "acc", "damage", "price", "kanri"], tableLabel: {name: "商品名（ライン・モデル・色・形）"},
    mail: "penguinauc@penguintrade.co.jp", subject: L => `${md(L.date)} ペンギンオークション 出品リスト（A1632 合同会社ReKiL）`,
    send: {how: "Excelファイルをメールでペンギンオークションへ送ってください（出品リストは必須）。"},
    note: "出品の流れ：①予約サイトで箱番号を予約（満箱になると受付終了）→②リストを作ってメールで送る→③商品にタグを付けて発送。集荷締切は開催前週の月曜日必着。指値はバッグ・財布／時計／宝石・ジュエリーが1点50,000円以上、アパレル・シューズが10,000円以上。商品名にはブランド・ライン・モデル・色・形を正確に。社外の加工・修理、セット品・カスタム品は必ず書く。リング・ネックレスなどは重さも必ず書く。時計は動作確認済みの物だけ（ロレックスの型番は保証扱い）。カテゴリは「自動」なら商品名から決まります。開催日と大会番号は「未記入で提出」のまま出ます。売れなかった商品は再出品か返送を選べます（返送は1点1,000円＋着払い）。",
    links: [{url: "https://box-reservation.penguintrade.app/mypage", label: "📦 ペンギンの箱番号を予約する"}, {url: "https://penguin-auction.jp/attention.html", label: "📄 ペンギンの参加者注意事項（公式）"}, {url: "https://page.line.me/234boyqb", label: "💬 ペンギンの公式LINE"}],
    head: sh => { sh.set("G2", "〒564-0063 大阪府吹田市江坂町2-6-5 中司ビル1F 株式会社RECORE ペンギンオークション出荷担当 TEL 050-1807-3217"); },
    row: (it, i, L, b) => ({ B: b.box, C: b.eda, D: penCat(it), E: S(it.brand), F: join(it.name, it.model, it.damage), G: S(it.acc).replace(/[、,，・\s]+/g, "/"), H: num(it.price) }) },
  /* コメ兵（2026-12-30 公式のユーザーガイドと出品登録サイトの入力欄に合わせた）。shapes＝サイトの「品名」の選択肢。
     ・箱番（申込箱番）は出品登録を保存したあとにコメ兵が出す番号。枝番は1〜10
     ・lotKey：精算書の番号は「ロットNo-枝番」で、申込箱番とは別の番号。箱番で照合すると違う商品に落札額が入るので、番号では照合しない（seisan.js・tools/shuppin_results.cjs）
     ・ランクはサイトに入力欄がない（コメ兵が検品で決める）ので出さない */
  Object.assign({}, NOXL, {id: "komehyo", name: "コメ兵", hp: "コメ兵", lotKey: true, pdfHide: ["rank"], noXl: false, ext: "xlsx", sheet: "出品商品一覧", first: 7, clear: [],
    /* Excelはサイトの「一括で新規出品する」の雛形（2026-12-30 代表から受け取り。中古だけ使う）。列は小物に金具カラーが無い分だけずれる。
       箱番は空のまま、枝番1〜10。即決価格・出品者管理金額は空。隠し行・入力規則・シートの保護は雛形のまま */
    kinds: [{key: "bag", label: "バッグ（中古）", file: "tpl/komehyo_bag.xlsx", cols: "CDEFGHIJKMNPQT", shapes: ["ハンドバッグ","ショルダーバッグ/クロスボディバッグ","トートバッグ","リュック/バックパック","ボディバッグ/ウエストバッグ","クラッチバッグ/ミニバッグ","ビジネスバッグ/セカンドバッグ","キャリーケース/旅行用バッグ"]},
      {key: "komono", label: "小物（中古）", file: "tpl/komehyo_komono.xlsx", cols: "CDEFGHIJKLMOPS", shapes: ["財布/コインケース","チェーンウォレット","ポーチ","キーケース","キーホルダー/チャーム","カードケース/名刺入れ","アクセサリー","アジェンダ","サングラス/アイウェア","ベルト","スカーフ/バンダナ/マフラー","ストール/ショール","化粧ポーチ","ネクタイ","スマホカバー","筆記具","ライター","インテリア/グッズ"]}],
    tableOrder: ["shape", "brand", "name", "model", "line", "acc", "damage", "price", "kanri"], tableLabel: {shape: "品名の種類", name: "モデル名", model: "品番/型式", line: "ライン名", damage: "その他（状態など）", price: "指値(円)", kanri: "管理番号（出品者備考）"},
    subject: L => `${md(L.date)} コメ兵 出品リスト`,
    send: {url: "https://portal-site.komehyo-auction.com/exhibition/auctions", label: "コメ兵の出品登録を開く", how: "大会を選ぶ →「一括出品」→「ファイルを選択」でこのExcelを選び「取込」。バッグと小物は別々のExcelなので、1つずつ取り込んでください。「取込が完了しました」と出たら完了です。同じExcelを2回取り込むと二重登録になります（直すときはサイトの「一括で出品修正する」から）。"},
    row: (it, i, L, b) => { const a = AUC.find(x => x.id === "komehyo"), bag = kindOf(a, it) === "bag", nm = S(it.name).normalize("NFKC");
      const m = bag && /(^|[^A-Za-z0-9])(TTPM|TPM|TGM|BB|PM|MM|GM)(?![A-Za-z0-9])/i.exec(nm), c = v => S(v).replace(/[\r\n]+/g, " ").slice(0, 100), p = num(it.price);
      return [b.eda, shapeOf(a, it), komeBrand(it.brand), c(m ? (nm.slice(0, m.index) + m[1] + nm.slice(m.index + m[0].length)).replace(/\s{2,}/g, " ").trim() || nm : it.name), c(it.model), c(it.serial), m ? m[2].toUpperCase() : "", c(it.material), c(it.color), c(it.line), S(it.damage).replace(/[\r\n]+/g, " ").slice(0, 500), c(S(it.acc).replace(/[、,，・\s]+/g, "/")), p || "", S(it.kanri).replace(/[\r\n]+/g, " ").slice(0, 500)]; },
    fields: ["shape", "line", "model", "color", "material", "serial", "acc", "damage", "kanri"], boxes: "申込箱番（出品登録のあとに出る番号。複数なら 例：12,13）",
    shapes: ["ハンドバッグ","ショルダーバッグ/クロスボディバッグ","トートバッグ","リュック/バックパック","ボディバッグ/ウエストバッグ","クラッチバッグ/ミニバッグ","ビジネスバッグ/セカンドバッグ","キャリーケース/旅行用バッグ",
      "財布/コインケース","チェーンウォレット","ポーチ","キーケース","キーホルダー/チャーム","カードケース/名刺入れ","アクセサリー","アジェンダ","サングラス/アイウェア","ベルト","スカーフ/バンダナ/マフラー","ストール/ショール","化粧ポーチ","ネクタイ","スマホカバー","筆記具","ライター","インテリア/グッズ",
      "アウター","トップス","ボトムス","オールインワン/セットアップ","スーツ","シューズ","時計"],
    itemHint: "コメ兵の必須は「ブランド」と「品名の種類」です（空でも、商品名に「トートバッグ」「長財布」などがあれば自動で決まります）。付属品は必ず書いてください（書いていない物は補償されません）。商品名にはモデル名（例：アルマ、チェーンショルダー）とサイズを入れます。",
    note: "コメ兵の出品の流れ：\n①出品登録サイトで、開催日と商材（時計／バッグ／アパレル）を選び、種類のタブ（バッグ・小物の中古／新品、アパレル・シューズ・ファッション用品）ごとに登録する（「Excelを出力」で作ったExcelを「一括出品」で取り込む。バッグと小物は別々）\n②保存すると申込箱番が出るので、このリストの「＋ 箱番を追加」に、バッグの箱番 → 小物の箱番の順で入れる\n③コメ兵の専用タグに申込箱番と枝番を書いて、1商品に1枚付ける（バッグは持ち手に一重結び、時計は二重結び）\n④サイトの「集荷依頼」で佐川の無料集荷を頼む（伝票は要らない。22時までの申込で翌日）\n⑤入札締切のあと、保留交渉日の17時までに成立・不成立を決める。"
      + "\n\n締切の目安：出品登録は開催日の2週間前の17時、集荷依頼はその翌日の22時（年末年始は早まるので、必ずサイトで確認）。\n商品の内容を直せるのは集荷依頼の前まで。"
      + "\n指値は2,000円以上で、公開されたあとは変えられない。指値なしは売り切り（入札があれば必ず成立）。\nまとめ出品は不可（1番号に1点）。違う商材・違う週の商品を同じ箱に入れるときは、分かるように分けて入れる。",
    links: [{url: "https://portal-site.komehyo-auction.com/exhibition/auctions", label: "📝 コメ兵の出品登録・集荷依頼を開く"},
      {url: "https://biz.komehyo-auction.com/userguide/listing/", label: "📄 コメ兵の出品マニュアル（公式）"},
      {url: "https://biz.komehyo-auction.com/userguide/tag/", label: "🏷 タグの付け方（公式）"}]}),
  Object.assign({}, NOXL, {id: "starbuyers", name: "スターバイヤーズ", hp: "スターバイヤーズ",
    note: "スターバイヤーズの出品の流れ：①オークションサイトで点数と到着日時を予約（目安の出品日が出る）→②事務局の承認メールが来たら、添付の出品リストかExcelに商品名（簡単でOK）・指値を書いてメールで送る（スタート値は事務局が決める）→③リストの番号と同じ番号のタグを商品に付ける（指値・希望がなければタグ不要。Excelに管理番号を書けば自社タグでも可）→④発送伝票に「委託出品〇月〇週目出品分（バッグ）」のように開催日とカテゴリを必ず書く（送料は自社負担・元日は受付なし）。出品基準：時計・バッグ・ブランドジュエリーは落札見込み3万円以上、アクセサリー小物・アパレル・靴・シルバーは1万円以上。財布・ケース類は「アクセサリー小物」、クロムハーツは服・財布・バッグも「シルバーブランド」（ゴローズ・コディサンダーソンは出品不可）。",
    links: [{url: "docs/starbuyers_manual.pdf", label: "📄 スターバイヤーズ出品マニュアル（PDF）"}]}),
  /* JBA。公式「ご出品までの流れ」（ライブ・東京・金沢）・運用規程・出品表フォーマット（バッグ）より（2026-12-30 代表「主にバッグ・時計、ほかの商材の流れも登録」「出品データから出力できるように」）。
     flows＝商材・会場ごとの流れ（閉じた状態で出る）。
     Excelはライブのバッグ大会用。箱番号700〜はルイヴィトン専用で、シートも別（出品表の注意書き）。1シートに箱を上から10行ずつ（B列に箱番号、C列の連番1〜10は雛形のまま） */
  { id: "jba", name: "JBA【バッグ】", hp: "JBA", file: "tpl/jba.xlsx", ext: "xlsx", sheet: JBA_SH[0], first: 8, clear: [],
    boxes: "箱番号（JBAから取得した番号。例：30,701）",
    fields: ["shape", "model", "material", "serial", "acc", "damage", "kanri"], shapeLabel: "商品種別（必須）",
    shapes: ["バッグ","財布","小物","キーケース","サングラス","ベルト･くつ","衣料品","セット物"],
    tableOrder: ["shape", "brand", "model", "name", "material", "acc", "serial", "damage", "price", "kanri"],
    tableLabel: {shape: "商品種別", model: "品番", name: "商品名・色", material: "素材（LVはライン）", serial: "シリアル・刻印・備考", damage: "状態"}, tableWidth: {serial: 160},
    itemHint: "商品名には色も入れます（例：スピーディ30 ブラウン）。素材の欄は、ルイヴィトンならライン（モノグラム・ダミエなど）を入れます。管理番号はExcelに出ません。",
    mail: "maillive@brandauction.jp", subject: L => `${md(L.date)} JBAライブ バッグ大会 出品表（会員No.10375 合同会社ReKiL）`,
    send: {how: "Excelのまま maillive@brandauction.jp へメールに添付して送ってください。"},
    head: (sh, L) => { if(L.date) sh.set("B2", XLd(L.date)); sh.set("C5", 10375); sh.set("G5", "合同会社ReKiL"); },
    splitAlways: true,
    split: async (book, sh0, L, items) => { const a = AUC.find(x => x.id === "jba"), sl = assign(L, items), all = boxList(L.boxes).map(boxVal);
      for(const lv of [false, true]){ const sh = await book.sheet(JBA_SH[+lv]), bx = all.filter(b => jbaLv(b) === lv); a.head(sh, L);
        const used = new Set(), put = (it, p) => { used.add(p); const r = a.first + p; for(const [c, v] of Object.entries(a.row(it))) sh.set(c + r, v); };
        bx.forEach((b, k) => sh.set("B" + (a.first + k * PER), b));
        const rest = []; items.forEach((it, i) => { const s = sl[i], k = s.box === "" ? -1 : bx.indexOf(s.box);
          if(k >= 0 && s.eda >= 1 && s.eda <= PER) put(it, k * PER + s.eda - 1); else if(s.box === "" ? isLv(it) === lv : !all.includes(s.box) && jbaLv(s.box) === lv) rest.push(it); });
        rest.forEach((it, n) => put(it, bx.length * PER + n)); } },
    row: it => { const t = v => S(v).replace(/[\r\n]+/g, " "); return { D: S(it.shape), E: t(it.brand), F: t(it.model), G: t(join(it.name, it.color)),
      H: t(isLv(it) ? it.line || it.material : it.material || it.line), I: S(it.acc).split(/[\/／、,，・\s]+/).filter(Boolean).join("　"), J: t(it.serial), K: t(it.damage), L: num(it.price) }; },
    note: "JBAライブのバッグ大会（毎週木曜）です。\n①公式LINEか電話（076-220-6028、10〜19時）で商材と点数を伝えて箱番号をもらう\n②出品表をメールで送る（「表で入力・Excel」で作れる。時計・宝石は「JBA【時計】」「JBA【宝石】」で別に作る）\n③JBAタグに箱番号と枝番号（1〜10）を書いて付ける\n④発送する\n箱番号700〜はルイヴィトン専用です。商材ごとの締切・送り先は下から開けます。",
    flows: JBA_FLOWS, links: JBA_LINKS },
  jbaTH({ id: "jba_tokei", name: "JBA【時計】", taikai: "時計", sheet: "時計", dest: "Y_jba",
    fields: ["shape", "model", "color", "material", "mech", "weight", "serial", "acc", "damage", "kanri"], shapes: ["時計","小物"], shapeLabel: "品名（空なら「時計」）", shapeAuto: "自動：時計",
    tableOrder: ["shape", "brand", "model", "name", "color", "material", "mech", "weight", "serial", "acc", "damage", "price", "kanri"],
    tableLabel: {shape: "品名", brand: "ブランド名", model: "品番", name: "商品名", color: "文字盤色", material: "ケース/ブレス素材", mech: "機構", weight: "重量", damage: "備考"},
    opts: {material: ["SS","WG/SS","YG/SS","PG/SS","GP/SS","SS/革","GP/革","WG","YG","PG","PT","GP","CE","Ti","SS/ラバー","GP/ラバー","WG/革","PG/革","SV/革","Ti/ラバー","CE/ラバー","アルミ/ラバー"], mech: ["QZ","AT","手巻","ATQZ","ソーラーQZ"]}, accOpts: ["箱","内箱","保証書","日ロレ保","修理明細","OH証","替ベルト","替ベゼル","充電器"],
    itemHint: "不動・電池切れ・部品の不良・現状での出品は備考に書きます。シリアルは記入例では「V番」「ランダム番」のように書きます。管理番号はExcelに出ません。",
    note: "JBAライブの時計大会（月1回・第3月曜）。到着期限は開催日の5日前で、金沢へ送ります。",
    row: it => ({B: S(it.shape) || "時計", C: jt(it.brand), D: jt(it.model), E: jt(join(it.name, it.color)), F: jt(it.material), G: jt(it.mech), H: jn(it.weight), I: jt(it.serial), J: jacc(it.acc), K: jt(it.damage), L: num(it.price)}) }),
  jbaTH({ id: "jba_houseki", name: "JBA【宝石】", taikai: "宝石", sheet: "宝石", dest: "Y_jba_houseki", brandOpt: true,
    fields: ["shape", "material", "ct", "waki", "wakict", "weight", "acc", "damage", "kanri"], shapes: ["リング","ネックレス","ペンダントトップ","ブローチ","ピアス","イヤリング","ブレスレット","バングル","帯留"], shapeLabel: "品名（必須）",
    tableOrder: ["shape", "material", "brand", "name", "ct", "waki", "wakict", "weight", "acc", "damage", "price", "kanri"],
    tableLabel: {shape: "品名", material: "金性", brand: "ブランド名", name: "中石か商品名", ct: "中石のct", waki: "脇石", wakict: "脇石のct", weight: "重量", damage: "備考"},
    opts: {material: ["K18","K18WG","PT900","PT850","K24","K22","K21.6","K20","K14","K10","K9","PT1000","PT950","K18/PT900","K18/K14","PT900/850","K18/PT850","K18WG/PT850","750","585","Pm900","Pm850","Pｔ（金性見た目）","Pm（金性見た目）","18K（金性見た目）"], name: ["ダイヤモンド","ルビー","サファイア","パパラチアサファイア","カラーチェンジサファイア","エメラルド","パール","アクアマリン","アメジスト","アレキサンドライト","オパール","ボルダーオパール","ブラックオパール","オニキス","ガーネット","グロッシュラーガーネット","デマントイドガーネット","スペサルティンガーネット","クォーツ","クリソベリルキャッツアイ","珊瑚","シェル","シトリン","スピネル","スフェーン","タンザナイト","トパーズ","トルマリン","インディゴトルマリン","パライバトルマリン","ルべライトトルマリン","ペリドット","翡翠","ラベンダーヒスイ","ムーンストーン","ラピスラズリ","カメオ","色石"], waki: ["ダイヤモンド","ルビー","サファイア","パパラチアサファイア","カラーチェンジサファイア","エメラルド","パール","アクアマリン","アメジスト","アレキサンドライト","オパール","ボルダーオパール","ブラックオパール","オニキス","ガーネット","グロッシュラーガーネット","デマントイドガーネット","スペサルティンガーネット","クォーツ","クリソベリルキャッツアイ","珊瑚","シェル","シトリン","スピネル","スフェーン","タンザナイト","トパーズ","トルマリン","インディゴトルマリン","パライバトルマリン","ルべライトトルマリン","ペリドット","翡翠","ラベンダーヒスイ","ムーンストーン","ラピスラズリ","カメオ","色石"]}, accOpts: ["中ソ","ソ","GRJソ","GRJ別","中鑑","中別","GIA鑑","GIA別","GRS別","他鑑","他別","箱","内箱","保証書","修理明細","ドライバー"],
    itemHint: "ブランドが空なら、Excelには出品表の選択肢どおり「JEWERLY」（ノーブランド）と入ります。18K・Pmなど純度の表記が無い物は「金性見た目」の扱いです。金性を検査済みなら、備考に「K18保証」のように書きます。",
    note: "JBAライブの宝石大会（月2回・第2と第3月曜）。到着期限は開催日の5日前で、東京へ送ります（バッグ・時計と送り先が違います）。",
    row: it => ({B: jt(it.shape), C: jt(it.material), D: jt(it.brand) || "JEWERLY", E: jt(it.name), F: jn(it.ct), G: jt(it.waki), H: jn(it.wakict), I: jn(it.weight), J: jacc(it.acc), K: jt(it.damage), L: num(it.price)}) }),
  /* リバオク（2026-12-30 代表「マニュアルから確認して」「これ3種類送っておく」）：雛形は公式の最新版3つ（バッグ・時計・ジュエリー）。行だけ60点まで広げた。
     仮番＝アプリの No.（商品に付けるタグの番号）。シートが分かれても重ならない。商品を外しても繰り上げない（pinNo）。
     スタート価格は商品ごとに入れる。入れなければ空のまま（ジュエリーの記入例に「入力がない場合は事務局側で決めます」）。Claudeやアプリで勝手に計算して入れない */
  reva({ id: "revauc", name: "リバオク【バッグ】", taikai: "バッグ大会", file: "tpl/revauc.xlsx", sheet: "【出品リスト】バッグ ", date: "G4", co: "C2", inv: "B5",
    sheets: {betten: "【出品リスト】別展", bag: "【出品リスト】バッグ ", komono: "【出品リスト】財布・小物"}, pick: revaSheet,
    fields: ["model", "color", "material", "serial", "rank", "acc", "damage", "start", "betten", "kanri"],
    tableLabel: {name: "ライン名・モデル名", model: "型番/刻印", color: "色", material: "素材・金具", rank: "商品ランク", damage: "状態（ダメージ）", start: "スタート価格", betten: "別展"},
    betten: "別展を希望する（指値15万円以上の美品が目安）",
    note: "バッグ・財布・小物の大会です。締切は、13日の大会が予約＝前月末・到着＝2日、27日の大会が予約＝14日・到着＝16日。別展・バッグ・財布小物のシートには自動で分かれます。素材の欄に「ラムスキン GD金具」のように書くと、金具だけ「金具」の列に入ります。",
    cells: (it, no) => { const nm = revaName(it.name), [mt, kg] = revaKanagu(it.material);
      return {A: no, B: revaKana(it.brand), C: join(it.line, nm.model), D: nm.shape, E: S(it.color), F: mt, G: kg, H: S(it.model), I: S(it.serial), J: S(it.damage), K: accSp(it.acc), L: it.betten ? "【別展】" : "", M: num(it.start), N: num(it.price), O: S(it.rank), T: no}; } }),
  reva({ id: "revauc_tokei", name: "リバオク【時計】", taikai: "時計大会", file: "tpl/revauc_tokei.xlsx", sheet: "【出品リスト】時計", date: "H4", co: "C2", inv: "B5",
    sheets: {t: "【出品リスト】時計"}, pick: () => "t",
    fields: ["model", "color", "material", "serial", "rank", "acc", "damage", "start", "kanri"],
    tableLabel: {name: "モデル名", color: "文字盤色", material: "素材/駆動", rank: "商品ランク", damage: "備考（瑕疵など）", start: "スタート価格"},
    note: "時計の大会です。締切は、12日の大会が予約＝前月28日・到着＝2日、26日の大会が予約＝12日・到着＝16日（リストの案内の日付。公式サイトでは予約が前月末・14日）。素材/駆動は「SS/AT」のように書きます。ロレックスはシリアルを英字も数字も全部、付属品に保証書の日付も書きます。電池切れ・不動・社外部品・修理歴は必ず備考に書いてください。",
    cells: (it, no) => ({A: no, B: revaKana(it.brand), C: join(it.line, it.name), D: S(it.model), E: S(it.color), F: S(it.material), G: S(it.serial), H: accSp(it.acc), I: num(it.start), J: num(it.price), K: S(it.rank), L: S(it.damage)}) }),
  reva({ id: "revauc_jewelry", name: "リバオク【ジュエリー】", taikai: "ジュエリー大会", file: "tpl/revauc_jewelry.xlsx", sheet: "【出品リスト】ブランドジュエリー", co: "C3", brandOpt: true,
    sheets: {b: "【出品リスト】ブランドジュエリー", n: "【出品リスト】ノーブランドジュエリー"}, pick: it => S(it.brand) ? "b" : "n",
    dates: {b: "K4", n: "G4"},
    fields: ["shape", "line", "material", "color", "weight", "size", "serial", "rank", "acc", "damage", "start", "kanri"],
    tableOrder: ["brand", "name", "shape", "line", "material", "color", "weight", "size", "serial", "acc", "start", "price", "rank", "damage", "kanri"],
    tableLabel: {brand: "ブランド", name: "モデル名／石種", shape: "アイテム", line: "補足", material: "金性", color: "石目", weight: "重量", size: "サイズ", rank: "商品ランク", damage: "備考", start: "スタート価格"},
    itemHint: "ブランドが空の商品は「ノーブランド」のシートに入ります。そのときは商品名の欄に石種（ダイヤ・色石など）を入れてください。",
    note: "ジュエリーの大会です。毎月3日で、締切は予約＝前月21日・到着＝前月23日。ブランドを入れた商品は「ブランド」、空の商品は「ノーブランド」のシートに自動で分かれます。重量は必ず入れてください。色石の種類が分からないときは「色石」と書きます。金性・石目を保証できないときは備考に書いてください。",
    cells: (it, no, k) => k === "b" ? {A: no, B: revaKana(it.brand), C: S(it.name), D: S(it.shape), E: S(it.line), F: S(it.material), G: S(it.color), H: S(it.weight), I: S(it.size), J: S(it.serial), K: accSp(it.acc), L: num(it.start), M: num(it.price), N: S(it.rank), O: S(it.damage)}
      : {A: no, B: S(it.name), C: S(it.shape), D: S(it.material), E: S(it.color), F: S(it.weight), G: accSp(it.acc), H: num(it.start), I: num(it.price), J: S(it.rank), K: join(it.line, it.size && "サイズ" + S(it.size), it.damage)} }),
  /* トレファクオークション（ブランド）。公式ガイドライン（2026-04-01改定）と出品申請書の説明から（2026-12-30 代表）。様式は tpl/trefac.xlsx（公式の「ブランドオークション出品申請書」そのまま。番号1〜105）。
     商品名の欄＝ブランド＋商品名＋型番。返却希望＝再出品日があれば×（翌月にもう一度出す）、無ければ〇。当社用欄は書かない */
  { id: "trefac", name: "トレファク", hp: "トレファク", pinNo: true, file: "tpl/trefac.xlsx", ext: "xlsx", sheet: "出品申請書", first: 22, max: 105, noLabel: "番号",
    clear: [["出品申請書", "B", "K", 22, 126]],
    fields: ["rank", "model", "acc", "damage", "start", "kanri"],
    tableOrder: ["brand", "name", "model", "acc", "damage", "rank", "start", "price", "kanri"], tableLabel: {name: "商品名", damage: "備考", rank: "程度ランク"},
    mail: "", subject: L => `${md(L.date)} トレファクオークション（ブランド） 出品申請書`,
    send: {url: "https://www.tf-auction.com/reservation/exhibit/send?place=2", label: "トレファクの出品申請ページを開く", how: "「ブランド」のタブで箱数と商品点数を入れ、この申請書を選んで「申請する」を押してください。承認メールが届いたら、印刷した申請書を同梱して発送します。"},
    head: (sh, L) => { sh.set("H3", `【　${ymdJa(today())}　】`); sh.set("A5", "【2549　合同会社ReKiL】"); sh.set("E5", "【櫻井　祥貴】"); sh.set("I5", "【090-7515-0197】"); },
    row: (it, i, L) => ({ B: join(it.brand, it.name, it.model), F: S(it.acc).split(/[\/／、,，・\s]+/).filter(Boolean).join("/") || "無し", G: S(it.damage), H: S(it.rank), I: num(it.start), J: num(it.price), K: (L.relist || []).length ? "×" : "〇" }),
    ranks: [["A","未使用品・新品と遜色ない美品"],["AB","使用感が少ない中古品"],["B","中程度の使用感・ダメージ"],["BC","著しい使用感・ダメージ"],["C","著しいダメージ・動作不良など通常使用できない"]],
    relist: {max: 1, text: "トレファクは不落札の再出品が翌月の開催1回だけできます（出品は合計2回まで）。再出品するときは翌月の開催日を入れてください。"},
    note: "トレファク（ブランド）の出品の流れ：毎月第1月曜10時開始。①開催日の10日前までに、サイトの「出品予約 → 発送予約 → ブランド」で箱数・点数を入れ、出品申請書を送る（商品の到着も10日前まで）→②事務局の承認メールが来てから発送（日曜着は不可・申請書を同梱・送料は自社負担・返送は着払い）→③申請書の番号と商品が分かるようにする。セット商品は「財布○点セット」と書いて1つにまとめて梱包。スタート金額・指値は空なら事務局が決める。保留交渉・売り切り交渉は無し。Excelの返却希望は、再出品日を入れたリストは「×」、無ければ「〇」になります。時計は動作確認をして、できないものは備考に「動作保証なし」か「ジャンク品」。",
    links: [{url: "https://www.tf-auction.com/reservation/exhibit/send?place=2", label: "📝 トレファクの出品申請ページを開く"}, {url: "https://www.tf-auction.com/guideline/brand", label: "📄 トレファクの出品ルール（公式）"}] },
  /* ヤフオク（2026-12-25 代表）：1つの出品に何点か入れるまとめ出品がある。yurl（出品ページのURL）か yname（出品名）が同じ商品＝同じ出品 */
  Object.assign({}, NOXL, {id: "yahoo", name: "ヤフオク", hp: "ヤフオク", yahoo: true, noPrice: true, noName: true, fields: ["yurl", "kanri"], pdfHide: ["rank", "accdmg"],   /* 指値・商品名・出品名・ランク・型番・付属品・ダメージの欄は出さない（2026-12-28 代表） */
    note: "終了日ごとに1つのリストを作り、商品を1点ずつ入れます。まとめ出品は、同じ「出品ページのURL」を入れた商品が1つの出品にまとまります。メルカリのリンクを入れると「メルカリ再出品」にも出品ごとに並びます。"})
);
function XLd(iso){ const t = Date.parse(iso + "T00:00:00Z"); return Math.round(t/864e5) + 25569; }

/* 雛形に書き込んでファイルを作る */
async function build(L, items, env, tplData, part){
  const a = AUC.find(x => x.id === L.auction); if(a.csv) return monoCsv(L, items); const book = await env.XL.Book.open(tplData, env);
  for(const [sn, c1, c2, r1, r2] of a.clear){ const sh = await book.sheet(sn); sh.clear(c1, c2, r1, r2); }
  const sh = await book.sheet(a.sheet);
  if(a.head) a.head(sh, L, items.length);
  /* 種類ごとのExcel（コメ兵）：その種類の商品だけを上から詰めて書く。枝番は箱が決まっていればその番号、まだなら10点ごとに1〜10 */
  if(a.kinds){ const pt = part || parts(L, items)[0], sl = assign(L, items); let n = 0;
    order(L, items, sl).filter(j => kindOf(a, items[j]) === pt.key).forEach(j => { const v = a.row(items[j], n, L, {eda: sl[j].box !== "" ? sl[j].eda : n % PER + 1}); [...pt.cols].forEach((c, k) => sh.set(c + (a.first + n), v[k])); n++; });
    return book; }
  if(!items.length && canFix(a) && boxList(L.boxes).length && a.blankRow){
    let r = a.first; for(const bx of boxList(L.boxes).map(boxVal)) for(let e = 1; e <= PER; e++){ for(const [c, v] of Object.entries(a.blankRow(bx, e))) sh.set(c + r, v, {keepFormula: true}); r++; }
    return book; }
  if(a.split && (a.splitAlways || apreBoxes(L).length)){ await a.split(book, sh, L, items); return book; }
  /* 入力した位置のまま出す（間の行を詰めない。代表の指示 2026-12-09「1-3に入れたら2は空けて3に」）
     箱番のあるオークション：箱ごとに10行（枝番1〜10）の決まった行に入れる。箱番のないオークション：表の行（it.row）のまま */
  const slots = assign(L, items), put = (j, p) => { const r = a.first + p; const cells = a.row(items[j], p, L, slots[j]);
    for(const [c, v] of Object.entries(cells)) sh.set(c + r, v, {keepFormula: !(a.overwrite || []).includes(c)}); };
  if(canFix(a)){ const list = boxList(L.boxes).map(bvOf(L)), rest = [];
    if(a.blankRow) list.forEach((bx, k) => { for(let e = 1; e <= PER; e++) for(const [c, v] of Object.entries(a.blankRow(bx, e))) sh.set(c + (a.first + k * PER + e - 1), v, {keepFormula: true}); });
    order(L, items, slots).forEach(j => { const s = slots[j], k = list.indexOf(s.box); if(k >= 0 && s.eda >= 1 && s.eda <= PER) put(j, k * PER + s.eda - 1); else rest.push(j); });
    rest.forEach((j, n) => put(j, list.length * PER + n)); }
  else posOf(items).forEach((p, j) => put(j, p));
  return book;
}
/* 出す前の確認 */
function check(L, items){
  const a = AUC.find(x => x.id === L.auction), w = [];
  if(!items.length) w.push(a.blankRow && boxList(L.boxes).length ? "商品が1件もありません（出品者ID・箱番・枝番1〜10だけ入ったExcelになります）" : "商品が1件もありません");
  const np = items.filter(i => num(i.price) === "").length; if(np && !a.noXl) w.push(`指値が空の商品が${np}件あります`);
  if(a.aucnet){ const nu = items.filter(i => !S(i.uke)).length; if(nu && items.length && L.status === "toroku") w.push(`オークネットの受付番号が未入力の商品が${nu}件あります`);
    const nl = items.filter(i => !S(i.line) || !S(i.shape)).length; if(nl) w.push(`ライン/タイプか形状が空の商品が${nl}件あります`); }
  const nb = items.filter(i => !S(i.brand)).length; if(nb && !a.noBrand && !a.brandOpt) w.push(`ブランドが空の商品が${nb}件あります`);
  if(a.tracking && !S(L.tracking)) w.push(a.id.startsWith("eco") ? "追跡番号がまだ入っていません（Excelの追跡番号欄は空欄で作るので、手で入れてください）" : "配送業者の追跡番号が入っていません（必須）");
  if(canFix(a) && items.length){ const sl = assign(L, items), list = boxList(L.boxes).map(bvOf(L));
    const nb = sl.filter(x => x.box === "").length; if(list.length && nb) w.push(`箱番が足りません（${nb}点に箱番が付いていません。箱番を追加してください）`);
    const seen = new Map(), dup = new Set(); sl.forEach(x => { if(x.box === "") return; const k = slotKey(x.box, x.eda); if(seen.has(k)) dup.add(`${x.box}-${x.eda}`); seen.set(k, 1); });
    if(dup.size) w.push(`箱番が重複しています：${[...dup].join("・")}`);
    const out = [...new Set(sl.filter(x => x.fixed && !list.includes(x.box)).map(x => x.box))]; if(out.length) w.push(`リストの箱番にない箱を指定した商品があります：${out.join("・")}`);
    const over = sl.filter(x => x.fixed && x.eda > PER).length; if(over) w.push(`枝番が${PER}を超えている商品が${over}件あります`); }
  if(a.id === "monobank" && items.length){ const sl = assign(L, items), kind = new Map();
    if(!boxList(L.boxes).length) w.push("箱番が空です。予約した番号か、1から順の番号を入れてください");
    sl.forEach((x, i) => { if(x.box === "") return; const k = monoCat(items[i]).split(">")[0]; (kind.get(x.box) || kind.set(x.box, new Set()).get(x.box)).add(k); });
    const mix = [...kind].filter(([, v]) => v.size > 1).map(([b]) => b); if(mix.length) w.push(`バッグ・小物・衣類が混ざっている箱があります：${mix.join("・")}（箱を分けてください）`);
    const bad = items.filter(i => { const p = num(i.price); return p !== "" && p !== 0 && (p < 1000 || p % 500); }).length; if(bad) w.push(`指値が1,000円未満か500円単位でない商品が${bad}件あります`);
    const nx = items.filter(i => !S(i.name)).length; if(nx) w.push(`商品名が空の商品が${nx}件あります`);
    const ng = [...new Set(items.flatMap(i => sjisNg(monoRow(i, {}).join(""))))]; if(ng.length) w.push(`CSVで使えない文字は「?」になります：${ng.join(" ")}`); }
  if(a.id === "jwa"){ const lo = items.filter(i => num(i.price) !== "" && num(i.price) < 50000).length; if(lo) w.push(`指値が50,000円未満の商品が${lo}件あります（JWAは50,000円以上が目安）`); }
  if(a.kinds && items.length){ const no = items.filter(i => !shapeOf(a, i)).length, ot = items.filter(i => shapeOf(a, i) && kindOf(a, i) === "etc").length;
    if(no) w.push(`品名の種類が決まらない商品が${no}件あります（Excelに入りません。選んでください）`); if(ot) w.push(`バッグ・小物の種類ではない商品が${ot}件あります（Excelに入りません。アパレル・時計は雛形がまだありません）`);
    const lo = items.filter(i => num(i.price) > 0 && num(i.price) < 2000).length; if(lo) w.push(`指値が2,000円未満の商品が${lo}件あります（コメ兵は2,000円から）`);
    const uk = items.filter(i => !(num(i.price) > 0)).length; if(uk) w.push(`指値が空か0の商品が${uk}件あります。コメ兵では「売り切り」になり、いくらの入札でも必ず成立します`);
    if(boxList(L.boxes).length) w.push("箱番が入っています。もうコメ兵に登録済みなら、このExcelを取り込むと二重登録になります"); }
  if(a.id === "penguin"){ const lo = items.filter(i => num(i.price) !== "" && num(i.price) < (penCat(i) === PEN_CATS[3] ? 10000 : 50000)).length; if(lo) w.push(`指値がペンギンの下限より低い商品が${lo}件あります（バッグ・財布／時計／ジュエリーは50,000円以上、アパレル・シューズは10,000円以上）`); }
  if(a.id === "prime"){ const o = items.filter(i => S(i.brand) && primeBrand(i.brand).other).map(i => S(i.brand)); if(o.length) w.push(`プライムの一覧にないブランドは「その他」で出します：${[...new Set(o)].join("・")}`); }
  if(a.reva && items.length){ const cnt = (f, t) => { const n = items.filter(f).length; if(n) w.push(t.replace("○", n)); };
    cnt(i => num(i.price) !== "" && num(i.price) < 10000, "指値が10,000円未満の商品が○件あります（リバオクは10,000円から）");
    cnt(i => !S(i.rank), "商品ランクが空の商品が○件あります（リバオクは全項目の記入が必要）");
    cnt(i => num(i.start) === "", a.id === "revauc_jewelry" ? "スタート価格が空の商品が○件あります（空のままなら事務局が決めます）" : "スタート価格が空の商品が○件あります（リバオクは全項目の記入が必要）");
    cnt(i => num(i.start) !== "" && num(i.price) !== "" && num(i.start) > num(i.price), "スタート価格が指値より高い商品が○件あります");
    cnt(i => { const p = num(i.start); return p !== "" && p % (p >= 200000 ? 10000 : 1000); }, "スタート価格の単位が合わない商品が○件あります（20万円以上は1万円単位、20万円未満は千円単位）");
    const en = [...new Set(items.map(i => revaKana(i.brand)).filter(b => /[A-Za-z]/.test(b)))]; if(en.length) w.push(`カタカナに直せないブランドがあります：${en.join("・")}（リバオクはカタカナで記入。Excelで直してください）`);
    if(a.id === "revauc_jewelry") cnt(i => !S(i.weight), "重量が空の商品が○件あります（ジュエリーは必須）"); }
  if(a.id === "trefac"){ const o = items.filter(i => num(i.start) !== "" && num(i.price) !== "" && num(i.start) > num(i.price)).length; if(o) w.push(`スタート金額が指値より高い商品が${o}件あります`);
    const nr = items.filter(i => !S(i.rank)).length; if(nr) w.push(`程度ランクが空の商品が${nr}件あります`);
    const d = L.date && new Date(L.date + "T00:00:00"); if(d && (d.getDay() !== 1 || d.getDate() > 7)) w.push("開催日が第1月曜ではありません（トレファクのブランドは毎月第1月曜）"); }
  if(a.jbaTH && items.length){ const cnt = (f, t) => { const n = items.filter(f).length; if(n) w.push(t.replace("○", n)); };
    cnt(i => { const p = num(i.price); return p !== "" && p > 0 && p < 10000; }, "指値が10,000円未満の商品が○件あります（JBAは1万円から）");
    if(items.some(i => { const p = num(i.price); return p === "" || p === 0; })) w.push("指値が空・0円の商品は、ついた金額で売れます");
    if(a.id === "jba_houseki"){ cnt(i => !S(i.shape), "品名（リングなど）が空の商品が○件あります"); cnt(i => !S(i.material), "金性が空の商品が○件あります"); cnt(i => !S(i.weight), "重量が空の商品が○件あります"); }
    if(!boxList(L.boxes).length) w.push("箱番号がまだ入っていません");
    if(L.date && new Date(L.date + "T00:00:00").getDay() !== 1) w.push(`JBAライブの${a.taikai}大会は月曜です。開催日を確かめてください`); }
  if(a.id === "jba"){ const pr = items.map(i => num(i.price)), lo = pr.filter(p => p !== "" && p > 0 && p < 10000).length; if(lo) w.push(`指値が10,000円未満の商品が${lo}件あります（JBAは1万円から）`);
    if(pr.some(p => p === "" || p === 0)) w.push("指値が空・0円の商品は、ついた金額で売れます");
    const ns = items.filter(i => !S(i.shape)).length; if(ns) w.push(`商品種別が空の商品が${ns}件あります`);
    if(items.length && !boxList(L.boxes).length) w.push("箱番号がまだ入っていません");
    const bad = assign(L, items).filter((x, i) => x.box !== "" && jbaLv(x.box) !== isLv(items[i])).length; if(bad) w.push(`箱番号の合わない商品が${bad}件あります（700番台〜はルイヴィトン専用）`);
    if(L.date && new Date(L.date + "T00:00:00").getDay() !== 4) w.push("このExcelは木曜のバッグ大会用です（時計・宝石は「JBA【時計】」「JBA【宝石】」を選びます。東京会場・金沢会場は別の出品表）"); }
  if(a.max && items.length > a.max) w.push(`この雛形は${a.max}点までです`);
  return w;
}
/* ヤフオク：出品ID・同じ出品かどうかの印 */
const yahooId = u => { const m = /auction\/([a-z]?\d{8,12})/i.exec(S(u).normalize("NFKC")) || /^([a-z]?\d{8,12})$/i.exec(S(u).normalize("NFKC")); return m ? m[1].toLowerCase() : ""; };
/* 出品名だけの商品も、同じ出品名でURLのある商品があれば同じ出品とみなす。返り値は items と同じ並びの {key, id, name} */
function yahooGroups(items){ const byName = {}; items.forEach(it => { const id = yahooId(it.yurl), n = S(it.yname); if(id && n && !byName[n]) byName[n] = id; });
  const nameOf = {}; items.forEach(it => { const n = S(it.yname), id = yahooId(it.yurl) || byName[n] || ""; if(id && n && !nameOf[id]) nameOf[id] = n; });
  return items.map((it, i) => { const n = S(it.yname), id = yahooId(it.yurl) || byName[n] || ""; return {key: id || (n ? "n:" + n : "i:" + i), id, name: n || nameOf[id] || ""}; }); }
/* ヤフオクの番号（2026-12-29 代表「これ別々の出品だからね」）：出品ごとに 1 から。g＝何番目の出品、k＝その中の何点目、c＝その出品の点数、f＝その出品の最初の商品 */
function yahooNos(items){ const gs = yahooGroups(items), O = new Map(); const R = gs.map((x, i) => { let o = O.get(x.key); if(!o) O.set(x.key, o = {g: O.size + 1, c: 0, f: i}); return {...x, o, g: o.g, f: o.f, k: ++o.c}; }); return R.map(({o, ...x}) => ({...x, c: o.c})); }
/* ---- 開催日と再出品日を「回」に分ける（2026-12-25 代表「25の不落札は流れにして再出品へ、27の不落札は戻りに。別日で売上入力するから分けて」） ----
   商品の res＝今の結果（sold/back/relist）、rd＝その結果が出た回の日付（無ければ1回目）。res=relist・rd=12/25 なら「12/25に流れて、次の回へ」。
   ある回に出ている商品＝1回目は全部、2回目からは前の回で流れた商品だけ（前の回で落札・戻りになった商品は入らない） */
const rounds = L => [...new Set([S(L.date), ...(L.relist || []).filter(d => d > S(L.date))])].filter(Boolean).sort();
const rdOf = (L, it) => S(it.rd) || S(L.date);
const nextRound = (L, d) => rounds(L).find(x => x > d) || "";
/* その回での結果："sold"｜"back"｜"flow"（流れて次の回へ）｜""（まだ）｜null（この回には出ていない） */
function roundRes(L, it, d){ const first = d === rounds(L)[0], r = it.res || "", rd = rdOf(L, it); if(!r) return first ? "" : null;
  if(d < rd) return "flow"; if(d === rd) return r === "relist" ? "flow" : r; return r === "relist" && nextRound(L, rd) === d ? "" : null; }
/* 流れたときの結果：次の回があれば再出品、最後の回なら戻り */
const flowRes = (L, d) => nextRound(L, d) ? "relist" : "back";
/* 精算書の日付に一番近い回 */
const nearRound = (L, d) => rounds(L).map(x => [Math.abs(Date.parse(x) - Date.parse(d)), x]).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))[0]?.[1] || S(L.date);
/* 再出品日を後から変える・足す（from=""）・外す（to=""）（2026-12-25 代表）。L を書き換える。だめなときは何も変えずに {err}。
   その日の結果が入っていれば結果の日付（rd）も一緒に動かす。外して次の回が無くなった「流れ」の商品は「戻り」（toBack 点）。確認だけなら dry */
function moveRound(L, from, to, dry){
  const its = L.items || [], rs = rounds(L), has = !!from && its.some(it => it.res && S(it.rd) === from), jp = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const last = its.reduce((m, it) => it.res && S(it.rd) !== from && rdOf(L, it) > m ? rdOf(L, it) : m, S(L.date));
  if(to){
    if(to <= S(L.date)) return {err: `再出品日は開催日（${jp(L.date)}）より後の日にしてください`};
    if(to !== from && rs.includes(to)) return {err: `${jp(to)}はもう再出品日に入っています`};
    if(has){ const k = rs.indexOf(from), nx = rs[k + 1] || ""; if(to <= rs[k - 1] || (nx && to >= nx)) return {err: `${jp(from)}の結果が入っているので、${jp(rs[k - 1])}より後${nx ? `・${jp(nx)}より前` : ""}の日にしてください`}; }
    else if(to <= last) return {err: `${jp(last)}の結果がもう入っているので、それより後の日にしてください`};
  } else if(has) return {err: `${jp(from)}の結果が入っているので外せません`};
  const relist = [...new Set((L.relist || []).filter(d => d !== from).concat(to || []))].sort(), after = {date: L.date, relist};
  const lost = to ? [] : its.filter(it => it.res === "relist" && !nextRound(after, rdOf(L, it)));
  if(dry) return {toBack: lost.length};
  L.relist = relist; lost.forEach(it => { it.res = "back"; });
  if(has){ its.forEach(it => { if(S(it.rd) === from) it.rd = to; }); if(L.relistDone) L.relistDone = L.relistDone.map(d => d === from ? to : d); L.relistOld = [...new Set([...(L.relistOld || []), from])]; }
  return {toBack: lost.length}; }
const API = {kindOf, shapeOf, parts, penCat, monoCat, monoCsv, sjisNg, noOf, pinRows, isRow, moveRound, rounds, rdOf, nextRound, roundRes, flowRes, nearRound, yahooId, yahooGroups, yahooNos, reqDay, posOf, PRIME_BRANDS, apreBoxes, apreBox, AUC, DRIVE, build, check, primeBrand, boxOf, md, assign, order, canFix, boxVal, slotKey, PER};
if(typeof module !== "undefined") module.exports = API; else root.AUCS = API;
})(this);
