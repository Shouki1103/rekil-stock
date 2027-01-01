/* eBayの下書きを保存する直前に必ず通す確認（2026-12-25 代表「LOUIS VUITTONなのに他のブランドで登録されてた」3回目）。
   使い方：下書きの編集画面でこのファイルの中身を実行してから
     RekilBrand.check("LOUIS VUITTON", "M40156")   … ブランド, 型番（無ければ ""）
   製品のメーカー（国まで）と製品の安全性も、check の中でいっしょに確かめる（2026-12-25 LOUIS VUITTONの下書き10件で国が空欄、eBayの出品エラー）。
   "OK" で始まるときだけ保存してよい。"NG" なら直してからもう一度。読めないときも必ずNG（OKにしない）。
   読むだけで、項目は書き換えない。
   2026-12-26 代表「何回も言ってるけど同じミスする、どうにかして」（4回目）で追加：
     ・このファイルを実行した時点で、ブランドが違う間は保存・出品ボタンを押しても止まる（Claude が JS で click しても止まる）。外す方法は作らない。直してから押す。
     ・下書きの編集画面で RekilBrand.audit() … 全部の下書きの Brand を1件ずつ読む（保存後にくずれたものを見つける）。進み具合と結果は RekilBrand.au。 */
/* 2026-12-31 代表「外側と内側の素材が全く違う」「複数選んだのに1つしか入っていない」で追加：
     先に tools/ebay_irai.js も実行し、保存の直前に await RekilBrand.all(依頼の1行) を通す。ブランドだけでなく素材・色・留め具・付属品・製造国・サイズまで依頼と照らす。
     all がOKになってから項目を1つでも変えると取り消しになり、もう一度 all を通すまで、保存・出品ボタンは押しても止まる。
     依頼シートに無い商品だけ RekilBrand.all("依頼なし", ブランド, 型番)。 */
