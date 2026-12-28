#!/usr/bin/env python3
"""eBay出品一覧の「売れた商品」（ebaylist/sold.json）を、売れたメールから最新にする（2026-12-29 代表「自動で反映」）
  python3 -I tools/ebaylist_fill_sold.py メール検索の結果.json [__sold.json]
    メール検索の結果：Gmail の search_threads（from:ebay@ebay.com subject:"You made the sale"）の結果。ふつうは件名と時刻だけで足りる。
    「決まらない」と出た物だけ、そのメールを get_thread（FULL_CONTENT）で開いた結果のファイルを渡すと、写真と金額で決める
  件名の商品名（途中で切れている）を、git に残っている毎日の出品一覧と見比べ、売れた時刻に出品中だった物のうち1つに決まる時だけ入れる。決まらない物は出力に書く。
  同じ商品番号は二度入れない。キャンセル・返金は分からないので、PCで tools/ebaylist_sold.js を実行した時に置き換わる"""
import html, json, os, re, urllib.parse as U, subprocess, sys, datetime
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); P = os.path.join(R, "ebaylist/sold.json")
J = datetime.timezone(datetime.timedelta(hours=9)); n = lambda s: re.sub(r"\s+", " ", s).strip().lower()
def mails(o):
    if isinstance(o, dict):
        if "You made the sale for" in str(o.get("subject", "")) and (o.get("internalDate") or o.get("date")): yield int(o.get("internalDate") or datetime.datetime.fromisoformat(o["date"].replace("Z", "+00:00")).timestamp() * 1000), o["subject"].split("You made the sale for", 1)[1], o["id"], o.get("htmlBody", "")
        for v in o.values(): yield from mails(v)
    elif isinstance(o, list):
        for v in o: yield from mails(v)
raw = json.load(open(sys.argv[1], encoding="utf-8")); raw = json.loads(raw[0]["text"]) if isinstance(raw, list) and raw and "text" in raw[0] else raw
M = sorted({m[2]: m for m in mails(raw)}.values()); H = []
for h in subprocess.run(["git", "-C", R, "log", "-60", "--format=%H", "--", "ebaylist/data.json"], capture_output=True, text=True).stdout.split():
    try: d = json.loads(subprocess.run(["git", "-C", R, "show", h + ":ebaylist/data.json"], capture_output=True, text=True).stdout)
    except ValueError: continue
    H.append((datetime.datetime.strptime(d["updated"], "%Y-%m-%d %H:%M").replace(tzinfo=J).timestamp() * 1000, {str(i[0]): i for i in d["items"]}))
H.sort(key=lambda x: x[0]); S = json.load(open(P, encoding="utf-8")); f = S["f"]; have = {i[0] for i in S["items"]}; add = []; ng = []
sold = {str(r.get("l")): r for r in (json.load(open(sys.argv[2], encoding="utf-8")).get("recs", []) if len(sys.argv) > 2 else []) if r.get("s") == "eb" and r.get("l")}
IM = {i[6]: i for v in H for i in v[1].values() if i[6]}
for at, t, mid, body in M:
    head = n(re.sub(r"(\.\.\.|…)\s*$", "", t)); day = datetime.datetime.fromtimestamp(at / 1000, J).date().isoformat(); L = {}
    if head.startswith("your "): head = head[5:]
    x = next((r for r in sold.values() if abs(r["at"] - at) < 6e4), None)
    if x and x["l"] in have: continue
    b = [v for v in H if v[0] <= at][-1:] ; a = [v for v in H if v[0] > at][:1]
    for v in b + a: L.update({k: i for k, i in v[1].items() if n(i[1]).startswith(head)})
    if x: c = [L.get(x["l"]) or [x["l"], x["t"], float(re.sub(r"[^\d.]", "", x.get("p", "")) or 0), 0, 0, "", x.get("im", "")]]
    else:
        c = [i for k, i in L.items() if k not in have]
        if len(c) > 1 and a: c = [i for i in c if str(i[0]) not in a[0][1]] or c          # 次の一覧から消えた物＝売れた物
    if len(c) != 1 and body:
        b0 = html.unescape(body); im = re.findall(r"/z/([^/\"'?&]{12,})/", U.unquote(U.unquote(b0))) + re.findall(r"/images/g/([^/\"'?&]{12,})/", b0)
        pr = re.search(r"Sold:\D{0,12}\$\s*([\d,]+(?:\.\d+)?)", re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", b0))); pr = float(pr[1].replace(",", "")) if pr else 0
        h = next((IM[k] for k in im if k in IM), None)
        if h and str(h[0]) in have: continue
        c = [[h[0], h[1], pr or h[2], 0, 0, "", h[6]]] if h else [["m" + mid, t.strip(), pr, 0, 0, "", im[0] if im else ""]]   # 出品一覧に無い（出してすぐ売れた）物は番号なしで入れる
        if str(c[0][0]) in have: continue
    if len(c) != 1:
        if not any(i[3] == day and n(i[1]).startswith(head) for i in S["items"]): ng.append((day, t.strip(), len(c), mid))
        continue
    i = c[0]; have.add(str(i[0])); add.append([str(i[0]), i[1], i[2], day, i[6], ""])
if add: S["items"] = sorted(S["items"] + add, key=lambda i: i[3], reverse=True)
S["updated"] = datetime.datetime.now(J).strftime("%Y-%m-%d %H:%M")
json.dump(S, open(P, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); print(f"メール{len(M)}件・追加{len(add)}点・決まらない{len(ng)}件"); [print(" ", *x) for x in ng]
