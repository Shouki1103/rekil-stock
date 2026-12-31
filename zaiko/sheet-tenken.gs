/**
 * 在庫/売上管理シートの自動集計・入力チェック・長期在庫（2026/12/29 代表の希望）
 * このファイルは在庫/売上管理シートに付いている Apps Script「eBayの$→円換算」の「自動集計と点検.gs」の控え。
 *
 * ・売上明細は、隠しシート「売上集計」（商品リストを月×販売先でまとめた数式1つ）を見る数式にする。
 *   人・アプリ・Claude のだれが商品リストを直しても、その場で数字が変わる。
 *   数字で上書きされても、次の更新（編集したとき・1時間ごと）で数式に戻る。
 * ・「入力チェック」「長期在庫」は商品リストを見るだけ。商品リストの中身・列は変えない。
 * ・商品リストの色付けは、背景色ではなく条件付き書式（背景色は runHighlightOnEdit が毎回塗り直すため）。
 * ・決まり（しきい値）を変えるときは、CHECK_F と CHECK_RULES の両方を直して rekilTenkenSetup を実行する。
 */
const AGG_SHEET = '売上集計', CHECK_SHEET = '入力チェック', OLD_SHEET = '長期在庫';
const AGG_F = String.raw`=ARRAYFORMULA(QUERY(LET(
v_st,TRIM('商品リスト'!H3:H),v_dn,IFERROR(VALUE('商品リスト'!I3:I),0),
v_sa,IFERROR(VALUE('商品リスト'!J3:J),0),v_co,IFERROR(VALUE('商品リスト'!C3:C),0),v_fe,IFERROR(VALUE('商品リスト'!M3:M),0),v_sh,IFERROR(VALUE('商品リスト'!N3:N),0),
v_sg,IF(v_st="売却済み",1,IF(v_st="返品",-1,0)),
v_v,REGEXREPLACE(TRIM(REGEXREPLACE('商品リスト'!K3:K&"","【.*?】","")),"^エコ$","エコリング"),
v_key,IF((v_sg<>0)*(v_dn>0)*(v_v<>""),TEXT(v_dn,"yy/m")&"_"&v_v,""),
{v_key,v_sg*v_sa,v_sg*v_co,v_sg*v_fe,v_sg*v_sh,v_sg*(v_sa-v_co-v_fe-v_sh),v_sg*IF(v_sa<0,-1,1)}),
"select Col1,sum(Col2),sum(Col3),sum(Col4),sum(Col5),sum(Col6),sum(Col7) where Col1<>'' group by Col1 label sum(Col2) '売上',sum(Col3) '仕入値',sum(Col4) '手数料',sum(Col5) '送料',sum(Col6) '粗利',sum(Col7) '販売個数'",0))`;
const CHECK_F = String.raw`=ARRAYFORMULA(LET(
v_dat,FILTER({ROW('商品リスト'!B4:B),'商品リスト'!B4:N},'商品リスト'!B4:B&'商品リスト'!J4:J<>""),
v_r,INDEX(v_dat,,1),v_b,INDEX(v_dat,,2),v_c,INDEX(v_dat,,3),v_s,INDEX(v_dat,,4),v_e,INDEX(v_dat,,5),v_g,INDEX(v_dat,,7),v_h,INDEX(v_dat,,8),v_i,INDEX(v_dat,,9),v_j,INDEX(v_dat,,10),v_k,INDEX(v_dat,,11)&"",v_m,INDEX(v_dat,,13),
v_cn,IFERROR(VALUE(v_c),0),v_jn,IFERROR(VALUE(v_j),0),v_mn,IFERROR(VALUE(v_m),0),v_nn,IFERROR(VALUE(INDEX(v_dat,,14)),0),v_en,IF(ISNUMBER(v_e),v_e,0),v_dn,IF(ISNUMBER(v_i),v_i,0),v_sd,(v_h="売却済み")*1,
v_t1,IF(v_sd*(v_dn>0)*(v_en>0)*(v_dn<v_en),"売却日が仕入日より前／",""),
v_t2,IF(((v_e<>"")*(v_en=0))+((v_i<>"")*(v_dn=0))+(v_en>TODAY()+1)+(v_dn>TODAY()+1),"日付が先の日付か、文字になっている／",""),
v_t3,IF(v_sd*(v_cn>0)*(v_jn>0)*(v_dn>=TODAY()-90)*((v_jn>=20000)*(v_jn>=v_cn*15)+(v_cn>=3000)*(v_jn<=v_cn*0.2)),"売上の桁が違うかも（仕入値の"&TEXT(v_jn/IF(v_cn=0,1,v_cn),"0.0")&"倍）／",""),
v_t4,IF(v_sd*(v_jn>0)*(v_mn=0)*(REGEXMATCH(v_k,"^(メルカリ|ラクマ|eBay|ヤフオク|ヤフフリマ|Yahoo!フリマ|エコリング|エコ【|オークネット|アプレ|モノバンク|JWA|コメ兵$|コメ兵【アパレル|JBA)")+(v_k="JDS")*(v_dn>=DATE(2027,1,1))),"手数料が空欄か0／",""),
v_x,ROUND(v_jn/1.1),
v_ex,IF(v_k="アプレ",IF(v_x<=10000,550,INT(INT(v_x*3/100)*11/10)),IF(REGEXMATCH(v_k,"^(エコリング|エコ【ブランド】)$"),IF(v_x<=10000,550,IF(v_x<50000,1100,2200)),IF(v_k="オークネット",INT(IF(INT(v_x*3/100)>700,INT(v_x*3/100),700)*11/10),v_mn))),
v_t5,IF(v_sd*(v_jn>0)*(v_mn>0)*((v_k="メルカリ")*(ABS(v_mn-v_jn*0.1)>1)*(ABS(v_mn-v_jn*0.05)>1)+(v_k="eBay")*(v_mn>v_jn*0.4)+(v_k="ヤフオク")*((v_mn<v_jn*0.06)+(v_mn>v_jn*0.11+1))+(ABS(v_mn-v_ex)>2)*(ABS(v_mn-v_jn*0.1)>1)),"手数料の金額がおかしいかも（売上の"&TEXT(v_mn/IF(v_jn=0,1,v_jn),"0.0%")&IF((ABS(v_mn-v_ex)>2),"・計算では"&TEXT(v_ex,"#,##0")&"円","")&"）／",""),
v_t8,IF(v_sd*(v_jn>0)*(v_nn=0)*(v_k="メルカリ"),"送料が空欄か0／",""),
v_t9,IF(v_sd*(v_jn>0)*(v_cn=0)*(v_dn>=TODAY()-90)*(v_k<>"廃棄"),"仕入値が空欄か0／",""),
v_kz,IF(v_sd*(v_jn>0)*(v_dn>=TODAY()-90),v_b&"|"&v_cn&"|"&v_dn&"|"&v_jn&"|"&v_k,""),
v_t10,IF(v_kz="","",IF(XMATCH(v_kz,v_kz,0,1)<>XMATCH(v_kz,v_kz,0,-1),"同じ売上が二重に入っているかも／","")),
v_t6,IF(v_sd*((v_i="")+(v_k="")+(v_j="")*(v_k<>"廃棄")),"売却日・売上・販売先のどれかが空欄／",""),
v_nk,IF(v_cn<0,v_b&"|"&-v_cn&"|"&v_s,""),
v_ky,IF((v_en>=TODAY()-30)*(v_cn>0),v_b&"|"&v_cn&"|"&v_s&"|"&v_en,""),
v_t7,IF(v_ky="","",IF((XMATCH(v_ky,v_ky,0,1)<>XMATCH(v_ky,v_ky,0,-1))*ISNA(XMATCH(v_b&"|"&v_cn&"|"&v_s,v_nk)),"同じ商品が二重に記帳されているかも／","")),
v_t,IF(REGEXMATCH(v_g&"","確認済"),"",REGEXREPLACE(v_t1&v_t2&v_t3&v_t4&v_t5&v_t6&v_t7&v_t8&v_t9&v_t10,"／$","")),
IFNA(SORT(FILTER({v_r,v_t,v_b,v_c,v_s,v_e,v_i,v_j,v_k,v_m,v_g},v_t<>""),1,FALSE),"直すところはありません")))`;
const OLD_F = String.raw`=ARRAYFORMULA(LET(
v_lo,IF(LEFT($B$2,3)="180",180,IF(LEFT($B$2,2)="90",90,60)),v_hi,IF(LEFT($B$2,2)="60",90,IF(LEFT($B$2,2)="90",180,99999)),
v_e,'商品リスト'!E4:E,v_ds,IF(ISNUMBER(v_e),TODAY()-v_e,-1),
v_dat,FILTER({v_ds,'商品リスト'!B4:G,ROW(v_e)},'商品リスト'!H4:H="出品中",v_ds>=v_lo,v_ds<v_hi),
v_srt,SORT(v_dat,IF($E$2="仕入値が高い順",INDEX(v_dat,,3),INDEX(v_dat,,1)),FALSE),
v_d,INDEX(v_srt,,1),
v_key,INDEX(v_srt,,2)&"|"&INDEX(v_srt,,3)&"|"&INDEX(v_srt,,4)&"|"&TEXT(INDEX(v_srt,,5),"yyyymmdd"),
v_pg,IFNA(VLOOKUP(v_key,'出品ページ'!$A:$F,{2,3,4,5,6},FALSE),""),
IFNA({INDEX(v_pg,,1),v_d,IF(v_d>=180,"業販に出す",IF(v_d>=90,"大きめに値下げ","値下げ")),INDEX(v_srt,,2),INDEX(v_pg,,4),INDEX(v_srt,,3),INDEX(v_srt,,4),INDEX(v_srt,,5),INDEX(v_pg,,5),INDEX(v_pg,,3),INDEX(v_srt,,6),INDEX(v_srt,,7),INDEX(v_srt,,8),INDEX(v_pg,,2)},"当てはまる在庫はありません")))`;
const CHECK_RULES = [
  {cols: ["E:E", "I:I"], bg: "#F49999", f: String.raw`=AND($H4="売却済み",ISNUMBER($I4),ISNUMBER($E4),$I4<$E4,NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["E:E", "I:I"], bg: "#F49999", f: String.raw`=AND(E4<>"",OR(NOT(ISNUMBER(E4)),N(E4)>TODAY()+1),NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["J:J"], bg: "#F49999", f: String.raw`=AND($H4="売却済み",N($C4)>0,N($J4)>0,N($I4)>=TODAY()-90,OR(AND(N($J4)>=20000,N($J4)>=N($C4)*15),AND(N($C4)>=3000,N($J4)<=N($C4)*0.2)),NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["M:M"], bg: "#F49999", f: String.raw`=AND($H4="売却済み",N($J4)>0,N($M4)=0,OR(REGEXMATCH($K4&"","^(メルカリ|ラクマ|eBay|ヤフオク|ヤフフリマ|Yahoo!フリマ|エコリング|エコ【|オークネット|アプレ|モノバンク|JWA|コメ兵$|コメ兵【アパレル|JBA)"),AND($K4="JDS",N($I4)>=DATE(2027,1,1))),NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["M:M"], bg: "#F49999", f: String.raw`=AND($H4="売却済み",N($J4)>0,N($M4)>0,OR(AND($K4="メルカリ",ABS($M4-$J4*0.1)>1,ABS($M4-$J4*0.05)>1),AND($K4="eBay",N($M4)>$J4*0.4),AND($K4="ヤフオク",OR($M4<$J4*0.06,$M4>$J4*0.11+1)),AND($K4="アプレ",ABS($M4-IF(ROUND($J4/1.1)<=10000,550,INT(INT(ROUND($J4/1.1)*3/100)*11/10)))>2),AND(REGEXMATCH($K4&"","^(エコリング|エコ【ブランド】)$"),ABS($M4-IF(ROUND($J4/1.1)<=10000,550,IF(ROUND($J4/1.1)<50000,1100,2200)))>2,ABS($M4-$J4*0.1)>1)),NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["N:N"], bg: "#F49999", f: String.raw`=AND($H4="売却済み",$K4="メルカリ",N($J4)>0,N($N4)=0,NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["C:C"], bg: "#F49999", f: String.raw`=AND($H4="売却済み",N($J4)>0,N($C4)=0,$K4<>"廃棄",N($I4)>=TODAY()-90,NOT(REGEXMATCH($G4&"","確認済")))`},
  {cols: ["B:C"], bg: "#F9CB9C", f: String.raw`=IF(OR(N($E4)<TODAY()-30,N($C4)<=0),FALSE,AND(COUNTIFS($B$4:$B,$B4,$C$4:$C,$C4,$D$4:$D,$D4,$E$4:$E,$E4)>1,COUNTIFS($B$4:$B,$B4,$C$4:$C,-$C4,$D$4:$D,$D4)=0,NOT(REGEXMATCH($G4&"","確認済"))))`}
];

/** 売上明細の数字を数式にする（もう数式なら何もしない）。集計の数式がこわれているときは前の作り（updateSalesDetailOld_）で数字を入れる */
function updateSalesDetail() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), rep = ss.getSheetByName('売上明細');
  if (!rep || !ss.getSheetByName('商品リスト')) return;
  const agg = rekilAggSheet_(ss);
  SpreadsheetApp.flush();
  const v = agg.getRange(1, 1, Math.max(agg.getLastRow(), 1), 7).getValues();
  if (String(v[0][1]) !== '売上') { updateSalesDetailOld_(); return; }

  let sec = rekilFindSections_(rep);
  v.slice(1).forEach(function (r) {
    const k = String(r[0]), p = k.indexOf('_'), mon = k.slice(0, p), ven = k.slice(p + 1);
    if (p < 1 || !ven || !MONTHS.includes(mon) || sec[ven]) return;
    rekilAddSection_(rep, ven, sec); // 表がない販売先は一番下に足す
    sec = rekilFindSections_(rep);
  });

  const want = {};
  Object.keys(sec).forEach(function (ven) {
    if (ven.indexOf('全体') !== -1) return;
    const rows = Object.keys(sec[ven]).map(function (m) { return sec[ven][m]; }), hr = Math.min.apply(null, rows) - 1;
    rows.forEach(function (r) {
      const f = function (c) { return '=IFERROR(VLOOKUP($A' + r + '&"_"&$A$' + hr + ',' + AGG_SHEET + '!$A:$G,' + c + ',FALSE),"")'; };
      want[r] = [f(2), f(3), f(4), f(5), f(6), '=IF(F' + r + '="","",IF(B' + r + '=0,0,F' + r + '/B' + r + '))', f(7)];
    });
  });
  const rows = Object.keys(want).map(Number).sort(function (a, b) { return a - b; });
  if (!rows.length) return;
  const top = rows[0], cur = rep.getRange(top, 2, rows[rows.length - 1] - top + 1, 7).getFormulas();
  const n = function (s) { return String(s).replace(/['\s]/g, ''); };
  const ch = rows.filter(function (r) { return want[r].some(function (f, i) { return n(cur[r - top][i]) !== n(f); }); });
  for (let i = 0, s = 0; i < ch.length; i++) {
    if (i + 1 < ch.length && ch[i + 1] === ch[i] + 1) continue;
    const blk = ch.slice(s, i + 1);
    rep.getRange(blk[0], 2, blk.length, 7).setFormulas(blk.map(function (r) { return want[r]; }));
    rep.getRange(blk[0], 7, blk.length, 1).setNumberFormat('0.0%');
    s = i + 1;
  }
}

function rekilAggSheet_(ss) {
  let sh = ss.getSheetByName(AGG_SHEET);
  if (!sh) { const act = ss.getActiveSheet(); sh = ss.insertSheet(AGG_SHEET, ss.getNumSheets()); sh.hideSheet(); if (act) ss.setActiveSheet(act); }
  if (sh.getRange(1, 1).getFormula().replace(/\s/g, '') !== AGG_F.replace(/\s/g, '')) { sh.clearContents(); sh.getRange(1, 1).setFormula(AGG_F); }
  return sh;
}

/** 1回だけ実行：シート2枚と色付けを作る（何回実行しても同じ形になる） */
function rekilTenkenSetup() {
  rekilPagesUpdate(); // 先に「出品ページ」を作る（無いと長期在庫の数式が #REF! になる）
  const ss = SpreadsheetApp.getActive(), list = ss.getSheetByName('商品リスト');
  const make = function (name, at, rows, cols, color) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name, at);
    if (sh.getMaxRows() < rows) sh.insertRowsAfter(sh.getMaxRows(), rows - sh.getMaxRows());
    if (sh.getMaxColumns() > cols) sh.deleteColumns(cols + 1, sh.getMaxColumns() - cols);
    sh.clear(); sh.getDataRange().clearDataValidations(); if (sh.getMaxColumns() < cols) sh.insertColumnsAfter(sh.getMaxColumns(), cols - sh.getMaxColumns()); sh.setTabColor(color);
    return sh;
  };
  const head = function (r) { r.setBackground('#1F4E78').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center'); };

  const c = make(CHECK_SHEET, 3, 2000, 11, '#E06666');
  c.getRange('A1').setValue('入力チェック（商品リストの入れ間違い）').setFontSize(14).setFontWeight('bold');
  c.getRange('A2').setValue('直すと自動で消えます。まちがいではない時は、商品リストの備考に「確認済」と入れると消えます。').setFontColor('#666666');
  c.getRange('A3').setFormula('=IF(ISNUMBER(A5),COUNT(A5:A)&"件あります","0件です")').setFontWeight('bold').setFontColor('#CC0000');
  c.getRange('A4:K4').setValues([['行', '内容', '商品名', '仕入値', '仕入先', '仕入日', '売却日', '売上', '販売先', '手数料', '備考']]);
  head(c.getRange('A4:K4'));
  c.getRange('A5').setFormula(CHECK_F);
  c.getRangeList(['D5:D', 'H5:H', 'J5:J']).setNumberFormat('#,##0');
  c.getRange('F5:G').setNumberFormat('yyyy/mm/dd');
  c.getRange('A5:A').setNumberFormat('0'); c.getRange('B5:B').setWrap(true);
  [55, 290, 330, 85, 170, 95, 95, 85, 110, 80, 220].forEach(function (w, i) { c.setColumnWidth(i + 1, w); });
  c.setFrozenRows(4);

  const o = make(OLD_SHEET, 4, 4000, 15, '#F6B26B'), L = "'商品リスト'!";
  o.getRange('A1').setValue('長期在庫（出品中で60日以上たった商品）').setFontSize(14).setFontWeight('bold');
  o.getRange('F1').setValue('商品ページ：青い文字を押すと開きます。「たぶん」は商品名だけで見つけた物なので、開いて確かめてください。').setFontColor('#666666');
  o.getRange('B2').clearDataValidations(); o.getRange('E2').clearDataValidations();
  o.getRange('A2:E2').setValues([['表示', 'すべて（60日以上）', '', '並び順', '日数が長い順']]).setFontWeight('bold');
  const pick = function (a) { return SpreadsheetApp.newDataValidation().requireValueInList(a, true).setAllowInvalid(false).build(); };
  o.getRange('B2').setDataValidation(pick(['すべて（60日以上）', '180日以上', '90〜179日', '60〜89日'])).setBackground('#FFFFCC');
  o.getRange('E2').setDataValidation(pick(['日数が長い順', '仕入値が高い順'])).setBackground('#FFFFCC');
  o.getRange('A3:D3').setValues([['日数', '点数', '仕入値の合計', '目安']]); head(o.getRange('A3:D3'));
  [['180日以上', 180, 0, '業販に出す', '#F4CCCC'], ['90〜179日', 90, 180, '大きめに値下げ', '#FCE5CD'], ['60〜89日', 60, 90, '値下げ', '#FFF2CC']].forEach(function (x, i) {
    const w = L + 'H4:H,"出品中",' + L + 'E4:E,"<="&TODAY()-' + x[1] + (x[2] ? ',' + L + 'E4:E,">"&TODAY()-' + x[2] : '');
    o.getRange(4 + i, 1, 1, 4).setValues([[x[0], '=COUNTIFS(' + w + ')', '=SUMIFS(' + L + 'C4:C,' + w + ')', x[3]]]).setBackground(x[4]);
  });
  o.getRange('B4:B6').setNumberFormat('#,##0"点"'); o.getRange('C4:C6').setNumberFormat('#,##0"円"');
  o.getRange('A8:O8').setValues([['商品ページ', '販売先', '日数', '候補', '商品名', '販売価格', '仕入値', '仕入先', '仕入日', '確かさ', '出品名', '管理番号', '備考', '行', 'URL']]); head(o.getRange('A8:O8'));
  o.getRange('B9').setFormula(OLD_F);
  o.getRange('A9').setFormula('=ARRAYFORMULA(IF(LEFT(O9:O,4)="http",HYPERLINK(O9:O,IF(B9:B="メルカリで探す","探す","開く")),""))');
  o.getRange('A9:A').setHorizontalAlignment('center').setFontColor('#1155CC').setFontLine('underline');
  o.getRange('C9:C').setNumberFormat('0"日"'); o.getRange('F9:F').setHorizontalAlignment('right'); o.getRange('G9:G').setNumberFormat('#,##0'); o.getRange('I9:I').setNumberFormat('yyyy/mm/dd'); o.getRange('N9:N').setNumberFormat('0');
  o.setConditionalFormatRules([[180, '#F4CCCC'], [90, '#FCE5CD'], [60, '#FFF2CC']].map(function (x) {
    return SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND(ISNUMBER($C9),$C9>=' + x[0] + ')').setBackground(x[1]).setRanges([o.getRange('C9:D4000')]).build();
  }).concat([SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$J9="たぶん"').setFontColor('#B45F06').setRanges([o.getRange('J9:K4000')]).build()]));
  [95, 150, 110, 120, 330, 85, 85, 160, 95, 105, 330, 80, 180, 55, 260].forEach(function (w, i) { o.setColumnWidth(i + 1, w); });
  o.setFrozenRows(8);

  // 商品リストの色付け：前からある決まりは残し、このファイルの決まりだけ入れ直す。範囲はシートの一番下まで
  const last = list.getMaxRows(), mark = /確認済/;
  const f = function (r) { const b = r.getBooleanCondition(); return b ? String(b.getCriteriaValues()[0] || '') : ''; };
  const keep = list.getConditionalFormatRules().filter(function (r) { return !mark.test(f(r)); }).map(function (r) {
    if (f(r).indexOf('$H4="売却済み",OR($I4="",$J4="",$K4="")') < 0) return r;
    return r.copy().setRanges([list.getRange('H4:K' + last)]).build();
  });
  list.setConditionalFormatRules(keep.concat(CHECK_RULES.map(function (x) {
    return SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(x.f).setBackground(x.bg).setBold(true)
      .setRanges(x.cols.map(function (k) { return list.getRange(k.replace(':', '4:') + last); })).build();
  })));
  updateSalesDetail();
}
