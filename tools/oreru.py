#!/usr/bin/env python3
"""見栄えの点検：ボタン・タブ・短い文字・数字が2行に折れていないか、画面からはみ出していないかを、スマホ幅で全アプリ調べる
（2026-12-29 代表「今後こういう見栄え悪いところは絶対ないように」）
使い方：python3 -m http.server 8111 を動かしてから  python3 tools/oreru.py [アプリのフォルダ …]   （省くと全部）
IPHONE=1 を付けると、iPhoneと同じ改行のしかた（lib/kaigyo.js の文節区切り）で調べる。両方で確かめる。
アプリを直したら push の前に必ず、直したアプリの名前を付けて実行し、「0件」にする。"""
import json, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
apps = sys.argv[1:] or [""] + sorted(d for d in os.listdir(ROOT) if os.path.isfile(f"{ROOT}/{d}/index.html") and d not in ("n", "manual"))
JS = r"""() => { const O = [], vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && +s.opacity > 0; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
  while(n = w.nextNode()){ const t = n.data.trim(), e = n.parentElement; if(!t || !e || (n.nextSibling || {}).nodeName === "WBR" || (n.previousSibling || {}).nodeName === "WBR" || e.closest("script,style,option,textarea,pre,details:not([open]) > :not(summary)") || !vis(e)) continue;
    const g = document.createRange(); g.selectNodeContents(n); const T = [...new Set([...g.getClientRects()].filter(r => r.width > 1).map(r => Math.round(r.top / 4)))]; const b = e.closest("button,.btn,label.p,summary,th,.tabs a,nav a");
    if(T.length > 1 && ((b && t.length <= 18 && !/[。、\n]/.test(t)) || (t.length <= 9 && !/[。、]/.test(t)))) O.push("折れ：" + t);
    const r = g.getBoundingClientRect(); let p = e, sc = 0; while(p && p !== document.body){ if(/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)){ sc = 1; break; } p = p.parentElement; } if(!sc && r.right > innerWidth + 2) O.push("はみ出し：" + t.slice(0, 20)); }
  if(document.documentElement.scrollWidth > innerWidth + 1) O.push("画面が横に動く"); return [...new Set(O)]; }"""
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    for W in (360, 390):
        c = b.new_context(viewport={"width":W, "height":800}, service_workers="block")
        c.route(lambda u: "localhost" not in u, lambda r: r.abort()); c.add_init_script("localStorage.setItem('rekil-kyuyo-pass','x');" + ("window.__kaigyoTest=1" if os.environ.get("IPHONE") else ""))
        for a in apps:
            g = c.new_page(); g.on("dialog", lambda d: d.dismiss()); R = {}
            try:
                g.goto(f"http://localhost:8111/{a + '/' if a else ''}", wait_until="domcontentloaded", timeout=15000); g.wait_for_timeout(700); R[""] = g.evaluate(JS)
                for i in range(min(g.locator(".tabs [data-tab]").count(), 8)):
                    t = g.locator(".tabs [data-tab]").nth(i)
                    if t.is_visible(): n = t.inner_text(); t.evaluate("e => e.click()"); g.wait_for_timeout(120); R[n] = g.evaluate(JS)
            except Exception as e: R["開けない"] = [str(e)[:80]]
            seen = set()
            for k, L in R.items():
                for x in L:
                    if x not in seen: seen.add(x); bad += 1; print(f"{W} {a or 'Stock'} [{k}] {x}")
            g.close()
print(f"{bad}件")
sys.exit(1 if bad else 0)
