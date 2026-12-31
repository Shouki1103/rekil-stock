/**
 * 販売先を選ぶ（または売上を入れる）と、手数料を自動で入れる（商品リスト）
 * J列=売上（税込）、K列=販売先、L列=手数料(%)、M列=手数料
 * eBay は別の処理（円換算）があるので触らない。表にない販売先も触らない。
 */
function rekilFeeOnEdit_(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== '商品リスト') return;
  const c1 = e.range.getColumn(), c2 = e.range.getLastColumn();
  const r1 = Math.max(e.range.getRow(), 4), r2 = Math.min(e.range.getLastRow(), sheet.getMaxRows());
  if (r2 < r1) return;
  if (c2 >= 9 && c1 <= 11) {                   // I・J・K列が含まれる編集だけ
    const n = r2 - r1 + 1;
    const vals = sheet.getRange(r1, 9, n, 3).getValues();        // I:K
    const forms = sheet.getRange(r1, 13, n, 1).getFormulas();    // M
    for (let i = 0; i < n; i++) {
      if (forms[i][0]) {                       // 数式の行は数式が計算する。古い数式なら新しい数式に替える
        if (forms[i][0].indexOf('v_x') < 0) rekilFeeSetF_(sheet, r1 + i);
        continue;
      }
      const f = rekilFee_(String(vals[i][2] || '').trim(), Number(vals[i][1]) || 0, vals[i][0]);
      if (f) sheet.getRange(r1 + i, 12, 1, 2).setValues([[f.pct, f.fee]]);
    }
  }
  // 途中に挿入した行・前の編集で合図が抜けた行（前後20行）にも数式を入れる
  rekilFeeFill_(sheet, Math.max(4, r1 - 20), Math.min(r2 + 20, sheet.getLastRow()));
}

// ▼ 2026/12/31 代表「動かないと空欄のまま残るのを直して」「途中に挿入した行にも反映して」
//   手数料は L・M列の数式で計算する（スクリプトが動かなくても、その場で出る）。
//   スクリプトの役目は、数式が無い行に数式を入れること。編集のたび＋1時間ごと（rekilUsdBackstop から）。
//   手で入れた手数料・計算済みの数字は上書きしない。料率を変えるときは rekilFee_ と FEE_M_F の両方を直す。
const FEE_L_F = '=IFNA(SWITCH(TRIM(K@),"メルカリ",10,"ラクマ",6.6,"ヤフオク",10,"ヤフフリマ",5,"Yahoo!フリマ",5),)';
const FEE_M_F = '=IF(OR(K@="",J@=""),,LET(v_j,N(J@),v_x,ROUND(v_j/1.1),IFNA(SWITCH(TRIM(K@),"メルカリ",INT(v_j/10),"ラクマ",INT(v_j*66/1000),"ヤフオク",INT(ROUND(v_j*0.0909)*1.1),"ヤフフリマ",INT(ROUND(v_j*0.0454)*1.1),"Yahoo!フリマ",INT(ROUND(v_j*0.0454)*1.1),"エコリング",IF(v_x<=10000,550,IF(v_x<50000,1100,2200)),"エコ【ブランド】",IF(v_x<=10000,550,IF(v_x<50000,1100,2200)),"エコ【道具市】",INT(INT(v_x*10/100)*11/10),"オークネット",INT(MAX(700,INT(v_x*3/100))*11/10),"アプレ",IF(v_x<=10000,550,INT(INT(v_x*3/100)*11/10)),"アプレ【時計】",INT(INT(v_x*IF(v_x<=50000,5,3)/100)*11/10),"アプレ【ジュエリー】",INT(INT(v_x*3/100)*11/10),"モノバンク",INT(INT(v_x*5/100)*11/10),"モノバンク【時計・ジュエリー】",INT(INT(v_x*IF(v_x<50000,5,3)/100)*11/10),"JWA",INT(INT(v_x*IF(v_x<300000,5,3)/100)*11/10),"JWA【時計・宝石】",INT(INT(v_x*3/100)*11/10),"JBA",INT(INT(v_x*3/100)*11/10),"コメ兵",IF(v_x<=20000,1100,INT(INT(v_x*5/100)*11/10)),"コメ兵【時計】",IF(v_x<=20000,1100,0),"コメ兵【アパレル】",INT(INT(v_x*IF(v_x<=2000,80,IF(v_x<=3000,70,IF(v_x<=4000,60,IF(v_x<=5000,50,IF(v_x<=6000,20,5)))))/100)*11/10),"JDS",IF(N(I@)>=DATE(2027,1,1),INT(INT(v_x*2/100)*11/10),0),"ペンギン",0,"スタバ",0,"プライム",0,"廃棄",0),)))';
function rekilFeeSetF_(sheet, row) {
  sheet.getRange(row, 12, 1, 2).setFormulas([[FEE_L_F.replace(/@/g, row), FEE_M_F.replace(/@/g, row)]]);
}
/** r1〜r2行で、商品名があって手数料が空の行（未販売で古い数式の行も）に数式を入れる。入れた行数を返す */
function rekilFeeFill_(sheet, r1, r2) {
  if (r2 < r1) return 0;
  const n = r2 - r1 + 1;
  const names = sheet.getRange(r1, 2, n, 1).getValues(), chs = sheet.getRange(r1, 11, n, 1).getValues();
  const forms = sheet.getRange(r1, 13, n, 1).getFormulas(), vals = sheet.getRange(r1, 13, n, 1).getValues();
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    if (names[i][0] === '') continue;
    const f = forms[i][0];
    if (f ? (f.indexOf('v_x') < 0 && chs[i][0] === '') : vals[i][0] === '') { rekilFeeSetF_(sheet, r1 + i); cnt++; }
  }
  return cnt;
}
/** 1時間ごと：商品リスト全体の抜けを埋める */
function rekilFeeHourly_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName('商品リスト');
  return rekilFeeFill_(sheet, 4, sheet.getLastRow());
}

