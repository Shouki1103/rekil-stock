"""アプリ「トレカ相場」（soba/）のカード一覧 pk.json・op.json を作る。
使い方：python3 tools/soba_cards.py ポケカ元データ ワンピ元データ PTCG-database
 ・ポケカ＝https://github.com/tcgdex/cards-database（MIT）の data-asia　・ワンピ＝https://github.com/buhbbl/punk-records か coko7/punk-records の japanese・english
 ・PTCG＝https://github.com/type-null/PTCG-database（MIT）の data_jp（公式カード検索がもと。2006年以降のほぼ全部）　・どちらにも無い弾は tools/soba_extra.py
 ・前より枚数が減る・弾が消えるときは書き込まずに止まる
 ・新しい弾が出たら、両方を clone し直して実行し、soba/index.html の CARDS_VER を上げる
 ・日本語名が無い弾は、中国語名・図鑑番号から同じポケモンの日本語名を引く。それでも決まらないカードは入れない（アプリで番号と名前を入れれば調べられる）"""
import json, os, re, sys, collections
A, B, C = sys.argv[1:4]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import soba_extra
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
def base(n): return re.sub(r"\s*(LV\.X|ex|EX|GX|VMAX|VSTAR|V-UNION|V|BREAK|G|GL|4|C|FB|☆|★|δ|Star|Prime)$", "", re.sub(r"^(M|Mega|Dark|Light|Shining|Radiant|Alolan|Galarian|Hisuian|Paldean|[A-Z][\w.]*'s|Team \w+'s)\s+", "", n)).strip()
def pick(v):
    c = collections.Counter()
    for n, k in v.items(): c[base(n)] += k
    return c.most_common(1)[0][0]
en = {k: pick(v) for k, v in en.items()}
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
    if not dx: k = jaen.get(re.sub(r"Z?(VMAX|VSTAR|GX|EX|ex|V)$", "", re.sub(r"^(メガ|M(?=[ァ-ヶ])|かがやく|ガラル |アローラ |ヒスイ |パルデア )", "", ja))); dx = [k] if k else []
    if ja in SUP: return SUP[ja]
    if not dx: return ""
    if idn and re.fullmatch(r"[\x20-\x7eé♂♀]+", idn): return idn
    b = " & ".join(en[d] for d in dx if d in en); m = re.search(r"(VMAX|VSTAR|V-UNION|GX|EX|ex|V|BREAK)$", ja); z_ = " Z" if re.search(r"Zex$", ja) else ""; f_ = next((e for j_, e in (("ガラル ", "Galarian "), ("アローラ ", "Alolan "), ("ヒスイ ", "Hisuian "), ("パルデア ", "Paldean "), ("かがやく", "Radiant ")) if ja.startswith(j_)), "")
    return (("Mega " if re.match(r"メガ|M(?=[ァ-ヶ])", ja) and not b.startswith("Meg") else "") + f_ + b + z_ + (" " + m[1] if m else "")).strip()
sets = []; miss = 0; DX = {}
for st, name, date, off, cards in raw:
    L = []
    for num, ja, z, dx, r_, mk, idn in cards:
        if not ja and z in zh: ja = zh[z].most_common(1)[0][0]
        if not ja and len(dx) == 1 and dx[0] in dexja and z:
            m = re.search(r"(VMAX|VSTAR|V|GX|ex)$", z); ja = dexja[dx[0]].most_common(1)[0][0] + (m[1] if m else "")
        if not ja: miss += 1; continue
        L.append([num, ja, r_, mk, eng(ja, dx, idn)]); DX[st, num] = dx
    if L: sets.append([st, name, date, off, sorted(L, key=lambda c: (not c[0].isdigit(), int(c[0]) if c[0].isdigit() else 0, c[0]))])
