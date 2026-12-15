  // eBay返品手数料：在庫/売上管理シート「eBay返品手数料」のうち、A列（計上月）が対象月の行を明細シートにする（2026-12-16 代表）
  // 入れる場所：rekilBuildZeirishiXlsx_ の「私物販売」ブロックのあと、SpreadsheetApp.flush() の前
  var hv = src.getSheetByName('eBay返品手数料');
  if (hv && hv.getLastRow() > 1) {
    var hRows = [], hFee = 0, hLab = 0;
    hv.getRange(2, 1, hv.getLastRow() - 1, 14).getValues().forEach(function (r) {
      if (String(r[0]).trim() !== ym) return;
      var f = rekilNum_(r[11]), l = rekilNum_(r[12]);
      hRows.push([rekilDate_(r[1]), r[2], String(r[3]), rekilDate_(r[4]), oneLine(r[5]), rekilNum_(r[6]), rekilNum_(r[7]), rekilNum_(r[8]), rekilNum_(r[10]), f, l, f + l]);
      hFee += f; hLab += l;
    });
    if (hRows.length) {
      hRows.sort(function (a, b) { return a[0] - b[0]; });
      var s5 = tmp.insertSheet('eBay返品手数料');
      rekilWriteTable_(s5, ymLabel + ' 計上 eBay返品手数料（売上0・手数料だけ残った注文）',
        ['返金日', '区分', '注文番号', '販売日', '商品', '売上（$）', '戻らなかった手数料（$）', '返送ラベル代（$）', 'レート', '手数料（円）', '返送ラベル代（円）', '合計（円）'], hRows,
        { 1: 'yyyy/mm/dd', 4: 'yyyy/mm/dd', 6: '#,##0.00', 7: '#,##0.00', 8: '#,##0.00', 9: '0.00', 10: '#,##0', 11: '#,##0', 12: '#,##0' },
        [90, 140, 130, 90, 300, 80, 110, 110, 70, 90, 110, 90],
        [['件数', hRows.length, '#,##0"件"'], ['手数料（支払手数料）', hFee, '#,##0"円"'], ['返送ラベル代（発送配達費）', hLab, '#,##0"円"'], ['合計', hFee + hLab, '#,##0"円"']]);
    }
  }
