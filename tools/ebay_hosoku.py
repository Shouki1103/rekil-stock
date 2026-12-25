#!/usr/bin/env python3
"""eBay税理士資料の補足（月ごと）：①eBayの月末残高（売掛金）②入金の照合（eBay送金→Payoneer→GMOあおぞら）
③為替の差額（参考）④輸出売上（免税）の集計 ⑤eBay関係の経費の内訳 を作る。

使い方:
  python3 -I ebay_hosoku.py OUTDIR PDFDIR 対象YYMM...
    作業フォルダ（tr_YYMM.csv がある）で実行。OUTDIR は ebay_zeiri.py の出力（YYMM_eBay送金明細・対応表.xlsx がある）。
    PDFDIR に次のPDFを置く（ファイル名は自由。中身で見分ける）：
      Payoneer の月の明細（Account Statement）／Payoneer の出金確認書（Confirmation of Transfer）／
      OrangeConnex の請求書（運送料金）と関税・税の請求書。
出力:
  OUTDIR/YYMM_eBay補足資料（残高・入金・為替・輸出売上・経費）.xlsx（対象月ごと）
  OUTDIR/hosoku.json（説明PDF に載せる要点。ebay_setsumei.py が読む）
為替の差額は、在庫/売上管理シートの売上円÷売上ドルから出した日ごとのレート（帳簿のレート）を使った参考値。
"""
import sys, os, re, csv, json, glob, subprocess, datetime, bisect, calendar
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

OUT, PDFDIR = sys.argv[1], sys.argv[2]
MONTHS = sys.argv[3:]
D = datetime.date


def num(v):
    try: return float(str(v).replace(',', ''))
    except: return 0.0


def pdate(s):
    for f in ('%b %d, %Y', '%Y/%m/%d', '%Y-%m-%d'):
        try: return datetime.datetime.strptime(s.strip(), f).date()
        except: pass
    return None


def mend(m): y, mo = 2000 + int(m[:2]), int(m[2:]); return D(y, mo, calendar.monthrange(y, mo)[1])
def mstart(m): return D(2000 + int(m[:2]), int(m[2:]), 1)
def lab(m): return f"20{m[:2]}年{int(m[2:])}月"


# ---- eBay 取引明細（全月）
TR = []
for f in sorted(glob.glob('tr_*.csv')):
    rows = list(csv.reader(open(f, encoding='utf-8-sig')))
    i = [k for k, x in enumerate(rows) if x and x[0] == 'Transaction creation date'][0]; h = rows[i]
    for x in rows[i + 1:]:
        if len(x) > 5:
            d = dict(zip(h, x)); d['_d'] = pdate(d['Transaction creation date']); d['_pd'] = pdate(d['Payout date']) if d['Payout date'] not in ('--', '') else None
            d['_net'] = num(d['Net amount']); TR.append(d)

# ---- 帳簿のレート（シートの売上円 ÷ 売上ドル）と対応表
RATE = {}; TAIOU = {}
for f in sorted(glob.glob(f'{OUT}/26??_eBay送金明細・対応表.xlsx') + glob.glob(f'{OUT}/2[7-9]??_eBay送金明細・対応表.xlsx')):
    m = os.path.basename(f)[:4]
    ws = openpyxl.load_workbook(f, read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True); h = next(it)
    rows = [dict(zip(h, r)) for r in it if any(r)]; TAIOU[m] = rows
    for r in rows:
        if r.get('注文番号')=='04-15442-65277': continue  # シートの円が値引き後の金額から計算されていて、レートがずれるため
        if str(r.get('照合') or '').startswith('一致') and r.get('売上円(シート)') and num(r.get('売上USD(商品+送料)')) > 0 and r.get('売却日(シート)'):
            rt = num(r['売上円(シート)']) / num(r['売上USD(商品+送料)'])
            if 120 < rt < 200: RATE.setdefault(pdate(str(r['売却日(シート)'])), []).append(rt)
