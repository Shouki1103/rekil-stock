/* 依頼シートの選択と、eBay（下書き・出品中）の項目を1つずつ照らす（2026-12-31 代表「外側と内側の素材が全く違う」「複数選択しているのにひとつしか選択されてない」「再発防止して」）。
   ブランドだけでなく、素材・色・留め具・付属品・製造国・サイズまで全部見る。複数選んだ物は、全部入っていて余分が無い時だけOK。
   使い方（手で書き写さない。書き写しと「コピー元の値の残り」が間違いのもと）：
     1) https://shouki1103.github.io/rekil-stock/irai/ を開き、このファイルを実行して RekilIrai.stores(["A261218-3230", …]) で写真を見てストアカテゴリを決め、RekilIrai.send({"A261218-3230":"Louis Vuitton > Speedy", …})  … 依頼の行をそのまま持って eBay の下書き一覧へ移る
        一覧の画面は外のファイルを読めないので、移ったらそのまま localStorage.__rekilIrai = decodeURIComponent(location.hash.slice(6)) を実行
     2) 編集画面でこのファイルを実行 → RekilIrai.row("A261218-3230") で依頼の1行が取れる（端末に残る。番号は管理番号の全部）
     3) 編集画面で await RekilBrand.all(依頼の1行) … ブランド・メーカー・安全性と、下の全項目をまとめて確かめる。OKの時だけ保存ボタンが動く（tools/ebay_brand.js）
        違いは RekilIrai.fix(await RekilIrai.page(依頼の1行)) で選び直せる
     4) 出品された物は await RekilIrai.item(依頼の1行, "商品番号")。出品すると変わることがある（2026-12-31 に18件）
     RekilIrai.diff(依頼の1行, 項目名 => 値の配列（無い項目は null）)  … 違いの一覧（空ならOK）。1件＝{f:項目, want:[正しい値], now:[今の値]}
     RekilIrai.page(依頼の1行)      … 下書きの編集画面で。違いの一覧
     await RekilIrai.item(依頼の1行, "商品番号")  … 出品中のページ（読むだけ）。違いの一覧
   依頼の1行は、依頼シートの見出し（brand, extMat, …）をそのまま名前にした物。手で書き写さない（irai の画面の requests か、シートを読んだ結果をそのまま渡す）。
   読むだけで、項目は書き換えない。訳の表に無い言葉は「訳なし」として出す（OKにしない）→ 下の表に足す。 */
