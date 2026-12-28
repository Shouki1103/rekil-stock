/* ReKiL 共通：開いたままでも最新版にすぐ切り替える（2026-12-16 代表「開いたままでもすぐ反映」）
   ・数秒ごとに ver.json（数十バイト）だけを確かめ、公開が更新されたら自分の画面の版を確かめる
   ・版が変わっていたら読み直す。ただし入力中・ダイアログ・編集画面を開いている間は待ってから（未送信の保存は端末に残り、読み直し後に自動で送られる） */
(function(){
  if(!location.protocol.startsWith("http") || window.__rekilLive) return; window.__rekilLive = 1;
  const me = document.currentScript && document.currentScript.src || location.href;
  const VER = new URL("../ver.json", me).href;
  { const t = document.createElement("script"); t.src = new URL("tabs.js?v=1", me).href; document.head.append(t); }   // まとめたアプリの切り替えタブ（2026-12-28）
  const RX = /const (?:APP|SEAL)_VERSION = "([^"]+)"/;
  let base = null, pend = false;
  const curVer = () => { for(const s of document.scripts){ const m = !s.src && s.textContent.match(RX); if(m) return m[1]; } return null; };
  const busy = () => {
    try{
      if(typeof window.rekilCanReload === "function" && !window.rekilCanReload()) return true;
      const a = document.activeElement;
      if(a && ((/^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value) || (a.isContentEditable && a.textContent.trim()))) return true;   // 入力途中だけ待つ（空の欄なら読み直してよい）
      if(document.querySelector("dialog[open]")) return true;
      const sr = document.getElementById("sheet-root"); if(sr && sr.innerHTML.trim()) return true;
    }catch(_){}
    return false;
  };
  async function pageChanged(){
    const r = await fetch(location.pathname + "?v=" + Date.now(), {cache:"no-store"}); const t = await r.text();
    const m = t.match(RX), c = curVer(); return m && c && m[1] !== c ? m[1] : null;
  }
  async function apply(){
    if(pend) return; pend = true;
    try{
      const nv = await pageChanged(); if(!nv) return;
      const go = () => { if(busy()) return setTimeout(go, 2000); try{ sessionStorage.setItem("rekil-live-updated", "1"); }catch(_){} location.replace(location.pathname + "?v=" + encodeURIComponent(nv) + location.hash); };
      go();
    }catch(_){} finally{ pend = false; }
  }
  async function tick(){
    if(document.visibilityState !== "visible") return;
    try{
      const r = await fetch(VER + "?t=" + Date.now(), {cache:"no-store"}); if(!r.ok) return;
      const v = (await r.json()).v;
      if(base === null){ base = v; return; }
      if(v !== base){ base = v; apply(); }
    }catch(_){}
  }
  tick(); setInterval(tick, 4000);
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible"){ tick(); apply(); } });
  try{ if(sessionStorage.getItem("rekil-live-updated")){ sessionStorage.removeItem("rekil-live-updated");
    addEventListener("load", () => { const d = document.createElement("div"); d.textContent = "最新版になりました"; d.style.cssText = "position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:9999;background:#2e7d4f;color:#fff;padding:8px 16px;border-radius:20px;font:600 13px system-ui,sans-serif;box-shadow:0 4px 14px #0007;transition:opacity .4s"; document.body.appendChild(d); setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 500); }, 1800); }); } }catch(_){}
})();