/** 販売先と売上（税込）から手数料を出す。対象外は null */
function rekilFee_(ch, sale, soldDate) {
  // エコ【ブランド】＝エコリングのブランド市（従来のエコリングと同じ）、エコ【道具市】＝落札金額（税抜）の10%＋税
  if (String(ch).trim() === 'エコ【ブランド】') ch = 'エコリング';
  if (String(ch).trim() === 'エコ【道具市】') { const ex = Math.round(Number(sale) / 1.1); return {pct: '', fee: Math.floor(Math.floor(ex * 10 / 100) * 11 / 10)}; }
  const exTax = Math.round(sale / 1.1);
  switch (ch) {
    case 'メルカリ':     return {pct: 10,  fee: Math.floor(sale * 0.10)};
    case 'ラクマ':       return {pct: 6.6, fee: Math.floor(sale * 0.066)};
    case 'ヤフオク':     return {pct: 10,  fee: Math.floor(Math.round(sale * 0.0909) * 1.1)};
    case 'ヤフフリマ':
    case 'Yahoo!フリマ': return {pct: 5,   fee: Math.floor(Math.round(sale * 0.0454) * 1.1)};
    // エコリング（ブランド市・出品手数料）：落札額1〜10,000円 500円／10,001〜49,999円 1,000円／50,000円〜 2,000円（税別）
    case 'エコリング':   return {pct: '',  fee: exTax <= 10000 ? 550 : exTax < 50000 ? 1100 : 2200};
    // オークネット（プレミアムコース・売り手数料）：商品代金（税別）の3%、最低700円（税別）→ 税込で入れる
    case 'オークネット': return {pct: '',  fee: Math.floor(Math.max(700, Math.floor(exTax * 3 / 100)) * 11 / 10)};
    // アプレ（ブランド品・販売委託手数料）：3%、10,000円以下は500円/1点（税別）→ 税込で入れる。大会参加費3,000円は含めない
    case 'アプレ':       return {pct: '',  fee: exTax <= 10000 ? 550 : Math.floor(Math.floor(exTax * 3 / 100) * 11 / 10)};
    // モノバンク（MWオークション・成約手数料）：ブランドバッグ類 成約金額（税別）の5% → 税込で入れる
    case 'モノバンク': return {pct: '',  fee: Math.floor(Math.floor(exTax * 5 / 100) * 11 / 10)};
    // JWA（ブランド大会・出品手数料）：30万円未満 5%／30万円以上 3%（税抜）→ 税込で入れる
    case 'JWA':          return {pct: '',  fee: Math.floor(Math.floor(exTax * (exTax < 300000 ? 5 : 3) / 100) * 11 / 10)};
    // コメ兵（販売手数料・バッグ・小物の料率）：落札価格20,000円以下は一律1,000円、20,001円以上は5%（税別）→ 税込で入れる。時計・アパレルは料率が違うので手で直す。出品作業手数料500円は別で計上
    case 'コメ兵':         return {pct: '',  fee: exTax <= 20000 ? 1100 : Math.floor(Math.floor(exTax * 5 / 100) * 11 / 10)};
    // ▼ 商材で手数料が変わるオークション（販売先を「○○【商材】」で選ぶ。集計は○○にまとめる）
    case 'コメ兵【アパレル】': { // 落札価格（税別）ごとの率：〜2,000円80%／〜3,000円70%／〜4,000円60%／〜5,000円50%／〜6,000円20%／6,001円〜5%
      const r = exTax <= 2000 ? 80 : exTax <= 3000 ? 70 : exTax <= 4000 ? 60 : exTax <= 5000 ? 50 : exTax <= 6000 ? 20 : 5;
      return {pct: '', fee: Math.floor(Math.floor(exTax * r / 100) * 11 / 10)}; }
    case 'コメ兵【時計】':     return {pct: '', fee: exTax <= 20000 ? 1100 : 0};   // 20,000円以下は1,000円、それ以上0%
    case 'モノバンク【時計・ジュエリー】': return {pct: '', fee: Math.floor(Math.floor(exTax * (exTax < 50000 ? 5 : 3) / 100) * 11 / 10)}; // 5万円未満5%、以上3%
    case 'アプレ【時計】':     return {pct: '', fee: Math.floor(Math.floor(exTax * (exTax <= 50000 ? 5 : 3) / 100) * 11 / 10)}; // 5万円以下5%、それ以上3%
    case 'アプレ【ジュエリー】': return {pct: '', fee: Math.floor(Math.floor(exTax * 3 / 100) * 11 / 10)}; // 3%
    case 'JWA【時計・宝石】':  return {pct: '', fee: Math.floor(Math.floor(exTax * 3 / 100) * 11 / 10)}; // 時計大会・宝石大会 3%
    // JBA：販売手数料 商品取引金額（税別）の3% → 税込で入れる（出品料500円は別で計上）
    case 'JBA':          return {pct: '',  fee: Math.floor(Math.floor(exTax * 3 / 100) * 11 / 10)};
    // ペンギン：出品手数料（500円税抜）は別で計上するので、ここは0円
    case 'ペンギン':
    // スタバ：出品手数料（1,100円税込）は別で計上するので、ここは0円
    case 'スタバ'        :
                         return {pct: '',  fee: 0};
    // JDS：2027年1月以降の売却分は 落札額（税別）の2%＋税（売上11万円なら2,200円）。2026年12月までは0円
    case 'JDS': {
      const d = soldDate instanceof Date ? soldDate : (soldDate ? new Date(String(soldDate).replace(/\./g, '/')) : null);
      if (d && !isNaN(d) && d >= new Date(2027, 0, 1)) return {pct: '', fee: Math.floor(Math.floor(exTax * 2 / 100) * 11 / 10)};
      return {pct: '', fee: 0}; }
    case 'プライム':
    case '廃棄':         return {pct: '',  fee: 0};
    default:             return null;   // eBay・宅配買取・その他 は手入力
  }
}

