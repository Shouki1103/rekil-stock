"""見張り番（mihari）の共有データを作る。使い方：python3 tools/mihari.py 一覧.json > 行.json
一覧.json：[{"id":"trig_…","n":"名前","cron":"…","next":"ISO","last":"ISO または空","st":"SUCCEEDED/FAILED/RUNNING など","enabled":true,"hold":"止めている理由（あれば）","why":"失敗の理由（あれば）","created":"ISO","once":false}, …]
出力：シート「リスト」の H列に入れる JSON（1行）。止まった物があれば標準エラーに名前を出す"""
import json, sys, datetime, re
W = "日月火水木金土"
def when(c):
    m = re.sub(r"^CRON_TZ=\S+\s+", "", c or "").split()
    if len(m) != 5: return ""
    mi, h, d, mo, w = m; utc = "CRON_TZ" not in (c or "")
    t = "毎時%s分" % mi if h == "*" else "・".join(f"{(int(x)+(9 if utc else 0))%24}:{int(mi):02d}" for x in h.split(",") if x.isdigit()) if mi.isdigit() else f"{h}時台"
    if not t: t = f"{h}時 {mi}分"
    day = "毎日" if d == "*" and w == "*" else ("毎週" + "・".join(W[int(x) % 7] for x in re.findall(r"\d", w)) if d == "*" and "-" not in w else f"毎週{w}" if d == "*" else f"毎月{d.replace(',', '・').replace('-', '〜')}日")
    if mo != "*": day = f"{mo}月 " + day
    return f"{day} {t}"
now = datetime.datetime.now(datetime.timezone.utc); ms = int(now.timestamp() * 1000)
P = lambda s: datetime.datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None
recs = [{"id": "_", "at": now.isoformat(timespec="seconds"), "by": "Claude", "upd": ms}]; bad = []
for x in json.load(open(sys.argv[1], encoding="utf-8")):
    st = (x.get("st") or "").upper().replace("ROUTINE_RUN_STATUS_", ""); nx, la = P(x.get("next")), P(x.get("last"))
    s = "hold" if x.get("hold") else "off" if not x.get("enabled", True) else "ng" if st in ("FAILED", "TIMED_OUT", "CANCELLED", "ERROR") else "new" if not la else "ok"
    why = x.get("why") or x.get("hold") or ""
    if s in ("ok", "new") and nx and nx < now - datetime.timedelta(hours=3): s, why = "ng", "動くはずの時間を過ぎています"
    if s == "ng": bad.append(x["n"])
    r = {"id": x["id"], "n": x["n"][:80], "c": when(x.get("cron")), "next": x.get("next") or "", "last": x.get("last") or "", "s": s, "upd": ms}
    if why: r["why"] = why[:160]
    recs.append(r)
o = json.dumps({"id": "__mihari", "auction": "cfg", "status": "cfg", "recs": recs}, ensure_ascii=False, separators=(",", ":"))
assert len(o) < 49000, "1セルの上限を超えます"
print(o); print("止まった作業：" + ("・".join(bad) or "なし"), file=sys.stderr)
