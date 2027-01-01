/* ReKiL 手数料表：ここ1か所だけ（2027-01-01 代表「手数料表を1か所にまとめて」）
   使っているアプリ：利益計算（rekil-rieki。全販路の4面も）・指値と予算（yosan）・業販記帳（seisan）・出品データ（shuppin/fees.js）・オファー下限（offer）
   料率が変わったら、ここだけ直す → tools/keisan_test.py の正解も直す → python3 tools/selftest.py で金額を確かめる → push
   → PC版の利益計算はここを読めないので tools/rieki_pc.py で作り直して公開する（CLAUDE.md「手数料表」）
   別に持っている物：在庫/売上管理シートの数式（zaiko/sheet-tesuryo.gs。シートの中で動くため）・トレカ（soba・psa.html）
   金額はどれも1点ずつ・税別の手数料。fee(価格) の価格は税別の落札額（JDSの売りだけ sell.jds.fee は税込の売上、feeEx は税別） */
(function(root){
"use strict";
var JDS_NEW = "2027-01-01";   /* JDS：2027年1月の開催分から税別・買い手3％・売り手2％。それより前は内税10％・売り手0円 */
function pctFee(r){ return function(p){ return p*r; }; }
var buy = {
  ecoring_brand:{ short:"エコリング ブランド", pct:0, hint:"〜1万 : 500円 ／ 〜49,999円 : 1,000円 ／ 5万〜 : 2,000円 ／ 10万〜 : 4,000円 ／ 50万〜 : 8,000円 ／ 100万〜 : 10,000円", fee:function(b){ return b<=10000?500:b<50000?1000:b<100000?2000:b<500000?4000:b<1000000?8000:10000; } },   /* 2027-01-01 手数料規程（2025年7月版）と請求書（792回24万円・871回13.1万円が4,000円）で確認。売る側は5万〜ずっと2,000円 */
  ecoring_tool:{ short:"エコリング 道具", pct:10, hint:"入札額 × 10%（＋消費税10%）", fee:pctFee(0.10) },
  aucnet:{ short:"オークネット", pct:4, hint:"入札額 × 4%", fee:pctFee(0.04) },
  apre:{ short:"アプレ／大吉 ブランド／ペンギン", pct:5, hint:"落札手数料 入札額 × 5%（＋消費税10%）※アプレ／大吉 ブランド／ペンギン", fee:pctFee(0.05) },
  komehyo_apparel:{ short:"コメ兵 アパレル", pct:5, hint:"アパレル落札手数料 〜1万:15% ／〜2万:10% ／2万超:5%（＋消費税10%）", fee:function(b){ return b*(b<=10000?0.15:b<=20000?0.10:0.05); } },
  monobank:{ short:"モノバンク他（コメ兵 時計等・大吉 時計含む）", pct:3, hint:"落札手数料 入札額 × 3%（＋消費税10%）※モノバンク・おたからや・タイムレス・JWA・リバオク（バッグ・時計）・コメ兵（時計・バッグ・小物）・大吉（時計）", fee:pctFee(0.03) },
  rebaoku_apparel:{ short:"リバオク アパレル／大吉 アパレル・カメラ／エコリング 道具", pct:10, hint:"落札手数料 入札額 × 10%（＋消費税10%）※リバオク アパレル・大吉 アパレル/カメラ・エコリング 道具", fee:pctFee(0.10) },
  hamaya:{ short:"浜屋", pct:3.3, hint:"入札額 × 3.3% ＋ 220円", fee:function(b){ return b*0.033+220; } },
  jds:{ short:"JDS", pct:3, hint:"入札額（税別）× 3%（＋消費税10%）※2027年1月〜 会場・オンライン一律", fee:pctFee(0.03) },
  jba:{ short:"JBA", pct:5, hint:"〜¥10,000 : 500円 ／ 〜¥99,999 : 5% ／ それ以上 : 2%", fee:function(b){ return b<=10000?500:b*(b<=99999?0.05:0.02); } },
  prime:{ short:"プライム", pct:8, hint:"入札額 × 8%", fee:pctFee(0.08) },
  trefac:{ short:"トレファク", pct:5, hint:"〜¥199,999 : 5% ／ それ以上 : 1%", fee:function(b){ return b*(b<=199999?0.05:0.01); } },
  sb_brand:{ short:"スターバイヤーズ 時計/ジュエリー/バッグ", pct:5, hint:"落札手数料 入札額 × 5%（＋消費税10%）＋参加費（税込）10万未満:1,100／50万未満:5,500／50万以上:11,000", part:function(b){ return b<100000?1100:b<500000?5500:11000; }, fee:function(b){ return b*0.05+this.part(b)/1.1; } },
  sb_small:{ short:"スターバイヤーズ アクセサリー/小物", pct:5, hint:"落札手数料 入札額 × 5%（＋消費税10%）＋参加費（税込）10万未満:1,100／10万以上:3,300", part:function(b){ return b<100000?1100:3300; }, fee:function(b){ return b*0.05+this.part(b)/1.1; } },
  sb_apparel:{ short:"スターバイヤーズ アパレル/靴/シルバー", pct:10, hint:"落札手数料 入札額 × 10%（＋消費税10%）＋参加費（税込）10万未満:1,100／10万以上:3,300", part:function(b){ return b<100000?1100:3300; }, fee:function(b){ return b*0.10+this.part(b)/1.1; } },
  diversity:{ short:"ダイバーシティ", pct:5, hint:"入札額 × 5%（目安）", fee:pctFee(0.05) },
  other:{ short:"その他", pct:0, taxIncluded:true, hint:"入力額がそのまま仕入値（手数料・消費税の上乗せ無し／内税として計算)", fee:function(){ return 0; } }
};
/* 業者名だけで選ぶアプリ（指値と予算・業販記帳）用。分類で率が変わる業者は目安（大吉は高い方のカメラ・アパレル） */
var names = {"オークネット":"aucnet","エコリング":"ecoring_brand","JDS":"jds","コメ兵":"monobank","アプレ":"apre","JWA":"monobank","JBA":"jba","モノバンク":"monobank","プライム":"prime","大吉":"rebaoku_apparel","スターバイヤーズ":"sb_brand","リバオク":"monobank","ペンギン":"apre","トレファク":"trefac","ダイバーシティ":"diversity"};
/* 買い手の手数料（％）。エコリングは定額なので0。知らない業者は null */
function rate(name, date){ if(name==="JDS" && date && date<JDS_NEW) return 10; var k = names[name]; return k ? buy[k].pct : null; }

var sell = {
  ecoring_brand:{ label:"エコリング【ブランド】", hint:"〜1万:500 ／〜4.9万:1,000 ／5万〜:2,000（＋撮影400）", photo:400, fee:function(p){ return p<=10000?500:p<=49999?1000:2000; } },
  ecoring_tool:{ label:"エコリング【道具】", hint:"売上 × 10%（＋撮影400）", photo:400, fee:pctFee(0.10) },
  aucnet:{ label:"オークネット", hint:"売上 × 3%・最低700円（＋撮影300）", photo:300, fee:function(p){ return Math.max(700,p*0.03); } },
  jds:{ label:"JDS", hint:"販売額（税込＝落札額×1.1）で入力。落札額（税別）× 2%（＋消費税）※2027年1月〜", photo:0, fee:function(p){ return p/1.1*0.02; }, feeEx:function(x,date){ return date && date<JDS_NEW ? 0 : x*0.02; } },
  komehyo_bag:{ label:"コメ兵【バッグ・小物】", hint:"〜2万:1,000円 ／2万超:5%（＋事務1,000）", photo:1000, fee:function(p){ return p<=20000?1000:p*0.05; } },
  prime:{ label:"プライムオークション", hint:"手数料無料", photo:0, fee:function(){ return 0; } },
  jba:{ label:"JBA", hint:"売上 × 3%（＋撮影500）", photo:500, fee:pctFee(0.03) },
  monobank:{ label:"ものバンク", hint:"売上 × 5%（＋撮影500）", photo:500, fee:pctFee(0.05) },
  hamaya:{ label:"浜屋", hint:"売上 × 3.3% ＋ 400円", photo:400, fee:pctFee(0.033) },
  apre:{ label:"アプレ", hint:"〜1万:一律500円 ／1万超:3%", photo:0, fee:function(p){ return p<=10000?500:p*0.03; } },
  jwa:{ label:"JWA", hint:"30万未満:5% ／30万以上:3%", photo:0, fee:function(p){ return p*(p<300000?0.05:0.03); } },
  trefac:{ label:"トレファク", hint:"〜3千:10%/〜1万:5%/〜20万:3%/20万超:1%", photo:0, fee:function(p){ return p*(p<3000?0.10:p<10000?0.05:p<200000?0.03:0.01); } },
  revauc:{ label:"リバオク【バッグ・ジュエリー】", hint:"売上 × 3%", photo:0, fee:pctFee(0.03) },
  revauc_tokei:{ label:"リバオク【時計】", hint:"売上 × 1%", photo:0, fee:pctFee(0.01) },
  /* 2027-01-01 に公式の規約・計算書で確かめて1つにまとめた。ペンギン：出品代行500円・売れたら2%キャッシュバック（手数料がマイナス。2026年6月・11月の計算書で確認）。
     オークネット：最低700円（2026年11月の計算書で確認）。スターバイヤーズ：売る側は0%（5%・10%は買う側）。売れ残りは1点500円（税別）が別にかかる */
  penguin:{ label:"ペンギン", hint:"出品手数料500円。売れたら売上 × 2% のキャッシュバック（受け取りが増える）", photo:500, photoLabel:"出品手数料", fee:pctFee(-0.02) },
  sb_brand:{ label:"スターバイヤーズ", hint:"販売手数料 0%。出品手数料 1,100円（税込）だけ", photo:1000, photoLabel:"出品手数料", fee:function(){ return 0; } }
};
/* eBay：海外決済1.5％・両替2％（成約手数料・広告費は画面で選ぶ）。Catawiki：成約手数料12.5％ */
root.TESURYO = {buy:buy, sell:sell, names:names, rate:rate, JDS_NEW:JDS_NEW, ebay:{intl:0.015, fx:0.02}, catawiki:{fvf:0.125}};
})(typeof window !== "undefined" ? window : globalThis);
