/* ReKiL 共通：eBay に出す前の素材チェック（2026-12-28）。決まりは eBay Japan の回答（2026-12）と、同社の CITES 解説による
   RekilNG.check("文字") → [{lv:"ng"|"warn", w:"見つけた言葉", t:"どうすればよいか"}]。「型押し」「風」「柄」「フェイク」が付いていれば本物扱いにしない */
(function(root){
  const FAKE = "(?:型押し|型押|エンボス|風|調|柄|プリント|フェイク|フォー|模様)", not = w => new RegExp(`(?<!フェイク|フォー|合成|人工)(?:${w})(?![^\\s、,／/]{0,6}${FAKE})`);
  const RULES = [
    ["ng", not("犬の毛皮|猫の毛皮|ドッグファー|キャットファー"), "犬・猫の毛皮は、eBayでは全面禁止です。出品できません。"],
    ["ng", not("象牙|アイボリー素材|べっ甲|鼈甲|べっこう|ウミガメ|象革|エレファント|ヒョウ革|豹革|トラ革|アザラシ|シールスキン"), "保護されている動物の素材です。eBayには出品できません。"],
    ["ng", not("クロコダイル|クロコ|アリゲーター|カイマン|ワニ革|パイソン|蛇革|ヘビ革|スネークスキン|スネーク革|リザード|トカゲ革"), "ワシントン条約（CITES）の対象になる革です。本物ならeBayには出品できません。型押し・プリントなら、そう書いてください（例：クロコ型押し → Croc-Embossed Leather）。"],
    ["warn", not("オーストリッチ|ダチョウ|ガルーシャ|エイ革|シャーク|サメ革|カンガルー"), "種類や国によって規制があります。出品前にeBay Japanに確認してください。"],
    ["warn", not("ミンク|フォックス|キツネ|ラビット|ウサギ|チンチラ|リアルファー|毛皮|ムートン|ファー(?!スト|ム)"), "本物の毛皮は、カリフォルニア州などへ送れないことがあります。動物の種類を確かめ、発送先に注意してください。フェイクなら Faux Fur と書いてください。"],
    ["warn", /ハラコ|ポニー|\bpony\b/i, "説明に「ハラコ」の直訳や Pony を使うと削除されることがあります。「Calf hair」「Printed Cowhide」と書いてください。"],
    ["warn", /(?:ヒョウ|豹|レオパード|ゼブラ|タイガー|トラ)柄|\b(?:leopard|zebra|tiger)\b(?!\s*print)/i, "本物の毛皮と間違われないように「Faux leopard print」のように、柄だと分かる書き方にしてください。"]];
  const check = s => { const t = String(s || "").normalize("NFKC"), O = []; RULES.forEach(([lv, re, m]) => { const x = t.match(re); if(x) O.push({lv, w:x[0], t:m}); }); return O; };
  const api = {check}; if(typeof module !== "undefined" && module.exports) module.exports = api; root.RekilNG = api;
})(typeof window !== "undefined" ? window : globalThis);
