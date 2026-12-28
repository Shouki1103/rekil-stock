/* 業販記帳：写真・Excel/CSV・読み取り表の無いPDF から、商品と金額の候補を作る（2026-12-29 代表「写真を選択か、データをアップロードで」）
   ・決まった形のPDF（大吉など）は lib/shiire-pdf.js が合計まで確かめて読む。ここは「それ以外」用で、必ず人が見比べてから記帳する（man:1）
   ・写真の文字は仕入記帳と同じデータ側（ocr）で読み、使えない時だけ端末の中（lib/ocr.js）で読む
   ・rows：{key, name, price:書いてある金額, cost:0} 。仕入値は index.html の calc() が「金額の種類」と手数料から出す */
(function(root){
  const nk = s => String(s == null ? "" : s).normalize("NFKC"), num = v => typeof v === "number" ? v : +nk(v).replace(/[^\d.]/g, "") || 0, p2 = n => String(n).padStart(2, "0");
  const NAMES = ["大吉","オークネット","エコリング","コメ兵","アプレ","モノバンク","JWA","JBA","JDS","プライム","リバオク","スターバイヤーズ","ペンギン","浜屋","トレファク","ダイバーシティ","おたからや","タイムレス"];
  const HINT = [["大吉",/エンパワー|大吉/],["オークネット",/オークネット/],["エコリング",/エコリング/],["コメ兵",/コメ兵|KOMEHYO/i],["アプレ",/アプレ|APRE/i],["モノバンク",/も?のばんく|モノバンク|mekiki/i],["JWA",/日本オークション協会|JWA/],["JBA",/JBA|ブランドオフ/],["JDS",/LUCE|JDS|日本流通勉強会/],["プライム",/Prime\s*Auction|JPA|プライム/i],["リバオク",/STAY\s*GOLD|リバオク/i],["スターバイヤーズ",/STAR\s*BUYERS|バリュエンス/i],["ペンギン",/ペンギン|penguin/i],["浜屋",/浜屋/],["トレファク",/トレジャー・?ファクトリー|トレファク/],["ダイバーシティ",/ダイバーシティ|diversity/i],["おたからや",/おたからや|いーふらん/],["タイムレス",/TIMELESS|タイムレス/i]];
  const SKIP = /合計|小計|総計|総額|お?預|お?釣|消費税|内税|外税|税額|税率|対象|件数|点数|会費|参加費|送料|配送|撮影料|振込|支払|請求|登録番号|電話|TEL|FAX|〒|担当|No\.?\s*T\d|口座|銀行|支店|期限|発行|領収|御?中|ページ|落札金額$|手数料$/i;
  const day = t => { t = nk(t); const f = (y, m, d) => { y = +y; y = y < 100 ? 2000 + y : y; return +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 && y > 2020 && y < 2100 ? `${y}-${p2(m)}-${p2(d)}` : ""; };
    const A = [...t.matchAll(/(開催|落札|取引|オークション)?[^\d\n]{0,8}(20\d{2})\s*[年\/.\-]\s*(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})/g)].map(m => [m[1] ? 0 : 1, f(m[2], m[3], m[4])]).filter(x => x[1]).sort((a, b) => a[0] - b[0]); return A.length ? A[0][1] : ""; };
  const head = t => { const s = nk(t), h = HINT.find(x => x[1].test(s)), k = /第?\s*(\d{3,4})\s*回/.exec(s); return {shop:h ? h[0] : "", date:day(s), kai:h && /^(エコリング|オークネット)$/.test(h[0]) && k ? k[1] : ""}; };
  /* 行の見分け（cid に使う）。同じ写真を読み直しても同じになるように、書いてある名前と金額から作る */
  const mk = L => { const C = {}; return L.map(r => { const s = nk(r.name).replace(/\s/g, "") + "|" + r.price; let h = 0; for(let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; const k = "x" + h.toString(36); C[k] = (C[k] || 0) + 1; return {key:C[k] > 1 ? k + "-" + C[k] : k, box:r.box || "", name:r.name, price:r.price, fee:r.fee || 0, cost:0, man:1}; }); };
  /* 文字だけから：1行に商品名と金額、または商品名の次の行に金額 */
  function fromText(t){ const O = []; let pend = "";
    nk(t).split(/\r?\n/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean).forEach(l => {
      const M = [...l.matchAll(/[¥\\￥]?\s*(\d{1,3}(?:[,，.]\d{3})+|\d{4,8})(?![\d-])\s*円?/g)].filter(m => /[¥\\￥円,，]/.test(m[0]) && !/[-\/]$/.test(l.slice(0, m.index))), box = (/(?:^|\s)([A-Z]?\d{1,4}-\d{1,3})(?=\s|$)/.exec(l) || [])[1] || "";
      if(SKIP.test(l)){ pend = ""; return; }
      const nm = l.replace(/[¥\\￥]?\s*\d{1,3}(?:[,，.]\d{3})+\s*円?/g, " ").replace(/[¥\\￥]\s*\d+|\d+\s*円/g, " ").replace(box, " ").replace(/^\s*\d{1,3}(?=\s)/, " ").replace(/\s+/g, " ").trim(), has = /[A-Za-zぁ-んァ-ヶ一-龠]{2,}/.test(nm);
      if(M.length){ const p = num(M[0][1]), name = has ? nm : pend; if(name && p >= 100 && p < 1e8) O.push({name:name.slice(0, 80), price:p, box}); pend = ""; } else if(has) pend = nm; });
    return mk(O); }
  /* 表（Excel・CSV）：見出しの行を探して列を決める */
  function fromTable(A){ const R = A.map(r => (r || []).map(c => c == null ? "" : c)), F = {name:/商品名|品名|商品|アイテム|内容/, cost:/仕入値|仕入金額|税込合計|税込/, price:/落札(?!日|者|手)|金額|価格|単価/, fee:/手数料/, box:/箱|ロット|LOT|出品番号|管理番号/i, brand:/ブランド|メーカー/}; let hi = -1, C = null;
    R.slice(0, 30).forEach((r, i) => { if(hi >= 0) return; const c = {}; Object.keys(F).forEach(k => { const j = r.findIndex((v, j) => F[k].test(nk(v)) && !Object.values(c).includes(j)); if(j >= 0) c[k] = j; }); if(c.name != null && (c.price != null || c.cost != null)){ hi = i; C = c; } });
    if(hi < 0) return {rows:fromText(R.map(r => r.join(" ")).join("\n")), base:""}; const base = C.cost != null ? "in" : "ex";
    return {base, fees:C.fee != null && base === "ex", rows:mk(R.slice(hi + 1).map(r => { const b = C.brand != null ? nk(r[C.brand]).trim() : "", n = nk(r[C.name]).trim(); return {name:b && !n.startsWith(b) ? (b + " " + n).trim() : n, price:Math.round(num(r[base === "in" ? C.cost : C.price])), fee:C.fee != null ? Math.round(num(r[C.fee])) : 0, box:C.box != null ? nk(r[C.box]).trim() : ""}; }).filter(r => r.name && r.price > 0 && !/^(合計|小計|総計)/.test(r.name)))}; }
  const js = (u, ok) => ok() ? Promise.resolve() : new Promise((y, n) => { const s = document.createElement("script"); s.src = u; s.onload = y; s.onerror = () => n(new Error("読み取りの部品を読み込めませんでした。電波を確認してください")); document.head.append(s); });
  async function sheet(f){ let A; if(/\.(csv|tsv|txt)$/i.test(f.name)){ const b = await f.arrayBuffer(); let t; try{ t = new TextDecoder("utf-8", {fatal:true}).decode(b); }catch(_){ t = new TextDecoder("shift_jis").decode(b); } const d = /\t/.test(t.split("\n")[0]) ? "\t" : ","; A = t.replace(/^\ufeff/, "").split(/\r?\n/).map(l => { const o = []; let c = "", q = 0; for(const ch of l){ if(ch === '"') q ^= 1; else if(ch === d && !q){ o.push(c); c = ""; } else c += ch; } o.push(c); return o; }); }
    else{ await js("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js", () => root.XLSX); const w = XLSX.read(await f.arrayBuffer(), {type:"array"}); A = w.SheetNames.flatMap(n => XLSX.utils.sheet_to_json(w.Sheets[n], {header:1, raw:false, defval:""})); }
    const t = f.name + "\n" + A.slice(0, 25).map(r => (r || []).join(" ")).join("\n"); return {...head(t), ...fromTable(A), text:""}; }
  function shrink(file, max){ return new Promise((ok, ng) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { const s = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * s); c.height = Math.round(i.height * s); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", .9).split(",")[1]); }; i.onerror = () => { URL.revokeObjectURL(u); ng(new Error("写真を開けません")); }; i.src = u; }); }
  async function photo(f, url, key){ let t = ""; try{ t = ((await RekilPost(url, {action:"ocr", image:await shrink(f, 2400)}, key, 90000)).result || {}).text || ""; }catch(e){ if(/network|pass/.test(e.code || "")) throw e; await js("../lib/ocr.js", () => root.RekilOCR); t = await RekilOCR.read(f); }
    return {...head(t), rows:fromText(t), base:"", text:t}; }
  root.Yomu = {NAMES, head, fromText, fromTable, sheet, photo, mk}; if(typeof module !== "undefined" && module.exports) module.exports = root.Yomu;
})(typeof window !== "undefined" ? window : globalThis);
