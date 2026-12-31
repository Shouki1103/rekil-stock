"""アプリ「トレカ相場」（soba/）のカード一覧 pk.json・op.json を作る。
使い方：python3 -I tools/soba_cards.py ポケカ元データ ワンピ元データ
 ・ポケカ＝https://github.com/tcgdex/cards-database（MIT）の data-asia　・ワンピ＝https://github.com/buhbbl/punk-records か coko7/punk-records の japanese・english
 ・新しい弾が出たら、両方を clone し直して実行し、soba/index.html の CARDS_VER を上げる
 ・日本語名が無い弾は、中国語名・図鑑番号から同じポケモンの日本語名を引く。それでも決まらないカードは入れない（アプリで番号と名前を入れれば調べられる）"""
import json, os, re, sys, collections
A, B = sys.argv[1:3]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "soba")
def lang(s, k):
    m = re.search(r"name:\s*\{(.*?)\n?\s*\}", s, re.S)
    if not m: return ""
    m = re.search(r"(?<![\w-])['\"]?" + re.escape(k) + r"['\"]?:\s*(\"(?:[^\"\\]|\\.)*\"|'(?:[^'\\]|\\.)*'|`[^`]*`)", m[1])
    return m[1][1:-1].replace('\\"', '"').replace("\\'", "'").strip() if m else ""
RAR = {"Common":"C","Uncommon":"U","Rare":"R","Double rare":"RR","Triple Rare":"RRR","Ultra Rare":"SR","Illustration rare":"AR","Special illustration rare":"SAR","Hyper rare":"UR","Mega Hyper Rare":"MUR","Shiny rare":"S","Shiny Ultra Rare":"SSR","Character Rare":"CHR","Character Super Rare":"CSR","ACE SPEC Rare":"ACE","Radiant Rare":"K","Amazing Rare":"A","Promo":"プロモ"}
SUP = {"ナンジャモ":"Iono","リーリエ":"Lillie","マリィ":"Marnie","ミモザ":"Miriam","カイ":"Irida","セレナ":"Serena","ボタン":"Penny","エリカの招待":"Erika's Invitation","アセロラ":"Acerola","シロナ":"Cynthia","ルチア":"Lisia","カミツレ":"Elesa","サイトウ":"Bea","ユウリ":"Gloria","ダンデ":"Leon","がんばリーリエ":"Extra Battle Day Lillie"}
# 図鑑番号 → 英語名
en = collections.defaultdict(collections.Counter)
for r, _, fs in os.walk(os.path.join(A, "data")):
    for f in fs:
        if not f.endswith(".ts"): continue
        s = open(os.path.join(r, f)).read(); m = re.search(r"dexId:\s*\[(\d+)\]", s); n = lang(s, "en")
        if m and n: en[int(m[1])][n] += 1
en = {k: min(v, key=lambda n: (len(n), -v[n])) for k, v in en.items()}
raw, zh, dexja = [], collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
R = os.path.join(A, "data-asia")
for ser in sorted(os.listdir(R)):
    for st in (sorted(os.listdir(os.path.join(R, ser))) if os.path.isdir(os.path.join(R, ser)) else []):
        d = os.path.join(R, ser, st)
        if not os.path.isdir(d) or ser == "Miscellaneous": continue
        s = open(d + ".ts").read(); name = lang(s, "ja"); o = re.search(r"official:\s*(\d+)", s); t = re.search(r"releaseDate:\s*(?:\{[^}]*?ja:\s*)?['\"]([\d-]+)", s)
        if not name and st != "S-P": continue
        cards = []
        for f in sorted(os.listdir(d)):
            x = open(os.path.join(d, f)).read(); ja, z = lang(x, "ja"), lang(x, "zh-tw"); dx = [int(n) for n in re.findall(r"\d+", (re.search(r"dexId:\s*\[([^\]]*)\]", x) or [0, ""])[1])]
            r_ = re.search(r'\n\s*rarity:\s*"(.*?)"', x); v = x[x.find("variants:"):] if "variants:" in x else ""
            if ja and z: zh[z][ja] += 1
            if ja and len(dx) == 1 and re.fullmatch(r"[ァ-ヶー♂♀Zー]+", ja): dexja[dx[0]][ja] += 1
            mk = (1 if re.search(r'foil:\s*"pokeball"', v) else 0) | (2 if re.search(r'foil:\s*"masterball"', v) else 0) | (4 if re.search(r'type:\s*"reverse"(?!,\s*foil:\s*"(?:poke|master)ball")', v) else 0)
            cards.append([f[:-3], ja, z, dx, RAR.get(r_ and r_[1], ""), mk, lang(x, "id")])
        raw.append([st, name or "ソード＆シールド プロモカード", t[1] if t else "", int(o[1]) if o else 0, cards])
