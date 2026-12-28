#!/usr/bin/env python3
"""出品ページに書いてある管理番号の読み取り（毎日の予定タスク用。2026-12-28 代表「毎日自動で紐づくように」）
  次に読む物：python3 -I tools/page_numbers.py next eb.json mc.json [件数] [new.json]
      1行に「eb 商品番号」「mc 商品番号」。eBayが先、次にメルカリの新しい出品、残りは出品の新しい順
  まとめ　　：python3 -I tools/page_numbers.py merge eb.json mc.json 読めた.json [new.json]
      eb.json・mc.json を書き換える（この中身をシートのH列にそのまま書く）
  eb.json・mc.json：シート「リスト」の __pageseb・__pagesmc の行のH列（行が無ければファイルも無くてよい）
  読めた.json：{"eb":{商品番号:"番号"}, "mc":{商品番号:"番号"}}。番号が書いていないページは ""（もう一度読まない）。
      読めなかったページは入れない（次の日にまた読む）
  new.json：プロフィールの新しい出品 [[m番号, 商品名, 値段（数字）], …]（売り切れは除く）"""
import json, os, re, sys, time, datetime

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PAT = {"eb": r"\d{12}", "mc": r"m\d{9,13}"}
LIMIT = 45000  # シートの1マスは5万字まで


def load(path, name):
    try:
        with open(path, encoding="utf-8") as f: s = f.read().strip()
    except FileNotFoundError:
        s = ""
    return json.loads(s) if s else {"id": name, "auction": "cfg", "status": "cfg", "recs": []}


def rec(L, name):
    for r in L["recs"]:
        if r["id"] == name:
            r.setdefault("m", {}); return r
    r = {"id": name, "upd": 0, "m": {}}
    L["recs"].append(r); return r


def ids(p):
    with open(os.path.join(R, p), encoding="utf-8") as f: return [str(x[0]) for x in json.load(f)["items"]]


def new(p):
    with open(p, encoding="utf-8") as f: rows = json.load(f)
    return [[str(a).strip(), str(b).strip(), int(re.sub(r"[^0-9]", "", str(c)) or 0)] for a, b, c in rows if re.fullmatch(PAT["mc"], str(a).strip())]


def main():
    a = sys.argv[1:]
    E, M = load(a[1], "__pageseb"), load(a[2], "__pagesmc")
    eb, mc, nw = rec(E, "auto-eb"), rec(M, "auto-mc"), rec(M, "new-mc")
    if a[0] == "next":
        n = int(a[3]) if len(a) > 3 else 90
        fresh = [x[0] for x in new(a[4])] if len(a) > 4 else []
        q = [("eb", i) for i in ids("ebaylist/data.json") if i not in eb["m"]]
        ne, seen = len(q), set()
        for i in fresh + list(nw["m"]) + ids("heibai/mercari.json"):
            if i not in mc["m"] and i not in seen:
                seen.add(i); q.append(("mc", i))
        print("\n".join(f"{s} {i}" for s, i in q[:n]))
        print(f"まだ読んでいない物 {len(q)}件（eBay {ne}・メルカリ {len(seen)}）", file=sys.stderr)
        return
    if a[0] != "merge": sys.exit(__doc__)
    with open(a[3], encoding="utf-8") as f: got = json.load(f)
    now = int(time.time() * 1000)
    day = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime("%Y-%m-%d")
    for k, r in (("eb", eb), ("mc", mc)):
        for i, v in got.get(k, {}).items():
            v = str(v).strip()
            if not re.fullmatch(PAT[k], i): sys.exit("商品番号の形が違います：" + i)
            if len(v) > 40 or "\n" in v: sys.exit("番号が長すぎます（読み間違いの可能性）：" + i)
            r["m"][i] = v
        r["upd"] = now
    old = set(ids("heibai/mercari.json"))
    if len(a) > 4:
        for i, t, p in new(a[4]): nw["m"][i] = [t[:60], p, day]
    nw["m"] = {i: v for i, v in nw["m"].items() if i not in old}
    nw["upd"] = now
    for path, L, r in ((a[1], E, eb), (a[2], M, mc)):
        s = json.dumps(L, ensure_ascii=False, separators=(",", ":"))
        while len(s) > LIMIT and r["m"]:
            r["m"].pop(next(iter(r["m"])))
            s = json.dumps(L, ensure_ascii=False, separators=(",", ":"))
        with open(path, "w", encoding="utf-8") as f: f.write(s)
        print(L["id"], len(r["m"]), "件", len(s), "文字")


if __name__ == "__main__": main()
