#!/usr/bin/env python3
"""eBay税理士資料：月ごとの「ご説明PDF」と未対応の管理（後追い対応の一覧）

使い方:
  python3 -I ebay_setsumei.py OUTDIR RUN_YYMM STATE_JSON [--init] 対象YYMM...
    OUTDIR      : ebay_zeiri.py の出力フォルダ（YYMM_eBay送金明細・対応表.xlsx がある）
    RUN_YYMM    : 今回作業している報告月（例 2612 = 1/5に作る12月分）
    STATE_JSON  : 前回までの未対応の管理（Drive「税理士毎月報告書類/eBay未対応の管理.json」）。無ければ新規
    --init      : 初回（今の未対応を記録するだけで、「今回対応できたもの」は出さない）
出力:
  OUTDIR/YYMM_eBay資料のご説明.pdf（対象月すべて）
  STATE_JSON を上書き
  標準出力に {"changed": [内容が変わった月...], "resolved": 件数, "pending": 件数}
    → changed の月は、Driveの各月フォルダの xlsx・PDF を差し替える
"""
import sys, os, json, html, subprocess, datetime, openpyxl

# --requested=YYYY/MM/DD:注文番号,注文番号  … 許可書を再申請した注文を記録（説明PDFに「再申請済み」と出す）
REQ_ARGS = [x for x in sys.argv[1:] if x.startswith('--requested=')]
# --memo=YYMM:文章  … その月の「決算・税務で気をつける点」に出す個別の注意（STATE に残る。文章を空にすると消える）
# --note=注文番号:文章 … 全額返金などで対象外になった注文の説明（「後から対応したもの」に出す）
# --hoten=YYMM|受取日|注文番号|商品名|USD|円|内容|TKC … eBayから受け取った補填金（TKC は「登録済み（伝票○・借方/貸方）」か「未登録」）。
#   説明PDFに「eBayから受け取った補填金」の表で載る。STATE に残り、同じ注文番号をもう一度渡すと上書き（USD を空にすると消える）
HOTEN_ARGS = [x[8:] for x in sys.argv[1:] if x.startswith('--hoten=')]
MEMO_ARGS = [x[7:] for x in sys.argv[1:] if x.startswith('--memo=')]
NOTE_ARGS = [x[7:] for x in sys.argv[1:] if x.startswith('--note=')]
a = [x for x in sys.argv[1:] if x != '--init' and not x.startswith(('--requested=', '--memo=', '--note=', '--hoten='))]
INIT = '--init' in sys.argv
OUT, RUN, STATE = a[0], a[1], a[2]
MONTHS = a[3:]
E = html.escape
st = json.load(open(STATE)) if os.path.exists(STATE) else {}
prev_pending = st.get('pending', {})
resolved = st.get('resolved', {})
requested = st.get('requested', {})
for x in REQ_ARGS:
    d_, os_ = x.split('=', 1)[1].split(':', 1)
    for o_ in os_.split(','): requested[o_.strip()] = d_
memo = st.get('memo', {}); note = st.get('note', {})
for x in MEMO_ARGS:
    m_, t_ = x.split(':', 1)
    if t_.strip(): memo[m_] = t_.strip()
    else: memo.pop(m_, None)
for x in NOTE_ARGS:
    o_, t_ = x.split(':', 1); note[o_] = t_
hoten = st.get('hoten', {})
for x in HOTEN_ARGS:
    f_ = (x.split('|') + [''] * 8)[:8]
    if f_[4].strip(): hoten[f_[2]] = dict(zip(('month', 'date', 'order', 'item', 'usd', 'jpy', 'why', 'tkc'), [v.strip() for v in f_]))
    else: hoten.pop(f_[2], None)
rowsig_prev = st.get('rowsig', {})


def lab(m): return f"20{m[:2]}年{int(m[2:])}月"


def read(m):
    wb = openpyxl.load_workbook(f'{OUT}/{m}_eBay送金明細・対応表.xlsx', read_only=True)
    ws = wb.worksheets[0]
    it = ws.iter_rows(values_only=True); h = next(it)
    rows = [dict(zip(h, r)) for r in it if any(r)]
    pay = [r for r in wb.worksheets[1].iter_rows(min_row=2, values_only=True) if r and r[0] and r[0] != '合計']
    return rows, pay


