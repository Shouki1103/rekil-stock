"""トレカ相場（soba/）：TCGCSV（TCGplayerの公開データ。鑑定なしの相場）から、5,000円以上のカードだけを soba/tcg.json に入れる。手順は soba/TEJUN.md。
使い方：python3 -I tools/soba_tcg.py get 作業用フォルダ          … 取り込む（1日1回まで。約1,100回・0.3秒おき・取った物は取り直さない）
        python3 -I tools/soba_tcg.py make 作業用フォルダ 今日(YYYY-MM-DD) ドル円 … soba/tcg.json を作る。入れなかった物は 作業用フォルダ/nokori.json
形：{"at","src"（元データの日時）,"rate","min","cards":{鍵:[[ドル, TCGplayerの商品番号, 版の名前],…]}}。円はアプリが計算する
 ・ポケモン＝日本語版（Pokemon Japan）。鍵は soba/index.html の keyOf と同じ「pk|弾|番号|種類」
 ・ワンピース＝TCGplayerには英語版しか無い。日本語版の相場ではないので、鍵は「op|弾|番号」（種類なし）で別に持ち、画面でも必ず「英語版」と出す
決まり：弾・番号・名前が合う物だけ。番号の無い昔の弾は、名前が1枚に決まる物だけ。
        売れた値段（marketPrice）と今の出品が3倍より離れた物は、古い・おかしい値段なので入れない。売れた値段が無い物は入れない（出品の値段で代用しない）"""
import json, os, re, sys, time, unicodedata, urllib.request, collections, datetime
SOBA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "soba"); U = "https://tcgcsv.com/"; MIN = 5000
UA = {"User-Agent": "ReKiL-soba/1.0"}
J = lambda p: json.load(open(p, encoding="utf-8"))
def fetch(u):
    for t in range(3):
        try: return urllib.request.urlopen(urllib.request.Request(U + u, headers=UA), timeout=40).read()
        except Exception as e: print(u, repr(e), flush=True); time.sleep(5 * (t + 1))
    raise SystemExit("止めました（読めない）：" + u)
def get(W):
    os.makedirs(W + "/d", exist_ok=True); s = fetch("last-updated.txt").decode().strip(); f = W + "/last.txt"
    if os.path.exists(f) and open(f).read() != s: raise SystemExit("前の回のデータが残っています。新しいフォルダを使ってください")
    open(f, "w").write(s)
    for c in (85, 68):
        g = f"{W}/g{c}.json"
        if not os.path.exists(g): open(g, "wb").write(fetch(f"tcgplayer/{c}/groups")); time.sleep(.3)
        for x in J(g)["results"]:
            for k in ("products", "prices"):
                p = f"{W}/d/{c}_{x['groupId']}_{k}.json"
                if os.path.exists(p): continue
                b = fetch(f"tcgplayer/{c}/{x['groupId']}/{k}"); assert json.loads(b)["success"]; open(p, "wb").write(b); time.sleep(.3)
    print("取り込みました", s)
asc = lambda s: unicodedata.normalize("NFKD", (s or "").replace("♀", " f").replace("♂", " m")).encode("ascii", "ignore").decode().lower()
strip = lambda s: re.sub(r"\s+-\s*[\w/+\-]+\s*$", "", re.sub(r"\s*(\([^)]*\)|\[[^\]]*\])", "", s)).strip()
sq = lambda s: re.sub(r"[^a-z0-9]", "", asc(s))
def spc(s):   # ポケモンの種類だけにする（ex・LV.X・トレーナー名などを外す）
    s = asc(s); s = re.sub(r"\b(lv\.?\s*x|lv\.?\s*\d+|ex|gx|vmax|vstar|v-union|v|break|gl|fb|e4|star|prime|legend)\b", " ", s); s = re.sub(r"\b(mega|m(?=\s+[a-z]{3})|radiant|alolan|galarian|hisuian|paldean|dark|light|shining|tag team)\b", " ", s); return re.sub(r"[^a-z0-9]", "", s)