# ---- PTCG-database（公式カード検索）を重ねる ----
PR = {"c":"C","u":"U","r":"R","rr":"RR","sr":"SR","ar":"AR","sar":"SAR","ur":"UR","hr":"HR","chr":"CHR","csr":"CSR","tr":"TR","s":"S","ssr":"SSR","ss":"SS","ma":"MA","mur":"MUR","prismstar":"PR","hikaru":"","u2":"U","c2":"C"}
PROMO = {"BWP":"BW-P","XYP":"XY-P","SMP":"SM-P","DPP":"DP-P","DPtP":"DPt-P","LP":"L-P","PPP":"PPP"}
PN = {"BW-P":"BW プロモカード","XY-P":"XY プロモカード","SM-P":"サン&ムーン プロモカード","DP-P":"DP プロモカード","DPt-P":"DPt プロモカード","L-P":"LEGEND プロモカード","PPP":"プレイヤーズ プロモカード","SA":"スターターセットV","SD":"Vスタートデッキ","SI":"スタートデッキ100","SCS":"スターターセットVMAX","DP1":"DP 時空の創造","DP2":"DP 湖の秘密","DP3":"DP ひかる闇","DP4":"DP 夜明けの疾走・月光の追跡","DP5":"DP 怒りの神殿・秘境の叫び","SVM":"スタートデッキ Generations","MC":"スタートデッキ100 バトルコレクション","CLF":"Classic 草","CLK":"Classic 水","CLL":"Classic 炎","20th":"ポケモンカードゲーム スターターパック（20周年）","PCGP":"PCG プロモカード"}
def pname(sid, L):
    if sid in PN: return PN[sid]
    c = collections.Counter(x["name"].replace("\u3000", " ") for j in L for x in (j.get("sources") or [])[:1])
    if not c: return sid
    top = c.most_common(1)[0][0]; q = re.findall(r"「([^」]+)」", top)
    if q and len(q) == 1 and "VS" not in q[0]: t = q[0]
    else: t = re.sub(r"^ポケモンカードゲーム\s*(BW|XY BREAK|XY|DPt|DP|LEGEND|サン&ムーン|サン＆ムーン|ソード&シールド|MEGA)?\s*", "", top).strip()
    return (("" if q and re.search(r"拡張パック|強化パック|ハイクラス|コンセプト", top) else "") + t)[:40] or sid
