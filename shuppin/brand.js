/* ReKiL 出品データ：日本語で入れたブランド名を英語の表記に直す（2026-12-26 代表「ルイヴィトンならLOUIS VUITTONみたいに自動で変換」）
   例：ルイヴィトン スピーディ30 → LOUIS VUITTON スピーディ30 ／ ルイヴィトンバッグ → LOUIS VUITTONバッグ
   ブランドを足すときは下の表に1行足す（左＝出したい表記、右＝日本語の書き方。「・」の所は空白・中点があってもなくても合う）
   入力した欄だけを直す。保存済みのデータを裏でまとめて書き直すことには使わない */
(function(root){
const MAP = [
  ["LOUIS VUITTON", "ルイ・ヴィトン", "ルイ・ビトン", "ルイ・ヴイトン", "ヴィトン", "ビトン"],
  ["CHANEL", "シャネル"], ["HERMES", "エルメス"], ["GUCCI", "グッチ"], ["PRADA", "プラダ"], ["MIU MIU", "ミュウ・ミュウ", "ミュー・ミュー"],
  ["DIOR HOMME", "ディオール・オム"], ["Christian Dior", "クリスチャン・ディオール", "ディオール"],
  ["CELINE", "セリーヌ"], ["FENDI", "フェンディ"], ["LOEWE", "ロエベ"],
  ["YVES SAINT LAURENT", "イヴ・サン・ローラン", "イブ・サン・ローラン"], ["SAINT LAURENT", "サン・ローラン"],
  ["BOTTEGA VENETA", "ボッテガ・ヴェネタ", "ボッテガ・ベネタ", "ボッテガ"], ["BALENCIAGA", "バレンシアガ"], ["GOYARD", "ゴヤール"],
  ["BURBERRY", "バーバリー"], ["Salvatore Ferragamo", "サルヴァトーレ・フェラガモ", "サルバトーレ・フェラガモ", "フェラガモ"],
  ["COACH", "コーチ"], ["SEE BY CHLOE", "シー・バイ・クロエ"], ["Chloe", "クロエ"], ["GIVENCHY", "ジバンシィ", "ジバンシー", "ジバンシイ"],
  ["MARIO VALENTINO", "マリオ・ヴァレンティノ", "マリオ・バレンティノ", "マリオ・バレンチノ"], ["VALENTINO", "ヴァレンティノ", "バレンティノ"],
  ["Cartier", "カルティエ"], ["BVLGARI", "ブルガリ"], ["TIFFANY & Co.", "ティファニー"], ["ROLEX", "ロレックス"], ["OMEGA", "オメガ"], ["TAG HEUER", "タグ・ホイヤー"],
  ["MONCLER", "モンクレール"], ["CANADA GOOSE", "カナダ・グース"], ["TATRAS", "タトラス"], ["THE NORTH FACE", "ザ・ノース・フェイス", "ノース・フェイス"], ["patagonia", "パタゴニア"],
  ["COMME des GARCONS", "コム・デ・ギャルソン"], ["EMPORIO ARMANI", "エンポリオ・アルマーニ"], ["GIORGIO ARMANI", "ジョルジオ・アルマーニ"], ["ARMANI", "アルマーニ"],
  ["MCM", "エムシーエム"], ["Vivienne Westwood", "ヴィヴィアン・ウエストウッド", "ヴィヴィアン・ウェストウッド", "ビビアン・ウエストウッド", "ビビアン・ウェストウッド", "ヴィヴィアン"],
  ["TORY BURCH", "トリー・バーチ"], ["FURLA", "フルラ"], ["Kate Spade", "ケイト・スペード"], ["MICHAEL KORS", "マイケル・コース"], ["ANYA HINDMARCH", "アニヤ・ハインドマーチ", "アニヤ・ハインドマーチ"],
  ["Christian Louboutin", "クリスチャン・ルブタン", "ルブタン"], ["JIMMY CHOO", "ジミー・チュウ", "ジミー・チュー"], ["Berluti", "ベルルッティ"], ["dunhill", "ダンヒル"], ["ETRO", "エトロ"], ["LONGCHAMP", "ロンシャン"],
  ["MARC BY MARC JACOBS", "マーク・バイ・マーク・ジェイコブス"], ["MARC JACOBS", "マーク・ジェイコブス"], ["Maison Margiela", "メゾン・マルジェラ", "マルタン・マルジェラ", "マルジェラ"],
  ["MaxMara", "マックス・マーラ"], ["TOD'S", "トッズ"], ["DOLCE&GABBANA", "ドルチェ&ガッバーナ", "ドルチェ＆ガッバーナ", "ドルチェ・アンド・ガッバーナ", "ドルチェ・ガッバーナ", "ドルガバ"],
  ["VERSACE", "ヴェルサーチェ", "ヴェルサーチ", "ベルサーチェ", "ベルサーチ"], ["Acne Studios", "アクネ・ストゥディオズ", "アクネ・ステュディオズ"], ["sacai", "サカイ"], ["MULBERRY", "マルベリー"],
  ["Paul Smith", "ポール・スミス"], ["STELLA McCARTNEY", "ステラ・マッカートニー"], ["TUMI", "トゥミ"], ["JIL SANDER", "ジル・サンダー"], ["MARNI", "マルニ"], ["Loro Piana", "ロロ・ピアーナ"],
  ["BRUNELLO CUCINELLI", "ブルネロ・クチネリ"], ["POLO RALPH LAUREN", "ポロ・ラルフ・ローレン"], ["RALPH LAUREN", "ラルフ・ローレン"], ["Supreme", "シュプリーム"], ["OFF-WHITE", "オフ・ホワイト"], ["DIESEL", "ディーゼル"], ["MOSCHINO", "モスキーノ"],
  ["LANVIN en Bleu", "ランバン・オン・ブルー"], ["LANVIN", "ランバン"], ["MONTBLANC", "モンブラン"], ["Felisi", "フェリージ"], ["IL BISONTE", "イル・ビゾンテ"], ["HUNTING WORLD", "ハンティング・ワールド"], ["DELVAUX", "デルヴォー"], ["VALEXTRA", "ヴァレクストラ"],
];
/* オフホワイト（色）・サカイ・モンブランのように普通の言葉・名前でも使うものは、ブランド欄か商品名の先頭のときだけ直す */
const HEAD = new Set(["OFF-WHITE", "sacai", "MONTBLANC"]);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const JA = [], EN = MAP.map(m => m[0]).sort((a, b) => b.length - a.length);
MAP.forEach(([en, ...ja]) => ja.forEach(j => JA.push([j.split("・").map(reEsc).join("[\\s・･]*"), en, j.replace(/・/g, "").length])));
JA.sort((a, b) => b[2] - a[2]);
/* 前がカタカナ＝別の言葉の途中（例：○○コーチ）、後ろが小さい字・ー＝別の言葉（例：グッチッシマ、コーチェラ）、コーチジャケットは服の種類 */
const RE = new RegExp("(?<![ァ-ヺー])(?:" + JA.map(x => "(" + x[0] + ")").join("|") + ")(?![ァィゥェォャュョッー])(?!風|ブルー)(?!\\s*ジャケット)", "g");
const RE_EN = new RegExp("(?<![A-Za-z0-9])(?:" + EN.map(reEsc).join("|") + ")(?![A-Za-z0-9])", "gi");
const HALF = /[ｦ-ﾟ]+/g;
function conv(text){
  const src = String(text ?? ""); if(!src) return src;
  const t = src.replace(HALF, x => x.normalize("NFKC")); let hit = false;
  const has = en => new RegExp("(?<![A-Za-z0-9])" + reEsc(en) + "(?![A-Za-z0-9])", "i").test(t);
  let out = t.replace(RE, (m, ...a) => { const k = a.slice(0, JA.length).findIndex(x => x !== undefined), en = JA[k][1], pos = a[JA.length];
    if(HEAD.has(en) && t.slice(0, pos).trim()) return m;
    if(has(en)) return m;               /* 「ルイヴィトン(LOUIS VUITTON)」のように英語も書いてあればそのまま */
    hit = true; return en; });
  if(!hit) out = src;
  /* 英語の大文字・小文字もそろえる（louis vuitton → LOUIS VUITTON） */
  return out.replace(RE_EN, (m, pos) => { const en = EN.find(x => x.toLowerCase() === m.toLowerCase()); return HEAD.has(en) && out.slice(0, pos).trim() ? m : en; });
}
/* どの欄を直すか：ブランド欄（一覧から選ぶオークネットは除く）と、商品名（エコリングのようにブランド欄が無いもの・ブランド欄が空のとき） */
const forKey = (a, k, brand) => !a || a.aucnet ? false : k === "brand" ? true : k === "name" ? !!a.noBrand || !String(brand || "").trim() : false;
const api = {conv, forKey, MAP}; if(typeof module !== "undefined" && module.exports) module.exports = api; root.BRANDEN = api;
})(typeof window !== "undefined" ? window : globalThis);
