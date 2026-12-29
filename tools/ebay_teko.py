"""eBay販促の開始前の「値段のテコ入れ」（アプリ teko/）用（2026-12-26 代表依頼）
 python3 -I tools/ebay_teko.py --count [--min=クーポンの最低価格] … 対象の点数だけ出す（お知らせメール用）
 python3 -I tools/ebay_teko.py --cart=cart.json --no=no.json [--off=off.json] … teko/extra.json を作り直す（そのあと push する）
cart.json・no.json は tools/ebay_teko_fetch.js の結果 {商品番号: 値}、off.json は今の最低オファー {商品番号: 数字}（ReviseItem の autoDeclineAmount）
対象：在庫ありで「ウォッチが5未満」または「カートに入れている人の表示なし」。未確認・確認できずはウォッチだけで判断（アプリの items() と同じ）
様子見（対象から外す。アプリの hold() と同じ）：出品から7日未満／再出品から14日未満で、前の出品のウォッチが5以上"""
import json, os, sys, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import ebay_teko_prev
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); E = os.path.join(R, "teko", "extra.json")
opt = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
d = json.load(open(os.path.join(R, "ebaylist", "data.json"), encoding="utf-8")); x = json.load(open(E, encoding="utf-8"))["items"]
sd = json.load(open(os.path.join(R, "ebaylist", "sold.json"), encoding="utf-8")); day = d["updated"][:10]
gone = {i[sd["f"].index("id")] for i in sd["items"] if i[sd["f"].index("s")] >= day}   # 一覧を取ったあとに売れた商品は外す
lo = float(opt.get("min") or 0)
rows = [r for r in (dict(zip(d["f"], i)) for i in d["items"]) if r["id"] not in gone and r["p"] >= lo]
if set(opt) - {"min"}:
    old, x = x, {}
    G = {k: json.load(open(opt[k], encoding="utf-8")) if opt.get(k) else None for k in ("cart", "no", "off")}
    for r in rows:
        i = r["id"]; o = dict(old.get(i, {}))
        if G["cart"] is not None: o["cart"] = G["cart"].get(i, "確認できず")   # カートは毎回変わるので前回の値を残さない
        if G["no"] and G["no"].get(i) not in (None, "確認できず"): o["no"] = G["no"][i]
        if G["off"] is not None:
            o.pop("off", None)
            if G["off"].get(i): o["off"] = float(G["off"][i])
        if o: x[i] = o
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date().isoformat()
    json.dump({"updated": today, "items": x}, open(E, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
T = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date(); pv = ebay_teko_prev.make()
def hold(r):
    try: n = (T - datetime.date.fromisoformat(r["s"])).days
    except ValueError: return False
    return n < 7 or (n < 14 and pv.get(r["id"], [0])[0] >= 5)
wait = [r for r in rows if hold(r)]; rows = [r for r in rows if not hold(r)]
t = [r for r in rows if r["w"] < 5 or x.get(r["id"], {}).get("cart") == "なし"]
print(f"データ更新 {d['updated']}／在庫あり {len(rows) + len(wait)}点（様子見 {len(wait)}点）→ 対象 {len(t)}点（管理番号あり {sum(1 for r in t if x.get(r['id'], {}).get('no'))}点・カート確認済み {sum(1 for r in t if x.get(r['id'], {}).get('cart') not in (None, '確認できず'))}点）")
