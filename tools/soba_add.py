"""トレカ相場（soba/）：集めた「売れた商品」を状態ごとに分けて soba/prices.json に入れる。手順は soba/TEJUN.md。
使い方：python3 -I tools/soba_add.py 登録カード.json 集めた.json 今日(YYYY-MM-DD) ドル円
 登録カード.json＝共有の行 __soba の recs（そのまま）
 集めた.json＝{"鍵":{"mc":[{"id","name","price","cond"(1〜6),"ts"(秒)}], "eb":[{"id","title","usd","date"(YYYY-MM-DD),"cond"(絞り込んだ状態の英語。Near Mint or Better など),"bo"(値段に取り消し線＝値下げ交渉で売れた物は1)}]}}
   調べて0件だったサイトは [] を入れる。読めなかったサイトは入れない（前回の相場が残る）
         python3 -I tools/soba_add.py --due 登録カード.json 今日   … 今日調べる鍵を出す（未調査、または前回から14日以上）
決まり：番号が商品名に無い物・まとめ売り・偽物・別の鑑定会社・種類が違う物は入れない。真ん中の値段の0.3倍未満・3.5倍超も外す。推測で状態を決めない"""
import json, os, re, sys, unicodedata, datetime
F = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "soba", "prices.json")
N = lambda s: unicodedata.normalize("NFKC", str(s or "")).upper()
day = lambda s: datetime.date.fromisoformat(s)
NG = re.compile(r"まとめ|セット|\d+\s*枚|オリパ|プロキシ|PROXY|レプリカ|REPLICA|CUSTOM|自作|複製|ファンアート|FAN ?ART|ORICA|METAL CARD|スリーブのみ|空箱|LOT OF|\bLOT\b|X\s?[2-9]\b|専用ケースのみ|海外版|英語版|中国語|韓国|KOREAN|CHINESE|THAI|INDONESIA|DIGITAL")
OTHER = re.compile(r"(?<![A-Z])(BGS|CGC|SGC|BECKETT)(?![A-Z])|(?<![A-Z])(ARS|TAG|ACE)\s*(10|9|8)(?!\d)|ARS鑑定")
KIND = {"pb":r"モンスターボール|モンボ|POK[EÉ] ?BALL", "mb":r"マスターボール|マスボ|MASTER ?BALL", "rv":r"ミラー|REVERSE|MIRROR", "pa":r"パラレル|PARALLEL|ALT(ERNATE)?\s*ART|\bAA\b|リーダーパラ", "cp":r"コミ(ック)?パラ|コミック|スーパーパラレル|MANGA", "sp":r"\bSP\b"}
def numok(c, t):
    no = N(c["no"])
    if c["g"] == "op": x = no if c["set"] == "-" else N(c["set"]) + "-" + no; return re.sub(r"[-\s]", "", x) in re.sub(r"[-\s]", "", t)
    if not no: return N(c["n"]) in t
    if not re.fullmatch(r"\w+(/.+)?", no): return no in t
    m = re.match(r"^(\w+)/(.+)$", no)
    if m: a, b = m.groups()
    elif re.search(r"-P$", N(c["set"])): a, b = no, N(c["set"])
    elif c.get("off") and not re.match(r"PMCG|NEO|WEB", N(c["set"])): a, b = no, str(c["off"])
    else: return N(c["n"]) in t and bool(re.search(r"旧裏|初版|旧ポケ|OLD BACK|VINTAGE|19\d\d|200[01]|" + re.escape(N(c.get("sn"))), t))   # 旧裏は番号が無い
    return bool(re.search(r"(?<!\d)0*" + re.escape(a.lstrip("0") or "0") + r"\s*/\s*0*" + re.escape(b.lstrip("0")) + r"(?!\d)", t))
def kindok(v, t):
    has = {k for k, r in KIND.items() if re.search(r, t)}
    if has & {"pb", "mb"}: has.discard("rv")
    if "cp" in has: has.discard("pa")
    if "sp" in has and v == "pa": return False
    if v == "sp": has.discard("pa")
    return v in has if v else not has
