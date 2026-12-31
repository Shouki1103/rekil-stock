/* ReKiL 共通：アプリ名の横の小さい「マニュアル」（2026-12-29 代表「？じゃなくてマニュアルで小さく配置」）→ そのアプリの使い方（2026-12-29 代表「各アプリ開いたら、どこか小さくそのアプリのマニュアルに飛べるように」）
   ・中身は manual/manuals.json の1か所だけ。url がこの画面と同じ物を出す。アプリ側には何も書かない（lib/tabs.js が読み込む）
   ・画面を移らず上に重ねて出す（入力の途中でも消えない）。見出しに入りきらない画面・スマホ幅のホームは、一番下に「使い方」を出す
   ・見出しからはみ出したら自動で一番下へ移る。時刻やボタンを押し出さない */
(function(){
  if(window.__rekilHelp || window.top !== window || !location.protocol.startsWith("http")) return; window.__rekilHelp = 1;
  const me = document.currentScript && document.currentScript.src || location.href, MAN = new URL("../manual/", me).href;
  const path = u => new URL(u, MAN).pathname.replace(/index\.html$/, ""), here = location.pathname.replace(/index\.html$/, "");
  if(here === path("./") || /\/(n|claude)\/$/.test(here)) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  let btn = null, foot = null, ng = 0, box = null;
  const make = big => { const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", "このアプリの使い方"); b.title = "使い方"; b.className = "rekil-help"; b.textContent = "マニュアル";
    b.style.cssText = big ? "display:block;margin:18px auto 8px;min-height:30px;padding:4px 14px;border-radius:15px;border:1px solid var(--line,#8886);background:none;color:inherit;opacity:.75;font:600 12px/1.4 system-ui,-apple-system,sans-serif;white-space:nowrap;cursor:pointer;width:auto;height:auto"
      : "flex:none;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:auto;height:28px;min-width:0;min-height:28px;padding:0 5px;margin:-4px auto -4px 4px;border:0;background:none;text-decoration:underline;text-decoration-color:#8889;text-underline-offset:3px;white-space:nowrap;color:inherit;opacity:.75;font:600 11px/1 system-ui,-apple-system,sans-serif;letter-spacing:0;vertical-align:middle;cursor:pointer;position:relative";
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); open(); }); return b; };
  const head = () => document.querySelector("body > header") || document.querySelector("header") || document.querySelector(".hdr") || document.querySelector(".app > .head");
  const fits = h => { if(h.scrollWidth > h.clientWidth + 1) return false; const r = btn.getBoundingClientRect(); if(!r.width || r.right > innerWidth - 2) return false;
    return ![...h.querySelectorAll("*")].some(e => { if(e === btn || e.contains(btn)) return false; const q = e.getBoundingClientRect(); return q.width > 1 && q.height > 1 && getComputedStyle(e).position !== "absolute" && !e.closest(".tabs,.chips,#rekil-tabs") && (q.right > innerWidth + 1 || (q.left < r.right - 1 && q.right > r.left + 6 && q.top < r.bottom - 6 && q.bottom > r.top + 6)); }); };
  function put(){
    if(document.hidden) return;
    const h = head();
    const hm = /\/home\/$/.test(here);
    if(hm && innerWidth < 700 && btn && btn.isConnected) btn.remove();
    if(h && !ng && (!hm || innerWidth >= 700)){   // ホームはPCの幅だけ見出しに出す（スマホは時刻・💬指示を優先して一番下）
      if(btn && btn.isConnected){ if(!h.offsetHeight || fits(h)) return; btn.remove(); ng = innerWidth; }
      else if(h.offsetHeight){
        const t = h.querySelector("h1") || h.querySelector(".brand") || h.querySelector("h2");
        if(t){ const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); let n; while((n = w.nextNode()) && !(n.data.trim() && n.parentElement.offsetWidth));
          if(n){ const H = h.offsetHeight; btn = btn || make(0); (hm ? h.querySelector(".brand") : n).after(btn); if(h.offsetHeight <= H + 1 && fits(h)){ if(foot) foot.remove(); return; } btn.remove(); } }
        ng = innerWidth;
      }else return;
    }
    if(hm && innerWidth >= 700 && !ng) return;
    if(ng && ng !== innerWidth && foot && foot.isConnected){ ng = 0; return put(); }
    if(!foot || !foot.isConnected){ foot = foot || make(1); const m = [...document.querySelectorAll("main")].find(x => x.offsetHeight) || document.querySelector(".wrap") || document.body; m.append(foot); }
  }
  async function open(){
    if(box) return; box = document.createElement("dialog"); box.style.cssText = "padding:0;border:0;background:none;max-width:none;max-height:none;width:100%;height:100%;margin:0;overflow:hidden"; const s = box.attachShadow ? document.createElement("div") : box; box.append(s); const R = s.attachShadow({mode:"open"});
    const css = `<style>:host{display:block;height:100%}*{box-sizing:border-box}.bg{position:absolute;inset:0;background:#0009;display:flex;align-items:flex-end;justify-content:center}.sh{background:#1d232a;color:#e8ebee;width:100%;max-width:640px;max-height:88%;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;border-radius:18px 18px 0 0;padding:0 16px calc(20px + env(safe-area-inset-bottom,0px));font:15px/1.7 "Hiragino Sans","Yu Gothic",system-ui,sans-serif;line-break:strict;word-break:auto-phrase;text-wrap:pretty}
.hd{position:sticky;top:0;background:#1d232a;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 0 10px;border-bottom:1px solid #2f3740}.hd b{font-size:17px}button,a{font:600 14px/1.3 inherit;font-family:inherit;color:#e8ebee;background:#2a313a;border:1px solid #3a444f;border-radius:10px;padding:9px 14px;text-decoration:none;cursor:pointer;white-space:nowrap;flex:none}
.w{background:#2a2418;border-radius:10px;padding:10px 12px;margin:12px 0}h3{font-size:14px;color:#f2a541;margin:16px 0 4px}ol,ul{margin:0;padding-left:1.4em}li{margin:6px 0}details{border:1px solid #2f3740;border-radius:12px;padding:10px 12px;margin:10px 0}summary{font-weight:700;cursor:pointer}.ac{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}</style>`;
    const close = () => { try{ box.close(); }catch(_){} box.remove(); box = null; };
    const draw = b => { R.innerHTML = `${css}<div class="bg"><div class="sh" role="document"><div class="hd"><b>使い方</b><button type="button" data-x>閉じる</button></div>${b}</div></div>`; R.querySelector(".bg").onclick = e => { if(e.target.className === "bg" || e.target.closest("[data-x]")) close(); }; if(window.RekilKaigyo) RekilKaigyo(R); };
    draw('<p>読み込み中…</p>'); document.body.append(box); box.addEventListener("cancel", e => { e.preventDefault(); close(); }); try{ box.showModal(); }catch(_){ box.setAttribute("open", ""); box.style.cssText += ";position:fixed;inset:0;z-index:99999"; }
    const body = a => `<div class="w">${esc(a.what)}</div><h3>使い方</h3><ol>${(a.steps || []).map(x => `<li>${esc(x)}</li>`).join("")}</ol>${(a.tips || []).length ? `<h3>ポイント</h3><ul>${a.tips.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<div class="ac"><a href="${esc(MAN + "pdf/" + a.id + ".pdf")}" target="_blank" rel="noopener">PDFで見る</a></div>`;
    try{ const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000), r = await fetch(MAN + "manuals.json?t=" + Date.now(), {cache:"no-store", signal:ac.signal}); clearTimeout(t); const L = (await r.json()).apps.filter(a => a.url && path(a.url) === here); if(!box) return;
      draw(L.length ? body(L[0]) + L.slice(1).map(a => `<details><summary>${esc(a.name)}</summary>${body(a)}</details>`).join("") + `<div class="ac"><a href="${esc(MAN)}">ほかのアプリの説明書</a></div>` : `<p>このアプリの説明は、まだありません。</p><div class="ac"><a href="${esc(MAN)}">説明書の一覧を開く</a></div>`); }
    catch(_){ if(box) draw(`<p>読み込めませんでした。電波を確かめて、もう一度開いてください。</p>`); }
  }
  const go = () => { put(); setTimeout(put, 600); setInterval(put, 2500); };
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
