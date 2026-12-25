/* eBayの下書きを保存する直前に必ず通す確認（2026-12-25 代表「LOUIS VUITTONなのに他のブランドで登録されてた」3回目）。
   使い方：下書きの編集画面でこのファイルの中身を実行してから
     RekilBrand.check("LOUIS VUITTON", "M40156")   … ブランド, 型番（無ければ ""）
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
  const check = (brand, mpn) => {
    const ng = [], b = read("Brand"), m = read("MPN"), t = title();
    if(!norm(brand)) ng.push("依頼のブランドが渡されていません");
    if(b.length !== 1) ng.push(b.length ? "Brand欄が1つに決まりません：" + b.join(" / ") : "Brand欄を読めません（空欄か、画面の作りが変わった）→ 画面を撮って目で確かめる");
    else if(!same(b[0], brand)) ng.push(`Brandが「${b[0]}」になっています（正しくは ${brand}）`);
    if(mpn && !m.some(x => norm(x) === norm(mpn))) ng.push(`MPNが「${m.join(" / ") || "空欄"}」です（正しくは ${mpn}）`);
    if(!t) ng.push("タイトルを読めません");
    else if(!SAME.concat([[norm(brand)]]).some(g => g.includes(norm(brand)) && g.some(x => norm(t).startsWith(x + " ")))) ng.push("タイトルの先頭がブランド名ではありません：" + t.slice(0, 40));
    return ng.length ? "NG 保存しない：" + ng.join("／") : `OK Brand：${b[0]}／MPN：${m[0] || "なし"}`;
  };
  return {check, read};
})();
