/**
 * 長期在庫の「販売中のページ」（2026/12/29 代表「どこで販売していて、その商品ページに飛べるように」）
 * 在庫/売上管理シートに付いている Apps Script の「出品ページ.gs」の控え。1時間ごとの自動更新（rekilAutoUpdateSales）から動く。
 *
 * 隠しシート「出品ページ」に、出品中の商品 → 販売先・URL・値段・確かさ を書く。商品リストには何も書かない。
 * 見つけ方（上から順。1つの出品は1つの商品にだけ付ける）
 *   番号一致　　 ：eBayの Item No. の後ろの番号＝商品リストの管理番号
 *   仕入先が一致 ：Item No. の頭（D261017＝大吉261017）＝仕入先で、商品名も合う
 *   たぶん　　　 ：商品名だけで1つに決まった物。人が見て確かめる（番号としては保存しない）
 *   どれも無い時は、自分のメルカリのお店をブランドと種類で探すリンクを出す
 * もと：GitHub の ebaylist/data.json・heibai/mercari.json、「ReKiL 出品データ」の __pageseb・__pagesmc・__pages・__sold・__teishi（読むだけ）
 */
/* 在庫（商品リスト）の商品名と、出品中のタイトルを見くらべる部品。長期在庫の「販売中のページ」で使う（在庫シートの Apps Script にも同じ物を入れる）
   商品名だけで見つけた物は、必ず「たぶん」と出す（番号で確かめた物と区別する）。1つに決まらない物は出さない */
