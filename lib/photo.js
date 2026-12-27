/* ReKiL 共通：写真をきれいなまま・早く送る部品（2026-12-27 代表「他のアプリも画質綺麗に、なるべく処理早く」）
   ・RekilPic.shrink(file, 長い辺, 画質) → {blob, url}　画面にはすぐ url で出す。文字列（data URL）を画面や localStorage に置かない（重い・約5MBで一杯になる）
   ・RekilPic.b64(blob) → 送るときだけ base64 にする
   ・RekilPic.ahead(配列, 同時数, fn) → 同じ順番の Promise の配列。同時に進め、受け取りは元の順番どおり
   ・RekilPic.put / get / del → 送り終わるまで写真をこの端末（IndexedDB）に残す
   ・RekilPic.zoom(先に出す絵, 大きい写真) → 全画面で見る
   保存の大きさは MAX・Q の1か所（長い辺2560px・0.9）。文字を読む出品リストは DOC（3000px） */
(function(){
  if(window.RekilPic) return;
  const MAX = 2560, DOC = 3000, Q = .9;
  /* 元の写真は1枚ずつ開く（スマホで何枚も同時に開くと落ちるため） */
  let chain = Promise.resolve();
  const one = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
  const shrink = (file, max = MAX, q = Q) => one(async () => {
    const u = URL.createObjectURL(file);
    try{
      const im = await new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("画像を読み込めません")); i.src = u; });
      const w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, c.width, c.height);
      const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", q)); c.width = c.height = 1; if(!blob) throw new Error("画像を読み込めません");
      return {blob, url:URL.createObjectURL(blob)};
    }finally{ URL.revokeObjectURL(u); }
  });
  const dataUrl = b => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ng(new Error("画像を読み込めません")); r.readAsDataURL(b); });
  const b64 = async b => (await dataUrl(b)).split(",")[1];
  function ahead(list, n, fn){
    const D = list.map(() => { const d = {}; d.p = new Promise((ok, ng) => { d.ok = ok; d.ng = ng; }); d.p.catch(() => {}); return d; }); let i = 0;
    const work = async () => { while(i < list.length){ const k = i++; try{ D[k].ok(await fn(list[k], k)); }catch(e){ D[k].ng(e); } } };
    for(let k = 0; k < Math.min(n, list.length); k++) work(); return D.map(d => d.p);
  }
  let db = null;
  const open = () => db || (db = new Promise((ok, ng) => { const q = indexedDB.open("rekil-photo", 1); q.onupgradeneeded = () => q.result.createObjectStore("p"); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); }));
  const tx = async (m, f) => { const d = await open(); return new Promise((ok, ng) => { const t = d.transaction("p", m), r = f(t.objectStore("p")); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ng(t.error); }); };
  const put = async (k, blob) => { const buf = await blob.arrayBuffer(); await tx("readwrite", s => s.put({buf, at:Date.now()}, k)); };
  const get = async k => { const x = await tx("readonly", s => s.get(k)); return x ? new Blob([x.buf], {type:"image/jpeg"}) : null; };
  const del = k => tx("readwrite", s => s.delete(k)).catch(() => {});
  function zoom(small, big){
    const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;z-index:98;background:#000e;display:flex;align-items:center;justify-content:center";
    const i = new Image(); i.alt = "写真"; i.referrerPolicy = "no-referrer"; i.style.cssText = "max-width:100%;max-height:100%;min-width:60%;object-fit:contain"; i.src = small || big;
    const x = document.createElement("button"); x.type = "button"; x.textContent = "×"; x.setAttribute("aria-label", "閉じる"); x.style.cssText = "position:absolute;right:12px;top:calc(12px + env(safe-area-inset-top,0px));width:44px;height:44px;border-radius:22px;border:0;background:#fff3;color:#fff;font-size:22px";
    d.append(i, x); d.onclick = () => d.remove(); document.body.append(d);
    if(big && big !== small){ const b = new Image(); b.referrerPolicy = "no-referrer"; b.onload = () => { i.src = b.src; }; b.src = big; }
  }
  window.RekilPic = {MAX, DOC, Q, shrink, dataUrl, b64, ahead, put, get, del, zoom};
})();
