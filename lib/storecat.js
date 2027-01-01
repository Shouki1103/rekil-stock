/* eBayストアのカテゴリ（ブランド別ページ）の決まり。ここ1か所だけ（2027-01-01 代表「下書き依頼アプリに依頼する際に変更して」）。
   RekilStoreCat.of(ブランド, モデル名) → ストアカテゴリの名前（eBayの一覧の表示と同じ文字）。ブランドが空なら ""。
   カテゴリを増やす時は、先に eBay の「ストアカテゴリ」で作ってから LIST と of に足す。 */
window.RekilStoreCat = (() => {
  const LIST = ["Louis Vuitton > Speedy", "Louis Vuitton > Neverfull", "Louis Vuitton > Papillon", "Louis Vuitton > Other Louis Vuitton", "Bottega Veneta", "Dior", "Goyard", "Chloé", "Chanel", "Fendi", "Other Brands"];
  const n = s => String(s || "").normalize("NFKC").toLowerCase().replace(/[éèê]/g, "e").replace(/\s+/g, " ").trim();
  const of = (brand, model) => {
    const b = n(brand), m = n(model); if(!b) return "";
    if(/vuitton/.test(b)) return /speedy|スピーディ|スピ-ディ/.test(m) ? LIST[0] : /neverfull|ネヴァーフル|ネバーフル/.test(m) ? LIST[1] : /papillon|パピヨン/.test(m) ? LIST[2] : LIST[3];
    if(/^bottega/.test(b)) return LIST[4];
    if(b === "dior" || b === "christian dior") return LIST[5];
    if(/^goyard/.test(b)) return LIST[6];
    if(b === "chloe") return LIST[7];
    if(/^chanel/.test(b)) return LIST[8];
    if(/^fendi/.test(b)) return LIST[9];
    return LIST[10];
  };
  return {LIST, of};
})();