no = lambda s: (lambda t: t.zfill(3) if t.isdigit() else t)((s or "").split("/")[0].strip().upper())
ext = lambda p, k: next((d["value"] for d in p["extendedData"] if d["name"] == k), "")
# 自動では決まらない・まちがえる弾（TCGCSVの groupId → 一覧の弾）。"" は一覧に無い弾
FIX = {24514:"BW", 23964:"CP1", 24144:"DPt-MRP09", 24145:"MPS08", 24146:"MPS", 24033:"DPt3-Sl", 24032:"DPt3-Sg", 24031:"DPt2-Se", 24030:"DPt2-Sg", 24124:"ADV4", 23985:"MMB-P", 23986:"MMB-S", 24046:"DPs-Sg", 23854:"SCS", 23855:"SCS", 24180:"VS1", 24141:"web1",
  23725:"PMCG5", 23726:"PMCG6", 23724:"PMCG4", 23723:"PMCG3", 23722:"PMCG2", 23721:"PMCG1", 23740:"PMCG1", 23727:"neo1", 23728:"neo2", 23720:"neo3", 23729:"neo4", 24135:"PCG3", 24136:"DPt-P", 24019:"", 23817:"", 23818:"", 23819:"", 24039:"", 24050:"", 24051:"", 24052:"", 24040:""}
PRE = [("わるい","dark"),("やさしい","light"),("ひかる","shining"),("ロケット団の","rocket"),("タケシの","brock"),("カスミの","misty"),("マチスの","surge"),("エリカの","erika"),("ナツメの","sabrina"),("キョウの","koga"),("カツラの","blaine"),("サカキの","giovanni")]
def pre_ja(n): return next((b for a, b in PRE if n.startswith(a)), "の" if re.match(r"[ァ-ヶー]+の[ァ-ヶ]", n) else "")
def pre_en(n):
    n = asc(n); m = re.match(r"(dark|light|shining)\s", n)
    if m: return m[1]
    m = re.match(r"(?:lt\.\s*|team\s+)?([a-z]+)'s\s", n); return (m[1] if m[1] in {b for _, b in PRE} else "の") if m else ""
KIND = [("mb", r"master ball", "マスターボール柄"), ("pb", r"pok.? ?ball", "モンスターボール柄"), ("rv", r"mirror|reverse", "ミラー")]
def label(p, sub, subs, g):
    L = [t for t in (a or b for a, b in re.findall(r"\(([^)]*)\)|\[([^\]]*)\]", p["name"])) if not re.fullmatch(r"[A-Z]*\d*-?\d{3}|Delta Species|Team Plasma|HR", t)]; v = ""
    for i, t in enumerate(L):
        for k, r, n in KIND:
            if re.search(r, asc(t)): v = v or k; L[i] = n; break
    if "1st Edition" in sub: L.append("1ED（初版）")
    elif "Unlimited" in sub: L.append("アンリミテッド")
    if len({"Holo" in s or s == "Foil" for s in subs}) > 1: L.append("キラ" if "Holo" in sub or sub == "Foil" else "キラなし")
    if g["groupId"] == 23740: L.append("レアリティマークなし")
    if g["categoryId"] == 68 and re.search(r" (RE|PRE|ANN)$", g["abbreviation"] or ""): L.append("Release Event")
    return v, "・".join(L)
def hist(day, P):   # 値動きの記録 soba/hist.json：{d:[日付], p:{"商品番号~版":[ドル,…]}}。35日より前は7日おきに間引き、1年で消す
    f = SOBA + "/hist.json"; h = J(f) if os.path.exists(f) else {"d": [], "p": {}}; D = h["d"]
    if day in D: i = D.index(day); [v.__setitem__(i, None) for v in h["p"].values()]
    else:
        assert not D or day > D[-1], "前の記録より古い日付"
        D.append(day); i = len(D) - 1; [v.append(None) for v in h["p"].values()]
    for k, m in P.items(): h["p"].setdefault(k, [None] * len(D))[i] = m
    t = datetime.date.fromisoformat(D[-1]); keep = []; last = None
    for j, d in enumerate(D):
        x = datetime.date.fromisoformat(d); a = (t - x).days
        if a > 370 or a > 35 and last and (x - last).days < 7: continue
        keep.append(j); last = x
    p = {k: [v[j] for j in keep] for k, v in h["p"].items()}
    json.dump({"d": [D[j] for j in keep], "p": {k: v for k, v in sorted(p.items()) if any(v)}}, open(f, "w"), separators=(",", ":"))
