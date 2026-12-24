#!/usr/bin/env python3
"""メルカリの出品中一覧（ブラウザで集めた JSON）を heibai/mercari.json にする。
使い方：python3 tools/heibai_mercari.py 集めた.json [出力先] [--force]
入力：[[m番号, 商品名, 価格, status], …]（status が stop（公開停止中）のものは外す）。前回の半分より少ないときは読み漏れとみなして止める。"""
import json, re, sys, os, datetime
a = [x for x in sys.argv[1:] if not x.startswith("--")]
out = a[1] if len(a) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "../heibai/mercari.json")
seen, items = set(), []
for r in json.load(open(a[0], encoding="utf-8")):
    m, t, p, st = str(r[0]), str(r[1]).strip(), int(r[2]), (r[3] if len(r) > 3 else "on_sale")
    if not re.fullmatch(r"m\d{9,13}", m): sys.exit("番号の形が違います：" + m)
    if st == "stop" or m in seen: continue
    seen.add(m); items.append([m, t, p])
try: old = len(json.load(open(out, encoding="utf-8"))["items"])
except Exception: old = 0
if not items or (len(items) < old / 2 and "--force" not in sys.argv): sys.exit(f"件数が少なすぎます（前回{old}件 → 今回{len(items)}件）。読み漏れを確かめてください")
now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime("%Y-%m-%d %H:%M")
with open(out, "w", encoding="utf-8") as f:
    f.write(f'{{"updated":"{now}","f":["id","t","p"],"items":[\n' + ",\n".join(json.dumps(i, ensure_ascii=False, separators=(",", ":")) for i in items) + "\n]}\n")
print(f"{len(items)}件（前回{old}件） {now}")
