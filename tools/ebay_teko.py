"""eBay販促の開始前の「値段のテコ入れ」用：動きが悪い出品の一覧を出す（2026-12-26 代表依頼）
使い方： python3 -I tools/ebay_teko.py [最低価格$（クーポンの対象条件。無ければ0）] [--all]
データ： ebaylist/data.json（eBay出品一覧。毎日夜に更新）
判定  ： アプリ「eBay出品一覧」の「反応悪い」と同じ（30日のビュー数÷出品日数（30日以上は30）が1未満、出品7日未満は判定しない）
並び  ： 反応が悪い順 → 出品が古い順。既定は30件まで、--all で全部"""
import json, os, sys, datetime
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = [a for a in sys.argv[1:] if not a.startswith("--")]
lo = float(args[0]) if args else 0
d = json.load(open(os.path.join(R, "ebaylist", "data.json"), encoding="utf-8"))
today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()
rows = []; new = 0; total = 0
for it in d["items"]:
    x = dict(zip(d["f"], it))
    if float(x["p"]) < lo: continue
    total += 1
    days = (today - datetime.date.fromisoformat(x["s"][:10])).days
    if days < 7: new += 1; continue
    rate = x["v"] / max(1, min(days, 30))
    if rate < 1: rows.append((rate, -days, x))
rows.sort(key=lambda r: r[:2])
show = rows if "--all" in sys.argv else rows[:30]
print(f"データ更新：{d['updated']}／対象 {total}点（${lo:.0f}以上）のうち 動きが悪い {len(rows)}点・出品7日未満で判定なし {new}点")
for i, (r, nd, x) in enumerate(show, 1):
    print(f"{i}. {x['t']}\n   ${x['p']}｜30日のビュー{x['v']}・ウォッチ{x['w']}｜出品{-nd}日｜https://www.ebay.com/itm/{x['id']}")
if len(show) < len(rows): print(f"ほか{len(rows)-len(show)}点")
