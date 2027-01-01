"""金額の計算チェック（2027-01-01 代表「動作チェックに計算の確認を足す」）。tools/selftest.py から毎日呼ばれる。単独でも動く: python3 tools/keisan_test.py
アプリを実際に開いて計算させ、下の「正解」（手計算で作った数字。プログラムの計算は使わない）と比べる。
手数料・税率が変わったら、先にここの正解を手計算で直してから、アプリ（手数料は lib/tesuryo.js）を直す。アプリに合わせて正解を書き換えない。"""
import asyncio, os, re, subprocess, sys, tempfile
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 仕入先ごと：税別の落札額 → 手数料込み・税込の仕入値
BUY = {"ecoring_brand": {10000: 11550, 49999: 56098.9, 50000: 57200, 99999: 112198.9, 100000: 114400, 499999: 554398.9, 500000: 558800, 1000000: 1111000}, "aucnet": {100000: 114400}, "apre": {100000: 115500},
 "komehyo_apparel": {10000: 12650, 20000: 24200, 30000: 34650}, "monobank": {100000: 113300}, "rebaoku_apparel": {100000: 121000},
 "hamaya": {100000: 113872}, "jds": {100000: 113300}, "jba": {10000: 11550, 50000: 57750, 100000: 112200}, "prime": {100000: 118800},
 "trefac": {100000: 115500, 200000: 222200}, "sb_brand": {50000: 58850, 100000: 121000, 500000: 588500}, "sb_small": {100000: 118800}, "sb_apparel": {100000: 124300}, "other": {50000: 50000}}
# 出品データ・業販記帳：税別の落札額 → 売る側の手数料（税別・1点）
SELL = {"jds": {100000: 2000}, "jds_osaka": {100000: 2000}, "jwa": {100000: 5000, 300000: 9000}, "apre": {10000: 500, 100000: 3000}, "prime": {100000: 0}, "ecooku": {10000: 900, 30000: 1400, 50000: 2400},
 "ecotre": {10000: 1400}, "auknet": {8500: 700, 20000: 700, 25500: 765, 100000: 3000}, "monobank": {100000: 5500}, "penguin": {100000: -1500}, "komehyo": {20000: 1000, 100000: 5000}, "starbuyers": {100000: 1000}, "jba": {100000: 3500},
 "revauc": {100000: 3000}, "revauc_tokei": {100000: 1000}, "trefac": {2000: 200, 5000: 250, 100000: 3000, 200000: 2000}}
