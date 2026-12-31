/* ReKiL 共通：開いたままでも最新版にすぐ切り替える（2026-12-16 代表「開いたままでもすぐ反映」）
   ・数秒ごとに ver.json（数十バイト）だけを確かめ、公開が更新されたら自分の画面の版を確かめる
   ・公開（GitHub Pages）は送ってから1分近くかかるので、Claude が送った直後に書くお知らせも見て、先に気づいたら
     sw.js に「公開が追いつくまで元の置き場所（raw）から出して」と頼んでから読み直す（2026-12-29 代表「瞬時に」）。お知らせが無い・読めない時は今までどおり公開を待つ
   ・版が変わっていたら読み直す。ただし入力中・ダイアログ・編集画面を開いている間は待ってから（未送信の保存は端末に残り、読み直し後に自動で送られる） */
(function(){
  if(!location.protocol.startsWith("http") || window.__rekilLive) return; window.__rekilLive = 1;
  const me = document.currentScript && document.currentScript.src || location.href;
  const VER = new URL("../ver.json", me).href;
  { const t = document.createElement("script"); t.src = new URL("tabs.js?v=4", me).href; document.head.append(t); }   // まとめたアプリの切り替えタブ（2026-12-28）
  /* 端末の置き場所（localStorage。全アプリ合わせて約5MB）が一杯のときの守り（2026-12-28 棚卸で「記録を残せません」）
     ・前の版が置いた読み込みの控えは IndexedDB へ移す。月次の控えは在庫と同じ中身なので消す
     ・それでも書けないときは、また読み込めば戻る控えだけを順に消して、もう一度書く。利用者が入れた記録・送信待ち・設定は絶対に消さない */
  try{
    const OLD = "rekil-offline-cache:", L = localStorage, set = Storage.prototype.setItem, olds = () => Object.keys(L).filter(k => k.startsWith(OLD));
    const SPARE = ["rekil-dash-cache", "tana-sheet", "rekil-zaiko-cache"];
    Storage.prototype.setItem = function(k, v){
      try{ return set.call(this, k, v); }catch(e){ if(this !== L) throw e;
        for(const x of [...olds(), ...(SPARE.includes(k) ? ["rekil-dash-cache"] : SPARE)]){ if(x === k || L.getItem(x) === null) continue; L.removeItem(x); try{ return set.call(this, k, v); }catch(_){} }
        throw e; } };
    L.removeItem("rekil-dash-cache");
    const mv = olds().map(k => [k, L.getItem(k)]);
    if(mv.length){ const r = indexedDB.open("rekil-offline", 1); r.onupgradeneeded = () => r.result.createObjectStore("c");
      r.onsuccess = () => { try{ const t = r.result.transaction("c", "readwrite"), s = t.objectStore("c"); mv.forEach(([k, v]) => s.put(v, k)); t.oncomplete = () => { mv.forEach(([k]) => L.removeItem(k)); r.result.close(); }; }catch(_){} }; }
  }catch(_){}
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
  /* n：公開側はサーバーごとに少しずれて新しくなるので、版がまだ同じなら少し待って見直す回数 */
  async function apply(n = 0){
    if(pend) return; pend = true; let nv = null;
    try{
      nv = await pageChanged();
      if(nv){ const go = () => { if(busy()) return setTimeout(go, 700); try{ sessionStorage.setItem("rekil-live-updated", "1"); }catch(_){} location.replace(location.pathname + "?v=" + encodeURIComponent(nv) + location.hash); }; return go(); }
    }catch(_){} finally{ if(!nv) pend = false; }
    if(n > 0) setTimeout(() => apply(n - 1), 4000);
  }
  /* 自動で最新に（2026-12-29 代表「他のアプリもできるところは自動で反映」）
     ・公開データ（data.json など）を使うアプリ：公開が変わったら中身を比べ、違えば読み直す
     ・開いた時に1回だけ読むアプリ（ONCE）：3分以上離れて戻った時と、開いたまま5分触っていない時に読み直す
     どちらも、入力中・書きかけの欄がある・何かを開いている間はしない。見ていた位置は戻す */
  const ONCE = /\/(account|auction|dash|ebaymanual|kaidoki|keiei|mercari|seisan|shikin|shime|shohizei|tanamap|tenken|tenki|toreka|teiki|shorui|yushutsu|daicho)\/$/.test(location.pathname);
  const dirty = () => busy() || [...document.querySelectorAll("input,textarea")].some(e => e.offsetParent && !/^(checkbox|radio|button|submit|file|hidden|date|month)$/.test(e.type) && e.value !== e.defaultValue);
  const box = () => document.querySelector("main") || document.scrollingElement;
  const again = () => { if(pend || dirty()) return false; pend = true; try{ sessionStorage.setItem("rekil-live-pos", JSON.stringify([location.pathname, box().scrollTop])); }catch(_){} location.reload(); return true; };
  try{ const p = JSON.parse(sessionStorage.getItem("rekil-live-pos") || "null"); sessionStorage.removeItem("rekil-live-pos"); if(p && p[0] === location.pathname && p[1] > 0) [600, 1500].forEach(t => setTimeout(() => { const b = box(); if(b && b.scrollTop < 5) b.scrollTop = p[1]; }, t)); }catch(_){}
  let touched = Date.now(), away = 0, born = Date.now(); ["pointerdown", "keydown", "wheel", "touchmove"].forEach(n => addEventListener(n, () => { touched = Date.now(); }, {passive:true, capture:true}));
  document.addEventListener("visibilitychange", () => { if(document.visibilityState !== "visible"){ away = Date.now(); return; } if(ONCE && away && Date.now() - away > 18e4) again(); });
  setInterval(() => { if(ONCE && document.visibilityState === "visible" && navigator.onLine && Date.now() - Math.max(touched, born) > 3e5) again(); }, 30000);
  async function data(){ if(!window.caches || /\/home\/$/.test(location.pathname)) return; const U = [...new Set(performance.getEntriesByType("resource").map(e => e.name.split("?")[0]).filter(u => u.startsWith(location.origin) && /\.json$/.test(u) && !/\/(ver|apps|manifest)\.json$/.test(u)))].slice(0, 6);
    for(const u of U){ try{ const o = await caches.match(u), a = o && await o.text(), b = await (await fetch(u + "?v=" + Date.now(), {cache:"no-store"})).text(); if(a && b && a !== b){ const go = () => { if(!again()) setTimeout(go, 3000); }; return go(); } }catch(_){} } }
  const changed = n => { try{ dispatchEvent(new Event("rekil-live")); }catch(_){} apply(n); setTimeout(data, n ? 6000 : 1500); };   // 版を上げない変更（アプリ一覧など）は、この合図で読み直す
  /* 送った版のお知らせ：シール依頼データの id「__live」の行（text＝「コミット番号 ver.json の番号」）。Claude が push の直後に書く。GitHub 側は最大5分古いものを返すので、ここで知る */
  const SIG = "https://script.google.com/macros/s/AKfycbxlUJigxcYkQkaiJFFIUZp_qI4iUULZeaNxlSAq-EJZTxBlhmaqpW0NsBIkpx5djM6X/exec", OK = location.hostname === "shouki1103.github.io" || window.__rekilRawTest;
  const key = () => { try{ return localStorage.getItem("rekil-seal-pass") || localStorage.getItem("rekil-pass") || ""; }catch(_){ return ""; } };
  let used = Date.now(); ["pointerdown", "keydown", "scroll"].forEach(n => addEventListener(n, () => { used = Date.now(); }, {passive:true, capture:true}));
  const ask = v => new Promise(ok => { const c = navigator.serviceWorker && navigator.serviceWorker.controller; if(!c) return ok(false); const ch = new MessageChannel(), t = setTimeout(() => ok(false), 1500); ch.port1.onmessage = () => { clearTimeout(t); ok(true); }; c.postMessage({rekilFast:v}, [ch.port2]); });
  let rest = 0, miss = 0, on = 0, at = 0;
  async function raw(){
    const p = key(); if(!OK || !p || on || document.visibilityState !== "visible" || base === null || Date.now() < rest || Date.now() - at < (Date.now() - used < 6e5 ? 3500 : 14000)) return; on = 1; at = Date.now();
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
    try{ const j = await (await fetch(SIG, {method:"POST", signal:ac.signal, headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({action:"list", pass:p})})).json(); if(!j.ok) throw 0; miss = 0;
      const r = (j.items || []).find(x => x.id === "__live"), m = r && /^([0-9a-f]{40}) (\d{10})$/.exec(r.text); if(m && +m[2] > +base && await ask({sha:m[1], v:m[2]})){ base = m[2]; changed(0); } }
    catch(_){ miss++; rest = Date.now() + Math.min(600, 10 * 2 ** miss) * 1000; }   // 失敗したら間をあける
    finally{ clearTimeout(t); on = 0; }
  }
  async function tick(){
    if(document.visibilityState !== "visible") return;
    try{
      const r = await fetch(VER + "?t=" + Date.now(), {cache:"no-store"}); if(!r.ok) return;
      const v = (await r.json()).v;
      if(base === null){ base = v; raw(); return; }
      if(v !== base && !(+v < +base)){ base = v; changed(5); }   // 元の置き場所で先に新しくした後は、公開の古い番号に戻らない
    }catch(_){}
  }
  tick(); setInterval(tick, 4000); setInterval(raw, 1000);
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible"){ used = Date.now(); tick(); raw(); apply(); } });
  /* 出す場所は画面の下。上に出すと、更新のたびに見出しの時刻・ボタンに重なって「時間が隠れる」（2026-12-29 代表「毎回修正依頼するとズレる」の本当の原因。上に戻さない） */
  try{ if(sessionStorage.getItem("rekil-live-updated")){ sessionStorage.removeItem("rekil-live-updated");
    addEventListener("load", () => { const d = document.createElement("div"); d.textContent = "最新版になりました"; d.style.cssText = "position:fixed;left:50%;bottom:calc(86px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:9999;pointer-events:none;white-space:nowrap;background:#2e7d4f;color:#fff;padding:8px 16px;border-radius:20px;font:600 13px system-ui,sans-serif;box-shadow:0 4px 14px #0007;transition:opacity .4s"; document.body.appendChild(d); setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 500); }, 1800); }); } }catch(_){}
})();