var RekilMatch = (function(){
  var B = [["LOUISVUITTON","ルイヴィトン","ルイビトン","ヴィトン","VUITTON"],["CHANEL","シャネル"],["HERMES","エルメス"],["GUCCI","グッチ"],["PRADA","プラダ"],["MIUMIU","ミュウミュウ","ミュウミユウ"],["DIOR","ディオール"],["CELINE","セリーヌ"],["FENDI","フェンディ"],["LOEWE","ロエベ"],["SAINTLAURENT","サンローラン","YSL"],["BOTTEGA","ボッテガ"],["BALENCIAGA","バレンシアガ"],["GOYARD","ゴヤール"],["BURBERRY","バーバリー","BURBERRYS"],["FERRAGAMO","フェラガモ"],["COACH","コーチ"],["CHLOE","クロエ"],["GIVENCHY","ジバンシ"],["VALENTINO","ヴァレンティノ","バレンティノ","バレンチノ"],["CARTIER","カルティエ"],["BVLGARI","ブルガリ"],["TIFFANY","ティファニー"],["OMEGA","オメガ"],["MONCLER","モンクレール"],["CANADAGOOSE","カナダグース"],["TATRAS","タトラス"],["NORTHFACE","ノースフェイス"],["PATAGONIA","パタゴニア"],["GARCONS","ギャルソン"],["ARMANI","アルマーニ"],["MCM"],["VIVIENNE","ヴィヴィアン","ビビアン"],["TORYBURCH","トリーバーチ"],["LOUBOUTIN","ルブタン"],["JIMMYCHOO","ジミーチュ"],["ETRO","エトロ"],["MARCJACOBS","マークジェイコブス"],["MARGIELA","マルジェラ"],["MAXMARA","マックスマーラ"],["TOD'S","トッズ","TODS"],["GABBANA","ドルチェ","ドルガバ"],["VERSACE","ヴェルサーチ","ベルサーチ"],["ACNE","アクネ"],["SACAI","サカイ"],["MULBERRY","マルベリー"],["STELLA","ステラ"],["JILSANDER","ジルサンダー"],["MARNI","マルニ"],["RALPHLAUREN","ラルフローレン"],["OFFWHITE","オフホワイト"],["LANVIN","ランバン"],["MONTBLANC","モンブラン"],["FELISI","フェリージ"],["BISONTE","ビゾンテ"],["HUNTINGWORLD","ハンティングワールド"],["TOCCA","トッカ"],["AURALEE","オーラリー"],["MINAPERHONEN","ミナペルホネン"],["STONEISLAND","ストーンアイランド"],["MIKIMOTO","ミキモト"],["ALDEN","オールデン"],["GOLDENGOOSE","ゴールデングース"],["MADISONBLUE","マディソンブルー"],["FOXEY","フォクシー"],["ISSEYMIYAKE","イッセイミヤケ","PLEATSPLEASE","プリーツプリーズ"],["YOHJI","ヨウジ"],["DELVAUX","デルヴォー"],["VALEXTRA","ヴァレクストラ"],["ZANELLATO","ザネラート"],["TRADITIONALWEATHERWEAR","トラディショナルウェザーウェア"],["MACKINTOSH","マッキントッシュ"],["HERNO","ヘルノ"],["AGNES","アニエス"],["UNITEDARROWS","ユナイテッドアローズ"],["DRAGON","ドラゴン"],["SERAPIAN","セラピアン"],["HALLIBURTON","ハリバートン"],["LESPORTSAC","レスポートサック"],["DAMIER"].slice(1)].filter(function(x){return x.length;});
  // 種類（上から順に調べる）。[大きな種類, 細かい種類, 言葉…]
  var C = [["wallet","","財布","ウォレット","コインケース","小銭入れ","キーケース","カードケース","パスケース","名刺入れ","手帳","WALLET","KEYCASE","コンパクト財布"],
    ["shoe","boots","ブーツ","BOOT"],["shoe","sandal","サンダル","ミュール","SANDAL","エスパドリーユ","サボ"],["shoe","sneaker","スニーカー","SNEAKER"],["shoe","loafer","ローファー","モカシン","LOAFER","モカシューズ"],["shoe","pumps","パンプス","バレエ","フラットシューズ","PUMPS","ヒール"],["shoe","","シューズ","革靴","スリッポン"],
    ["scarf","","スカーフ","ツイリー","SCARF","カレ"],["muffler","","マフラー","ストール","ショール"],["tie","","ネクタイ"],["neck","","ネックレス","ペンダント","チョーカー"],["ring","","リング","指輪"],["pierce","","ピアス","イヤリング"],["wrist","","ブレスレット","バングル"],["brooch","","ブローチ"],["hair","","ヘアクリップ","バレッタ","カチューシャ","シュシュ","ヘアゴム"],["watch","","時計","ウォッチ"],["glass","","サングラス","メガネ","眼鏡"],["hat","","帽子","キャップ","ハット","ニット帽"],["glove","","グローブ","手袋"],["charm","","チャーム","キーホルダー","キーリング"],
    ["bag","","バッグ","トート","ショルダー","ポーチ","ポシェット","リュック","ボストン","ブリーフケース","キャリーケース","スーツケース","BAG","POUCH","HANDBAG","ハンドバック","BAGUETTE","BACKPACK"],
    ["wear","down","ダウン"],["wear","coat","コート"],["wear","knit","ニット","セーター","カーディガン"],["wear","onepiece","ワンピース","ドレス"],["wear","skirt","スカート"],["wear","pants","パンツ","デニムパンツ","スラックス","ジーンズ"],["wear","tee","Tシャツ","カットソー","ポロシャツ"],["wear","shirt","ブラウス","シャツ"],["wear","sweat","スウェット","パーカー","フリース"],["wear","jacket","ジャケット","ブルゾン","ブレザー"],["belt","","ベルト"]];
  var COL = [["黒","ブラック","BLK","BLACK"],["白","ホワイト","WHITE","アイボリー","クリーム","IVORY"],["茶","ブラウン","BRW","BROWN","キャメル","ベージュ","BEIGE","モカ","TAN"],["赤","レッド","RED","ボルドー","ワイン","BURGUNDY"],["青","ブルー","ネイビー","BLUE","NAVY","NVY"],["緑","グリーン","カーキ","GREEN","KHAKI","オリーブ"],["桃","ピンク","PINK"],["黄","イエロー","YELLOW","オレンジ","ORANGE"],["紫","パープル","PURPLE"],["灰","グレー","GRY","GRAY","GREY","シルバー","SILVER"],["金","ゴールド","GOLD"]];
  // 英語のタイトル（eBay）の言葉 → 日本語
  var EJ = {SHOULDER:"ショルダー",TOTE:"トート",HANDBAG:"ハンドバッグ",BOSTON:"ボストン",DUFFLE:"ボストン",MONOGRAM:"モノグラム",DAMIER:"ダミエ",SPEEDY:"スピーディ",PAPILLON:"パピオン",NEVERFULL:"ネヴァーフル",TROTTER:"トロッター",SADDLE:"サドル",INTRECCIATO:"イントレチャート",CHAIN:"チェーン",NYLON:"ナイロン",CANVAS:"キャンバス",LEATHER:"レザー",SUEDE:"スエード",DENIM:"デニム",EPI:"エピ",VERNIS:"ヴェルニ",BAMBOO:"バンブー",JACKIE:"ジャッキー",HORSEBIT:"ホースビット",SHERRY:"シェリー",ZUCCA:"ズッカ",ZUCCHINO:"ズッキーノ",BAGUETTE:"バゲット",MAMMA:"マンマ",PADDINGTON:"パディントン",CITY:"シティ",AMAZONA:"アマソナ",ANAGRAM:"アナグラム",FLAMENCO:"フラメンコ",TRIOMPHE:"トリオンフ",MACADAM:"マカダム",LUGGAGE:"ラゲージ",HOBO:"ホーボー",MATELASSE:"マトラッセ",QUILTED:"キルティング",CAVIAR:"キャビア",POCHETTE:"ポシェット",ACCESSOIRES:"アクセサリ",ALMA:"アルマ",NOE:"ノエ",BUSINESS:"ビジネス",BRIEFCASE:"ビジネス",BACKPACK:"リュック",POUCH:"ポーチ",GLAM:"グラム",SLAM:"スラム","5AC":"5AC",NOVA:"ノバ",CHECK:"チェック",SIGNATURE:"シグネチャー",ERGO:"エルゴ",STRAW:"ストロー",SMALL:"スモール",MINI:"ミニ",LARGE:"ラージ",TURNLOCK:"ターンロック",ROMANTIQUE:"ロマンティック",HARDCORE:"ハードコア",CADENA:"カデナ",CABAT:"カバ",GARDA:"ガルダ",CAMPANA:"カンパーナ",LOLITA:"ロリータ",LOOPING:"ルーピング",TROUVILLE:"トゥルーヴィル",DEAUVILLE:"ドーヴィル",BATIGNOLLES:"バティニョール",MANHATTAN:"マンハッタン",SAUMUR:"ソミュール",TROCADERO:"トロカデロ",CARTOUCHIERE:"カルトシエール",CABAS:"カバ",PIANO:"ピアノ",MEZZO:"メッツォ",VAVIN:"ヴァヴァン",BUCKET:"バケット",DRAWSTRING:"巾着",TRAVEL:"トラベル",SAC:"サック",DEPECHES:"デペッシュ",GABRIELLE:"ガブリエル",PARIS:"パリ",BIARRITZ:"ビアリッツ",CAMBON:"カンボン",PATENT:"エナメル",WOOL:"ウール",PLATE:"プレート",TRIANGLE:"三角",WOC:"ウォレット"};
  var STOP = {"美品":1,"良品":1,"新品":1,"未使用":1,"VINTAGE":1,"Y2K":1,"ロゴ":1,"LOGO":1,"ARCHIVE":1,"BAG":1,"WITH":1,"AND":1,"メンズ":1,"レディース":1,"高級":1,"人気":1,"正規":1,"極美品":1,"別注":1,"現行":1,"WAY":1,"2WAY":1};
  var nz = function(s){ return String(s == null ? "" : s).normalize("NFKC").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").replace(/ヴィンテージ/g, " ").replace(/ヴ(?=[ァィェォ])/g, "ヴ"); }, sq = function(s){ return s.replace(/[\s・･&\-_.\/()【】\[\],'’]/g, ""); };
  var hit = function(T, q){ return T.some(function(w){ return q.indexOf(w) >= 0; }); };
  function prep(t){ var n = nz(t), q = sq(n), o = {q:q, tk:[]};
    o.b = B.map(function(x, i){ return hit(x.map(sq), q) ? i : -1; }).filter(function(i){ return i >= 0; });
    var c = C.filter(function(x){ return hit(x.slice(2), q); }); o.c = c.length ? c[0][0] : ""; o.s = c.filter(function(x){ return x[0] === o.c && x[1]; }).map(function(x){ return x[1]; });
    var qc = q.replace(/ゴールド金具|シルバー金具|シルバー925|ゴールデン|カードケース/g, ""); o.col = COL.map(function(x, i){ return hit(x, qc) ? i : -1; }).filter(function(i){ return i >= 0; });
    o.no = (n.replace(/[^A-Z0-9 ]/g, " ").match(/[A-Z]*\d[A-Z0-9]{3,}/g) || []).concat(sq(n).match(/[A-Z]{0,3}\d{4,}[A-Z0-9]*/g) || []).filter(function(x){ return !/^20[012]\d/.test(x); });
    n.replace(/[【】\[\]\/,]/g, " ").split(/\s+/).forEach(function(w){ if(EJ[w]) w = EJ[w]; w = sq(w); if(w.length < 2 || STOP[w] || /^\d+(\.\d+)?(CM)?$/.test(w) && !/^(25|30|35|40)$/.test(w) || B.some(function(x){ return x.map(sq).indexOf(w) >= 0; })) return; if(o.tk.indexOf(w) < 0) o.tk.push(w); });
    return o; }
  // 出品の言葉のめずらしさ（どこにでもある言葉は軽く）
  function weigh(L){ var df = {}; L.forEach(function(x){ x.o.tk.forEach(function(w){ df[w] = (df[w] || 0) + 1; }); }); var N = L.length; return function(w){ return Math.log((N + 1) / ((df[w] || 0) + 1)); }; }
  function score(a, x, wt){ // a＝在庫 x＝出品
    if(!a.b.length || !x.b.some(function(i){ return a.b.indexOf(i) >= 0; })) return -9;
    if(a.c && x.c && a.c !== x.c) return -9;
    var s = 0, n = 0;
    if(a.s.length && x.s.length && !a.s.some(function(k){ return x.s.indexOf(k) >= 0; })) return -9; else if(a.s.length && x.s.length) s += 1;
    if(a.col.length && x.col.length) { if(a.col.some(function(k){ return x.col.indexOf(k) >= 0; })) s += 1.5; else return -9; }
    var no = a.no.some(function(k){ return x.o_q.indexOf(k) >= 0; }) || x.no.some(function(k){ return a.q.indexOf(k) >= 0; }); if(no) s += 8; else if(a.no.length && x.no.length) s -= 1;
    x.tk.forEach(function(w){ if(a.q.indexOf(w) >= 0){ s += wt(w); n++; } else s -= 0.35 * Math.min(wt(w), 4) * (/[ァ-ヺ一-龠]/.test(w) ? 1 : 0.4); });
    return {s:s, n:n, no:no}; }
  // 自分のお店を探す時の言葉（ブランドの日本語名＋種類）
  function word(t){ var o = prep(t), J = o.b.length ? B[o.b[0]].filter(function(x){ return /[ァ-ヺ]/.test(x); })[0] || B[o.b[0]][0] : "", c = C.filter(function(x){ return x[0] === o.c && (!o.s.length || o.s.indexOf(x[1]) >= 0) && hit(x.slice(2), o.q); })[0]; return J ? J + (c ? " " + c.slice(2).filter(function(w){ return o.q.indexOf(w) >= 0; })[0] : "") : nz(t).slice(0, 14).trim(); }
  return {word:word, prep:prep, weigh:weigh, score:score, nz:nz};
})();

const PAGE_SHEET = '出品ページ', PAGE_SRC = '1q8VQpCiC3a3_kQE5APNlxsGI5AGczCeIKjCyD9fLn6U', PAGE_GIT = 'https://raw.githubusercontent.com/shouki1103/rekil-stock/main/';
const PAGE_HEAD = {'大吉': 'D', 'オークネット': 'O', 'エコリング': 'E', 'アプレ': 'A', 'プライム': 'P', 'コメ兵': 'K', 'スターバイヤーズ': 'S', 'モノバンク': 'M', '浜屋': 'H', 'JWA': 'JWA', 'JBA': 'JBA', 'JDS': 'JDS'};

function rekilPageLot_(shop) { const m = /^(.+?)(\d{3,6})回?$/.exec(String(shop).normalize('NFKC').trim()); return m && PAGE_HEAD[m[1]] ? PAGE_HEAD[m[1]] + m[2] : ''; }

/** 計算だけ（シートは触らない）。rows=[{n,c,s,e,id}] eb,mc=[[id,題名,値段]] no={eb:{},mc:{}} own={'p:番号':[{s,id,u}]} gone=売れた出品のid stop={メルカリのid:{auc,date,name}} */
function rekilPageMatch_(rows, eb, mc, no, own, gone, stop) {
  const M = RekilMatch, A = rows.map(function (r) { return {r: r, o: M.prep(r.n), l: rekilPageLot_(r.s), id: String(r.id || '').trim()}; }), out = rows.map(function () { return null; });
  const mk = function (s) { return function (i) { const o = M.prep(i[1]); o.o_q = o.q; return {s: s, id: String(i[0]), t: i[1], p: i[2], o: o, no: String((no[s] || {})[i[0]] || '').normalize('NFKC').toUpperCase().trim()}; }; };
  const ok = function (x) { return !gone[x[0]]; };
  const E = eb.filter(ok).map(mk('eb')), C = mc.filter(ok).map(mk('mc')), used = {};
  const put = function (i, x, how) { out[i] = {s: x.s, id: x.id, u: x.s === 'eb' ? 'https://www.ebay.com/itm/' + x.id : 'https://jp.mercari.com/item/' + x.id, t: x.t, p: (x.s === 'eb' ? '$' : '¥') + Number(x.p).toLocaleString('en-US'), how: how}; used[x.id] = 1; };
  // 人が画面から結び付けた物
  A.forEach(function (a, i) { const L = a.id && own['p:' + a.id.normalize('NFKC').toUpperCase()]; if (!L || !L.length) return; const x = E.concat(C).filter(function (x) { return L.some(function (y) { return String(y.id) === x.id; }); })[0]; if (x && !used[x.id]) put(i, x, '番号一致'); });
  // 番号・仕入先の回
  const we = M.weigh(E), P = [];
  E.concat(C).forEach(function (x) {
    if (!x.no) return; const m = /^([A-Z]+\d+)-(\d+)$/.exec(x.no), suf = m ? m[2] : x.no, lots = x.no.match(/[A-Z]+\d{3,6}/g) || [], z = [];
    A.forEach(function (a, i) { if (out[i]) return; const full = a.id && (a.id === suf && x.s === 'eb' || a.id === x.no), lot = a.l && lots.indexOf(a.l) >= 0; if (!full && !lot) return; const k = M.score(a.o, x.o, we); if (k === -9) return; z.push([k.s + (full ? 100 : 0), i, full]); });
    z.sort(function (p, q) { return q[0] - p[0]; });
    z.forEach(function (k, j) { const nx = z.filter(function (q) { return q !== k; })[0]; P.push({v: k[0], i: k[1], x: x, how: k[2] ? '番号一致' : k[0] >= 2 && (!nx || k[0] - nx[0] >= 0.8 || rows[nx[1]].n === rows[k[1]].n) ? '仕入先が一致' : 'たぶん'}); });
  });
  P.sort(function (p, q) { return q.v - p.v; }).forEach(function (k) { if (!out[k.i] && !used[k.x.id] && k.v > -2) put(k.i, k.x, k.how); });
  // 業者・ヤフオクに出していて、メルカリを止めている物
  const T = Object.keys(stop).map(function (id) { const o = M.prep(stop[id].name); o.o_q = o.q; return {s: 'st', id: id, t: stop[id].name, p: 9e9, o: o, no: ''}; });
  // 商品名だけで1つに決まる物
  const X = C.filter(function (x) { return !used[x.id] && !stop[x.id]; }).concat(E.filter(function (x) { return !used[x.id]; }), T), wx = M.weigh(X), byA = {}, byX = {};
  A.forEach(function (a, i) { if (out[i] || !a.o.b.length) return; X.forEach(function (x, j) { if (x.s === 'mc' && x.p < (Number(a.r.c) || 0) * 0.8) return; const lots = x.no.match(/[A-Z]+\d{3,6}/g); if (lots && a.l && lots.indexOf(a.l) < 0) return;
    const k = M.score(a.o, x.o, wx); if (k === -9 || !(k.n || k.no) || k.s < 2) return; const z = [k.s, i, j]; (byA[i] = byA[i] || []).push(z); (byX[j] = byX[j] || []).push(z); }); });
  const srt = function (p, q) { return q[0] - p[0]; }; [byA, byX].forEach(function (o) { Object.keys(o).forEach(function (k) { o[k].sort(srt); }); });
  Object.keys(byA).forEach(function (i) { const z = byA[i][0], y = byX[z[2]], x = X[z[2]]; if (z[0] < 5 || y[0][1] !== z[1] || byA[i][1] && z[0] - byA[i][1][0] < 1.5 || y[1] && z[0] - y[1][0] < 1.5) return;
    if (x.s === 'st') { const s = stop[x.id]; out[i] = {s: 'st', id: x.id, u: '', t: x.t, p: '', how: 'たぶん', site: s.auc + (s.date ? '（' + s.date.slice(5).replace(/^0/, '').replace(/-0?/, '/') + '）' : '')}; } else put(i, x, 'たぶん'); });
  // 見つからない物：自分のお店を探すリンク
  return out.map(function (o, i) { if (o) { o.site = o.site || (o.s === 'eb' ? 'eBay' : 'メルカリ'); return o; }
    const w = M.word(rows[i].n); return {s: 'q', id: '', u: w ? 'https://jp.mercari.com/search?keyword=' + encodeURIComponent(w) + '&seller_id=337692484&status=on_sale' : '', t: '', p: '', how: '', site: 'メルカリで探す'}; });
}

function rekilPageKey_(r) { return [r.n, r.c, r.s, r.e].join('|'); }

/** 1時間ごと：隠しシート「出品ページ」を書き直す。読めない時は前のまま残す */
function rekilPagesUpdate() {
  const get = function (p) { return JSON.parse(UrlFetchApp.fetch(PAGE_GIT + p + '?t=' + Date.now()).getContentText()).items; };
  const eb = get('ebaylist/data.json'), mc = get('heibai/mercari.json');
  const no = {eb: {}, mc: {}}, own = {}, gone = {}, stop = {};
  SpreadsheetApp.openById(PAGE_SRC).getSheetByName('リスト').getDataRange().getValues().forEach(function (r) {
    const id = String(r[0]); if (!/^__(pages|pageseb|pagesmc|sold|teishi)$/.test(id)) return; let L; try { L = JSON.parse(r[7]).recs || []; } catch (e) { return; }
    L.forEach(function (x) { if (x.del) return;
      if (x.id === 'auto-eb') Object.assign(no.eb, x.m); else if (x.id === 'auto-mc') Object.assign(no.mc, x.m);
      else if (x.id === 'new-mc') Object.keys(x.m || {}).forEach(function (k) { if (!mc.some(function (i) { return i[0] === k; })) mc.push([k, x.m[k][0], x.m[k][1]]); });
      else if (id === '__pages') own[x.id] = x.L; else if (id === '__sold') { if (!x.cancel) gone[x.l] = 1; }
      else if (id === '__teishi' && x.s === 'mc' && x.st === 'done' && !x.re) stop[x.i] = {auc: x.auc, date: String(x.date || ''), name: x.name}; });
  });
  const ss = SpreadsheetApp.getActive(), li = ss.getSheetByName('商品リスト'), V = li.getRange(4, 2, li.getLastRow() - 3, 7).getValues();
  const rows = V.filter(function (v) { return v[6] === '出品中' && v[0] !== ''; }).map(function (v) { return {n: String(v[0]), c: v[1], s: v[2], e: v[3] instanceof Date ? Utilities.formatDate(v[3], 'Asia/Tokyo', 'yyyyMMdd') : String(v[3]), id: v[4]}; });
  const O = rekilPageMatch_(rows, eb, mc, no, own, gone, stop), seen = {}, out = [];
  rows.forEach(function (r, i) { const k = rekilPageKey_(r), o = O[i]; if (seen[k]) { if (o.s !== 'q' && seen[k][5] === '') seen[k].splice(0, 6, k, o.site, o.u, o.t, o.p, o.how); return; } out.push(seen[k] = [k, o.site, o.u, o.t, o.p, o.how]); });
  let sh = ss.getSheetByName(PAGE_SHEET);
  if (!sh) { const act = ss.getActiveSheet(); sh = ss.insertSheet(PAGE_SHEET, ss.getNumSheets()); sh.hideSheet(); if (act) ss.setActiveSheet(act); }
  if (sh.getMaxRows() < out.length + 1) sh.insertRowsAfter(sh.getMaxRows(), out.length + 1 - sh.getMaxRows());
  sh.getRange(1, 1, out.length + 1, 6).setNumberFormat('@').setValues([['商品', '販売先', 'URL', '出品名', '値段', '確かさ']].concat(out));
  const last = sh.getLastRow(); if (last > out.length + 1) sh.getRange(out.length + 2, 1, last - out.length - 1, 6).clearContent();
}