def psa(t):
    if re.search(r"PSA\s*(10|9)?\s*(相当|狙い|候補|級|レベル|確実|可能|取れ)|PSA\s*(READY|\?|WORTHY)", t): return None
    m = re.search(r"PSA\s*(?:GEM\s*(?:MT|MINT)\s*|MINT\s*)?(\d+(?:\.5)?)", t)
    return ({"10":"p10", "9":"p9"}.get(m[1], "x")) if m else ("x" if "PSA" in t else None)
def ebcond(s):
    s = N(s)
    return "c2" if "NEAR MINT" in s else "c3" if "EXCELLENT" in s else "c4" if re.search(r"VERY GOOD|POOR|HEAVILY|DAMAGED|LIGHTLY|MODERATELY", s) else None
def trim(L):
    L = sorted({x[2]: x for x in L}.values(), key=lambda x: x[1], reverse=True)[:15]
    if len(L) >= 4: p = sorted(x[0] for x in L); m = p[len(p) // 2]; L = [x for x in L if m * .3 <= x[0] <= m * 3.5]
    return L[:10]
def main():
    if sys.argv[1] == "--due":
        R, today = json.load(open(sys.argv[2])), day(sys.argv[3]); P = json.load(open(F))["cards"]
        for r in R:
            at = (P.get(r["id"]) or {}).get("at")
            if not r.get("del") and (not at or (today - day(at)).days >= 14): print(r["id"])
        return
    R = {r["id"]: r for r in json.load(open(sys.argv[1])) if not r.get("del")}; G = json.load(open(sys.argv[2])); today, rate = sys.argv[3], float(sys.argv[4]); day(today)
    assert 80 < rate < 300, "ドル円がおかしい"
    D = json.load(open(F)); old = D["cards"]; D["cards"] = {k: v for k, v in old.items() if k in R}
    for k, x in G.items():
        if k not in R or not ({"mc", "eb"} & set(x)): print("飛ばした", k); continue
        c = R[k]; v = c.get("v") or ""; o = dict(D["cards"].get(k) or {}); drop = 0
        for s in ("mc", "eb"):
            if s not in x: continue
            B = {}
            for i in x[s]:
                t = N(i.get("name") or i.get("title")); q = psa(t); ok = numok(c, t) and not NG.search(t) and not OTHER.search(t) and kindok(v, t) and q != "x"
                if q is None and re.search(r"PSA", t): ok = ok and s == "mc"
                q = q or (("c%d" % i["cond"] if i.get("cond") in (1, 2, 3, 4) else None) if s == "mc" else ebcond(i.get("cond")))
                if s == "eb" and re.search(r"\bENGLISH\b", t): ok = False
                if s == "eb" and i.get("bo"): ok = False   # 値下げ交渉で売れた物は、画面の値段が実際の値段ではない
                if not ok or not q: drop += 1; continue
                y, d = (int(i["price"]), datetime.datetime.fromtimestamp(int(i["ts"]), datetime.timezone(datetime.timedelta(hours=9))).date().isoformat()) if s == "mc" else (round(float(i["usd"]) * rate), i["date"])
                day(d); B.setdefault(q, []).append([y, d, str(i["id"])] + ([float(i["usd"])] if s == "eb" else []))
            o[s] = {q: trim(L) for q, L in sorted(B.items())}
        if "eb" in x: o["rate"] = rate
        if {"mc", "eb"} <= set(x): o["at"] = today   # 片方しか読めなかった時は、次の回にもう一度調べる
        elif not o.get("at"): o["part"] = today
        D["cards"][k] = o; print(k, {s: {q: len(L) for q, L in o.get(s, {}).items()} for s in ("mc", "eb")}, "外した", drop)
    D["at"] = today; json.dump(D, open(F, "w"), ensure_ascii=False, separators=(",", ":"))
if __name__ == "__main__": main()
