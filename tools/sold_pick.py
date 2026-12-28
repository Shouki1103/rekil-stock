#!/usr/bin/env python3
"""売れた（支払い済み）メール → ピックアップ待ち（共有の行 __sold）。heibai/apps-script.gs の picks_ と同じ決まり。
  python3 -I tools/sold_pick.py メール.json 今の__sold.json 今の__soldx.json 出力.json [番号.json]
    メール.json：[{"id":GmailのID,"s":"mc"|"eb","at":受信時刻ms,"subject":件名,"body":本文（eBayはHTMLのまま）}]
    今の__sold.json・今の__soldx.json：シート「リスト」のH列の中身（行が無ければファイルが無くてよい）
    番号.json：{出品番号:"出品ページに書いてある管理番号"}（読めた分だけ。書いてあるとおり）
  出力.json を __sold の行のH列へそのまま書く。1件も増えない・変わらない時は「変更なし」と出て、出力しない
  ・メルカリは件名が「…の発送をお願いします」の物だけ（コンビニ・ATM払いの「購入しました」はまだ支払い前）
  ・eBayの「You made the sale」は支払い済み。メールの写真の番号（/z/〇〇/）と ebaylist/data.json の写真が同じ物を、その出品とする"""
import html, json, os, re, sys, time
from urllib.parse import unquote

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DAY = 864e5


def load(p):
    try:
        with open(p, encoding="utf-8") as f: s = f.read().strip()
    except (FileNotFoundError, IndexError): return {}
    return json.loads(s) if s else {}


def mercari(m):
    if not re.search(r"の発送をお願いします", m["subject"]) or re.search(r"キャンセル", m["subject"]): return None
    b = html.unescape(re.sub(r"<[^>]+>", " ", m["body"])); i = re.search(r"m\d{9,13}", b)
    if not i: return None
    t = re.search(r"「(.+)」の発送", m["subject"]); p = re.search(r"商品価格\s*[:：]\s*([\d,]+)\s*円", b); d = re.search(r"発送期限\s*[:：]\s*(\d+)月(\d+)日", b)
    return {"id": "mc" + i[0], "s": "mc", "l": i[0], "t": t[1] if t else "", "p": f"¥{int(p[1].replace(',', '')):,}" if p else "", "due": f"{d[1]}/{d[2]}" if d else ""}


def ebay(m, L):
    if "You made the sale for" not in m["subject"]: return None
    b = html.unescape(m["body"]); u = unquote(unquote(b)); o = re.search(r"orderid=([\d-]{10,})", u)
    im = set(re.findall(r"/z/([^/\"'?&]{12,})/", u)); h = re.sub(r"\s+", " ", re.sub(r"(\.\.\.|…)\s*$", "", m["subject"].split("You made the sale for", 1)[1])).strip()
    head = h.lower(); c = [x for x in L if x[6] and x[6] in im and x[1].lower().startswith(head[:20])]
    if len(c) != 1: c = [x for x in L if re.sub(r"\s+", " ", x[1]).lower().startswith(head)] if len(head) >= 25 else []
    x = c[0] if len(c) == 1 else None
    known = {i[6] for i in L}; pic = next((k for k in im if k in known), "") or (x[6] if x else ""); d = re.search(r"Ship by:?\s*(?:<[^>]+>|\s)*([A-Z][a-z]{2}) (\d{2})", b) or re.search(r"\bby ([A-Z][a-z]{2}) (\d{2}), \d{4}", b)
    M = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
    if not o: return None
    return {"id": "eb" + o[1], "s": "eb", "l": str(x[0]) if x else "", "t": x[1] if x else h, "p": f"${x[2]:,}" if x else "", "o": o[1], "im": pic, "due": f"{M.index(d[1]) + 1}/{int(d[2])}" if d and d[1] in M else ""}


def main():
    a = sys.argv[1:]
    if len(a) < 4: sys.exit(__doc__)
    mails, now = json.load(open(a[0], encoding="utf-8")), int(time.time() * 1000)
    S, X, NO = load(a[1]), load(a[2]), load(a[4]) if len(a) > 4 else {}
    with open(os.path.join(R, "ebaylist/data.json"), encoding="utf-8") as f: L = json.load(f)["items"]
    recs, done = {r["id"]: r for r in S.get("recs", [])}, {r["id"] for r in X.get("recs", []) if r.get("done")}
    before = json.dumps(sorted(recs.values(), key=lambda r: r["id"]), ensure_ascii=False, sort_keys=True); add = []
    for m in sorted(mails, key=lambda m: m["at"]):
        r = mercari(m) if m["s"] == "mc" else ebay(m, L)
        if not r or r["id"] in recs: continue
        r.update(at=m["at"], upd=now); recs[r["id"]] = r; add.append(r)
    for r in recs.values():
        n = str(NO.get(r.get("l"), "")).strip()
        if n and not r.get("no"): r["no"] = n[:24]; r["upd"] = now
    # 済んだ物は14日で外す。済んでいない物は残す（多すぎる時だけ古い順に外す）
    K = sorted((r for r in recs.values() if not (r["id"] in done and r["at"] < now - 14 * DAY)), key=lambda r: r["at"])[-160:]
    if json.dumps(sorted(K, key=lambda r: r["id"]), ensure_ascii=False, sort_keys=True) == before: return print("変更なし")
    o = json.dumps({"id": "__sold", "auction": "cfg", "status": "cfg", "items": [], "recs": K}, ensure_ascii=False, separators=(",", ":"))
    if len(o) > 48000: sys.exit("大きすぎます：" + str(len(o)))
    with open(a[3], "w", encoding="utf-8") as f: f.write(o)
    print(f"追加{len(add)}件（全部で{len(K)}件・番号なし{sum(1 for r in K if not r.get('no'))}件）")
    for r in add: print(r["id"], r["l"] or "出品が決まらない", r["p"], r.get("no", ""), r["t"])


main()
