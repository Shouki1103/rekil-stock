"""トレカ相場（soba/）：PokeInvest（無料・キーなし）から、鑑定なし・PSA9・PSA10の売れた値段を取る。手順は soba/TEJUN.md。
使い方：python3 -I tools/soba_psa.py get 作業用フォルダ 済み.json [枚数]  … 高いカードから、まだの物だけ取る。**1回（1日）10枚まで。道具が必ず止める**
        python3 -I tools/soba_psa.py make 作業用フォルダ 今日(YYYY-MM-DD)  … 共有の行に入れる recs（1行のJSON）を出す
 済み.json＝共有の行 __sobapsa* に入っている recs をつないだ物（無ければ []）。入っていて60日たった物は、新しいカードが無くなってから取り直す
形：{id:鍵, i:TCGplayerの商品番号, d:取った日, u:鑑定なし, a:PSA10, b:PSA9}。u・a・b＝[真ん中の値段（ドル）, 件数, 一番新しい売れた日, 1＝件数が少なく直近の1件の値段]
 ・決まり：公開リポジトリに結果を置かない（データの再配布は不可）。画面に「Prices by PokeInvest」とリンクを必ず出す"""
import json, os, re, sys, time, urllib.request, urllib.error, datetime
SOBA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "soba"); CAP = 10
def cards(): return sorted(((r[0], r[1], k, r[2]) for k, v in json.load(open(SOBA + "/tcg.json"))["cards"].items() if k[:3] == "pk|" for r in v), reverse=True)
def get(W, done, n):
    n = min(n, CAP); os.makedirs(W, exist_ok=True); D = {r["i"]: r["d"] for r in json.load(open(done))}; old = (datetime.date.today() - datetime.timedelta(60)).isoformat()
    L = [c for c in cards() if c[1] not in D]; L += sorted((c for c in cards() if D.get(c[1], "9") < old), key=lambda c: D[c[1]]); k = 0
    for usd, i, key, lb in L[:n]:
        try: b = urllib.request.urlopen(urllib.request.Request(f"https://www.pokeinvest.io/api/prices/{i}", headers={"User-Agent": "ReKiL-soba/1.0"}), timeout=40).read()
        except urllib.error.HTTPError as e:
            print("読めない", key, i, e.code)
            if e.code != 404: break   # 上限・拒否は、その日は終わり
            b = json.dumps({"none": 1}).encode()
        open(f"{W}/{i}.json", "wb").write(b); k += 1; time.sleep(4)
    print("取った", k, "まだ", len(L) - k)
def make(W, today):
    datetime.date.fromisoformat(today); K = {c[1]: c for c in cards()}; R = []
    f = lambda x: [x["median_usd"], x["sales"], (x.get("newest_sale") or {}).get("date", "")] + ([1] if x.get("basis") == "last" else []) if x and x.get("median_usd") else None
    for n in os.listdir(W):
        if not re.fullmatch(r"\d+\.json", n): continue
        d = json.load(open(f"{W}/{n}")); i = int(n[:-5]); c = K.get(i)
        if not c: continue
        if not d.get("none") and (str(d.get("tcgplayer_id")) != str(i) or "Japanese" not in d.get("set_name", "")): print("入れない（日本語版と確かめられない）", c[2], d.get("name"), d.get("set_name"), file=sys.stderr); continue
        g = {x["grade"]: x for x in d.get("graded", []) if x["grader"] == "PSA"}; r = {"id": c[2], "i": i, "d": today}
        if c[3]: r["l"] = c[3]
        for k, x in (("u", d.get("ungraded")), ("a", g.get("10")), ("b", g.get("9"))):
            if f(x): r[k] = f(x)
        R.append((c[0], r))
    print(json.dumps([r for _, r in sorted(R, key=lambda x: -x[0])], ensure_ascii=False, separators=(",", ":")))
if __name__ == "__main__":
    if sys.argv[1] == "get": get(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else CAP)
    else: make(sys.argv[2], sys.argv[3])
