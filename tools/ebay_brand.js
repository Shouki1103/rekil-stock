/* eBayの下書きを保存する直前に必ず通す確認（2026-12-25 代表「LOUIS VUITTONなのに他のブランドで登録されてた」3回目）。
   使い方：下書きの編集画面でこのファイルの中身を実行してから
     RekilBrand.check("LOUIS VUITTON", "M40156")   … ブランド, 型番（無ければ ""）
   製品のメーカー（国まで）と製品の安全性も、check の中でいっしょに確かめる（2026-12-25 LOUIS VUITTONの下書き10件で国が空欄、eBayの出品エラー）。
   "OK" で始まるときだけ保存してよい。"NG" なら直してからもう一度。読めないときも必ずNG（OKにしない）。
   読むだけで、画面は書き換えない。 */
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
  const check = (brand, mpn) => {
    const ng = [], b = read("Brand"), m = read("MPN"), t = title();
    if(!norm(brand)) ng.push("依頼のブランドが渡されていません");
    if(b.length !== 1) ng.push(b.length ? "Brand欄が1つに決まりません：" + b.join(" / ") : "Brand欄を読めません（空欄か、画面の作りが変わった）→ 画面を撮って目で確かめる");
    else if(!same(b[0], brand)) ng.push(`Brandが「${b[0]}」になっています（正しくは ${brand}）`);
    if(mpn && !m.some(x => norm(x) === norm(mpn))) ng.push(`MPNが「${m.join(" / ") || "空欄"}」です（正しくは ${mpn}）`);
    if(!t) ng.push("タイトルを読めません");
    else if(!SAME.concat([[norm(brand)]]).some(g => g.includes(norm(brand)) && g.some(x => norm(t).startsWith(x + " ")))) ng.push("タイトルの先頭がブランド名ではありません：" + t.slice(0, 40));
    if(norm(brand)) ng.push(...checkMaker(brand));
    ng.push(...checkSafety());
    return ng.length ? "NG 保存しない：" + ng.join("／") : `OK Brand：${b[0]}／MPN：${m[0] || "なし"}／メーカー：国まで入力済み`;
  };
  return {check, read, maker};
})();
