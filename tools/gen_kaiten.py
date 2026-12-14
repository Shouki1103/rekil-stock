"""eBay出品一覧の回転日数データ（ebaylist/kaiten.json）を作る。
在庫/売上管理シート「eBay売却一覧」の 商品名(B)・仕入日(E)・売却日(I)・売上(J) から、
ブランド・種類（B=バッグ W=財布 K=キーケース P=ポーチ A=アクセ S=スカーフ F=靴）・仕入日・売却日・売上(円) を出す。
アプリはこれと eBay の売れた商品を「ブランド・売れた日・種類・価格」で1対1に結び、商品ごとの回転日数を出す。
使い方：python3 tools/gen_kaiten.py 値.json（Sheetsの get_values「eBay売却一覧!B2:J2000」（B2:I2000 でも可。売上は前回分を引き継ぐ）の values をそのまま保存したもの）
  または python3 tools/gen_kaiten.py 入力.txt（LVB.b260608.s260714.y341 の形を空白区切り。b0=仕入日なし、yは売上÷100）"""
import sys, json, re, datetime
NAME = {"LV":"Louis Vuitton","BV":"Bottega Veneta","DI":"Dior","CH":"CHANEL","GO":"GOYARD","FE":"FENDI","GU":"GUCCI","CL":"Chloe","BA":"BALENCIAGA","CO":"COACH","HE":"HERMES","LO":"LOEWE","SF":"Salvatore Ferragamo","MJ":"Marc Jacobs","PR":"PRADA","MM":"MIU MIU","MK":"MIKIMOTO","VE":"VERSACE","MC":"MCM","DS":"DIESEL","BU":"BURBERRY","GI":"GIVENCHY","PC":"Prima Classe","CE":"CELINE","YS":"SAINT LAURENT"}
KEYS = [("LOUIS VUITTON","LV"),("ルイヴィトン","LV"),("ヴィトン","LV"),("BOTTEGA","BV"),("ボッテガ","BV"),("DIOR","DI"),("ディオール","DI"),("CHANEL","CH"),("シャネル","CH"),("GOYARD","GO"),("ゴヤール","GO"),("FENDI","FE"),("フェンディ","FE"),("GUCCI","GU"),("グッチ","GU"),("CHLO","CL"),("クロエ","CL"),("BALENCIAGA","BA"),("バレンシアガ","BA"),("COACH","CO"),("コーチ","CO"),("HERMES","HE"),("エルメス","HE"),("LOEWE","LO"),("ロエベ","LO"),("FERRAGAMO","SF"),("フェラガモ","SF"),("MARC JACOBS","MJ"),("PRADA","PR"),("プラダ","PR"),("MIUMIU","MM"),("MIU MIU","MM"),("ミュウミュウ","MM"),("MIKIMOTO","MK"),("ミキモト","MK"),("VERSACE","VE"),("MCM","MC"),("DIESEL","DS"),("BURBERRY","BU"),("バーバリー","BU"),("GIVENCHY","GI"),("PRIMA CLASSE","PC"),("CELINE","CE"),("セリーヌ","CE"),("SAINT LAURENT","YS"),("サンローラン","YS"),("YSL","YS")]
TY = [(r"財布|ウォレット|コインケース|カードケース|札入", "W"), (r"キーケース|キーリング|キーホルダー", "K"), (r"ポーチ|クラッチ|ペンケース|化粧", "P"), (r"ブローチ|ネックレス|ブレスレット|リング|ピアス|イヤリング|チャーム", "A"), (r"スカーフ|ストール|マフラー", "S"), (r"靴|パンプス|ブーツ|スニーカー|サンダル|ローファー", "F")]
iso = lambda s: "20%s-%s-%s" % (s[:2], s[2:4], s[4:6]) if s and s != "0" else ""
DATE = re.compile(r"\d{4}/\d\d/\d\d$")
toks = []
src = open(sys.argv[1]).read()
if sys.argv[1].endswith(".json"):
    j = json.loads(src); vals = j.get("values", j) if isinstance(j, dict) else j
    for r in vals:
        r = (list(r) + [""] * 9)[:9]; n = (r[0] or "").upper(); e = r[7]
        b = next((c for k, c in KEYS if k.upper() in n), None)
        if not b or not DATE.match(e or ""): continue
        ty = next((c for p, c in TY if re.search(p, r[0] or "")), "B")
        f = lambda x: (x or "").replace("/", "")[2:]
        y = round(int(re.sub(r"[^\d-]", "", r[8] or "") or 0) / 100)
        toks.append("%s%s.b%s.s%s.y%d" % (b, ty, f(r[3]) if DATE.match(r[3] or "") else "0", f(e), y))
else:
    toks = src.split()
rows = []
for t in toks:
    m = re.match(r"([A-Z]{2})([A-Z])\.b(\d+)\.s(\d{6})\.y(-?\d+)$", t)
    if m: rows.append([NAME[m.group(1)], iso(m.group(3)), iso(m.group(4)), m.group(2), int(m.group(5)) * 100])
# 売上（J列）を読まなかった行（B2:I で取得した場合など）は、前回の kaiten.json の同じ行の売上を引き継ぐ（照合の精度を保つため）
try:
    old = {}
    for r in json.load(open("ebaylist/kaiten.json")).get("items", []):
        if len(r) >= 5 and r[4]: old.setdefault(tuple(r[:4]), []).append(r[4])
    for r in rows:
        if not r[4] and old.get(tuple(r[:4])): r[4] = old[tuple(r[:4])].pop(0)
except Exception:
    pass
now = (datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) + datetime.timedelta(hours=9)).strftime("%Y-%m-%d %H:%M")
json.dump({"updated": now, "f": ["b", "buy", "sold", "ty", "y"], "items": rows}, open("ebaylist/kaiten.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(rows), "件")