# クーポン値引きの注文だけの日（円÷値引き後ドルが 175 超）は、その日のレートとして使わない（2026-12-22）
RD = sorted((k, sum(v) / len(v)) for k, v in RATE.items() if k and min(v) <= 175)
def rate(d):
    i = bisect.bisect_right([x[0] for x in RD], d) - 1
    return RD[max(i, 0)][1] if RD else 0


# ---- PDF を読む
def txt(f): return subprocess.run(['pdftotext', '-layout', f, '-'], capture_output=True, text=True).stdout
PAY = []; WD = []; OC = []; STM = []
seen = set()
for f in sorted(glob.glob(os.path.join(PDFDIR, '*.pdf'))):
    t = txt(f)
    if 'Account Statement' in t and 'Payoneer' in t:
        rs = []
        for i_, m in enumerate(re.finditer(r'^(\d\d \w{3}, \d{4})\s+(.+?)\s{2,}(-?[\d,]+\.?\d*)\s+([A-Z]{3})\s+(.+?)\s{2,}(-?[\d,]+\.?\d*)\s*$', t, re.M)):
            rs.append({'d': datetime.datetime.strptime(m.group(1), '%d %b, %Y').date(), 'desc': m.group(2).strip(), 'usd': num(m.group(3)), 'bal': num(m.group(6)), 'ord': -i_})
        if rs: STM.append(rs)
    elif 'Confirmation of Transfer' in t:
        g = lambda p: (re.search(p, t) or [None, ''])[1]
        dt = g(r'Date/Time\s+(\d+/\d+/\d{4})'); dd, mm, yy = dt.split('/')
        WD.append({'d': D(int(yy), int(mm), int(dd)), 'tid': g(r'Transaction ID\s+(\d+)'), 'usd': num(g(r'Amount withdrawn\s+([\d,.]+)')),
                   'fee': num(g(r'Fee\s+([\d,.]+)')), 'rate': num(g(r'= ([\d.]+) JPY')), 'jpy': num(g(r'Amount sent\s+([\d,.]+)')), 'bank': g(r'Beneficiary bank\s+(.+)').strip()})
    elif 'オレンジコネックス' in t or 'OrangeConnex' in t or 'ORANGE CONNEX' in t:
        g = lambda p: (re.search(p, t) or [None, ''])[1]
        if '関税等' in t or '立替金精算書' in t:
            OC.append({'kind': '関税', 'no': g(r'請求書番号：\s*(\S+)'), 'd': pdate(g(r'請求書作成日：\s*(\S+)')), 'n': num(g(r'運送状総数\s+(-?\d+)')),
                       'tatekae': num(g(r'立替金合計\s+(-?[\d,]+)')), 'kazei': num(g(r'10% 税率対象合計\s+(-?[\d,]+)')), 'tax': num(g(r'10% 消費税\s+(-?[\d,]+)')), 'total': num(g(r'請求金額合計\s+(-?[\d,]+)'))})
        else:
            OC.append({'kind': '送料', 'no': g(r'請求書番号：\s*(\S+)'), 'd': pdate(g(r'請求書日付：\s*(\S+)')), 'unso': num(g(r'運送料金\s+(-?[\d,]+)')),
                       'sur': num(g(r'サーチャージ\s+(-?[\d,]+)')), 'fuka': num(g(r'付加価値サービス料\s+(-?[\d,]+)')), 'total': num(g(r'合計\s+(-?[\d,]+)'))})
OC = list({o['no']: o for o in OC if o['no']}.values())
# Payoneer の明細：期間の境目で抜けている入出金を、残高の差から補う
STM.sort(key=lambda rs: min(r['d'] for r in rs))
prev_close = 0.0; prev_end = None; seenk = set()
for rs in STM:
    rs.sort(key=lambda r: (r['d'], r['ord']))
    first = rs[0]; opening = round(first['bal'] - first['usd'], 2)
    if prev_end is not None and abs(opening - prev_close) > 0.005:
        gap = round(opening - prev_close, 2)
        PAY.append({'d': prev_end, 'desc': 'Payment from eBay（明細の期間の境目で明細に載っていない分。残高の差から算出）' if gap > 0 else '出金（明細に載っていない分。残高の差から算出）', 'usd': gap, 'bal': opening, 'ord': 1, 'gap': 1})
    for r in rs:
        k = (r['d'], r['desc'], r['usd'], r['bal'])
        if k not in seenk: seenk.add(k); PAY.append(r)
    prev_close = rs[-1]['bal']; prev_end = rs[-1]['d']
