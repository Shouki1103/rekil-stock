/* eBayストアのカテゴリ（ブランド別ページ）の決まり。ここ1か所だけ（2027-01-01 代表「下書き依頼アプリに依頼する際に変更して」）。
   RekilStoreCat.of(ブランド, モデル名, 型番) → ストアカテゴリの名前（eBayの一覧の表示と同じ文字）。ブランドが空なら ""。
   ブランドだけで決まる。モデル名が空のルイヴィトンは型番で見て、それでも分からなければ Other Louis Vuitton（＝仮。unsure が true）。最後は必ず Claude が写真を見て決める（tools/ebay_irai.js の send）。
   カテゴリを増やす時は、先に eBay の「ストアカテゴリ」で作ってから LIST と of に足す。 */
window.RekilStoreCat = (() => {
  const LIST = ["Louis Vuitton > Speedy", "Louis Vuitton > Neverfull", "Louis Vuitton > Papillon", "Louis Vuitton > Other Louis Vuitton", "Bottega Veneta", "Dior", "Goyard", "Chloé", "Chanel", "Fendi", "Other Brands"];
  const n = s => String(s || "").normalize("NFKC").toLowerCase().replace(/[éèê]/g, "e").replace(/\s+/g, " ").trim();
  /* モデル名が空の時だけ使う、ルイヴィトンの型番（はっきりしている物だけ） */
  const NO = [/^(M4152[2468]|M41534|M4110[6-9]|M4111[1-3]|N4136[3-5]|N4137[01]|N41533)$/, /^(M4015[5-7]|M40513|M41177|M4099[05]|N5110[5-9]|N51110|N4135[7-9]|N4136[0-2])$/, /^(M5136[56]|M5138[56]|N5130[34])$/];
  const no = s => NO.findIndex(r => r.test(String(s || "").normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "")));
  const unsure = (brand, model, mpn) => /vuitton/.test(n(brand)) && !n(model) && no(mpn) < 0;
  const of = (brand, model, mpn) => {
    const b = n(brand), m = n(model); if(!b) return "";
    if(/vuitton/.test(b) && !m && no(mpn) >= 0) return LIST[no(mpn)];
    if(/vuitton/.test(b)) return /speedy|スピーディ|スピ-ディ/.test(m) ? LIST[0] : /neverfull|ネヴァーフル|ネバーフル/.test(m) ? LIST[1] : /papillon|パピヨン/.test(m) ? LIST[2] : LIST[3];
    if(/^bottega/.test(b)) return LIST[4];
    if(b === "dior" || b === "christian dior") return LIST[5];
    if(/^goyard/.test(b)) return LIST[6];
    if(b === "chloe") return LIST[7];
    if(/^chanel/.test(b)) return LIST[8];
    if(/^fendi/.test(b)) return LIST[9];
    return LIST[10];
  };
  return {LIST, of, unsure};
})();