window.RekilBrand = (() => {
  const norm = s => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
  /* アプリの表記 → eBayの候補の表記（どちらでも正しい） */
  const SAME = [["CHRISTIAN DIOR", "DIOR"], ["SAINT LAURENT", "YVES SAINT LAURENT"], ["FERRAGAMO", "SALVATORE FERRAGAMO"]];
  const same = (a, b) => { a = norm(a); b = norm(b); return !!a && (a === b || SAME.some(g => g.includes(a) && g.includes(b))); };
  const read = name => {
    const els = [...document.querySelectorAll(`[name="attributes.${name}"]`)];
    return [...new Set(els.map(e => (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? e.value : e.innerText || "").replace(/\s+/g, " ").trim()))].filter(Boolean);
  };
  const title = () => { const e = document.querySelector('input[name="title"], textarea[name="title"]'); return e ? e.value : ""; };
  /* 製品のメーカー：eBayは 番地・市・郵便番号・国 の4つが無いと出品できない。[ブランド, 会社名, 番地, 市, 郵便番号, 国] */
  const MAKERS = [
    [["LOUIS VUITTON"], "Louis Vuitton Malletier", "2 rue du Pont-Neuf", "Paris", "75001", "フランス"],
    [["BOTTEGA VENETA"], "Bottega Veneta S.r.l.", "Localita Conti Maltraverso 1", "Montebello Vicentino", "36054", "イタリア"],
    [["MARC JACOBS"], "Marc Jacobs International", "72 Spring Street", "New York", "10012", "米国"],
    [["CHANEL"], "Chanel SAS", "135 Avenue Charles de Gaulle", "Neuilly-sur-Seine", "92200", "フランス"],
    [["CHRISTIAN DIOR", "DIOR"], "Christian Dior Couture", "30 Avenue Montaigne", "Paris", "75008", "フランス"],
    [["FENDI"], "FENDI S.r.l.", "Palazzo della Civilta", "Rome", "00144", "イタリア"],
    [["BALENCIAGA"], "Balenciaga", "40 Rue de Sevres", "Paris", "75007", "フランス"],
    [["CHLOE"], "Chloé SAS", "5/7 avenue Percier", "Paris", "75008", "フランス"],
    [["GUCCI"], "Guccio Gucci", "Via dei Tornabuoni 73/R", "Firenze", "50123", "イタリア"],
    [["LOEWE"], "Loewe", "Calle Goya 4", "Madrid", "28001", "スペイン"],
    [["GOYARD"], "Goyard St-Honore", "233 Rue Saint-Honore", "Paris", "75001", "フランス"]
  ];
  const COUNTRY = {"フランス": ["FRANCE"], "イタリア": ["ITALY"], "スペイン": ["SPAIN"], "米国": ["アメリカ", "アメリカ合衆国", "UNITED STATES", "USA"]};
  const leaf = t => [...document.querySelectorAll("body *")].filter(e => !e.children.length && e.getClientRects().length && e.textContent.trim() === t);
  /* 画面に出ているメーカーの枠の文字。住所の行は「市, 州, 郵便番号, 国」。国が空欄だと郵便番号で終わる */
  const maker = () => {
    for(const e of leaf("メーカー").concat(leaf("Manufacturer"))){
      let c = e.parentElement;
      for(let i = 0; c && i < 5; i++, c = c.parentElement){
        const t = (c.innerText || "").split("\n").map(x => x.trim()).filter(Boolean);
        if(t.length >= 4) return t;
      }
    }
    return null;
  };
  const checkMaker = brand => {
    const ng = [], t = maker();
    if(!t) return ["製品のメーカーを読めません（オフか空欄）→ オンにして入れる"];
    const m = MAKERS.find(x => x[0].includes(norm(brand)));
    if(!m) return [`「${brand}」のメーカー住所が tools/ebay_brand.js の MAKERS にありません → 調べて1行足す`];
    const all = norm(t.join(" ")), [, name, street, city, zip, country] = m;
    for(const [k, v] of [["会社名", name], ["番地", street], ["市", city], ["郵便番号", zip]]) if(!all.includes(norm(v))) ng.push(`製品のメーカーの${k}が違うか空欄です（正しくは ${v}）`);
    const line = t.find(x => x.includes(zip)) || "", last = norm(line.split(",").pop());
    if(![country].concat(COUNTRY[country]).some(x => norm(x) === last)) ng.push(`製品のメーカーの「国/地域」が空欄か違います（正しくは ${country}）→ メーカーの「⋮」→「表示・編集」→ 国/地域で選んで保存`);
    return ng;
  };
  /* 安全情報は複数選ぶと「警告：3歳未満…(+1)」と表示されるので、選択済みの候補（aria-checked）も読む */
  const checkSafety = () => {
    const on = [...document.querySelectorAll('[aria-checked="true"],[aria-selected="true"]')].map(e => e.textContent).join(" ");
    const btn = [...document.querySelectorAll("button")].map(e => e.textContent).filter(x => /警告：/.test(x)).join(" ");
    const all = on + " " + btn, two = /\(\+\s*\d/.test(btn);
    const a = all.includes("3歳未満の子供には適していません"), b = all.includes("子供の手の届かないところに保管");
    if(a && b || (a || b) && two) return [];
    return ["製品の安全性に「3歳未満不適」「子供の手の届かない所に保管」の2つが入っていません"];
  };
  /* Brand以外の「いつも同じ」項目と余分な項目（2026-12-30 代表「その他も同様におかしい部分あったら直すように」「今後起こらないように」）。バッグだけ */
  const KOTEI = {"Department": "Women", "Character": "None", "Vintage": "Yes", "Customized": "No", "Handmade": "No", "Personalize": "No", "Unit Quantity": "1", "Unit Type": "Unit", "Accents": "Logo", "Theme": "Y2K"};
  const FILLED = ["Exterior Color", "Exterior Material", "Style", "Type", "Size", "Model", "Bag Width", "Bag Height", "Bag Depth", "Occasion"];
  const AMARI = ["Exterior Colour"];
  /* get(項目名) → 値。無い項目は null、空欄は "" */
  const others = get => {
    if(get("Bag Width") === null) return [];
    const ng = [];
    for(const k in KOTEI){ const v = get(k); if(norm(v) !== norm(KOTEI[k])) ng.push(`${k}が「${v || "空欄"}」です（正しくは ${KOTEI[k]}）`); }
    for(const k of FILLED) if(!get(k)) ng.push(`${k}が空欄です`);
    for(const k of AMARI) if(get(k) !== null) ng.push(`余分な項目「${k}」があります → 右のゴミ箱で消す`);
    return ng;
  };
  /* Vintage・Department などは入力欄ではなく丸いボタン（ul[aria-label] の中の aria-pressed="true"）で選ぶ形（2026-12-30 実際の画面で確認） */
  const fromPage = k => {
    if(document.querySelector(`[name="attributes.${k}"]`)) return read(k)[0] || "";
    const u = document.querySelector(`.summary__attributes--value ul[aria-label="${k}"]`);
    return u ? [...u.querySelectorAll('[aria-pressed="true"]')].map(e => e.innerText.trim()).join(" / ") : null;
  };
  const check = (brand, mpn) => {
    const ng = [], b = read("Brand"), m = read("MPN"), t = title();
    if(!norm(brand)) ng.push("依頼のブランドが渡されていません");
    if(b.length !== 1) ng.push(b.length ? "Brand欄が1つに決まりません：" + b.join(" / ") : "Brand欄を読めません（空欄か、画面の作りが変わった）→ 画面を撮って目で確かめる");
    else if(!same(b[0], brand)) ng.push(`Brandが「${b[0]}」になっています（正しくは ${brand}）`);
    if(mpn && !m.some(x => norm(x) === norm(mpn))) ng.push(`MPNが「${m.join(" / ") || "空欄"}」です（正しくは ${mpn}）`);
    if(!t) ng.push("タイトルを読めません");
    else if(!SAME.concat([[norm(brand)]]).some(g => g.includes(norm(brand)) && g.some(x => norm(t).startsWith(x + " ")))) ng.push("タイトルの先頭がブランド名ではありません：" + t.slice(0, 40));
    if(norm(brand)) ng.push(...checkMaker(brand));
    ng.push(...checkSafety(), ...others(fromPage));
    return ng.length ? "NG 保存しない：" + ng.join("／") : `OK Brand：${b[0]}／MPN：${m[0] || "なし"}／メーカー：国まで入力済み`;
  };
  /* 全項目の確認。通った時の画面の中身を覚えておき、変わったら無効にする */
  let pass = null;
  const sig = () => location.pathname + "|" + title() + "|" + [...document.querySelectorAll('[name^="attributes."]')].map(e => e.name + "=" + (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? e.value : e.innerText || "").replace(/\s+/g, " ").trim()).join("|");
  const passed = () => !!pass && pass === sig();
  const all = async (row, brand, mpn) => {
    pass = null;
    if(row !== "依頼なし" && (!row || !row.brand || row.extMat === undefined)) return "NG 保存しない：依頼の1行をそのまま渡してください（RekilIrai.row(管理番号)。ブランドと型番だけの物は受け付けません）";
    if(row !== "依頼なし" && !window.RekilIrai) return "NG 保存しない：先に tools/ebay_irai.js を実行してください";
    const d = row === "依頼なし" ? [] : await window.RekilIrai.page(row);
    /* 依頼シートに無い商品（再出品など）も、ストアのカテゴリが Other のままなら止める（2027-01-01 代表「類似出品したら自動で各ページにも反映」） */
    const sb = document.querySelector('button[name="primaryStoreCategoryId"]'); if(row === "依頼なし" && sb && /^(other|その他|その他の商品)$/i.test(sb.innerText.trim())) return "NG 保存しない：ストアカテゴリが Other のままです → ブランドのカテゴリ（lib/storecat.js の決まり）を選ぶ";
    const c = check(row === "依頼なし" ? brand : row.brand, row === "依頼なし" ? mpn : row.mpn || "");
    if(!c.startsWith("OK") || d.length) return "NG 保存しない：" + [c.startsWith("OK") ? "" : c.replace(/^NG 保存しない：/, ""), d.length ? window.RekilIrai.say(d).slice(3) : ""].filter(Boolean).join("／");
    pass = sig(); return c + (row === "依頼なし" ? "" : "／依頼の全項目と一致");
  };
  /* ここから：ブランド違いのまま保存・出品できないようにする */
  const KNOWN = ["LOUIS VUITTON","CHANEL","HERMES","GUCCI","PRADA","MIU MIU","DIOR HOMME","CHRISTIAN DIOR","DIOR","CELINE","FENDI","LOEWE","YVES SAINT LAURENT","SAINT LAURENT","BOTTEGA VENETA","BALENCIAGA","GOYARD","BURBERRY","SALVATORE FERRAGAMO","FERRAGAMO","COACH","SEE BY CHLOE","CHLOE","GIVENCHY","MARIO VALENTINO","VALENTINO","CARTIER","BVLGARI","TIFFANY & CO","ROLEX","OMEGA","MONCLER","MCM","VIVIENNE WESTWOOD","TORY BURCH","FURLA","KATE SPADE","MICHAEL KORS","CHRISTIAN LOUBOUTIN","JIMMY CHOO","ETRO","LONGCHAMP","MARC BY MARC JACOBS","MARC JACOBS","MAISON MARGIELA","MAX MARA","TOD'S","DOLCE & GABBANA","VERSACE","MULBERRY","MONTBLANC","DELVAUX","VALEXTRA"];
  const key = s => norm(s).replace(/[^A-Z0-9]/g, "");
  const LOOSE = [["DIOR HOMME", "DIOR", "CHRISTIAN DIOR"], ["KATE SPADE", "KATE SPADE NEW YORK"], ["VALENTINO", "VALENTINO GARAVANI"], ["MAISON MARGIELA", "MARTIN MARGIELA", "MAISON MARTIN MARGIELA"], ["BVLGARI", "BULGARI"]];
  const eq = (a, b) => !!key(a) && (key(a) === key(b) || SAME.concat(LOOSE).some(g => g.some(x => key(x) === key(a)) && g.some(x => key(x) === key(b))));
  /* タイトルの先頭のブランド（長い名前から見る）。知らないブランドは "" */
  const titleBrand = t => KNOWN.slice().sort((a, b) => b.length - a.length).find(b => (norm(t).replace(/[^A-Z0-9]+/g, " ").trim() + " ").startsWith(b.replace(/[^A-Z0-9]+/g, " ").trim() + " ")) || "";
  /* {st:"ok"|"ng"|"unknown", msg}。ng のときだけ止める */
  const judge = (t, b, mpn) => {
    const want = titleBrand(t); b = String(b || "").trim();
    if(want && eq(b, want)) return {st: "ok", want, b, msg: "Brand：" + b};
    if(want) return {st: "ng", want, b, msg: `Brandが「${b || "空欄"}」です。正しくは「${want}」`};
    if(b && mpn && key(b) === key(mpn) || /^[A-Z]{1,3}[-\s]?\d{3,}/i.test(b)) return {st: "ng", want, b, msg: `Brandに型番「${b}」が入っています`};
    if(b && (key(t)).startsWith(key(b))) return {st: "ok", want, b, msg: "Brand：" + b};
    return {st: "unknown", want, b, msg: `Brand「${b || "空欄"}」が合っているか、目で確かめてください`};
  };
  const now = () => {
    const t = title(); if(!t || !document.querySelector('[name="attributes.Brand"]')) return null;
    const b = read("Brand"), m = read("MPN")[0] || "", all = b.map(x => judge(t, x, m));
    return all.find(x => x.st === "ng") || all.find(x => x.st === "unknown") || all[0] || judge(t, "", m);
  };
  const HOW = "直し方：Brand欄の「消去」→ ブランド名で検索 → まったく同じ名前を選ぶ";
  const show = (msg, color) => {
    let e = document.getElementById("rekil-brand-bar");
    if(!msg){ if(e) e.remove(); return; }
    if(!e){ e = document.createElement("div"); e.id = "rekil-brand-bar"; e.setAttribute("role", "status"); (document.body || document.documentElement).append(e); }
    e.style.cssText = `position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;max-width:min(92vw,760px);padding:12px 18px;border-radius:10px;background:${color};color:#fff;font:700 15px/1.5 sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.35);white-space:pre-line;pointer-events:none`;
    if(e.textContent !== msg) e.textContent = msg;
  };
  const SAVE = /^(保存して後で使用|下書きを保存|出品|出品する|今すぐ出品|変更|変更を保存|修正する|save for later|save draft|list it|list item|list|revise it|save changes|update)$/i;
  let blocked = 0;
  const stop = ev => {
    if(!/^\/(sl|lstng)/.test(location.pathname)) return;
    const el = ev.target && ev.target.closest && ev.target.closest("button,[role=button],a,input[type=submit]");
    if(!el || el.closest("[role=dialog]") && !/^(出品|出品する|list it)$/i.test((el.innerText || "").trim())) return;
    if(!SAVE.test((el.innerText || el.value || "").replace(/\s+/g, " ").trim())) return;
    const j = now(); if(!j) return;
    if(j.st !== "ng" && passed()) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); blocked = Date.now();
    show(j.st === "ng" ? `保存・出品を止めました\n${j.msg}\n${HOW}` : "保存・出品を止めました\n依頼の全項目との確認（RekilBrand.all）がまだか、確認の後に項目が変わりました", "#c62828");
  };
  /* 同じ画面で2回実行しても、止める仕組みは1つだけ */
  if(window.__rekilBrandStop) window.removeEventListener("click", window.__rekilBrandStop, true);
  window.__rekilBrandStop = stop; window.addEventListener("click", stop, true);

  /* 下書き一覧の全件確認。読むだけ。1件ずつ間隔をあける */
  const au = {st: "", n: 0, all: 0, ng: [], unknown: [], fail: []};
  /* irai：今回の依頼 {"3763":RekilIrai.row("P261215-3763"), …}（依頼の1行をそのまま。素材・色・付属品なども全部照らす。2026-12-31）（キーは管理番号の下4桁。同じ下4桁が2件あれば {"3482":[{…},{…}]}）。
     渡すと、タイトルだけでなく依頼のブランド・型番とも照らす。一覧に無い番号は nai に入る */
  const audit = async irai => {
    if(au.st === "作業中") return au;
    /* 下書き一覧の画面では eBay がこのファイルの読み込みを止める（CSP。2026-12-30 確認）。編集画面で実行すれば、一覧を裏で読んで全件を確かめる */
    const pick = d => [...d.querySelectorAll('a[href*="draft_id="],a[href*="draftId="]')].map(a => new URL(a.getAttribute("href"), location.origin).href);
    let hrefs = pick(document);
    if(!hrefs.length) try{ hrefs = pick(new DOMParser().parseFromString(await (await fetch("/sh/lst/drafts?limit=200", {credentials: "include"})).text(), "text/html")); }catch(e){}
    const rows = [...new Map(hrefs.map(h => [(h.match(/draft_?id=(\d+)/i) || [])[1], h])).values()].map(href => ({href, t: ""}));
    Object.assign(au, {st: "作業中", n: 0, all: rows.length, ng: [], unknown: [], fail: [], iraiOk: [], nai: []});
    if(!rows.length){ au.st = "止まりました：下書きの一覧を読めません（下書きの編集画面で実行する。ログインも確かめる）"; return au; }
    const at = (h, k) => { const m = h.match(new RegExp(`"attributes\\.${k}","value":\\[([^\\]]*)`)); if(!m) return null; const v = m[1].match(/"((?:[^"\\]|\\.)*)"/); try{ return v ? JSON.parse(`"${v[1]}"`) : ""; }catch(e){ return v[1]; } };
    for(const x of rows){
      try{
        const res = await fetch(x.href, {credentials: "include"});
        if(!res.ok || /signin/.test(res.url)){ au.st = "止まりました：eBayが読み込みを断りました（ログインを確かめて、時間をおいてからやり直す）"; return au; }
        const h = await res.text(), b = at(h, "Brand"), m = at(h, "MPN") || "";
        x.t = (() => { const q = h.match(/"title","value":"((?:[^"\\]|\\.)*)"/); try{ return q ? JSON.parse(`"${q[1]}"`) : ""; }catch(e){ return ""; } })();
        if(b === null || !x.t) au.fail.push({...x, msg: "読めませんでした"});
        else { const j = judge(x.t, b, m); const o = others(k => at(h, k)), no = (x.t.match(/(\d{4})\s*$/) || [])[1], w = irai && no && irai[no] ? [].concat(irai[no]) : null;
          if(w){ const hit = w.find(q => eq(b, q.brand) && (!q.mpn || norm(m) === norm(q.mpn))); const d = !hit ? [] : !window.RekilIrai || hit.extMat === undefined ? [{f: "確認", want: ["依頼の1行をそのまま渡す"], now: ["ブランドと型番だけ"]}] : window.RekilIrai.diff(hit, window.RekilIrai.fromHtml(h));
            if(hit && d.length) o.unshift("依頼と違います（" + (window.RekilIrai ? window.RekilIrai.say(d).slice(3) : "tools/ebay_irai.js を実行していません") + "）"); else if(hit) au.iraiOk.push({no, brand: b, mpn: m}); else o.unshift(`依頼と違います（依頼：${w.map(q => q.brand + " " + (q.mpn || "型番なし")).join("／")}　今：${b || "空欄"} ${m || "型番なし"}）`); } if(j.st !== "ok" || o.length) au[j.st === "unknown" ? "unknown" : "ng"].push({...x, brand: b, mpn: m, msg: [j.st === "ok" ? "" : j.msg, ...o].filter(Boolean).join("／")}); }
      }catch(e){ au.fail.push({...x, msg: "読めませんでした"}); }
      au.n++; if(au.n < rows.length) await new Promise(z => setTimeout(z, 1500 + Math.random() * 2000));
    }
    const all = [...au.iraiOk.map(x => x.no), ...au.ng.concat(au.unknown).map(x => (x.t.match(/(\d{4})\s*$/) || [])[1])];
    for(const no in irai || {}) if(all.filter(x => x === no).length < [].concat(irai[no]).length) au.nai.push(no);
    au.st = "完了"; return au;
  };
  return {all, passed, check, read, maker, judge, now, titleBrand, show, audit, au, HOW, blocked: () => blocked};
})();