PAY.sort(key=lambda p: (p['d'], p.get('ord', 0)))
# 同じ日の並びを残高で整える（明細は新しい順に並ぶため）
WD.sort(key=lambda w: w['d'])

# ---- ③ 為替：Payoneer のドルを移動平均で帳簿価額にする
pool_usd = 0.0; pool_jpy = 0.0; FX = []; EV = {}
events = [('in', p['d'], p) for p in PAY if p['usd'] > 0] + [('out', p['d'], p) for p in PAY if p['usd'] < 0]
events.sort(key=lambda e: (e[1], 0 if e[0] == 'in' else 1))
for kind, d, p in events:
    if kind == 'in':
        pool_usd += p['usd']; pool_jpy += p['usd'] * rate(d)
    else:
        usd = -p['usd']; avg = pool_jpy / pool_usd if pool_usd else rate(d)
        w = next((w for w in WD if abs(w['usd'] - usd) < 0.01 and abs((w['d'] - d).days) <= 2), None)
        book = usd * avg
        if w:
            fee_jpy = w['fee'] * w['rate']; diff = w['jpy'] + fee_jpy - book
            FX.append({'d': d, 'usd': usd, 'avg': avg, 'book': book, 'rate': w['rate'], 'fee': w['fee'], 'fee_jpy': fee_jpy, 'jpy': w['jpy'], 'diff': diff, 'tid': w['tid'], 'bank': w['bank']})
        else:
            FX.append({'d': d, 'usd': usd, 'avg': avg, 'book': book, 'rate': None, 'fee': None, 'fee_jpy': None, 'jpy': None, 'diff': None, 'tid': '', 'bank': ''})
        pool_usd -= usd; pool_jpy -= book
    EV[d] = (pool_usd, pool_jpy)

def pool_at(d):
    ks = [k for k in EV if k <= d]
    return EV[max(ks)] if ks else (0.0, 0.0)


# ---- Excel
thin = Side(style='thin', color='BBBBBB'); B = Border(top=thin, bottom=thin, left=thin, right=thin)
HF = PatternFill('solid', fgColor='DDE5F2'); TF = PatternFill('solid', fgColor='F2F2F2'); YF = PatternFill('solid', fgColor='FFF2CC')


def sheet(ws, title, note, head, rows, widths, total=None, fmt=None):
    ws.append([title]); ws['A1'].font = Font(bold=True, size=13)
    for n in note: ws.append([n]); ws.cell(ws.max_row, 1).font = Font(color='555555', size=9)
    ws.append([]); hr = ws.max_row + 1; ws.append(head)
    for c in ws[hr]: c.font = Font(bold=True); c.fill = HF; c.border = B; c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    for r in rows:
        ws.append(r)
        for c in ws[ws.max_row]: c.border = B
    if total:
        ws.append(total)
        for c in ws[ws.max_row]: c.font = Font(bold=True); c.fill = TF; c.border = B
    for i, w in enumerate(widths): ws.column_dimensions[openpyxl.utils.get_column_letter(i + 1)].width = w
    for row in ws.iter_rows(min_row=hr + 1):
        for c in row:
            if isinstance(c.value, float): c.number_format = '#,##0.00'
            elif isinstance(c.value, int) and abs(c.value) >= 1000: c.number_format = '#,##0'
            if fmt and c.column in fmt and isinstance(c.value, (int, float)): c.number_format = fmt[c.column]
    ws.freeze_panes = ws.cell(hr + 1, 1)


