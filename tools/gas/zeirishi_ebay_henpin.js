  // eBay返品手数料：在庫/売上管理シート「eBay返品手数料」のうち、A列（計上月）が対象月の行を明細シートにする（2026-12-16 代表）
  // 入れる場所：rekilBuildZeirishiXlsx_ の「私物販売」ブロックのあと、SpreadsheetApp.flush() の前
  var hv = src.getSheetByName('eBay返品手数料');
  if (hv && hv.getLastRow() > 1) {
    var hRows = [], hFee = 0, hLab = 0, hUsd = 0;
    hv.getRange(2, 1, hv.getLastRow() - 1, 14).getValues().forEach(function (r) {
      if (String(r[0]).trim() !== ym) return;
      var f = rekilNum_(r[11]), l = rekilNum_(r[12]);
      var kind = String(r[2]).indexOf('申し立て') >= 0 ? '申し立て・返送ラベル' : '返品（全額返金）';
      hRows.push([0, rekilDate_(r[1]), kind, oneLine(r[5]), String(r[3]), rekilNum_(r[6]), rekilNum_(r[7]) + rekilNum_(r[8]), rekilNum_(r[10]), f, l, f + l]);
      hFee += f; hLab += l; hUsd += rekilNum_(r[7]) + rekilNum_(r[8]);
    });
    if (hRows.length) {
      hRows.sort(function (a, b) { return a[1] - b[1]; });
      hRows.forEach(function (r, i) { r[0] = i + 1; });
      var s5 = tmp.insertSheet('eBay返品手数料');
      rekilWriteTable_(s5, ymLabel + ' 計上　eBay返品手数料（売上0で手数料だけ残った注文）',
        ['No.', '返金日', '区分', '商品名', '注文番号', '売上($)', '残った費用($)', 'レート', '手数料', '返送ラベル代', '合計'], hRows,
        { 2: 'yyyy/mm/dd', 6: '#,##0.00', 7: '#,##0.00', 8: '0.00', 9: '#,##0', 10: '#,##0', 11: '#,##0' },
        [45, 95, 150, 330, 135, 80, 105, 70, 80, 105, 80],
        [['件数', hRows.length, '#,##0"件"'], ['手数料（支払手数料）', hFee, '#,##0"円"'], ['返送ラベル代（発送配達費）', hLab, '#,##0"円"'],
         ['合計（経費）', hFee + hLab, '#,##0"円"'], ['（ドルでは）', hUsd, '"$"#,##0.00']]);
      s5.getRange(1, 1, Math.max(hRows.length + 4, 20), 14).setWrap(false);
      s5.setColumnWidth(13, 200); s5.setColumnWidth(14, 130);
      var hn = ['■ 会計の扱い',
        '・この月の月末日付でTKCに登録：支払手数料・発送配達費 ／ 売掛金（eBay）。',
        '・返品の注文は売上を立てていないので、残った手数料をここで経費にする。',
        '・お金はカードではなく、eBayの売上金から差し引かれている（Payoneerへの入金が減る）。',
        '■ 中身',
        '・手数料：全額返金でも注文ごとの固定手数料（$0.40＋税）だけ戻らない。',
        '・返送ラベル代：買い手の申し立てで、eBayが売上金から差し引いた返送料。',
        '・円は返金日のドル円終値（売上の円換算と同じ）。',
        '・キャンセル（手数料が全部戻る）と一部返金（売上の値引き）は入れていない。'];
      s5.getRange(11, 13, hn.length, 1).setValues(hn.map(function (t) { return [t]; }))
        .setFontFamily('Meiryo').setFontSize(9).setFontColor('#404040').setWrap(false);
      [11, 15].forEach(function (r) { s5.getRange(r, 13).setFontWeight('bold').setFontColor('#1f4e78'); });
    }
  }
