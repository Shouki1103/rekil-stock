"""経営分析アプリ（keiei）用のデータを作る
使い方：python3 tools/gen_keiei.py YYMM_経営分析データ.csv > keiei.json
 ・毎月の経営分析で作る「YYMM_経営分析データ.csv」（TKCの勘定科目残高推移・貸借・在庫）を読み、アプリ用のJSONにする
 ・出来たJSONは資金繰り（代表専用）スプレッドシートの「設定」シート key=keieiData の値に入れる（暗証番号付きで読むため。公開リポジトリには金額を置かない）
 ・期首在庫（帳簿）は TKC の「商品(帳簿)」の今期最初の月の値を使う"""
import csv, json, sys, datetime

def num(v):
    v = (v or "").strip().replace(",", "")
    if v == "": return None
    try: return int(float(v))
    except ValueError: return None

def main(path):
    rows = list(csv.reader(open(path, encoding="utf-8-sig")))
    head = [h.strip() for h in rows[0]]
    months = [h for h in head[2:] if len(h) == 7 and h[4] == "-"]
    n = len(months)
    pl, plOrder, bs, inv, ch, chOrder, cust = {}, [], {}, {}, {}, [], {}
    for r in rows[1:]:
        if len(r) < 3: continue
        kind, item = r[0].strip(), r[1].strip()
        vals = [num(x) for x in r[2:2+n]] + [None]*(n - len(r[2:2+n]))
        if kind == "損益(TKC)": pl[item] = vals; plOrder.append(item)
        elif kind == "貸借(TKC)": bs[item] = vals
        elif kind.startswith("在庫"): inv["amt" if "金額" in item else "cnt"] = vals
        elif kind.startswith("販路別"): ch[item] = vals; chOrder.append(item)
        elif kind.startswith("取引先別"): cust[item] = vals
    last = max(i for i, v in enumerate(pl["売上高"]) if v is not None)
    asof = months[last]
    y, m = int(asof[:4]), int(asof[5:])
    fy = y if m >= 4 else y - 1
    fyStart = f"{fy}-04"
    i0 = months.index(fyStart)
    book = bs.get("商品(帳簿)", [None]*n)
    openBook = next((v for v in book[i0:] if v is not None), None)
    out = {
        "asof": asof, "made": datetime.date.today().isoformat(), "fyStart": fyStart, "fyNo": fy - 2024,
        "months": months, "pl": pl, "plOrder": plOrder, "inv": inv, "invOpenBook": openBook,
        "invOpenSheet": inv.get("amt", [None]*n)[i0-1] if i0 > 0 else None,
    }
    print(json.dumps(out, ensure_ascii=False, separators=(",", ":")))

if __name__ == "__main__":
    main(sys.argv[1])
