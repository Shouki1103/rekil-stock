"""アプリ「eBayマニュアル」（ebaymanual/）と「トレカ手帳」（toreka/）の中身とPDFを作る： python3 manual/ebay_manual.py
・元の文章は manual/guides/src/*.html（ここだけ直せば、PDFとアプリの両方に反映される）
・PDFだけの資料（eBay発送の4つなど）は manuals.json の guides（category が「eBay」で始まるもの）から自動で並ぶ
・このあと manual/build.py も実行する（まとめPDFを作り直すため）"""
import json, os, re, subprocess
D = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(D, "guides", "src")
m = json.load(open(os.path.join(D, "manuals.json"), encoding="utf-8"))
for CAT, APP in (("eBay", "ebaymanual"), ("トレカ", "toreka"), ("スニダン", None)):  # None＝PDFだけ
    out = []
    for g in m["guides"]:
        if not g.get("category", "").startswith(CAT): continue
        x = {k: g[k] for k in ("id", "category", "name", "what", "added")}; x["pdf"] = "../manual/" + g["pdf"]
        src = os.path.join(SRC, g["id"] + ".html")
        if os.path.exists(src):
            subprocess.run(["google-chrome", "--headless=new", "--no-sandbox", "--disable-gpu", "--no-pdf-header-footer", "--print-to-pdf=" + os.path.join(D, g["pdf"]), "file://" + src], check=True, capture_output=True)
            t = open(src, encoding="utf-8").read(); b = t[t.index("<body>") + 6:t.index("</body>")]
            b = re.sub(r"</?div style=\"break-inside:avoid\">", "", b)
            p = re.split(r"<h2[^>]*>(.*?)</h2>", b, flags=re.S)
            x["sections"] = [{"t": p[i], "h": re.sub(r' style="[^"]*"', "", p[i + 1]).strip()} for i in range(1, len(p), 2)]
        out.append(x)
    if not APP: print("pdf", [x["id"] for x in out]); continue
    os.makedirs(os.path.join(D, "..", APP), exist_ok=True)
    json.dump({"updated": m["updated"], "items": out}, open(os.path.join(D, "..", APP, "data.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("ok", [(x["id"], len(x.get("sections", []))) for x in out])