now_pending = {}; rowsig = {}; data = {}
for m in MONTHS:
    rows, pay = read(m); data[m] = (rows, pay)
    seen = {}
    for r in rows:
        k0 = f"{r['注文番号']}|{r['商品ID']}"; seen[k0] = seen.get(k0, 0) + 1
        k = k0 if seen[k0] == 1 else f"{k0}|{seen[k0]}"
        r['_k'] = k
        rowsig[k] = [m, r.get('輸出許可日') or '', r.get('管理番号') or '', str(r.get('照合') or '')[:6]]
        if str(r.get('照合') or '').startswith('返品'): continue
        base = {'month': m, 'date': r['注文日(米国時間)'], 'order': r['注文番号'], 'title': (r['商品名(eBay)'] or '')[:60],
                'ship': r.get('発送方法') or '', 'trk': r.get('送り状番号') or '', 'kanri': r.get('管理番号') or '',
                'usd': r.get('売上USD(商品+送料)')}
        if not r.get('輸出許可日'):
            now_pending[k + '#permit'] = dict(base, type='permit')
        c = str(r.get('照合') or '')
        if c.startswith('推定') or c.startswith('シートに該当なし'):
            now_pending[k + '#kanri'] = dict(base, type='kanri', note=c)

new_res = {}
if not INIT:
    for pk, p in prev_pending.items():
        if pk in now_pending or p['month'] not in MONTHS: continue
        k = pk.rsplit('#', 1)[0]
        r = next((x for x in data[p['month']][0] if x['_k'] == k), None)
        if r is None: continue
        if str(r.get('照合') or '').startswith('返品'):   # 全額返金・返送で販売の対象外になった
            if any(q['order'] == p['order'] for q in new_res.values()): continue   # 1注文1行
            new_res[pk] = dict(p, at=RUN, kanri='', detail=note.get(p['order']) or '全額返金のため販売の対象外（売上なし・許可書の確認は不要）')
            requested.pop(p['order'], None)
            continue
        if p['type'] == 'permit':
            det = f"輸出許可 {r.get('輸出許可日')}（申告番号 {r.get('輸出申告番号') or '-'}／{r.get('輸出許可書（ファイル・ページ）') or ''}）"
        else:
            det = f"管理番号 {r.get('管理番号')} に確定"
        new_res[pk] = dict(p, at=RUN, detail=det, kanri=r.get('管理番号') or p.get('kanri'))
    resolved.update(new_res)

changed = sorted({v[0] for k, v in rowsig.items() if rowsig_prev.get(k) != v} | {p['month'] for p in new_res.values()}) if rowsig_prev else list(MONTHS)

CSS = """@page{size:A4 landscape;margin:11mm 11mm} body{font-family:'Noto Sans CJK JP',sans-serif;font-size:10pt;line-height:1.55;color:#222}
h1{font-size:15pt;border-bottom:3px solid #305496;padding-bottom:4px;margin:0 0 4px} h2{font-size:11.5pt;background:#305496;color:#fff;padding:3px 8px;margin:12px 0 5px}
table{border-collapse:collapse;width:100%;font-size:8.2pt} th,td{border:1px solid #aaa;padding:2px 4px;vertical-align:top} th{background:#dde5f2}
td{white-space:nowrap;overflow:hidden;text-overflow:ellipsis} li{white-space:normal} .wr td{white-space:normal} th{white-space:nowrap} td.o{white-space:nowrap;font-size:8pt} td.n{text-align:right;white-space:nowrap} .m{color:#555;font-size:9pt} ul{margin:2px 0 2px 1.2em;padding:0} .ok{color:#1a7f37;font-weight:bold} .w{color:#b45309;font-weight:bold}"""


def reason(p, latest):
    """1行に収まる短い「内容」と「今後の対応」"""
    if p['type'] == 'kanri':
        if p.get('note', '').startswith('シート'):
            return 'シートに該当なし', 'シートに記帳され次第反映'
        cand = p.get('note', '').split('候補:')[-1].strip() if '候補:' in p.get('note', '') else ''
        return '管理番号 推定', f"候補 {cand or p['kanri']}／確定次第反映"
    d = str(p['date'] or '')
    if latest and d[-2:] >= '24':
        return '許可書 未着', '翌月発行の許可書で反映'
    if p['order'] in requested:
        return '許可書なし', f"{requested[p['order']]} 再申請済み・届き次第反映"
    return '許可書なし', '未申請か未受領→再申請して反映'


