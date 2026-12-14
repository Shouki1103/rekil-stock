"""eBay出品一覧の回転日数データ（ebaylist/kaiten.json）を作る。
入力：在庫/売上管理シート「eBay売却一覧」のB〜I列を、ブランド記号＋仕入日YYMMDD-売却日YYMMDD の形で空白区切りにした文字（例 LV260608-260714）。
ブランドは商品名から判定（LOUIS VUITTON→LV など。下の表）。仕入日の無い行は回転日数を出さない。
使い方：python3 tools/gen_kaiten.py 入力.txt
  または python3 tools/gen_kaiten.py 値.json（Sheetsの get_values「eBay売却一覧!B2:I2000」の values をそのまま保存したもの）"""
import sys, json, re, datetime
NAME = {"LV":"Louis Vuitton","BV":"Bottega Veneta","DI":"Dior","CH":"CHANEL","GO":"GOYARD","FE":"FENDI","GU":"GUCCI","CL":"Chloe","BA":"BALENCIAGA","CO":"COACH","HE":"HERMES","LO":"LOEWE","SF":"Salvatore Ferragamo","MJ":"Marc Jacobs","PR":"PRADA","MM":"MIU MIU","MK":"MIKIMOTO","VE":"VERSACE","MC":"MCM","DS":"DIESEL","BU":"BURBERRY","GI":"GIVENCHY","PC":"Prima Classe"}
d = lambda s: "20%s-%s-%s" % (s[:2], s[2:4], s[4:6]) if s else ""
KEYS = [("LOUIS VUITTON","LV"),("BOTTEGA","BV"),("DIOR","DI"),("CHANEL","CH"),("GOYARD","GO"),("FENDI","FE"),("GUCCI","GU"),("CHLO","CL"),("BALENCIAGA","BA"),("COACH","CO"),("HERMES","HE"),("LOEWE","LO"),("ロエベ","LO"),("FERRAGAMO","SF"),("MARC JACOBS","MJ"),("PRADA","PR"),("MIUMIU","MM"),("MIKIMOTO","MK"),("VERSACE","VE"),("MCM","MC"),("DIESEL","DS"),("BURBERRY","BU"),("GIVENCHY","GI"),("PRIMA CLASSE","PC")]
rows = []
src = open(sys.argv[1]).read()
if sys.argv[1].endswith(".json"):
    j = json.loads(src); vals = j.get("values", j) if isinstance(j, dict) else j
    toks = []
    for r in vals:
        r = (r + [""] * 8)[:8]; n = r[0].upper(); e = r[7]; b = next((c for k, c in KEYS if k.upper() in n), None)
        if b and re.match(r"\d{4}/\d\d/\d\d$", e or ""):
            f = lambda x: (x or "").replace("/", "")[2:]
            toks.append(b + (f(r[3]) if re.match(r"\d{4}/\d\d/\d\d$", r[3] or "") else "") + "-" + f(e))
    src = " ".join(toks)
for t in src.split():
    m = re.match(r"([A-Z]{2})(\d{6})?-(\d{6})$", t)
    if m: rows.append([NAME[m.group(1)], d(m.group(2) or ""), d(m.group(3))])
now = (datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None) + datetime.timedelta(hours=9)).strftime("%Y-%m-%d %H:%M")
json.dump({"updated": now, "f": ["b", "buy", "sold"], "items": rows}, open("ebaylist/kaiten.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(rows), "件")