jaen = {v.most_common(1)[0][0]: k for k, v in dexja.items() if k in en}
def eng(ja, dx, idn):
    if not dx: k = jaen.get(re.sub(r"(VMAX|VSTAR|GX|EX|ex|V)$", "", ja)); dx = [k] if k else []
    if ja in SUP: return SUP[ja]
    if not dx: return ""
    if idn and re.fullmatch(r"[\x20-\x7eé♂♀]+", idn): return idn
    b = " & ".join(en[d] for d in dx if d in en); m = re.search(r"(VMAX|VSTAR|V-UNION|GX|EX|ex|V|BREAK)$", ja)
    return (("Mega " if re.match(r"メガ|M(?=[ァ-ヶ])", ja) and not b.startswith("Meg") else "") + b + (" " + m[1] if m else "")).strip()
sets = []; miss = 0
for st, name, date, off, cards in raw:
    L = []
    for num, ja, z, dx, r_, mk, idn in cards:
        if not ja and z in zh: ja = zh[z].most_common(1)[0][0]
        if not ja and len(dx) == 1 and dx[0] in dexja and z:
            m = re.search(r"(VMAX|VSTAR|V|GX|ex)$", z); ja = dexja[dx[0]].most_common(1)[0][0] + (m[1] if m else "")
        if not ja: miss += 1; continue
        L.append([num, ja, r_, mk, eng(ja, dx, idn)])
    if L: sets.append([st, name, date, off, sorted(L, key=lambda c: (not c[0].isdigit(), int(c[0]) if c[0].isdigit() else 0, c[0]))])
sets.sort(key=lambda s: s[2] or "2019", reverse=True)
json.dump({"sets": sets}, open(OUT + "/pk.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("ポケカ：", len(sets), "弾", sum(len(s[4]) for s in sets), "枚（名前が決まらず外した", miss, "枚）")
ORA = {"Common":"C","Uncommon":"UC","Rare":"R","SuperRare":"SR","SecretRare":"SEC","Leader":"L","Promo":"P","Special":"SP","TreasureRare":"TR"}
J = json.load(open(B + "/japanese/index/cards_by_id.json")); E = json.load(open(B + "/english/index/cards_by_id.json")); P = json.load(open(B + "/japanese/packs.json"))
g = collections.OrderedDict()
for k, c in J.items():
    b, _, s = k.partition("_"); x = g.setdefault(b, {"n":"", "r":"", "s":[]})
    if not s or not x["n"]: x["n"], x["r"] = c["name"], ORA.get(c["rarity"], "")
    if s: x["s"].append(s)
os_ = collections.OrderedDict()
for b, x in g.items(): os_.setdefault(b.rsplit("-", 1)[0], []).append([b.rsplit("-", 1)[1], x["n"], x["r"], sorted(x["s"]), (E.get(b) or {}).get("name", "")])
T = {}
for p in P.values():
    m = re.search(r"【(\w+)-?(\d+)】", p["raw_title"])
    if m: T[m[1] + m[2]] = re.sub(r"【.*", "", p["raw_title"]).strip()
key = lambda s: (["P","ST","PRB","EB","OP"].index(re.match(r"[A-Z]+", s)[0]) if re.match(r"[A-Z]+", s)[0] in ("P","ST","PRB","EB","OP") else 0, s)
sets = [[s, T.get(s, "プロモーションカード" if s == "P" else s), "", 0, sorted(c)] for s, c in sorted(os_.items(), key=lambda z: key(z[0]), reverse=True)]
json.dump({"sets": sets}, open(OUT + "/op.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("ワンピ：", len(sets), "弾", sum(len(s[4]) for s in sets), "枚")
