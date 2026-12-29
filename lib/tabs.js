/* ReKiL 共通：まとめたアプリの切り替えタブ（2026-12-28 代表「アプリが多すぎ、まとめて」）
   ・まとめ方は home/apps.json の tabs の1か所だけで決める。アプリ側には何も書かない（lib/live.js がこのファイルを読み込む）
   ・見出し（header）のすぐ下に出す。画面には貼り付けない（スクロールで上に消える）ので、アプリの見出しや表とぶつからない
   ・データには触らない。代表専用のアプリは代表ログインのある端末だけに出す */
(function(){
  if(window.__rekilTabs || !location.protocol.startsWith("http")) return; window.__rekilTabs = 1;
  if(window.top !== window) return;
  const me = document.currentScript && document.currentScript.src || location.href, HOME = new URL("../home/", me).href;
  ["kaigyo.js?v=1", "help.js?v=1"].forEach(f => { const s = document.createElement("script"); s.src = new URL(f, me).href; document.head.append(s); });   // 改行の直し・「？」の使い方（2026-12-29）
  const get = (k,d) => { try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch(_){ return d; } };
  const owner = () => { try{ return !!localStorage.getItem("rekil-kyuyo-pass"); }catch(_){ return false; } };
  const path = u => new URL(u, HOME).pathname.replace(/index\.html$/, "");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  let last = "", bar = null;
  function draw(C){
    if(!C || !C.groups) return;
    const S = {}; (C.folderApps||[]).forEach(a => S[a.id] = a);
    const here = location.pathname.replace(/index\.html$/, ""), own = owner(), N = get("rekil-home-names", {}) || {}, B = get("rekil-home-badges", {}) || {};
    let b = null, cur = null;
    C.groups.forEach(g => g.apps.forEach(a => { if(a.tabs && !b){ const c = a.tabs.map(i => S[i]).find(c => c && path(c.url) === here); if(c){ b = a; cur = c; } } }));
    const L = b ? b.tabs.map(i => S[i]).filter(c => c && (own || !(c.owner || b.owner))) : [];
    if(L.length < 2){ if(bar){ bar.remove(); bar = null; last = ""; } return; }
    const h = L.map(c => `<a href="${esc(new URL(c.url, HOME).href)}"${c === cur ? ' class="on" aria-current="page"' : ""}>${esc(N[c.id] || c.name)}${+B[c.badge] ? `<i>${+B[c.badge]}</i>` : ""}</a>`).join("");
    if(h === last && bar && bar.isConnected) return; last = h;
    if(!bar){
      const st = document.createElement("style");
      st.textContent = `#rekil-tabs{display:flex;gap:6px;overflow-x:auto;padding:7px 12px;margin:0;background:var(--bg,transparent);border-bottom:1px solid var(--line,#8884);scrollbar-width:none;-webkit-overflow-scrolling:touch;flex:none;width:100%;max-width:100%;box-sizing:border-box}
#rekil-tabs::-webkit-scrollbar{display:none}
#rekil-tabs.top{padding-top:calc(7px + env(safe-area-inset-top,0px))}
#rekil-tabs a{flex:none;display:inline-flex;align-items:center;gap:5px;min-height:34px;box-sizing:border-box;padding:5px 13px;border-radius:17px;border:1px solid var(--line,#8886);color:inherit;background:none;text-decoration:none;font:600 13px/1.2 system-ui,-apple-system,"Hiragino Sans",sans-serif;white-space:nowrap}
#rekil-tabs a.on{background:#2f6fde;border-color:#2f6fde;color:#fff}
#rekil-tabs i{font:800 11px/18px system-ui,sans-serif;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#d43c3c;color:#fff;text-align:center}
@media print{#rekil-tabs{display:none!important}}`;
      document.head.append(st);
      bar = document.createElement("nav"); bar.id = "rekil-tabs"; bar.setAttribute("aria-label", "まとめたアプリの切り替え");
      const hd = document.querySelector("body > header") || document.querySelector("header");
      if(hd) hd.offsetHeight > 100 ? hd.before(bar) : hd.after(bar);   // 見出しが高い画面（下見・送り状など）は見出しの上に出す。上の余白は body が持っている
      else { const k = document.querySelector(".app > .head");   // 利益計算・トレカ計算：上の余白を持つ見出しの中の一番上に入れる
        if(k){ bar.style.cssText = "margin:-6px 0 10px;padding:0 0 8px;background:none"; k.prepend(bar); } else { bar.classList.add("top"); document.body.prepend(bar); } }
    }
    bar.innerHTML = h;
    const on = bar.querySelector(".on"); if(on) bar.scrollLeft = Math.max(0, on.offsetLeft - bar.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2);
  }
  async function load(){
    try{ const r = await fetch(HOME + "apps.json?t=" + Date.now(), {cache:"no-store"}); if(!r.ok) return; const j = await r.json(); if(!j || !j.groups) return;
      try{ localStorage.setItem("rekil-home-catalog", JSON.stringify(j)); }catch(_){} draw(j); }catch(_){}
  }
  const go = () => { draw(get("rekil-home-catalog", null)); load(); };
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  addEventListener("pageshow", e => { if(e.persisted) draw(get("rekil-home-catalog", null)); });
})();
