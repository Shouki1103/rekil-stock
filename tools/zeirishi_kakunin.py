#!/usr/bin/env python3
"""税理士への「ご確認のお願い」PDF（TKCに一旦登録した、判断が入った仕訳の一覧。eBayに限らず全部）

使い方: python3 -I zeirishi_kakunin.py 対象月YYMM rows.json 出力フォルダ
  rows.json : スプレッドシート「電子書類 自動保存ルール」の「税理士確認リスト」A:J の values（見出し行つき）
  載せる行  : 対象月の行（状態が「取消」以外）＋ 前の月までで状態が「確認中」の行
  0件なら PDF を作らず {"rows":0} を返す
"""
import sys, os, json, html, subprocess, datetime
M, SRC, OUT = sys.argv[1:4]
E = html.escape
KEYS = ['month', 'date', 'no', 'what', 'yen', 'how', 'ask', 'st', 'ans', 'at']
R = [dict(zip(KEYS, [str(c).strip() for c in (list(r) + [''] * 10)[:10]])) for r in json.load(open(SRC))[1:] if any(r)]
bad = [r for r in R if not (len(r['month']) == 4 and r['month'].isdigit())]
if bad: sys.exit('対象月が YYMM でない行があります: ' + ' / '.join(r['what'] for r in bad))
cur = [r for r in R if r['month'] == M and r['st'] != '取消']
old = [r for r in R if r['month'] < M and r['st'] == '確認中']
if not cur and not old:
    print(json.dumps({'rows': 0})); sys.exit()


def lab(m): return f"20{m[:2]}年{int(m[2:])}月"


def table(rows, mon=False):
    h = '<table><tr>' + ('<th>対象月</th>' if mon else '') + '<th>伝票日付</th><th>伝票番号</th><th>内容</th><th>金額（円）</th><th>いまの処理（TKC登録）</th><th>ご確認いただきたい点</th></tr>'
    for r in sorted(rows, key=lambda r: (r['month'], r['date'], r['no'])):
        ask = E(r['ask']) + (f"<div class=ok>確認済み：{E(r['ans'])}</div>" if r['st'] == '確認済み' else '')
        h += '<tr>' + (f"<td class=o>{lab(r['month'])}</td>" if mon else '') + f"<td class=o>{E(r['date'])}</td><td class=o>{E(r['no'])}</td><td>{E(r['what'])}</td><td class=n>{E(r['yen'])}</td><td>{E(r['how'])}</td><td>{ask}</td></tr>"
    return h + '</table>'


CSS = """@page{size:A4 landscape;margin:12mm} body{font-family:'Noto Sans CJK JP',sans-serif;font-size:11pt;line-height:1.55;color:#222}
h1{font-size:15pt;border-bottom:3px solid #305496;padding-bottom:4px;margin:0 0 4px} h2{font-size:12pt;background:#305496;color:#fff;padding:3px 8px;margin:14px 0 6px}
table{border-collapse:collapse;width:100%;font-size:10pt} th,td{border:1px solid #aaa;padding:3px 5px;vertical-align:top} th{background:#dde5f2;white-space:nowrap}
tr{break-inside:avoid} .o{white-space:nowrap} .n{text-align:right;white-space:nowrap} .m{color:#555;font-size:10pt} .ok{color:#1a7f37;font-weight:bold}"""
t = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9)))
h = f"<html lang=ja><meta charset=utf-8><style>{CSS}</style><body><h1>仕訳のご確認のお願い（{lab(M)}分）</h1><div class=m>合同会社ReKiL　作成日 {t.year}年{t.month}月{t.day}日</div>"
h += "<p>下記の仕訳は、こちらの判断で<b>一旦TKCに登録しています</b>。勘定科目・消費税区分・計上時期などがこの扱いでよいかご確認いただき、<b>必要に応じて修正をお願いいたします</b>。今後の処理も合わせますので、修正された場合は内容をお知らせください。</p>"
if cur: h += f"<h2>{lab(M)}分（{len(cur)}件）</h2>" + table(cur)
if old: h += f"<h2>前月以前で、ご確認がまだのもの（{len(old)}件）</h2>" + table(old, True)
os.makedirs(OUT, exist_ok=True)
hp = os.path.abspath(f'{OUT}/{M}_kakunin.html'); pdf = os.path.abspath(f'{OUT}/{M}_仕訳のご確認のお願い.pdf')
open(hp, 'w', encoding='utf-8').write(h + '</body></html>')
if os.path.exists(pdf): os.remove(pdf)
subprocess.run(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', f'--print-to-pdf={pdf}', 'file://' + hp], capture_output=True, timeout=120)
os.remove(hp)
if not os.path.exists(pdf): sys.exit('PDFを作れませんでした')
print(json.dumps({'rows': len(cur), 'old': len(old), 'pdf': pdf}, ensure_ascii=False))