today = datetime.date.today()
for m in MONTHS:
    rows, pay = data[m]
    sale = [r for r in rows if not str(r.get('照合') or '').startswith('返品')]
    cnt = lambda p: sum(1 for r in rows if str(r.get('照合') or '').startswith(p))
    pend = sorted([p for p in now_pending.values() if p['month'] == m], key=lambda p: (str(p['date']), p['order']))
    done_here = [p for p in resolved.values() if p['month'] == m]
    fixed_now = sorted([p for p in resolved.values() if p.get('at') == m and p['month'] != m], key=lambda p: (p['month'], str(p['date'])))
    latest = (m == MONTHS[-1])
    h = [f"<!DOCTYPE html><html lang=ja><head><meta charset=utf-8><style>{CSS}</style></head><body>",
         f"<h1>eBay資料のご説明（{lab(m)}分）</h1><div class=m>合同会社ReKiL　作成・更新日 {today.year}年{today.month}月{today.day}日</div>",
         "<h2>1. この月の概要</h2><table><tr><th>注文(商品)数</th><th>売上USD合計</th><th>送金回数</th><th>送金額USD合計</th><th>管理番号 一致</th><th>推定(要確認)</th><th>返品・キャンセル</th><th>シートに該当なし</th><th>輸出許可書あり</th></tr>",
         f"<tr><td class=n>{len(rows)}</td><td class=n>{sum((r['売上USD(商品+送料)'] or 0) for r in rows):,.2f}</td><td class=n>{len(pay)}</td><td class=n>{sum((p[2] or 0) for p in pay):,.2f}</td>"
         f"<td class=n>{cnt('一致')}</td><td class=n>{cnt('推定')}</td><td class=n>{cnt('返品')}</td><td class=n>{cnt('シートに該当なし')}</td><td class=n>{sum(1 for r in sale if r.get('輸出許可日'))} / {len(sale)}</td></tr></table>",
         "<div class=m>※輸出許可書は返品・キャンセルを除いた販売分の件数です。詳しくは同じフォルダの「" + f"{m}_eBay送金明細・対応表.xlsx" + "」をご覧ください。</div>"]
    h.append(f"<h2>2. まだ対応できていないもの（{len(pend)}件）</h2>")
    if pend:
        h.append("<table style='table-layout:fixed'><colgroup><col style='width:7.5%'><col style='width:10.5%'><col style='width:22%'><col style='width:7%'><col style='width:14.5%'><col style='width:5.5%'><col style='width:9%'><col style='width:24%'></colgroup><tr><th>注文日(米国)</th><th>注文番号</th><th>商品名(eBay)</th><th>発送</th><th>送り状番号</th><th>管理番号</th><th>内容</th><th>今後の対応</th></tr>")
        for p in pend:
            t, why = reason(p, latest)
            sp = '真贋保証' if '真贋' in (p['ship'] or '') else (p['ship'] or '')
            h.append(f"<tr><td>{E(str(p['date']))}</td><td>{E(p['order'])}</td><td>{E(p['title'])}</td><td>{E(sp)}</td><td>{E(str(p['trk']))}</td><td>{E(str(p['kanri']))}</td><td class=w>{t}</td><td>{E(why)}</td></tr>")
        h.append("</table>")
    else:
        h.append("<div>この月の分は、すべて対応済みです。</div>")
    if done_here:
        h.append(f"<h2>3. この月の分で、後から対応したもの（{len(done_here)}件）</h2><table><tr><th>注文日</th><th>注文番号</th><th>商品名(eBay)</th><th>管理番号</th><th>対応した内容</th><th>対応した月</th></tr>")
        for p in sorted(done_here, key=lambda p: str(p['date'])):
            h.append(f"<tr><td class=o>{E(str(p['date']))}</td><td class=o>{E(p['order'])}</td><td>{E(p['title'][:36])}</td><td>{E(str(p['kanri']))}</td><td class=ok>{E(p['detail'][:90])}</td><td>{lab(p['at'])}分の作業</td></tr>")
        h.append("</table>")
    if fixed_now:
        h.append(f"<h2>{4 if done_here else 3}. 前月以前に対応できなかった商品で、今回対応できたもの（{len(fixed_now)}件）</h2>"
                 "<div class=m>各月のフォルダの対応表（xlsx）と説明PDFを、対応した内容で更新済みです。</div>"
                 "<table><tr><th>元の月</th><th>注文日</th><th>注文番号</th><th>商品名(eBay)</th><th>管理番号</th><th>対応した内容</th></tr>")
        for p in fixed_now:
            h.append(f"<tr><td>{lab(p['month'])}</td><td>{E(str(p['date']))}</td><td class=o>{E(p['order'])}</td><td>{E(p['title'])}</td><td>{E(str(p['kanri']))}</td><td class=ok>{E(p['detail'])}</td></tr>")
        h.append("</table>")
    HT = sorted([v for v in hoten.values() if v['month'] == m], key=lambda v: v['date'])
    if HT:
        h.append(f"<h2>eBayから受け取った補填金（{len(HT)}件・合計 {sum(float(v['usd'].replace(',', '')) for v in HT):,.2f} USD／{sum(int(v['jpy'].replace(',', '') or 0) for v in HT):,}円）</h2>"
                 "<div class=m>返品された商品の破損などに対してeBayから受け取ったお金です。商品の売上には入れていません。</div>"
                 "<table class=wr><tr><th>受取日</th><th>注文番号</th><th>商品</th><th>USD</th><th>円</th><th>内容</th><th>TKC</th></tr>"
                 + ''.join(f"<tr><td>{E(v['date'])}</td><td class=o>{E(v['order'])}</td><td>{E(v['item'])}</td><td class=n>{float(v['usd'].replace(',', '')):,.2f}</td><td class=n>{int(v['jpy'].replace(',', '') or 0):,}</td><td>{E(v['why'])}</td><td class={'ok' if v['tkc'].startswith('登録済み') else 'w'}>{E(v['tkc'] or '未登録')}</td></tr>" for v in HT)
                 + "</table>"
                 + "<p><b>【ご確認のお願い】</b>補填金は「雑収入（不課税：賠償金受入）」として処理しています"
                 + ("（未登録の分も同じ処理の予定です）" if any(not v['tkc'].startswith('登録済み') for v in HT) else '')
                 + "。勘定科目・消費税区分がこの扱いでよいかご確認いただき、必要に応じて修正をお願いいたします。</p>")
    HS = json.load(open(f'{OUT}/hosoku.json')) if os.path.exists(f'{OUT}/hosoku.json') else {}
    if m in HS:
        x = HS[m]
        hold_txt = f"うちeBayが保留中 {x['ebay_hold']:,.2f} USD・" if x.get('ebay_hold') else ''
        h.append(f"<h2>補足資料の要点（{m}_eBay補足資料（残高・入金・為替・輸出売上・経費）.xlsx）</h2><table class=wr><tr><th>資料</th><th>この月の要点</th></tr>"
                 f"<tr><td>① eBayの月末残高（売掛金）</td><td>未送金 {x['ebay_bal']:,.2f} USD（{hold_txt}円換算 約{x['ebay_bal_jpy']:,}円・月末レート {x['rate_end']}）／Payoneer 残高 {x['pyn_bal']:,.2f} USD（帳簿価額 {x['pyn_book']:,}円）</td></tr>"
                 f"<tr><td>② 入金の照合</td><td>eBay送金 {x['payouts']}回 {x['payout_usd']:,.2f} USD → Payoneer 入金と {x['payout_ok']}/{x['payouts']}件一致／GMOあおぞらへ出金 {x['wd']}回 {x['wd_usd']:,.2f} USD → 着金 {x['wd_jpy']:,}円</td></tr>"
                 f"<tr><td>③ 為替の差額（参考）</td><td>両替時の差額 {x['fx_real']:+,}円／月末の評価差額 {x['fx_val']:+,}円（計上の要否はご判断ください）</td></tr>"
                 f"<tr><td>④ 輸出売上（免税）</td><td>{x['exp_n']}件 {x['exp_yen']:,}円（輸出許可書あり {x['exp_p']}件 {x['exp_yen_p']:,}円）</td></tr>"
                 f"<tr><td>⑤ eBay関係の経費</td><td>eBay手数料・広告費など {x['fee_usd']:,.2f} USD（約{x['fee_jpy']:,}円）／SpeedPAK送料 {x['oc_ship']:,}円・関税等 {x['oc_duty']:,}円（請求書 {x['oc_docs']}通）</td></tr></table>")
    cau = []
    if m in HS:
        x = HS[m]
        if x['pyn_bal']:
            cau.append(f"Payoneer の残高 {x['pyn_bal']:,.2f} USD（帳簿価額 約{x['pyn_book']:,}円）は外貨預金です。決算（3月末）では期末のレートで円に換算し直す（評価替え）扱いが必要になります。今月末のレートでの評価差額は {x['fx_val']:+,}円（参考）です。")
        if x['ebay_bal']:
            cau.append(f"eBay の未送金残高 {x['ebay_bal']:,.2f} USD は外貨建ての売掛金です。決算月は同様に期末レートでの換算をご確認ください。")
    noper = [p for p in pend if p['type'] == 'permit' and not (latest and str(p['date'] or '')[-2:] >= '24')]
    if noper:
        cau.append(f"輸出許可書が無い販売が {len(noper)}件あります（翌月発行予定の分を除く）：" + '、'.join(f"{p['order']}（{p['date']}）" for p in noper) + "。輸出免税の証明のため再申請しています（上の表の「今後の対応」）。")
    nkan = [p for p in pend if p['type'] == 'kanri']
    if nkan:
        cau.append(f"管理番号が推定の販売が {len(nkan)}件あります。候補の商品はいずれもeBay売却一覧に売却済みとして記帳済みのため、売上・売上原価の合計（決算の数字）には影響しません。")
    if memo.get(m): cau.append(memo[m])
    if cau:
        h.append("<h2>決算・税務で気をつける点</h2><ul>" + ''.join(f"<li>{E(c)}</li>" for c in cau) + "</ul>")
    h.append("<h2>補足</h2><ul>"
             "<li>内容の見方：「許可書 未着」＝月末発送で翌月に許可書が出るもの／「許可書なし」＝保存済みの許可書に無いもの（申請していないか、届いていない）／「管理番号 推定」＝同じモデル・同じ金額の売却が複数あり、表には最有力の番号を入れているもの／「シートに該当なし」＝在庫/売上管理シートに売却の記帳がまだないもの。</li>"
             "<li>未対応のものは、翌月以降の作業（毎月5日）で輸出許可書・在庫/売上管理シートを確認し、対応でき次第この月のファイルを更新して、対応した月の説明PDFに一覧で載せます。</li>"
             "<li>「推定」は、同じモデルが同じ値段で複数売れている等で、管理番号を1つに決めきれないものです。売上金額・手数料・売却日はeBayの取引明細そのもので、推定とは関係ありません。候補の商品はいずれも当社のeBay売却一覧（在庫/売上管理シート）に売却済みとして記帳しているため、番号が入れ替わっていても売れた商品の組み合わせは同じで、売上原価の合計も変わりません（1件ごとの対応と粗利の見え方だけが入れ替わる可能性があります）。</li>"
             "<li>真贋保証の注文は、商品がeBayの鑑定機関を経由してお客様へ届きます。送り状番号・輸出許可書は鑑定機関あての発送分です。</li>"
             "<li>日付はeBayの表示（米国時間）のため、日本時間と1日ずれることがあります。</li></ul></body></html>")
    hp = f'{OUT}/{m}_setsumei.html'
    open(hp, 'w').write(''.join(h))
    subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer',
                    f'--print-to-pdf={OUT}/{m}_eBay資料のご説明.pdf', 'file://' + os.path.abspath(hp)], capture_output=True, timeout=120)
    os.remove(hp)

json.dump({'pending': now_pending, 'resolved': resolved, 'rowsig': rowsig, 'requested': requested, 'memo': memo, 'note': note, 'hoten': hoten, 'updated': RUN}, open(STATE, 'w'), ensure_ascii=False)
print(json.dumps({'changed': changed, 'resolved': len(new_res), 'pending': len(now_pending)}, ensure_ascii=False))