window.RekilIrai = (() => {
  const M = {
    mat: {"レザー": ["Leather"], "キャンバス": ["Canvas"], "コーティングキャンバス": ["Canvas", "Coated Canvas"], "PVC": ["PVC"], "ナイロン": ["Nylon"], "スエード": ["Suede"], "エナメル": ["Patent Leather"], "パテントレザー": ["Patent Leather"], "デニム": ["Denim"], "サテン": ["Satin"], "ファブリック": ["Fabric"], "ベロア": ["Velvet", "Velour"], "ポリエステル": ["Polyester"], "コットン": ["Cotton"], "コットンジャージ": ["Jersey", "Cotton", "Cotton Jersey", "Cotton Blend"]},
    color: {"赤": ["Red"], "青": ["Blue"], "ブラック": ["Black"], "黒": ["Black"], "ピンク": ["Pink"], "薄ピンク": ["Pink", "Light Pink"], "ブラウン": ["Brown"], "ダークブラウン": ["Dark Brown", "Brown"], "ライトブラウン": ["Light Brown", "Brown"], "ネイビー": ["Navy", "Blue"], "ダークネイビー": ["Navy", "Dark Navy", "Blue"], "アイボリー": ["Ivory"], "ベージュ": ["Beige"], "白": ["White"], "ホワイト": ["White"], "緑": ["Green"], "黄": ["Yellow"], "マスタードイエロー": ["Yellow", "Mustard Yellow", "Mustard"], "シルバー": ["Silver"], "グレー": ["Gray", "Grey"], "インディゴ": ["Blue", "Indigo"], "ゴールド": ["Gold"], "シャンパンゴールド": ["Gold", "Champagne", "Champagne Gold"], "ローズレッド": ["Red", "Rose Red", "Pink"], "マゼンダピンク": ["Pink", "Magenta"], "マルチカラー": ["Multicolor"], "ブロンズ": ["Bronze"], "オレンジ": ["Orange"], "ピンクベージュ": ["Pink Beige", "Pink", "Beige"], "パープル": ["Purple"], "紫": ["Purple"], "カーキ": ["Khaki"], "ガンメタル": ["Gunmetal"]},
    hwMat: {"真鍮": ["Brass"], "メタル": ["Metal"], "シルバー": ["Silver"], "ブロンズ": ["Bronze"]},
    closure: {"なし（オープン）": ["Open Top"], "ファスナー": ["Zip"], "マグネット": ["Magnetic"], "スナップボタン": ["Snap"], "ボタン": ["Button"], "ターンロック": ["Turn Lock"], "がま口": ["Kiss Lock"], "バックル（ベルト留め）": ["Buckle"], "巾着": ["Drawstring"], "フラップ（かぶせ）": ["Flap"], "留め金（クラスプ）": ["Clasp"], "南京錠・鍵付き": ["Lock & Key", "Padlock"], "トグル": ["Toggle"], "マジックテープ": ["Hook & Loop"], "フック": ["Hook", "Clasp"], "プッシュロック": ["Push Lock"]},
    acc: {"保存袋": ["Original Dust Bag"], "箱": ["Original Box"], "ポーチ": ["Pouch"], "ショルダーストラップ": ["Detachable Strap"], "ショルダー": ["Detachable Strap"], "その他ストラップ": ["Other Strap"], "ギャランティカード": ["Brand Card"], "メンテナンスカード": ["Maintenance Card"], "パドロック＆キー": ["Lock", "+Key"], "パドロック": ["Lock"], "鍵": ["Key"], "クロシェット": ["Clochette"], "チャーム": ["Bag Charm"], "キーチェーン": ["Key Chain"], "キーホルダー": ["Key Holder"], "ハンドルキーパー": ["Handle Keeper"], "ネームタグ": ["Luggage Tag"], "ミラー": ["Mirror"], "コインケース": ["Coin Purse"], "リストレット": ["Wristlet"]},
    country: {"イタリア": ["Italy"], "フランス": ["France"], "中国": ["China"], "スペイン": ["Spain"], "日本": ["Japan"], "アメリカ": ["United States"], "ポルトガル": ["Portugal"], "ルーマニア": ["Romania"], "ベトナム": ["Vietnam"], "ドイツ": ["Germany"], "イギリス": ["United Kingdom"], "ハンガリー": ["Hungary"], "インドネシア": ["Indonesia"]},
    finish: {"コーティング": ["Coated"], "キルティング": ["Quilted"], "マトラッセ": ["Quilted", "Matelasse"], "エンボス（型押し）": ["Embossed"], "パテント（光沢）": ["Patent", "Glossy"], "マット": ["Matte"], "編み込み": ["Woven"]},
    form: {"長方形": ["Rectangle", "Rectangular"], "正方形": ["Square"], "台形": ["Trapezoid"], "半月型": ["Half Moon", "Crescent"], "丸型": ["Round"], "バケツ型": ["Bucket"], "樽型": ["Cylinder", "Barrel"]},
    type: {"ハンドバッグ": ["Handbag"], "ブリーフケース": ["Briefcase"], "クラッチ": ["Clutch"], "ポーチ": ["Pouch"], "サッチェル": ["Satchel"], "リュック（バックパック）": ["Backpack"]},
    size: {"ナノ": ["Nano"], "マイクロ": ["Micro"], "ミニ": ["Mini"], "スモール": ["Small"], "ミディアム": ["Medium"], "ラージ": ["Large"], "エクストララージ": ["Extra Large"]},
    handle: {"トップハンドル（1本持ち手）": ["Top Handle"], "2本持ち手": ["Double Handles"], "ショルダーストラップ": ["Shoulder Strap"], "クロスボディ（斜め掛け）": ["Crossbody Strap"], "リストストラップ": ["Wrist Strap"]}
  };
  /* [依頼の列, eBayの項目, 訳の表, 決まり]  all＝選んだ物が全部入り、余分も無い／one＝eBayは1つしか選べないので、選んだ物のどれか1つならOK */
  const RULE = [["extMat", "Exterior Material", "mat", "all"], ["liningMat", "Lining Material", "mat", "all"], ["handleMat", "Handle/Strap Material", "mat", "one"], ["fabric", "Fabric Type", "mat", "one"],
    ["color", "Exterior Color", "color", "one"], ["liningColor", "Lining Color", "color", "one"], ["handleColor", "Handle/Strap Color", "color", "one"], ["hwColor", "Hardware Color", "color", "one"], ["hwMat", "Hardware Material", "hwMat", "one"],
    ["closure", "Closure", "closure", "one"], ["acc", "Accessories", "acc", "all"], ["country", "Country of Origin", "country", "one"], ["finish", "Finish", "finish", "one"], ["form", "Shape", "form", "one"],
    ["bagType", "Type", "type", "one"], ["size", "Size", "size", "one"], ["handleStyle", "Handle Style", "handle", "one"]];
  const BRAND = {"Christian Dior": ["Christian Dior", "Dior"], "SAINT LAURENT": ["Saint Laurent", "Yves Saint Laurent"], "Salvatore Ferragamo": ["Salvatore Ferragamo", "Ferragamo"]};
  const N = s => String(s == null ? "" : s).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const cut = v => String(v || "").split(/[、,，]/).map(x => x.trim()).filter(Boolean);
  /* 〔追加項目〕（note の末尾）に入っている列を元に戻す */
  const full = r => { const s = String(r.note || ""), i = s.indexOf("〔追加項目〕"); if(i < 0) return r; let x = {}; try{ x = JSON.parse(s.slice(i + 6).trim()) || {}; }catch(e){} const o = {...r}; for(const k in x) if(!o[k]) o[k] = x[k]; return o; };
  const inch = v => { const n = parseFloat(v); return isNaN(n) ? null : n / 2.54; };
  const diff = (row, get) => {
    const r = full(row), out = [], val = f => (get(f) || []).map(x => String(x).trim()).filter(Boolean), add = (f, want, now, memo) => out.push({f, want, now, ...(memo ? {memo} : {})});
    const b = val("Brand"), wb = BRAND[r.brand] || [r.brand];
    if(b.length !== 1 || !wb.some(x => N(x) === N(b[0]))) add("Brand", [wb[0]], b);
    if(r.mpn && !val("MPN").some(x => N(x) === N(r.mpn))) add("MPN", [r.mpn], val("MPN"));
    for(const [k, f, t, how] of RULE){
      const w = cut(r[k]).filter(x => x !== "不明（タグなし）"), now = val(f);
      if(!w.length) continue;                                  /* 依頼が空欄の項目は判断で入れた物なので、ここでは見ない */
      if(w.length === 1 && w[0] === "なし"){ if(now.length) add(f, [], now); continue; }
      const g = []; let no = "";                               /* g＝1つずつの「正しい値の候補」。+ が付いた物は別にもう1つ要る */
      for(const x of w){ const m = M[t][x]; if(!m){ no = x; break; } const p = m.filter(y => y[0] === "+").map(y => [y.slice(1)]); g.push(m.filter(y => y[0] !== "+"), ...p); }
      if(no){ add(f, w, now, `訳なし「${no}」`); continue; }
      const hit = (c, x) => c.some(y => N(y) === N(x)), want = [...new Set(g.map(c => c[0]))];
      if(how === "one" ? !(now.length && now.every(x => g.some(c => hit(c, x)))) : !(g.every(c => now.some(x => hit(c, x))) && now.every(x => g.some(c => hit(c, x))))) add(f, how === "one" ? [want[0]] : want, now);
    }
    for(const [ks, f] of [[r.w ? ["w"] : ["wTop", "wBottom"], "Bag Width"], [["h"], "Bag Height"], [["d"], "Bag Depth"], [["handleDrop"], "Handle Drop"], [["strapDrop"], "Strap Drop"]]){
      const c = ks.map(k => inch(r[k])).filter(x => x !== null); if(!c.length) continue;
      const n = parseFloat(val(f)[0]); if(!c.some(x => Math.abs(x - n) <= 0.11)) add(f, [c[0].toFixed(1) + " in"], val(f));
    }
    /* ストアのカテゴリ（ブランド別ページ。2027-01-01 代表）。読めない画面（出品中の公開ページ）は null なので見ない */
    const sc = get("__store"); if(sc){ const last = x => N(String(x || "").split(">").pop()); if(!r.storeCat || !r.storeOk) add("ストアカテゴリ", ["RekilIrai.stores → send からやり直す（ストアカテゴリを確かめていません）"], sc, "確認がまだ"); else if(last(sc[0]) !== last(r.storeCat)) add("ストアカテゴリ", [r.storeCat], sc); }
    return out;
  };
  /* 下書きのHTML（読み込んだ文字）から、項目の値を全部（複数とも）読む */
  const htmlStore = h => { const a = h.match(/"name":"primaryStoreCategoryId","value":(\d+)/); if(!a) return null; /* 値のすぐ後ろは欄の名前（メインカテゴリ）なので、選択肢（options）の中から探す */ const b = h.slice(h.indexOf('"options":[', a.index)).match(new RegExp(`"value":${a[1]},"label":\\{"_type":"TextualDisplay","textSpans":\\[\\{"_type":"TextSpan","text":("(?:[^"\\\\]|\\\\.)*")`)); return [b ? JSON.parse(b[1]) : "Other"]; };
  const fromHtml = h => f => { if(f === "__store") return htmlStore(h); const m = h.match(new RegExp(`"attributes\\.${f.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&")}","value":(\\[(?:[^\\]"]|"(?:[^"\\\\]|\\\\.)*")*\\])`)); if(!m) return null; try{ return JSON.parse(m[1]); }catch(e){ return null; } };
  /* 出品中のページ（公開ページ）のHTMLから */
  const fromItem = h => { const d = new DOMParser().parseFromString(h, "text/html"), o = {}; d.querySelectorAll("dl, .ux-layout-section-evo__col").forEach(e => { const l = e.querySelector("dt"), v = e.querySelector("dd"); if(l && v) o[l.textContent.trim()] = v.textContent.trim(); }); return Object.assign(f => o[f] ? o[f].split(/,\s*/) : null, {n: Object.keys(o).length}); };
  /* 編集画面：今の画面の表示を読む。2つ以上選ぶと「Canvas (+1)」と省略されるので、その時は一覧を開いて全部読む（省略のまま「1つしか無い」と見なさない） */
  const FIELDS = ["Brand", "MPN", ...RULE.map(x => x[1]), "Bag Width", "Bag Height", "Bag Depth", "Handle Drop", "Strap Drop"];
  const page = async row => {
    if(!btn("attributes.Brand") && !document.querySelector('[name="attributes.Brand"]')) return [{f: "画面", want: ["下書きか修正の画面"], now: ["Brandの欄がありません"]}];
    const o = {};
    for(const f of FIELDS){
      const e = document.querySelector(`[name="attributes.${f}"]`); if(!e){ o[f] = null; continue; }
      const t = (/^(INPUT|TEXTAREA)$/.test(e.tagName) ? e.value : e.innerText).replace(/\s+/g, " ").trim();
      o[f] = /\(\+\s*\d+\)/.test(t) ? await read(f) : t ? [t] : [];
    }
    const sb = btn("primaryStoreCategoryId"); o.__store = sb ? [sb.innerText.trim()] : null;
    return diff(row, f => o[f]);
  };
  const draft = async (row, id) => { const res = await fetch("/sl/list?mode=SellLikeItem&draft_id=" + id, {credentials: "include"}), h = await res.text(), g = fromHtml(h); if(!res.ok || !g("Brand")) return [{f: "読み込み", want: ["下書き"], now: ["読めませんでした"]}]; return diff(row, g); };
  const item = async (row, no) => { const res = await fetch("/itm/" + no, {credentials: "include"}), g = fromItem(await res.text()); if(!res.ok || g.n < 10) return [{f: "読み込み", want: ["出品ページ"], now: ["読めませんでした"]}]; return diff(row, g); };
  const say = a => a.length ? "NG " + a.map(x => `${x.f}：今「${x.now.join("・") || "空欄"}」→ 正しくは「${x.want.join("・") || "なし（空欄）"}」${x.memo ? "（" + x.memo + "）" : ""}`).join("／") : "OK 依頼の選択と全部一致";
  /* ここから：編集画面で違いを直す（下書き・出品中の修正どちらの画面でも。保存はしない） */
  const W = ms => new Promise(r => setTimeout(r, ms));
  const btn = n => document.querySelector(`button[name="${n}"]`);
  const pan = n => { const b = btn(n), id = b && b.getAttribute("aria-controls"); return id && document.getElementById(id); };
  const items = n => [...((pan(n) || document.createElement("i")).querySelectorAll("[role=menuitemcheckbox],[role=menuitemradio]"))];
  const tx = e => (e.innerText || e.textContent).trim().split("\n")[0].trim();
  const open = async n => { for(let i = 0; i < 6; i++){ const b = btn(n); if(!b) return false; if(b.getAttribute("aria-expanded") === "true" && pan(n)) return true; b.scrollIntoView({block: "center"}); b.click(); await W(800); } return false; };
  const close = async n => { const b = btn(n); if(b && b.getAttribute("aria-expanded") === "true"){ b.click(); await W(500); } };
  const search = async (n, v) => { const q = pan(n) && pan(n).querySelector("input[name^=search-box]"); if(q){ q.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(q, v); for(const t of ["input", "change"]) q.dispatchEvent(new Event(t, {bubbles: true})); await W(1000); } };
  const chosen = n => [...new Set(items(n).filter(e => e.getAttribute("aria-checked") === "true").map(tx))];
  /* 今選ばれている物を全部読む（一覧を開いて、印の付いた物を数える） */
  const read = async f => { const n = btn(f) ? f : "attributes." + f; if(!await open(n)) return null; await search(n, ""); const r = chosen(n); await close(n); return r; };
  /* 選び直す。1つ選ぶたびに印が付いたかを見て、最後に開き直して全部そろったかを確かめる（途中で1つ落ちても「入った」としない） */
  const set = async (f, want) => {
    const n = btn(f) ? f : "attributes." + f, eq = a => a.length === want.length && want.every(v => a.some(x => N(x) === N(v)));
    for(let k = 0; k < 3; k++){
      if(!await open(n)) return `NG ${f}：開けません`;
      await search(n, ""); let cur = chosen(n); if(eq(cur)){ await close(n); if(k) await W(1500); if(eq(await read(f) || [])) return `ok ${f}＝${want.join("・") || "空"}`; continue; }
      if(cur.length){ const c = [...pan(n).querySelectorAll("button")].find(b => /^(消去|Clear)$/.test(b.textContent.trim())); if(c){ c.click(); await W(1000); } }
      for(const v of want){
        if(!await open(n)) break; await search(n, v); const it = items(n).find(e => N(tx(e)) === N(v));
        if(!it){   /* 候補に無い言葉は「独自の値を追加」。それも無ければ、やめて知らせる */
          const h = [...pan(n).querySelectorAll("button")].find(b => /^(独自の値を追加|Add custom)/.test(b.textContent.trim()));
          if(!h){ await close(n); return `NG ${f}：候補に「${v}」がありません`; }
          h.click(); await W(1300); continue;
        }
        if(it.getAttribute("aria-checked") !== "true"){ it.click(); await W(1100); }
      }
    }
    return `NG ${f}：今「${(await read(f) || []).join("・")}」`;
  };
  /* ストアのカテゴリを選ぶ（選ぶと小さい画面は自動で閉じる。閉じるボタンは押さない） */
  const store = async v => {
    const b = btn("primaryStoreCategoryId"), last = x => N(String(x || "").split(">").pop()); if(!b) return "NG ストアカテゴリ：欄がありません";
    if(last(b.innerText) === last(v)) return "ok ストアカテゴリ＝" + v;
    b.scrollIntoView({block: "center"}); b.click(); await W(1800);
    const l = [...document.querySelectorAll("label")].find(e => e.getClientRects().length && N(e.innerText) === N(v)), i = l && (l.control || l.querySelector("input"));
    if(!i) return `NG ストアカテゴリ：候補に「${v}」がありません`;
    i.click(); await W(2200);
    const now = btn("primaryStoreCategoryId"), t = now ? now.innerText.trim() : ""; return last(t) === last(v) ? "ok ストアカテゴリ＝" + v : `NG ストアカテゴリ：今「${t}」`;
  };
  const fix = async list => { const o = []; for(const x of list) if(!x.memo){ if(x.f === "ストアカテゴリ"){ o.push(await store(x.want[0])); continue; } o.push(await set(x.f, x.want)); if(x.f === "Country of Origin" && btn("itemOrigin.Country of Origin")) o.push(await set("itemOrigin.Country of Origin", x.want)); } return o; };
  /* 依頼の行を、書き写さずに irai の画面から eBay の画面へ渡す（住所の # の後ろ。サーバーには送られない） */
  /* ストアカテゴリの確認（2027-01-01 代表「最終的にチェックするのは君がして、最適なカテゴリに入れて」）。アプリの自動は仮。
     stores(番号の一覧) で出る photo を1件ずつ見て、どの種類のバッグかを確かめてから send に渡す。見ずに kari をそのまま渡さない */
  const stores = codes => requests.map(x => x.data).filter(d => codes.includes(d.code)).map(d => ({code: d.code, brand: d.brand, model: d.model || "（なし）", mpn: d.mpn || "", shape: d.shape || "", photo: d.photo || "", kari: d.storeCat || "", auto: window.RekilStoreCat.of(d.brand, d.model, d.mpn), maybe: window.RekilStoreCat.unsure(d.brand, d.model, d.mpn)}));
  const send = map => {
    if(!map || Array.isArray(map) || typeof map !== "object") return "NG 渡しません：先に RekilIrai.stores(番号の一覧) で写真を見て、send({番号: ストアカテゴリ, …}) の形で渡してください";
    const codes = Object.keys(map), bad = codes.filter(c => !window.RekilStoreCat.LIST.includes(map[c])); if(bad.length) return "NG 渡しません：ストアカテゴリの名前が違います：" + bad.join("、") + "／選べる物：" + window.RekilStoreCat.LIST.join("、");
    const a = requests.map(x => x.data).filter(d => codes.includes(d.code)).map(d => { const o = {}; for(const k in d) if(d[k] && !/^(photo|photoId|createdAt|updatedAt|result|status)$/.test(k)) o[k] = d[k]; o.storeCat = map[d.code]; o.storeOk = 1; return o; });
    const nai = codes.filter(c => !a.some(d => d.code === c)); if(nai.length) return "見つからない番号：" + nai.join("、");
    location.href = "https://www.ebay.com/sh/lst/drafts?limit=200#irai=" + encodeURIComponent(JSON.stringify(a)); return a.length + "件を渡します";
  };
  const got = () => { try{ return JSON.parse(localStorage.__rekilIrai || "[]"); }catch(e){ return []; } };
  if(/ebay\.com$/.test(location.hostname) && location.hash.startsWith("#irai=")){ localStorage.__rekilIrai = decodeURIComponent(location.hash.slice(6)); history.replaceState(null, "", location.pathname + location.search); }
  const row = code => got().find(d => d.code === code) || null;
  return {send, stores, rows: got, row, diff, draft, page, item, say, full, fromHtml, fromItem, M, read, set, fix, store};
})();
