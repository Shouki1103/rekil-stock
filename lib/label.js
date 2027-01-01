/* ReKiL 共通：62×29mm のシール（QL-820NWBc）を作って印刷する部品（2026-12-28）。管理番号・棚のシールで使う
   ・300dpi にぴったり合わせた白黒2色の画像を作る（灰色が混ざると、感熱のシールではざらつく）
   ・QRの行き先は /n/?番号。印刷済みのシールが読めなくなるので、URL の形は絶対に変えない
   ・先に lib/qrcode.js と shuppin/brand.js を読み込んでおく */
(function(root){
const QR = "https://shouki1103.github.io/rekil-stock/n/?", W = 732, H = 342, mm = v => Math.round(v * 300 / 25.4);
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Noto Sans CJK JP","Yu Gothic",Meiryo,sans-serif';
const nf = s => String(s ?? "").normalize("NFKC").trim();
/* 仕入先：後ろの日付・回の番号を外し、○○オンラインは○○EC（2026-12-28 代表） */
function shop(s){ s = nf(s); s = s.replace(/[\s_\-・(]*\d[\d\s/.\-~,回)月日]*$/, "").trim() || s; return s.replace(/オンライン$/, "EC").replace(/^RAGTAG/i, "ラグタグ"); }
/* 昔の「O847」のように頭文字だけになるもの */
const vague = s => /^[A-Za-z]$/.test(shop(s));
const MORE = ["BURBERRY BLUE LABEL","BURBERRY BLACK LABEL","BLACK LABEL CRESTBRIDGE","BLUE LABEL CRESTBRIDGE","Chloé","Tiffany & Co.","Marc by Marc Jacobs","MIKIMOTO","HTC","JIL SANDER","Onitsuka Tiger","CHROME HEARTS","Christian Dior","beautifulpeople","AURALEE","agnes b.","Ray-Ban","SEIKO","CASIO","CITIZEN","Canon","Nikon","SONY","FUJIFILM","OLYMPUS","LEICA","NIKE","adidas","New Balance","CONVERSE","ARC'TERYX","STONE ISLAND","C.P. COMPANY","BARBOUR","Barbour","HERNO","MACKAGE","UGG","Dr.Martens","TRICKER'S","RED WING","ZANELLATO","ORCIANI","A.P.C.","ISSEY MIYAKE","PLEATS PLEASE","BAO BAO","Yohji Yamamoto","Y-3","UNDERCOVER","NEIGHBORHOOD","WTAPS","HUMAN MADE","A BATHING APE","STUSSY","Carhartt","LEVI'S","PORTER","TOPKAPI","Samantha Thavasa","Samantha Vega","ANTEPRIMA","CHARLES JOURDAN","NINA RICCI","GIVENCHY","DAKS","AIGNER","BALLY","Ferragamo","CELINE","ROBERTA DI CAMERINO","LANCEL","MONTBLANC","FRANCK MULLER","IWC","BREITLING","PANERAI","HUBLOT","ZENITH","LONGINES","TUDOR","Ermenegildo Zegna","Hermes","REPLAY","BORDEAUX","NEEDLES","KENZO","ROGER VIVIER","MANOLO BLAHNIK","TORY BURCH","STAUB","Baccarat"];
let BR = null;
const brands = () => BR || (BR = [...new Set([...(root.BRANDEN ? root.BRANDEN.MAP.map(m => m[0]) : []), ...MORE])].sort((a, b) => b.length - a.length));
const ITEM = "ショルダーバッグ,ハンドバッグ,トートバッグ,ボストンバッグ,クラッチバッグ,ウエストバッグ,ボディバッグ,セカンドバッグ,ビジネスバッグ,ワンショルダーバッグ,トップハンドルバッグ,バケットバッグ,バックパック,リュック,2WAYバッグ,アクセサリーポーチ,ポーチ,ポシェット,長財布,2つ折り財布,二つ折り財布,三つ折り財布,コインケース,財布,ウォレット,キーケース,キーホルダー,カードケース,名刺入れ,パスケース,手帳カバー,腕時計,時計,ダウンジャケット,ダウンコート,ダウンベスト,ダウン,デニムジャケット,ライダース,ブルゾン,ジャケット,コート,カーディガン,ニット,セーター,パーカー,スウェット,Tシャツ,ポロシャツ,シャツ,ブラウス,ワンピース,スカート,パンツ,デニム,スーツ,ベスト,トップス,ブーツ,スニーカー,パンプス,サンダル,ローファー,ミュール,シューズ,靴,ネックレス,ペンダント,ブレスレット,バングル,リング,指輪,イヤリング,ピアス,ブローチ,チャーム,ベルト,ネクタイ,マフラー,ストール,スカーフ,ショール,手袋,グローブ,帽子,キャップ,ハット,サングラス,メガネ,傘,カメラ,レンズ,バッグ".split(",").sort((a, b) => b.length - a.length);
const LVBAG = /スピーディ|ネヴァーフル|ソローニュ|アルマ|パピヨン|パピオン|マンハッタン|バギー|ノエ|キーポル|サンルイ|パディントン|スパイ|ズッカ|シティ|ジャッキー|カンボン|アマソナ|ガーデンパーティ|ガルダ|スフロ|バーキン|ケリー|ピコタン|エヴリン|フラメンコ|カバ|ホーボー/;
/* 商品名からブランドとアイテムを分ける（表示だけ。シートは直さない） */
function split(name){
  const n = root.BRANDEN ? root.BRANDEN.conv(nf(name)) : nf(name), low = n.toLowerCase(); let b = "";
  for(const x of brands()) if(low.startsWith(nf(x).toLowerCase())){ b = x; break; }
  if(!b){ const m = n.match(/^[A-Za-z][A-Za-z&.'’\- ]{2,28}(?=[^\x00-\x7F])/); if(m) b = m[0].trim(); }
  const rest = (b ? n.slice(nf(b).length).trim() : n).replace(/バック(?!パック)/g, "バッグ").replace(/(ポーチ|チャーム|ベルト|ショルダー|スカーフ|手袋|キーホルダー)付き?/g, ""); let i = ITEM.find(x => rest.toLowerCase().includes(x.toLowerCase())) || "";
  if(!i && LVBAG.test(rest)) i = "バッグ";
  return {brand:b, item:i || rest.replace(/^[\/\s]+/, "").slice(0, 14)};
}
/* シールに出す内容。over＝手で直した文字 */
function content(no, it, over){ const o = over || {}, s = it ? split(it.name) : {brand:"", item:""}, pick = (k, v) => o[k] !== undefined ? o[k] : v;
  return {no, brand:pick("brand", s.brand), item:pick("item", s.item), shop:pick("shop", it ? shop(it.shop) : ""), date:pick("date", it && it.date ? it.date.slice(2).replace(/-/g, "/") : ""), cost:pick("cost", it && it.cost ? "仕入 ¥" + Math.round(it.cost).toLocaleString("ja-JP") : ""), box:it && /^[A-Za-z]{0,2}\d{1,4}-\d{1,3}$/.test(nf(it.note)) ? nf(it.note) : ""}; }
const key = c => [c.brand, c.item, c.shop, c.date, c.cost].join("|");
/* k＝細かさの倍率（1＝300dpi）。発送シールは4（1200dpi）。線の太さは300dpiのます目の整数倍のままなので、印刷でもぼけない */
function base(k = 1){ const c = document.createElement("canvas"); c.width = W * k; c.height = H * k; const g = c.getContext("2d", {willReadFrequently:true}); g.scale(k, k); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.fillStyle = "#000"; g.textBaseline = "alphabetic"; return [c, g]; }
function qr(g, text, x, s){ const q = root.qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); s = Math.min(s, Math.floor(mm(21) / n)); const y = Math.round((H - n * s) / 2); for(let r = 0; r < n; r++) for(let k = 0; k < n; k++) if(q.isDark(r, k)) g.fillRect(x + k * s, y + r * s, s, s); return x + n * s; }
/* 文字の高さ cap mm。幅に入りきらない時だけ小さくする。それでも長ければ … で切る */
function line(g, t, x, y, cap, w){ if(!t) return; let z = Math.round(mm(cap) / .74); const f = () => g.font = `700 ${z}px ${FONT}`; f(); while(g.measureText(t).width > w && z > mm(1.6)){ z--; f(); } while(g.measureText(t).width > w && t.length > 2) t = t.replace(/…?$/, "").slice(0, -1) + "…"; g.fillText(t, x, mm(y)); }
function mono(c, g){ const d = g.getImageData(0, 0, c.width, c.height), a = d.data; for(let i = 0; i < a.length; i += 4){ const v = a[i] < 140 ? 0 : 255; a[i] = a[i+1] = a[i+2] = v; a[i+3] = 255; } g.putImageData(d, 0, 0); return c; }
function draw(c0){
  const [c, g] = base(), x = qr(g, QR + encodeURIComponent(c0.no), mm(2.6), 7) + mm(2.6), w = W - x - mm(2);
  if(!(c0.brand || c0.item || c0.shop || c0.cost)){ line(g, c0.no, x, 17.5, 7.4, w); return mono(c, g); }
  line(g, c0.no, x, 9.8, 5.9, w); line(g, c0.brand || c0.item, x, 14.4, 2.75, w); if(c0.brand) line(g, c0.item, x, 18.4, 2.5, w);
  g.fillRect(x, mm(19.8), w, 2); line(g, [c0.shop, c0.date].filter(Boolean).join("　"), x, 23, 2.1, w); line(g, c0.cost, x, 26.6, 2.5, w); if(c0.box){ const k = g.measureText(c0.cost || "").width; g.textAlign = "right"; line(g, c0.box, x + w, 26.6, 2.1, w - k - mm(2)); g.textAlign = "left"; } return mono(c, g);
}
function rack(code, name, url){ const [c, g] = base(), x = qr(g, url, mm(2.6), 7) + mm(2.6), w = W - x - mm(2); line(g, "棚", x, 7.5, 3, w); line(g, code, x, 18.5, 8.5, w); line(g, name || "", x, 24.5, 2.8, w); return mono(c, g); }
/* 0評価のシール（番号・QRなし。文字と発行日だけ。2026-12-28 代表） */
function zero(date){ const [c, g] = base(), x = W / 2, w = W - mm(5); g.textAlign = "center"; line(g, "0評価", x, 16, 11, w); g.fillRect(mm(5), mm(19), W - mm(10), 3); line(g, "発行日 " + date, x, 25.4, 4, w); return mono(c, g); }
/* メルカリの発送QR（2026-12-29 代表「どんな商品かバレる」）。外に貼るので、商品名・ブランド・写真・値段は絶対に入れない。入れるのはQRと照合の番号だけ。dark＝元のQRのます目そのまま */
function hassou(n, dark, no, date){ const [c, g] = base(4), s = Math.floor(H / (n + 8)), x0 = s * 4, y0 = Math.round((H - n * s) / 2); for(let r = 0; r < n; r++) for(let k = 0; k < n; k++) if(dark[r * n + k]) g.fillRect(x0 + k * s, y0 + r * s, s, s);
  const x = x0 + n * s + s * 4, w = W - x - mm(2); line(g, "発送用", x, 7.5, 2.6, w); line(g, no, x, 16.5, 6, w); line(g, date, x, 22.5, 2.6, w); return mono(c, g); }
/* 縦線のバーコード（セブン-イレブン。Code128）。bars＝太さの並び、mods＝合計。下に数字（レジで手で打てるように） */
function hassouBar(bars, mods, text, no, date){ const [c, g] = base(4), s = Math.floor(W / (mods + 20)); if(s < 2) return null; let x = Math.round((W - mods * s) / 2), y = mm(1.6), h = mm(14.4); bars.forEach((n, i) => { if(!(i % 2)) g.fillRect(x, y, n * s, h); x += n * s; });
  g.textAlign = "center"; line(g, String(text).replace(/(\d{4})(?=\d)/g, "$1-"), W / 2, 19.6, 2.1, W - mm(5)); g.textAlign = "left"; line(g, no, mm(4), 27, 4.6, mm(36)); g.textAlign = "right"; line(g, "発送用 " + date, W - mm(4), 27, 2.3, mm(20)); g.textAlign = "left"; return mono(c, g); }
/* ---- 印刷 ---- */
function area(){ let a = document.getElementById("rekilPrint"); if(!a){ const s = document.createElement("style"); s.textContent = "#rekilPrint{display:none}@media print{@page{size:62mm 29mm;margin:0}html,body{position:static!important;display:block!important;overflow:visible!important;height:auto!important;padding:0!important;margin:0!important;background:#fff!important}body::before{display:none!important}body>*:not(#rekilPrint){display:none!important}#rekilPrint{display:block!important}#rekilPrint img{display:block;width:62mm;height:29mm;image-rendering:pixelated;break-after:page;break-inside:avoid}#rekilPrint img:last-child{break-after:auto}}"; document.head.append(s); a = document.createElement("div"); a.id = "rekilPrint"; document.body.append(a); } return a; }
/* A4の画像をそのまま印刷（ReKiL Stock の棚番ラベル。2027-01-01）。シール用の大きさの指定より後ろに置いて上書きし、シールを印刷する時は外す */
let a4 = null;
async function printA4(blobs){ const a = area(); a.innerHTML = ""; if(!a4){ a4 = document.createElement("style"); a4.textContent = "@media print{@page{size:A4 portrait;margin:0}#rekilPrint img{width:210mm!important;height:296.5mm!important;image-rendering:auto!important}}"; } document.head.append(a4);
  await Promise.all(blobs.map(b => { const i = new Image(), u = URL.createObjectURL(b); i.src = u; a.append(i); setTimeout(() => URL.revokeObjectURL(u), 600000); return i.decode ? i.decode().catch(() => {}) : 0; })); root.print(); }
async function print(cs){ const a = area(); if(a4) a4.remove(); a.innerHTML = ""; await Promise.all(cs.map(c => { const i = new Image(); i.src = c.toDataURL("image/png"); a.append(i); return i.decode ? i.decode().catch(() => {}) : 0; })); root.print(); }
const js = u => new Promise((ok, ng) => { const s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = () => ng(new Error("PDFの部品を読み込めません")); document.head.append(s); });
async function pdf(cs, name){ if(!root.jspdf) await js("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"); const p = new root.jspdf.jsPDF({unit:"mm", format:[62, 29], orientation:"landscape", compress:true}); cs.forEach((c, i) => { if(i) p.addPage([62, 29], "landscape"); p.addImage(c.toDataURL("image/png"), "PNG", 0, 0, 62, 29); }); return new File([p.output("blob")], name + ".pdf", {type:"application/pdf"}); }
root.RekilLabel = {QR, W, H, shop, vague, split, content, key, draw, rack, zero, hassou, hassouBar, print, printA4, pdf};
if(typeof module !== "undefined" && module.exports) module.exports = root.RekilLabel;
})(typeof window !== "undefined" ? window : globalThis);
