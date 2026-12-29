/* ReKiL 共通：電波が悪くても入力できるようにする
   ・データ側（Apps Script）への保存が送れなかったら、この端末にためて、電波が戻ったら順番に送る
   ・読み込みが失敗したら、前回読み込んだデータを表示する
   ・写真を1枚ずつ送る通信は、ここにはためない（2026-12-24 代表「写真を送信しようとするとずっとローディング」「今後ないようにして」）。
     写真は大きくて端末の置き場所（約5MB・全アプリ共通）がすぐ一杯になり、「送れた」と返しても写真のIDが無いので、アプリが同じ写真を永久に送り続けていた。
     写真はアプリ側が端末に残しているので、送れなかったら失敗と返し、アプリに送り直させる
   ・端末に置けなかった保存を「送れた」と返さない（黙って消えるのを防ぐ） */
(function(){
  if(window.__rekilOffline) return; window.__rekilOffline = true;
  const RO = /^(list|load|summary|history|get|search)$/;
  const DIRECT = /^(photo|pjPhoto|pjSave|mcPhoto|mcSave|requestPhoto|modelPhoto|ocr|issue|assign|print|unprint|sell|humid)$/;   // 番号の発行・印刷もためない（重複を防ぐ。在庫アプリからも出すため）
  const QK = "rekil-offline-queue", CK = "rekil-offline-cache:";
  const of = window.fetch.bind(window);
  const lsg = (k,d) => { try{ const v = localStorage.getItem(k); return v==null ? d : JSON.parse(v); }catch(_){ return d; } };
  const lss = (k,v) => { try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(_){ return false; } };
  /* 読み込みの控えは IndexedDB に置く（2026-12-28。localStorage は全アプリ合わせて約5MBしかなく、控えだけで一杯になって、ほかのアプリの記録が残せなくなったため） */
  const idb = () => idb.p || (idb.p = new Promise((ok, ng) => { const r = indexedDB.open("rekil-offline", 1); r.onupgradeneeded = () => r.result.createObjectStore("c"); r.onsuccess = () => ok(r.result); r.onerror = () => { idb.p = null; ng(r.error); }; }));
  const cGet = async k => { try{ const d = await idb(), v = await new Promise((ok, ng) => { const r = d.transaction("c").objectStore("c").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); }); if(v) return JSON.parse(v); }catch(_){} return lsg(k, null); };
  const cPut = async (k, s) => { try{ (await idb()).transaction("c", "readwrite").objectStore("c").put(s, k); }catch(_){} };
  const isGas = u => /script\.google(usercontent)?\.com\/macros\//.test(u);
  let bar = null;
  function badge(){ const q = lsg(QK, []); if(!document.body) return; if(!bar){ bar = document.createElement("div"); bar.style.cssText = "position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 6px);transform:translateX(-50%);z-index:95;background:#f2a541;color:#14181d;font:700 12px system-ui;padding:4px 12px;border-radius:12px;box-shadow:0 2px 10px #0006;display:none"; bar.onclick = flush; document.body.appendChild(bar); }
    bar.textContent = `送信待ち ${q.length}件（電波が戻ると自動で送ります）`; bar.style.display = q.length ? "block" : "none"; }
  const actOf = b => { try{ return JSON.parse(b).action || ""; }catch(_){ return ""; } };
  const enq = (url, body) => { const q = lsg(QK, []); q.push({url, body, at:Date.now()}); const ok = lss(QK, q); badge(); return ok; };
  /* 前の版でたまった写真を外す（写真は各アプリが端末に残していて、そこから送り直す） */
  { const q = lsg(QK, []), k = q.filter(x => !/^(pjPhoto|mcPhoto)$/.test(actOf(x.body))); if(k.length !== q.length) lss(QK, k); }
  /* 返事が来ないまま止まり続けないように、時間を区切る */
  const post = async x => { const c = new AbortController(), t = setTimeout(() => c.abort(), 90000 + x.body.length / 50); try{ const r = await of(x.url, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:x.body, signal:c.signal}); await r.text(); }finally{ clearTimeout(t); } };
  const resp = obj => new Response(JSON.stringify(obj), {status:200, headers:{"Content-Type":"application/json"}});
  let flushing = false;
  async function flush(){ if(flushing) return; const q = lsg(QK, []); if(!q.length){ badge(); return; } flushing = true;
    try{ while(true){ const cur = lsg(QK, []); if(!cur.length) break; const x = cur[0];
        try{ await post(x); }catch(_){ break; }
        lss(QK, lsg(QK, []).slice(1)); badge(); } }
    finally{ flushing = false; badge(); } }
  window.fetch = async function(input, init){
    const url = typeof input === "string" ? input : input && input.url || "";
    if(!isGas(url) || !init || String(init.method||"GET").toUpperCase() !== "POST") return of(input, init);
    const body = init.body, act = actOf(body);
    if(DIRECT.test(act) || window.__rekilDirect) return of(input, init);   /* __rekilDirect：リストをまるごと保存するアプリ（出品データ）。あとから古い一覧を送り直さないため、ためずにアプリ側で合わせて送る */
    const read = RO.test(act), key = CK + url;
    if(!read && lsg(QK, []).length){ /* 先にたまっている分があれば順番を守るため後ろに並べる */ const put = enq(url, body); flush(); if(put){ const c = await cGet(key); return resp(Object.assign({}, c||{}, {ok:true, queued:true})); } return of(input, init);   /* 端末に置けないときは直接送る（失敗すればアプリが知らせる） */ }
    try{
      const r = await of(input, init);
      if(read && r.ok){ try{ const j = await r.clone().json(); if(j && j.ok){ const s = JSON.stringify(j); if(s.length < 6000000) cPut(key, s); } }catch(_){} }
      return r;
    }catch(err){
      const c = await cGet(key);
      if(read){ if(c) return resp(Object.assign({}, c, {offline:true})); throw err; }
      if(!enq(url, body)) throw err;   /* 端末に置けなかったら、失敗と伝える */
      return resp(Object.assign({}, c||{}, {ok:true, queued:true}));
    }
  };
  addEventListener("online", flush);
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible") flush(); });
  setInterval(()=>{ if(navigator.onLine) flush(); }, 30000);
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", ()=>{ badge(); flush(); }); else { badge(); flush(); }
})();