SUM = {}
FEECOL = [('Final Value Fee - fixed', '落札手数料（固定）'), ('Final Value Fee - variable', '落札手数料（売上の％）'), ('International fee', '海外手数料'),
          ('Very high "item not as described" fee', '商品説明と違う率が高い手数料'), ('Regulatory operating fee', '規制対応手数料'), ('Below standard performance fee', '基準未満の手数料')]
for m in MONTHS:
    s, e = mstart(m), mend(m); er = rate(e)
    wb = openpyxl.Workbook(); wb.remove(wb.active)
    # ① 月末残高
    unpaid = [t for t in TR if t['Type'] != 'Payout' and t['_d'] and t['_d'] <= e and (t['_pd'] is None or t['_pd'] > e) and abs(t['_net']) > 0]
    ru = [[str(t['_d']), t['Type'], t['Order number'], (t['Item title'] if t['Item title'] != '--' else t['Description'])[:60], round(t['_net'], 2),
           str(t['_pd'] or '未送金'), t['Payout ID'] if t['Payout ID'] != '--' else '', t['Payout status'], t['Reason for hold'] if t['Reason for hold'] != '--' else ''] for t in sorted(unpaid, key=lambda t: t['_d'])]
    # 保留（Hold）：eBayが送金から差し引いて預かっている分。取引明細では「Hold placed」がマイナス・「Hold released」がプラスで出るので、
    # 月末までの合計を注文ごとに出し、まだ解除されていない分を残高に足す（足さないと残高が実際より少なくなる。2026-12-26 訂正）
    hold = {}
    for t in TR:
        if t['Type'] == 'Hold' and t['_d'] and t['_d'] <= e:
            x = hold.setdefault(t['Order number'], [0.0, t]); x[0] += t['_net']
            if t['_net'] < 0: x[1] = t
    ru += [[str(t['_d']), '保留中', o, (t['Item title'] if t['Item title'] != '--' else t['Description'])[:60], round(-v, 2),
            '', '', '保留中', t['Reason for hold'] if t['Reason for hold'] != '--' else t['Description'][:40]] for o, (v, t) in sorted(hold.items(), key=lambda z: z[1][1]['_d']) if v < -0.005]
    held = round(-sum(v for v, _ in hold.values()), 2)
    ebay_bal = round(sum(t['_net'] for t in unpaid) + held, 2)
    pays_m = [p for p in PAY if p['d'] <= e]
    pyn_bal = pays_m[-1]['bal'] if pays_m else 0.0
    pu, pj = pool_at(e); avg = pj / pu if pu else 0
    ws = wb.create_sheet('①月末残高')
    sheet(ws, f'① eBayの月末残高（{lab(m)}末）',
          [f'{e} 時点で、eBayにあってまだ送金されていない金額（売掛金）の明細です。保留（Hold）中のお金を含みます。',
           f'送金日が翌月以降のもの・未送金のものを集計しています。円換算は月末の帳簿レート {er:.2f}円（参考）。',
           f'あわせて、Payoneer（外貨預金）の月末残高は {pyn_bal:,.2f} USD（帳簿価額 {pj:,.0f}円・平均 {avg:.2f}円/USD、月末レート換算 {pyn_bal*er:,.0f}円）です。',
           '【決算の注意】Payoneer の残高は外貨預金、eBay の未送金残高は外貨建ての売掛金です。決算（3月末）では期末のレートで円に換算し直す（評価替え）扱いが必要になります。'],
          ['日付', '種類', '注文番号', '商品名・内容', '金額USD', '送金日', '送金ID', '送金の状態', '保留の理由'], ru, [11, 11, 16, 50, 11, 12, 13, 13, 20],
          ['合計', '', '', f'円換算（参考）{ebay_bal*er:,.0f}円', ebay_bal])
    # ② 入金照合
    pm = [t for t in TR if t['Type'] == 'Payout' and t['_d'] and s <= t['_d'] <= e]
    seenp = {}; rp = []
    for t in sorted(pm, key=lambda t: t['_d']):
        if t['Payout ID'] in seenp: continue
        seenp[t['Payout ID']] = 1; usd = -t['_net']
        hit = next((p for p in PAY if p['usd'] > 0 and abs(p['usd'] - usd) < 0.01 and -1 <= (p['d'] - t['_d']).days <= 5 and not p.get('_used')), None) or \
              next((p for p in PAY if p['usd'] > 0 and abs(p['usd'] - usd) <= 1.5 and -1 <= (p['d'] - t['_d']).days <= 5 and not p.get('_used')), None)
        if hit: hit['_used'] = 1
        mk = '要確認' if not hit else ('○（明細の境目・残高から確認）' if hit.get('gap') else ('○' if abs(hit['usd'] - usd) < 0.01 else f"○（差額 {hit['usd']-usd:+.2f}USD）"))
        rp.append([str(t['_d']), t['Payout ID'], round(usd, 2), str(hit['d']) if hit else '', hit['usd'] if hit else '', mk])
    ws = wb.create_sheet('②入金照合')
    sheet(ws, f'② 入金の照合（{lab(m)}）', ['eBayの送金（Payout）が、Payoneer の入金（Payment from eBay）として届いているかを、金額と日付で突き合わせました。',
                                       '下の表の後に、Payoneer から GMOあおぞらネット銀行（法人）への出金（円での着金額）を並べています。'],
          ['eBay送金日', '送金ID', '送金額USD', 'Payoneer入金日', 'Payoneer入金額USD', '照合'], rp, [12, 14, 12, 14, 16, 8],
          ['合計', '', round(sum(r[2] for r in rp), 2), '', round(sum(r[4] or 0 for r in rp), 2), f"{sum(1 for r in rp if r[5].startswith('○'))}/{len(rp)}件一致"])
    ws.append([]); ws.append([]); ws.append(['Payoneer → GMOあおぞらネット銀行 への出金']); ws.cell(ws.max_row, 1).font = Font(bold=True, size=12)
    hr = ws.max_row + 1
    ws.append(['出金日', '取引ID', '出金額USD', 'Payoneer手数料USD', '換算レート', '着金額（円）', '振込先', '出金確認書'])
    for c in ws[hr]: c.font = Font(bold=True); c.fill = HF; c.border = B
    wm = [w for w in WD if s <= w['d'] <= e]
    for w in wm:
        ws.append([str(w['d']), w['tid'], w['usd'], w['fee'], w['rate'], int(w['jpy']), w['bank'], 'あり'])
        for c in ws[ws.max_row]: c.border = B
    po = [p for p in PAY if p['usd'] < 0 and s <= p['d'] <= e and not any(abs(w['usd'] + p['usd']) < 0.01 and abs((w['d'] - p['d']).days) <= 2 for w in WD)]
    for p in po:
        ws.append([str(p['d']), '', -p['usd'], '', '', '', 'GMO Aozora Net Bank', 'なし（要保存）'])
        for c in ws[ws.max_row]: c.border = B; c.fill = YF
    if not wm and not po: ws.append(['この月の出金はありません。'])
    ws.append(['※着金額は Payoneer の出金確認書の送金額です。GMOあおぞらネット銀行の入金明細と同じ金額で入っています（銀行明細は「クレカ銀行」の資料を参照）。'])
    # ③ 為替
    fm = [x for x in FX if s <= x['d'] <= e]
    ws = wb.create_sheet('③為替の差額')
    rf = [[str(x['d']), x['tid'], x['usd'], round(x['avg'], 4), round(x['book']), x['rate'], x['fee'], round(x['fee_jpy']) if x['fee_jpy'] is not None else '', int(x['jpy']) if x['jpy'] is not None else '', round(x['diff']) if x['diff'] is not None else '出金確認書なし'] for x in fm]
    real = round(sum(x['diff'] for x in fm if x['diff'] is not None))
    val = round(pu * er - pj) if pu else 0
    sheet(ws, f'③ 為替の差額（参考・{lab(m)}）',
          ['Payoneer に入ったドルを、入金日の帳簿レート（在庫/売上管理シートで売上の円換算に使ったレート）で円の帳簿価額にし、移動平均で管理しています。',
           '出金（円に替えた）ときの差額＝着金額（円）＋Payoneer手数料の円換算 − 出金したドルの帳簿価額。手数料は支払手数料として別に計上する想定です。',
           f'月末の評価差額（参考）：残高 {pu:,.2f}USD ×（月末レート {er:.2f} − 平均 {avg:.2f}）＝ {val:,}円。計上の要否は税理士さんのご判断でお願いします。'],
          ['出金日', '取引ID', '出金額USD', '平均帳簿レート', '帳簿価額（円）', '実際の換算レート', '手数料USD', '手数料（円換算）', '着金額（円）', '為替差額（円）＋益／−損'],
          rf, [11, 13, 11, 13, 13, 13, 10, 13, 13, 18], ['合計', '', round(sum(x['usd'] for x in fm), 2), '', '', '', '', '', '', real] if fm else None)
    if not fm: ws.append(['この月の出金（円への両替）はありません。'])
    # ④ 輸出売上
    rows = [r for r in TAIOU.get(m, []) if not str(r.get('照合') or '').startswith('返品')]
    re_ = [[r['注文日(米国時間)'], r['注文番号'], r.get('管理番号') or '', (r.get('商品名(在庫売上シート)') or r['商品名(eBay)'] or '')[:40], r.get('売却日(シート)') or '',
            int(num(r.get('売上円(シート)'))) if r.get('売上円(シート)') else '', r['売上USD(商品+送料)'], r.get('輸出許可日') or '', r.get('輸出申告番号') or '', '○' if r.get('輸出許可日') else '未'] for r in rows]
    yen = sum(x[5] for x in re_ if isinstance(x[5], int)); yen_p = sum(x[5] for x in re_ if isinstance(x[5], int) and x[9] == '○')
    ws = wb.create_sheet('④輸出売上')
    sheet(ws, f'④ 輸出売上（消費税 免税）の集計（{lab(m)}）', ['eBayの販売（返品・キャンセルを除く）の円の売上（在庫/売上管理シートの金額）と、輸出許可書の有無です。',
                                                   f'合計 {len(re_)}件 {yen:,}円（うち輸出許可書あり {sum(1 for x in re_ if x[9]=="○")}件 {yen_p:,}円／なし {sum(1 for x in re_ if x[9]!="○")}件 {yen-yen_p:,}円）'],
          ['注文日(米国)', '注文番号', '管理番号', '商品名', '売却日(シート)', '売上（円）', '売上USD', '輸出許可日', '輸出申告番号', '許可書'], re_, [11, 15, 8, 40, 11, 11, 10, 11, 15, 7],
          ['合計', f'{len(re_)}件', '', '', '', yen, round(sum(num(x[6]) for x in re_), 2), '', '', f"{sum(1 for x in re_ if x[9]=='○')}件"])
    # ⑤ 経費
    tm = [t for t in TR if t['_d'] and s <= t['_d'] <= e]
    fees = []
    for col, name in FEECOL:
        v = round(sum(num(t.get(col)) for t in tm if t['Type'] == 'Order' and t.get(col) not in ('--', '')), 2)
        fees.append([name, 'eBay（注文ごとに差し引き）', v])
    fees.append(['広告費（プロモーテッドリスティング）', 'eBay', round(sum(t['_net'] for t in tm if 'Promoted' in t['Description']), 2)])
    fees.append(['ストア月額', 'eBay', round(sum(t['_net'] for t in tm if 'Subscription' in t['Description']), 2)])
    fees.append(['返品の送料ラベル', 'eBay', round(sum(t['_net'] for t in tm if t['Type'] == 'Shipping label'), 2)])
    fees.append(['その他（調整・請求）', 'eBay', round(sum(t['_net'] for t in tm if t['Type'] in ('Adjustment', 'Charge')), 2)])
    redu = [['返金（売上の減額）', 'eBay', round(sum(t['_net'] for t in tm if t['Type'] == 'Refund'), 2)], ['クレーム（ケース）での返金', 'eBay', round(sum(t['_net'] for t in tm if t['Type'] == 'Claim'), 2)]]
    usd_tot = round(sum(f[2] for f in fees), 2)
    ws = wb.create_sheet('⑤経費の内訳')
    sheet(ws, f'⑤ eBay関係の経費の内訳（{lab(m)}）', ['eBayの取引明細から、手数料・広告費などを項目ごとに合計しました（マイナスが費用）。円換算は月末の帳簿レート（参考）。',
                                                  '下に、SpeedPAK（OrangeConnex）の送料・関税の請求書（請求書の日付がこの月のもの）を並べています。'],
          ['項目', 'どこで', '金額USD', '円換算（参考）'], [f + [round(f[2] * er)] for f in fees] + [['（参考）' + r[0], r[1], r[2], round(r[2] * er)] for r in redu],
          [34, 26, 12, 14], ['eBay経費 合計', '', usd_tot, round(usd_tot * er)])
    ws.append([]); ws.append([]); ws.append(['SpeedPAK（OrangeConnex）の請求書']); ws.cell(ws.max_row, 1).font = Font(bold=True, size=12)
    hr = ws.max_row + 1; ws.append(['請求書の日付', '請求書番号', '種類', '運送料金', 'サーチャージ', '付加価値サービス料', '関税等の立替金', '課税対象', '消費税', '請求額（円）'])
    for c in ws[hr]: c.font = Font(bold=True); c.fill = HF; c.border = B
    om = sorted([o for o in OC if o['d'] and s <= o['d'] <= e], key=lambda o: o['d'])
    for o in om:
        ws.append([str(o['d']), o['no'], o['kind'], o.get('unso', ''), o.get('sur', ''), o.get('fuka', ''), o.get('tatekae', ''), o.get('kazei', ''), o.get('tax', ''), o['total']])
        for c in ws[ws.max_row]: c.border = B; c.number_format = '#,##0'
    if om:
        ws.append(['合計', '', '', sum(o.get('unso', 0) for o in om), sum(o.get('sur', 0) for o in om), sum(o.get('fuka', 0) for o in om), sum(o.get('tatekae', 0) for o in om), sum(o.get('kazei', 0) for o in om), sum(o.get('tax', 0) for o in om), sum(o['total'] for o in om)])
        for c in ws[ws.max_row]: c.font = Font(bold=True); c.fill = TF; c.border = B; c.number_format = '#,##0'
    else:
        ws.append(['この月の OrangeConnex の請求書は保存されていません（保存は2026年9月分から）。' if m < '2609' else 'この月の OrangeConnex の請求書はありません。'])
    ws.column_dimensions['J'].width = 13
    wb.save(f'{OUT}/{m}_eBay補足資料（残高・入金・為替・輸出売上・経費）.xlsx')
    SUM[m] = {'ebay_bal': ebay_bal, 'ebay_hold': held, 'ebay_bal_jpy': round(ebay_bal * er), 'pyn_bal': pyn_bal, 'pyn_book': round(pj), 'rate_end': round(er, 2),
              'payouts': len(rp), 'payout_ok': sum(1 for r in rp if r[5].startswith('○')), 'payout_usd': round(sum(r[2] for r in rp), 2),
              'wd': len(wm), 'wd_usd': round(sum(w['usd'] for w in wm), 2), 'wd_jpy': int(sum(w['jpy'] for w in wm)), 'wd_missing': len(po),
              'fx_real': real, 'fx_val': val, 'exp_n': len(re_), 'exp_yen': yen, 'exp_p': sum(1 for x in re_ if x[9] == '○'), 'exp_yen_p': yen_p,
              'fee_usd': usd_tot, 'fee_jpy': round(usd_tot * er), 'oc_ship': int(sum(o['total'] for o in om if o['kind'] == '送料')), 'oc_duty': int(sum(o['total'] for o in om if o['kind'] == '関税')), 'oc_docs': len(om)}
json.dump(SUM, open(f'{OUT}/hosoku.json', 'w'), ensure_ascii=False)
print(json.dumps(SUM, ensure_ascii=False))