rows = lambda T: {f"{r[1]}~{r[2]}": r[0] for k, v in T["cards"].items() for r in v}
def main(W, today, rate):
    datetime.date.fromisoformat(today); assert 80 < rate < 300, "ドル円がおかしい"
    pk = {s[0]: s for s in J(SOBA + "/pk.json")["sets"]}; op = {s[0]: {c[0]: c for c in s[4]} for s in J(SOBA + "/op.json")["sets"]}
    out = collections.defaultdict(list); left = []; check = []; boxes = []; st = collections.Counter()
    for c in (85, 68):
        for g in J(f"{W}/g{c}.json")["results"]:
            P = {p["productId"]: p for p in J(f"{W}/d/{c}_{g['groupId']}_products.json")["results"] if any(d["name"] in ("Number", "Rarity", "HP", "Card Type", "CardType") for d in p["extendedData"])}
            X = [x for x in J(f"{W}/d/{c}_{g['groupId']}_prices.json")["results"] if x["productId"] in P]; subs = collections.defaultdict(set)
            for x in X: subs[x["productId"]].add(x["subTypeName"])
            hi = [x for x in X if (x["marketPrice"] or 0) * rate >= MIN]
            bx = []
            if c == 85:   # 未開封のBOX（1箱だけの物。ケース・複数箱・カードは入れない）
                B = {p["productId"]: p for p in J(f"{W}/d/{c}_{g['groupId']}_products.json")["results"] if p["productId"] not in P and re.search(r"booster box|high class.*box", asc(p["name"])) and not re.search(r"case|set of|bundle|\bx\s?\d|\d\s?x\b|half|display", asc(p["name"]))}
                bx = [(B[x["productId"]], x) for x in J(f"{W}/d/{c}_{g['groupId']}_prices.json")["results"] if x["productId"] in B and x["marketPrice"] and not (x["lowPrice"] and x["lowPrice"] > x["marketPrice"] * 3)]
            if not hi and not bx: continue
            sid = None
            if c == 85 and P:
                sid = FIX.get(g["groupId"])
                if sid is None:
                    N = [(no(ext(p, "Number")), spc(strip(p["name"]))) for p in P.values()]
                    sc = {k: sum(any(a[0].upper() == n and a[4] and spc(a[4]) == e for a in s[4]) if n else any(a[4] and spc(a[4]) == e for a in s[4]) for n, e in N) / len(N) for k, s in pk.items()}
                    ab = [k for k in pk if k.upper() == (g["abbreviation"] or "").replace("+", "p").upper()]; b = max(sc, key=sc.get)
                    sid = ab[0] if ab and sc[ab[0]] >= .25 else b if sc[b] >= .4 and all(n for n, _ in N) else ""
                    st["弾が決まった" if sid else "一覧に無い弾"] += 1
            for p, x in bx:
                if sid: boxes.append([sid, pk[sid][1], pk[sid][2] or "", x["marketPrice"], p["productId"], "1ED（初版）" if "1st" in p["name"] else "アンリミテッド" if "nlimited" in p["name"] else "デラックス" if "Deluxe" in p["name"] else "", p["name"]])
                else: left.append(["BOXの弾が一覧に無い", g["name"], p["name"], "", "", x["marketPrice"], 0, 0])
            for x in hi:
                p = P[x["productId"]]; m, lo, mi = x["marketPrice"], x["lowPrice"], x["midPrice"]; why = lambda w: left.append([w, g["name"], p["name"], ext(p, "Number"), x["subTypeName"], m, lo, mi])
                if lo and lo > m * 3 or mi and m > mi * 3: why("値段が離れすぎ"); continue
                v, lb = label(p, x["subTypeName"], subs[p["productId"]], g)
                if c == 68:
                    q = re.fullmatch(r"([A-Z]+\d*)-(\d{3})", ext(p, "Number").strip().upper())
                    if not q or q[2] not in op.get(q[1], {}): why("一覧に無いカード"); continue
                    out[f"op|{q[1]}|{q[2]}"].append([m, p["productId"], lb or "通常"]); st["op"] += 1; continue
                if not sid: why("一覧に無い弾"); continue
                n = no(ext(p, "Number")); nm = strip(p["name"]); e = spc(re.sub(r"^.*?'s\s+", "", nm)); lvx = bool(re.search(r"lv\.?\s*x", asc(nm)))
                if n:
                    H = [a for a in pk[sid][4] if a[0].upper() == n]
                    if len(H) > 1: H = [a for a in H if a[4] and spc(a[4]) == e]
                else: H = [a for a in pk[sid][4] if a[4] and spc(a[4]) and (spc(a[4]) == e or sid == "MPS" and spc(a[4]) in sq(nm)) and pre_ja(a[1]) == pre_en(nm) * (sid != "MPS") and bool(re.search(r"LV\.?X", a[1])) == lvx]
                if not n and sum(sq(strip(y["name"])) == sq(nm) for y in P.values()) > 1: why("カードが1枚に決まらない"); continue
                if len(H) != 1: why("カードが1枚に決まらない" if H else "一覧に無いカード"); continue
                a = H[0]
                if n and a[4] and spc(a[4]) != e and not (spc(a[4]) in sq(nm) or sq(e) in sq(a[4])): check.append([sid, a[0], a[1], a[4], p["name"]]); why("番号は同じで名前が違う"); continue
                if v and not a[3] & {"pb": 1, "mb": 2, "rv": 4}[v]: v = ""   # アプリに種類の切り替えが無い物は、版の名前で見分ける
                out["|".join(["pk", sid, (a[0] + " " + a[1]).strip() if a[3] & 8 else a[0], v])].append([m, p["productId"], lb]); st["pk"] += 1
    f = SOBA + "/tcg.json"; old = len(J(f)["cards"]) if os.path.exists(f) else 0
    json.dump({"left": left, "check": check}, open(W + "/nokori.json", "w"), ensure_ascii=False, indent=0)
    print(dict(st), "カード", len(out), "前回", old, "入れなかった", dict(collections.Counter(x[0] for x in left)), "名前が違う（要確認）", len(check))
    if len(out) < old * .6: raise SystemExit("止めました：前より4割以上減りました。guard を外さず報告してください")
    src = open(W + "/last.txt").read()
    if not os.path.exists(SOBA + "/hist.json") and old: o = J(f); hist(o["src"][:10], rows(o))   # 最初だけ、前回の tcg.json を1日目にする
    json.dump({"at": today, "src": open(W + "/last.txt").read(), "rate": rate, "min": MIN, "cards": {k: sorted(v, key=lambda r: r[0]) for k, v in sorted(out.items())}}, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    boxes.sort(key=lambda b: (b[2], b[3]), reverse=True); print("BOX", len(boxes))
    json.dump({"at": today, "b": [b[:6] for b in boxes]}, open(SOBA + "/box.json", "w"), ensure_ascii=False, separators=(",", ":")); json.dump(boxes, open(W + "/box.json", "w"), ensure_ascii=False, indent=0)
    hist(src[:10], {**rows(J(f)), **{f"b{b[4]}": b[3] for b in boxes}})
if __name__ == "__main__":
    if sys.argv[1] == "get": get(sys.argv[2])
    else: main(sys.argv[2], sys.argv[3], float(sys.argv[4]))