# 指値と予算：（業者・開催日・指値・1点ずつ）→ 税込の最大
YOSAN = [("エコリング", "2027-01-04", 240000, 268400), ("JDS", "2027-01-04", 100000, 113300), ("オークネット", "2027-01-05", 100000, 114400), ("ペンギン", "2027-01-07", 100000, 115500), ("コメ兵", "2027-01-07", 100000, 113300), ("プライム", "2027-01-07", 100000, 118800), ("大吉", "2027-01-07", 100000, 121000), ("エコリング", "2027-01-06", 50000, 57200)]
# 会社の税金（課税所得 → 税額の合計）。1,000万円：法人税1,664,000＋地方法人税171,392＋住民税116,480＋均等割70,000＋事業税492,000＋特別法人事業税182,040
TAX = {0: 70000, 10000000: 2695912}
# 消費税：期の初めからの月数
MON = [("2027-01-01", 9 + 1/31), ("2026-04-30", 1), ("2027-03-31", 12)]
async def run(b, port, app=None):
    """b＝playwright のブラウザ、port＝リポジトリを配信している番号、app＝rekil-rieki のフォルダ。[{name, ok, errors}] を返す"""
    out = []
    def put(name, errs): out.append({"name": name, "ok": not errs, "errors": errs[:8]})
    def cmp(what, got, want, tol=1): return [] if isinstance(got, (int, float)) and abs(got - want) <= tol else [f"{what}：{got} になりました（正解 {want:,.0f}）"]
    ctx = await b.new_context(viewport={"width": 390, "height": 844})
    async def route(r):
        u = r.request.url
        if u.startswith("http://rieki.test/"):
            f = os.path.join(app, "index.html") if app else ""
            return await (r.fulfill(path=f, content_type="text/html") if u == "http://rieki.test/" and f else r.abort())
        if u.endswith("/rekil-stock/lib/tesuryo.js"): return await r.fulfill(path=os.path.join(root, "lib", "tesuryo.js"), content_type="text/javascript")
        if u.startswith(f"http://127.0.0.1:{port}/"): return await r.continue_()
        await r.abort()
    await ctx.route("**/*", route)
    async def page(name, path, js, arg, check):
        pg = await ctx.new_page()
        try:
            await pg.goto(path if path.startswith("http") else f"http://127.0.0.1:{port}/{path}/", timeout=20000); await pg.wait_for_timeout(500)
            put(name, check(await pg.evaluate(js, arg)))
        except Exception as e: put(name, ["計算できませんでした：" + str(e).splitlines()[0][:160]])
        finally: await pg.close()
    await page("手数料表・出品データの手数料", "shuppin", "S=>Object.fromEntries(Object.entries(S).map(([k,v])=>[k,Object.keys(v).map(p=>FEES.FEES[k].calc(+p))]))", {k: {str(p): w for p, w in v.items()} for k, v in SELL.items()},
        lambda g: [e for k, v in SELL.items() for (p, w), x in zip(v.items(), g[k]) for e in cmp(f"{k} {p:,}円", x, w)])
    await page("指値と予算", "yosan", "L=>L.map(x=>cost({a:x[0],d:x[1],y:x[2],v:[x[2]],n:1,h:100}))", YOSAN,
        lambda g: [e for x, v in zip(YOSAN, g) for e in cmp(f"{x[0]} {x[2]:,}円", v, x[3])])
    await page("業販記帳の料率", "seisan", "()=>[RATE('JDS','2027-01-04'),RATE('JDS','2026-12-28'),RATE('オークネット','2027-01-05')]", None,
        lambda g: [e for n, v, w in zip(("JDS 1月", "JDS 12月", "オークネット"), g, (3, 10, 4)) for e in cmp(n, v, w, 0)])
    # $600・1ドル150円・手数料18％・広告3％・送料3,500円・仕入50,000円 → 90,000−16,200−2,700−1,350＝69,750 −2％ −50,000−3,500
    await page("オファー下限", "offer", "()=>{ C={fv:'18',ad:'3',sh:'3500',mi:'3000',rt:'150',tx:'0'}; const f=floor(50000,3000); return [profit(600,50000),profit(f,50000),profit(f-1,50000)]; }", None,
        lambda g: cmp("$600の利益", g[0], 14855) + ([] if g[1] >= 3000 > g[2] else [f"受けてよい下限が合いません（下限で{g[1]:.0f}円・1ドル下で{g[2]:.0f}円）"]))
    await page("消費税の月数", "shohizei", "L=>L.map(x=>passedOf(x[0],2026))", MON, lambda g: [e for x, v in zip(MON, g) for e in cmp(x[0], v, x[1], 0.001)])
    await page("会社の税金（経営分析）", "keiei", "L=>L.map(x=>tax(x).total)", list(TAX), lambda g: [e for (k, w), v in zip(TAX.items(), g) for e in cmp(f"所得{k:,}円", v, w)])
    await page("会社の税金（役員報酬。万円）", "houshu", "L=>L.map(x=>hojin(x/1e4)*1e4)", list(TAX), lambda g: [e for (k, w), v in zip(TAX.items(), g) for e in cmp(f"所得{k:,}円", v, w, 10)])
    if not app: put("利益計算", ["rekil-rieki を読み込めず、確かめられませんでした"])
    else:
        pg = await ctx.new_page(); E = []
        try:
            await pg.goto("http://rieki.test/"); await pg.wait_for_timeout(500)
            n = lambda s: float(re.sub(r"[^\d.]", "", s) or 0) * (-1 if s.startswith("－") else 1)
            t = lambda q: pg.inner_text(q)
            for k, v in BUY.items():
                await pg.select_option("#supplier", k)
                for p, w in v.items(): await pg.fill("#bid", str(p)); E += cmp(f"仕入値 {k} {p:,}円", n(await t("#costOut")), w)
            # $600・160円・エコリング50,000円：96,000−17,280−2,880−1,440＝74,400 −2％ −57,200
            await pg.fill("#rateInput", "160"); await pg.select_option("#supplier", "ecoring_brand"); await pg.fill("#bid", "50000"); await pg.fill("#price", "600"); E += cmp("eBayの利益", n(await t("#profitNo")), 15712)
            # 「この金額まで仕入OK」の金額で買っても、必ず目標粗利に届く
            async def ceil(label):
                m = n(await t("#maxBid")); await pg.fill("#bid", str(int(m))); g, w = n(await t("#profitNo")), n(await t("#targetProfit"))
                if m <= 0 or g < w: E.append(f"{label}：上限 {m:,.0f}円で買うと粗利 {g:,.0f}円（目標 {w:,.0f}円）")
            for s in ("ecoring_brand", "aucnet", "jds", "sb_brand", "jba"):
                await pg.select_option("#supplier", s)
                for p in ("600", "777", "1234"): await pg.fill("#price", p); await ceil(f"eBay {s} ${p}")
            await pg.click("[data-m=catawiki]"); await pg.fill("#rateInput", "170"); await pg.select_option("#supplier", "aucnet"); await pg.fill("#price", "613"); await ceil("Catawiki")
            await pg.click("[data-m=retail]"); await pg.select_option("#supplier", "other"); await pg.fill("#price", "20000"); await pg.fill("#bid", "10000"); E += cmp("小売の粗利", n(await t("#profitNo")), 7200); await pg.fill("#price", "33333"); await ceil("小売")
            await pg.click("[data-m=wholesale]"); await pg.select_option("#supplier", "other"); await pg.select_option("#seller", "jds"); await pg.fill("#price", "110000"); await pg.fill("#bid", "50000"); E += cmp("業販 JDSの粗利", n(await t("#profitNo")), 57800)
            # ペンギン：10万＋2,200−550−5万／オークネット：1万−770−330−1,000／スターバイヤーズ：10万−1,100−5万
            for k, pr, bd, w in (("penguin", "100000", "50000", 51650), ("aucnet", "10000", "1000", 7900), ("sb_brand", "100000", "50000", 48900)):
                await pg.select_option("#seller", k); await pg.fill("#price", pr); await pg.fill("#bid", bd); E += cmp(f"業販 {k}の粗利", n(await t("#profitNo")), w)
            await pg.click("#allBtn"); await pg.wait_for_timeout(1200)
            for f in pg.frames[1:]:
                await f.select_option("#supplier", "jds"); await f.fill("#bid", "100000"); E += cmp("全販路の仕入値 JDS", n(await f.inner_text("#costOut")), 113300)
            if len(pg.frames) != 5: E.append("全販路の4面が出ません")
            put("利益計算", E)
        except Exception as e: put("利益計算", E + ["計算できませんでした：" + str(e).splitlines()[0][:160]])
        await pg.close()
    await ctx.close(); return out
def rieki():
    """rekil-rieki のフォルダ。隣に無ければ公開リポジトリから読む（読めなければ None）"""
    d = os.path.join(os.path.dirname(root), "rekil-rieki")
    if os.path.isfile(os.path.join(d, "index.html")): return d
    t = os.path.join(tempfile.mkdtemp(), "r")
    r = subprocess.run(["git", "clone", "-q", "--depth", "1", "https://github.com/shouki1103/rekil-rieki", t], capture_output=True)
    return t if r.returncode == 0 else None
if __name__ == "__main__":
    import functools, http.server, socketserver, threading
    from playwright.async_api import async_playwright
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    class S(socketserver.ThreadingTCPServer): allow_reuse_address = True; daemon_threads = True
    srv = S(("127.0.0.1", 0), functools.partial(Q, directory=root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    async def main():
        async with async_playwright() as p:
            b = await p.chromium.launch(); r = await run(b, srv.server_address[1], rieki()); await b.close(); return r
    res = asyncio.run(main()); [print("✓" if r["ok"] else "✕", r["name"], *r["errors"]) for r in res]; sys.exit(any(not r["ok"] for r in res))
