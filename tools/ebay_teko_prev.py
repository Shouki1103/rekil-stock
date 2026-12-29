"""再出品した商品の「前の出品のウォッチ」を引き継ぐ（2026-12-29 代表「ウォッチがたくさん付いていたのに、再出品で0に戻って売変の対象になる」）
 python3 -I tools/ebay_teko_prev.py … ebaylist/data.json の履歴を古い順に見て teko/prev.json を作り直す（tools/ebay_teko.py からも自動で呼ばれる）
再出品（類似出品）しても写真の番号（img）は同じなので、同じ img で前の商品番号があれば、その最後のウォッチを入れる。商品名が同じだけの物はつなげない（同じ型が何点もあるため）
prev.json: {"items": {今の商品番号: [前のウォッチ, 前の商品番号, 前の出品日]}}"""
import json, os, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def git(*a): return subprocess.run(["git", "-C", R, *a], capture_output=True, text=True).stdout
def make():
    if git("rev-parse", "--is-shallow-repository").strip() == "true": git("fetch", "-q", "--unshallow", "origin")
    S = []
    for h in git("log", "--format=%h", "--", "ebaylist/data.json").split():
        try: S.append(json.loads(git("show", h + ":ebaylist/data.json")))
        except ValueError: pass
    S.append(json.load(open(os.path.join(R, "ebaylist", "data.json"), encoding="utf-8")))
    S = sorted((d for d in S if "f" in d and "img" in d["f"]), key=lambda d: d["updated"])
    P = os.path.join(R, "teko", "prev.json"); seen, prev = {}, json.load(open(P, encoding="utf-8"))["items"] if os.path.exists(P) else {}
    for d in S:
        for r in (dict(zip(d["f"], i)) for i in d["items"]):
            o = seen.get(r["img"]) if r["img"] else None
            if o and o["id"] != r["id"] and o["s"] <= r["s"]: prev[r["id"]] = [o["w"], o["id"], o["s"]]
            if r["img"]: seen[r["img"]] = r
    now = {i[S[-1]["f"].index("id")] for i in S[-1]["items"]}
    prev = {k: v for k, v in sorted(prev.items()) if k in now}
    json.dump({"items": prev}, open(P, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    return prev
if __name__ == "__main__":
    p = make(); print(f"前の出品とつながった商品 {len(p)}点（前のウォッチが5以上 {sum(v[0] >= 5 for v in p.values())}点）")