off_ = collections.defaultdict(collections.Counter); idx = {s[0].lower(): s for s in sets}; ids = {}; D = os.path.join(C, "data_jp"); drop = {"bw8a", "xy6", "xy7"}   # XY6・XY7 は XY6-B・XY7-B の番外と同じ
for d in sorted(os.listdir(D)):
    if d == "no_set": continue   # 記号の無い基本エネルギーだけ
    L = [json.load(open(os.path.join(r, f))) for r, _, fs in os.walk(os.path.join(D, d)) for f in fs if f.endswith(".json")]
    if not L: continue
    sid = PROMO.get(d, d); tot = collections.Counter(int(j["set_total"]) for j in L if str(j.get("set_total") or "").isdigit()).most_common(1); s = idx.get(sid.lower()); new = s is None
    if new: s = [sid, pname(sid, L), "", tot[0][0] if tot else 0, []]; sets.append(s); idx[sid.lower()] = s
    for j in L:
        if isinstance(j.get("pokedex_number"), int) and re.fullmatch(r"[ァ-ヶー♂♀・Z2]+", j["name"]): off_[j["pokedex_number"]][j["name"]] += 1
    ids[s[0]] = sorted(int(j["jp_id"]) for j in L)[len(L) // 2]; have = {(c[0].lstrip("0"), c[1]): c for c in s[4]}; nums = {c[0].lstrip("0"): c for c in s[4]}
    for j in sorted(L, key=lambda j: int(j["jp_id"])):
        num = str(j.get("number") or ""); num = "" if re.search(r"-P$", num) or num == "None" else num; n = re.sub(r"<[^>]+>", "", re.sub(r"^mega", "M", j["name"])).replace("&amp;", "&").replace("＆", "&").strip()
        r_ = PR.get(re.sub(r"^rare_|(?<=[a-z])_(c|2)$", "", str(j.get("rarity") or "")).lower(), ""); k = (num.lstrip("0"), n); dx = [j["pokedex_number"]] if isinstance(j.get("pokedex_number"), int) else []
        if num and k[0] in nums and not new and nums[k[0]][1] != n and k not in have:
            c = nums[k[0]]; have.pop((k[0], c[1]), None); c[1] = n; c[4] = eng(n, dx, "") or c[4]; have[k] = c   # 名前は公式を優先
        if k in have: c = have[k]; c[2] = c[2] or r_; c[4] = c[4] or eng(n, dx, ""); continue
        c = [num, n, r_, 4 if new else 0, eng(n, dx, "")]; s[4].append(c); have[k] = c; nums.setdefault(k[0], c)
for sid, n, d, off, cs in soba_extra.sets():
    if sid.lower() in idx: print("もとのデータに入ったので soba_extra の", sid, "は使わない"); continue
    s = [sid, n, d, off, [[a, b, r_, 0, eng(b, [], "")] for a, b, r_ in cs]]; sets.append(s); idx[sid.lower()] = s
# BW の番外：韓国語版は日本版と同じ番号。同じ弾の中の対応で名前を引く
KO = {"bw1b":"BW1-Bb","bw1w":"BW1-Bw","bw2":"BW2-B","bw3h":"BW3-Bh","bw3p":"BW3-Bp","bw4":"BW4-B","bw5e":"BW5-Brn","bw5t":"BW5-Brz","bw6c":"BW6-Bc","bw6f":"BW6-Bf","bw7":"BW7-B","bw8s":"BW8-Brf","bw8v":"BW8-Brn","bw9":"BW9-B","dc":"DS","sc":"SC","cp6":"CP6","xy6":"XY6-B","xy7":"XY7-B"}
ko = {k: [json.load(open(os.path.join(r, f))) for r, _, fs in os.walk(os.path.join(C, "data_ko", k)) for f in fs if f.endswith(".json")] for k in KO}; kd = collections.defaultdict(collections.Counter)
def kn(j): return int(j["number"]) if str(j.get("number") or "").isdigit() else 0
ok = {}
for k, jp in KO.items():
    m = {int(c[0]): c[1] for c in idx[jp.lower()][4] if c[0].isdigit()}
    for j in ko[k]:
        if kn(j) in m: kd[j["name"]][m[kn(j)]] += 1
for k, jp in KO.items():
    m = {int(c[0]): c[1] for c in idx[jp.lower()][4] if c[0].isdigit()}; T = [(kn(j), j["name"]) for j in ko[k] if kn(j) in m]; hit = sum(kd[n].most_common(1)[0][0] == m[a] for a, n in T)
    if not T or hit < len(T) * .9: print("韓国語版と番号が合わないので使わない：", jp, hit, "/", len(T)); continue   # 弾の取り違えを防ぐ
    for j in sorted(ko[k], key=kn):
        if kn(j) and kn(j) not in m and j["name"] in kd: n = kd[j["name"]].most_common(1)[0][0]; idx[jp.lower()][4].append(["%03d" % kn(j), n, "", 4, eng(n, [j["pokedex_number"]] if isinstance(j.get("pokedex_number"), int) else [], "")]); m[kn(j)] = n; ok[jp] = ok.get(jp, 0) + 1
        elif kn(j) and kn(j) not in m: print("名前を引けない", jp, kn(j), j["name"])
print("韓国語版から足した番外：", ok)
for sid, num, n, r_ in soba_extra.adds():
    s = idx[sid.lower()]
    if num not in {c[0] for c in s[4]}: s[4].append([num, n, r_, 0, eng(n, [], "")])
_T = "モーティ|Morty=マツバ ジャスミン|Jasmine=ミカン チャック|Chuck=シジマ プライス|Pryce=ヤナギ クレア|Clair=イブキ ミスティ|Misty=カスミ ジャニーン|Janine=アンズ ブロック|Brock=タケシ ウィル|Will=イツキ ブルーノ|Bruno=シバ カレン|Karen=カリン サブリナ|Sabrina=ナツメ ブレイン|Blaine=カツラ バグジー|Bugsy=ツクシ フォークナー|ファルクナー|Falkner=ハヤト ホイットニー|Whitney=アカネ ランス|Lance=ワタル サージ|マチス|Lt\\.? ?Surge=マチス エリカ|Erika=エリカ コガ|Koga=キョウ ジョバンニ|Giovanni=サカキ (?:チーム)?ロケット(?:団)?|(?:Team )?Rocket=ロケット団"
PRE = [(r"(?:%s)(?:の|'s\s*)" % a, b + "の") for a, b in ((x.rsplit("=", 1)) for x in re.findall(r"\S(?:[^=]*)=\S+", _T))] + [(r"(?:暗い|ダーク|わるい|Dark )(?=[ァ-ヶa-zA-Z])", "わるい"), (r"(?:ライト|明るい|やさしい|Light )(?=[ァ-ヶa-zA-Z])", "やさしい"), (r"(?:輝く|ひかる|シャイニング|Shining )(?=[ァ-ヶa-zA-Z])", "ひかる"), (r"サーフィン", "なみのり"), (r"空飛ぶ|フライング", "そらをとぶ")]
# 昔の弾は、もとのデータの日本語名に機械翻訳がまじる（アーボ→エカン など）。図鑑番号の公式の名前に直す
fix = []
for s in sets:
    if s[0] in ids or not re.match(r"PMCG|neo|VS|web|E\d|ADV1|PCG", s[0]): continue
    for c in s[4]:
        c[1] = re.sub(r"\s*-\d+/\d+$", "", c[1]); dx = DX.get((s[0], c[0])) or []
        if len(dx) != 1 or dx[0] not in off_: continue
        o = off_[dx[0]].most_common(1)[0][0]
        if o in c[1]: continue
        pre = next((b for a, b in PRE if re.match(a, c[1], re.I)), ""); suf = ("ex" if re.search(r"(?:\b|(?<=[ァ-ヶー]))ex\b", c[1], re.I) else "") + ("（デルタ種）" if "デルタ" in c[1] else "")
        fix.append((s[0], c[1], pre + o + suf)); c[1] = pre + o + suf; c[4] = c[4] or en.get(dx[0], "")
    for c in s[4]:   # 名前は合っていて、頭だけ機械翻訳の物
        for a, b in PRE:
            if re.match(a, c[1], re.I) and not c[1].startswith(b): c[1] = b + re.sub("^" + a, "", c[1], flags=re.I); break
print("公式の名前に直した昔のカード：", len(fix)); json.dump(fix, open("/tmp/soba_fix.json", "w"), ensure_ascii=False)
# もとのデータの日本語名の欄に英語が入っている昔の弾を直す（決まる物だけ）
enja = {}
for s in sets:
    for c in s[4]:
        if c[4] and re.fullmatch(r"[ァ-ヶー♂♀・ZＺ2]+", c[1]) and c[4] in en.values(): enja.setdefault(c[4].lower(), c[1])
PF = [("Rocket's ","ロケット団の"),("Team Rocket's ","ロケット団の"),("Dark ","わるい"),("Light ","やさしい"),("Shining ","ひかる"),("Brock's ","タケシの"),("Misty's ","カスミの"),("Lt. Surge's ","マチスの"),("Erika's ","エリカの"),("Sabrina's ","ナツメの"),("Koga's ","キョウの"),("Blaine's ","カツラの"),("Giovanni's ","サカキの")]
eng_left = 0
for s in sets:
    for c in s[4]:
        if not re.search(r"[A-Za-z]{4,}", c[1]) or re.search(r"[ぁ-んァ-ヶ一-龥]", c[1]): continue
        n, pre, suf = c[1], "", ""
        for a, b in PF:
            if n.lower().startswith(a.lower()): n, pre = n[len(a):], b; break
        m = re.search(r"\s+(ex|☆|star|δ)$", n, re.I)
        if m: n, suf = n[:m.start()], {"ex":"ex","star":"☆"}.get(m[1].lower(), m[1])
        j = enja.get(n.strip().lower())
        if j: c[4] = c[1]; c[1] = pre + j + suf
        else: eng_left += 1; c[4] = c[4] or c[1]
print("英語名のまま残った昔のカード：", eng_left)
# 番号の無い弾の日付（並び順のため）
for k, d in {"S8a-P":"2021-10-22"}.items(): idx[k.lower()][2] = d
sets = [s for s in sets if s[0].lower() not in drop and s[4]]
# 同じ番号で名前の違うカード・番号の無いカードは、鍵に名前も入れる印（8）
for s in sets:
    c = collections.Counter(x[0] for x in s[4])
    for x in s[4]:
        if not x[0] or c[x[0]] > 1: x[3] |= 8
    s[4].sort(key=lambda c: (not c[0].isdigit(), int(c[0]) if c[0].isdigit() else 0, c[0], c[1]))
# 並び：発売日の分からない弾は、公式カード検索の登録番号が近い弾の日付の近くに置く
ref = sorted((ids[s[0]], s[2]) for s in sets if s[0] in ids and s[2])
def when(s):
    if s[2]: return s[2]
    i = ids.get(s[0]); era = "2006" if s[0].startswith("DP") else "2009" if s[0].startswith("L") else ""
    if i is None: return "2020"
    if i < 26000: return "2010" if re.match(r"L|LL", s[0]) else "2007-%05d" % i
    if i < 30000: return "2012-%05d" % i
    b = [d for a, d in ref if a <= i]; return max(b[-3:]) if b else "2015-%05d" % i
sets.sort(key=lambda s: (when(s), ids.get(s[0], 0)), reverse=True)
def save(name, sets):
    p = OUT + "/" + name; n = sum(len(s[4]) for s in sets)
    if os.path.exists(p):
        o = json.load(open(p))["sets"]; m = sum(len(s[4]) for s in o); gone = {s[0] for s in o} - {s[0] for s in sets} - {"BW8a"}
        if n < m or gone: sys.exit("止めました：%s %d枚 → %d枚、消えた弾 %s" % (name, m, n, sorted(gone)))
        add = [s[0] + " " + s[1] for s in sets if s[0] not in {x[0] for x in o}]; print("増えた弾：", "、".join(add) if len(add) < 30 else str(len(add)) + "弾", "／", n - m, "枚増")
    json.dump({"sets": sets}, open(p, "w"), ensure_ascii=False, separators=(",", ":")); print(name, len(sets), "弾", n, "枚")
save("pk.json", sets)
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
save("op.json", sets)
