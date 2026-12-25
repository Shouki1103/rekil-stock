"""eBay販促の開始前の「値段のテコ入れ」リスト（Excel → Googleスプレッドシートとして保存）を作る（2026-12-26 代表依頼）
使い方： python3 -I tools/ebay_teko.py 出力.xlsx [--min=クーポンの最低価格$] [--cart=cart.json] [--no=no.json]
　　　　 python3 -I tools/ebay_teko.py --count [--min=…]   … 点数だけ出す（お知らせメール用）
データ： ebaylist/data.json（作る前に tools/ebaylist_fetch.js で最新にする）。cart.json・no.json は tools/ebay_teko_fetch.js の結果 {商品番号: 値}
対象  ： 在庫ありで「ウォッチが5未満」または「カートに入れている人の表示なし」の商品すべて。カートが未確認・確認できずの商品は、ウォッチだけで判断する
最低オファー：変更後の価格が今の最低オファー以下になるときだけ、変更後の価格−5ドルにする（それ以外は変えない）"""
import json, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
opt = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
lo = float(opt.get("min") or 0)
J = lambda k: json.load(open(opt[k], encoding="utf-8")) if opt.get(k) else {}
cart, no = J("cart"), J("no")
d = json.load(open(os.path.join(R, "ebaylist", "data.json"), encoding="utf-8"))
rows = []
for it in d["items"]:
    x = dict(zip(d["f"], it)); c = cart.get(x["id"], "未確認"); w = x["w"] < 5; n = c == "なし"
    if w or n: rows.append((x, c, "両方" if w and n else "ウォッチ5未満" if w else "カート表示なし"))
rows.sort(key=lambda r: ({"両方": 0}.get(r[2], 1), r[0]["w"], r[0]["v"], r[0]["s"]))
print(f"データ更新 {d['updated']}／在庫あり {len(d['items'])}点 → 対象 {len(rows)}点")
if "--count" in sys.argv: sys.exit()
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
wb = Workbook(); s = wb.active; s.title = "テコ入れ"
H = [("番号", 6), ("写真", 17), ("管理番号", 15), ("現在価格($)", 11), ("変更後価格($)\nここに入力", 14), ("商品名", 40), ("ウォッチ", 9), ("カート表示", 18), ("対象の理由", 15), ("商品ページ", 40), ("商品番号", 15), ("今の最低オファー($)", 13), ("新しい最低オファー($)", 13), ("結果", 24)]
s.append([h for h, _ in H]); th = Side(style="thin", color="D0D5DD"); B = Border(th, th, th, th)
for i, (_, w) in enumerate(H, 1):
    s.column_dimensions[s.cell(1, i).column_letter].width = w; c = s.cell(1, i)
    c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="1A2B4A"); c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True); c.border = B
s.row_dimensions[1].height = 36
for k, (x, c, why) in enumerate(rows, 1):
    r = k + 1; u = "https://www.ebay.com/itm/" + x["id"]
    s.append([k, f'=IMAGE("https://i.ebayimg.com/images/g/{x["img"]}/s-l300.jpg")' if x["img"] else "", no.get(x["id"], ""), x["p"], None, x["t"], x["w"], c, why, u, x["id"], None,
              f'=IF(OR(E{r}="",L{r}=""),"",IF(E{r}<=L{r},E{r}-5,L{r}))', ""])
    s.row_dimensions[r].height = 90
    for i in range(1, len(H) + 1):
        q = s.cell(r, i); q.border = B; q.alignment = Alignment(vertical="center", horizontal="left" if i in (6, 10, 14) else "center", wrap_text=True)
    for i in (4, 5, 12, 13): s.cell(r, i).number_format = '"$"#,##0'
    s.cell(r, 5).fill = PatternFill("solid", fgColor="FFF2B3"); s.cell(r, 5).font = Font(bold=True, size=13)
    s.cell(r, 10).hyperlink = u; s.cell(r, 10).font = Font(color="1155CC", underline="single")
n = len(rows) + 1
dv = DataValidation(type="decimal", operator="greaterThan", formula1="0", allow_blank=True, showErrorMessage=True, error="金額は数字だけで入れてください"); s.add_data_validation(dv); dv.add(f"E2:E{n}")
red = PatternFill("solid", bgColor="F8C9C9")
if lo: s.conditional_formatting.add(f"E2:E{n}", FormulaRule(formula=[f'AND(E2<>"",E2<{lo:g})'], fill=red))
s.conditional_formatting.add(f"E2:E{n}", FormulaRule(formula=['AND(E2<>"",E2>=D2)'], fill=PatternFill("solid", bgColor="F9D9A8")))
s.freeze_panes = "F2"; s.auto_filter.ref = f"A1:N{n}"
g = wb.create_sheet("使い方")
for t in ["使い方", "1. 値段を下げたい商品だけ、黄色の「変更後価格($)」に金額を入れる（空のままの商品は変えません）", "2. 入れ終わったら、eBayにログインしたPCのClaudeに「テコ入れやって」と送る",
          "3. 変更後の価格が今の最低オファー以下になるときは、最低オファーを「変更後の価格−5ドル」にする。それ以外は変えない", "4. 終わった商品は「結果」に書き込む", "",
          "色の意味", (f"・赤：${lo:g}を下回っています（クーポンの対象から外れます）" if lo else "・クーポンの最低価格はありません"), "・オレンジ：今の価格以上です（値下げになっていません）", "",
          "対象の商品", "・在庫ありで「ウォッチが5未満」または「カートに入れている人の表示なし」の商品すべて。両方に当てはまる商品を上に並べています", "・カート表示が「未確認」「確認できず」の商品は、ウォッチ数だけで選んでいます", f"・データ更新：{d['updated']}"]: g.append([t])
g.column_dimensions["A"].width = 110; g["A1"].font = Font(bold=True, size=14)
wb.save(next(a for a in sys.argv[1:] if not a.startswith("--")))
