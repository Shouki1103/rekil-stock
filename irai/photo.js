/* eBay出品依頼：写真待ち → 写真依頼 → 完了商品（2026-12-23 代表）
   ・依頼一覧の「作成済み」を3つに分ける。状態は保存せず、表示のたびにその場で決める
       写真待ち   … 下書きはできたが、写真がまだ         → 「写真待ち」タブ
       写真依頼中 … 「写真依頼」を押した（未処理／作業中／確認が必要） → 「写真待ち」タブ
       完了商品   … 写真も入った（写真依頼が完了、または結果に【写真済み】の印） → 「依頼一覧」タブ
   ・「写真待ち」タブで商品を押すと詳細が開き、そこで写真・コラージュ・順番を入れて依頼する（2026-12-23 代表）
   ・選んだ写真は端末（IndexedDB）に置き、順番を決めている間に裏で先に送っておく（2026-12-23 代表「すぐ反映・スムーズに・重くならないように」）。
     「写真依頼」を押すと残りだけ送って依頼になる。途中で閉じても、次に開いたとき残りだけ送る。
     写真そのものを書き直すのは写真を足したときだけ。状態・順番・送れた印は軽い控え（localStorage）に置く
     先に送ったあとで外した写真は、id が x で始まる行をいったん作って消すことでドライブからも片付ける（bin）
   ・1商品40枚まで（コラージュ用の写真を多めに入れるため）。データ側は1行24枚までなので、25枚目からは id の末尾に _2 を付けた2行目に入れ、
     読み込むとき1つの依頼にまとめる（merge）。状態・理由は1行目だけを見る。eBayに入れるのは加工後で24枚まで
   ・コラージュ（2026-12-23 代表「コラージュは違うブロックでアップロード」）：1ブロック2〜4枚＝eBayでは1枚。どの写真が組かは note の末尾の
     「〔コラージュ〕{"c":[[写真ID,…],…],"a":[コラージュを何枚目に入れるか（0＝おまかせ）],"o":[1枚ずつの写真を押した順]}」に入れる（データ側に列を足さない）
   ・順番：コラージュは何枚目かを選び、写真は押した順に空いている番号が前から付く（メルカリ写真依頼と同じ）。PJ.todo() の order に並べて出す
   ・サムネ（2026-12-30 代表「アップ付きの1枚目を、絶対1枚目に」）：元の写真とアップの写真を lib/samune.js の枠で決め、note の印に "t":{"b":元の写真ID,"u":アップの写真ID,"x","y","s","o":[サムネだけに使う写真ID]} で入れる。
     あれば必ず1枚目（番号・コラージュは2枚目から）。端末では r.sm＝{b,u,x,y,s}、サムネだけの写真は p.s=1
   ・データは「写真依頼」シート。依頼・登録モデルのデータは変えない（「完了にする」だけ結果の文末に印を足す） */
const PJ = (() => {
  const MAX = 40, ROW = 24, SUB = "_2", CG = 4, OUT = 24, TAG = "〔コラージュ〕", FIN = "【写真済み】";
  let jobs = [], ready = false, recs = [], db = null, target = null, comp = 0, pt = 0, sending = false, again = false;
  const urls = new Map();
  const paint = () => { if(!pt) pt = setTimeout(() => { pt = 0; if((document.activeElement || {}).tagName === "SELECT") return paint(); render(); }, 250); };   /* 写真1枚ごとに一覧を作り直さない */
  const uid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return "p" + Date.now().toString(36) + [...a].map(x => (x % 36).toString(36)).join(""); };
  const ids = j => { try{ const a = JSON.parse(j.photos || "[]"); return Array.isArray(a) ? a : []; }catch(_){ return []; } };
  let raw = [];
  /* 軽い控え：状態・順番・送れた印・残っている写真（写真ごと書き直さない） */
  const K_ORD = "irai-pj-ord", K_BIN = "irai-pj-bin", ls = (k, d) => { try{ return JSON.parse(localStorage.getItem(k) || d); }catch(_){ return JSON.parse(d); } };
  const keepOrd = (r, gone) => { const a = ls(K_ORD, "{}"); if(gone) delete a[r.id]; else a[r.id] = {state:r.state, delOk:r.delOk, join:r.join, ord:r.ord, at:r.at, inn:r.inn, sm:r.sm || null, ks:r.ph.map(p => p.k), fid:Object.fromEntries(r.ph.filter(p => p.fid).map(p => [p.k, p.fid]))};
    try{ localStorage.setItem(K_ORD, JSON.stringify(a)); }catch(_){ if(!gone && r.ph.every(p => p.blob)) keep(r); } };
  const load = (r, o) => { if(o){ const {ks, fid, ...x} = o; Object.assign(r, x); if(ks) r.ph = r.ph.filter(p => ks.includes(p.k)); r.ph.forEach(p => { if(fid && fid[p.k]) p.fid = fid[p.k]; }); } r.ph = r.ph.filter(p => p.blob || p.fid); r.ph.forEach(p => { p.busy = false; }); return norm(r); };
  const norm = r => { r.ph.forEach((p, i) => { if(!p.n) p.n = i + 1; }); r.nn = Math.max(r.nn || 0, ...r.ph.map(p => p.n)); if(!r.at){ r.at = {}; r.inn = {}; const o = r.ord || []; groups(r).forEach(x => { const i = o.findIndex(k => x.ph.some(p => p.k === k)); if(i >= 0) r.at[x.g] = i + 1; }); r.ord = o.filter(k => r.ph.some(p => p.k === k && !p.g)); } return r; };
  const noteOf = j => String(j && j.note || "").split(TAG)[0], tagOf = j => { const t = String(j && j.note || "").split(TAG)[1]; return t ? TAG + t : ""; };
  const single = (o, cs) => o.filter(k => !cs.some(g => g.includes(k)));
  /* 前の書き方（o にコラージュの写真も入っている）は、その順番を「何枚目」に直して読む */
  const metaOf = j => { try{ const have = ids(j), m = JSON.parse(tagOf(j).slice(TAG.length) || "{}"), o = (m.o || []).filter(f => have.includes(f)), c = [], a = [];
    (m.c || []).forEach((g, i) => { g = g.filter(f => have.includes(f)); if(g.length < 2) return; c.push(g); a.push(m.a ? m.a[i] || 0 : o.findIndex(f => g.includes(f)) + 1); });
    const t = m.t && have.includes(m.t.b) && have.includes(m.t.u) ? {...m.t, o:(m.t.o || []).filter(f => have.includes(f))} : null; return {c, a, o:single(o, c), t}; }catch(_){ return {c:[], a:[], o:[], t:null}; } };
  const onlyOf = m => m.t ? m.t.o : [];   /* サムネだけに使う写真 */
  const colOf = j => metaOf(j).c;
  const noteStr = (t, m) => t + (m.c.length || m.o.length || m.t ? TAG + JSON.stringify(m) : "");
  const slots = (n, used) => { const out = []; for(let i = 1; out.length < n; i++) if(!used.includes(i)) out.push(i); return out; };
  /* 何枚目に何を入れるか。空き（null）はClaudeが埋める */
  const orderOf = j => { const {c, a, o, t} = metaOf(j), out = [], sl = slots(o.length, t ? a.concat(1) : a); if(t) out[0] = "サムネ"; o.forEach((f, i) => { out[sl[i] - 1] = f; }); c.forEach((g, i) => { if(a[i]) out[a[i] - 1] = g; }); return Array.from(out, x => x || null); };
  const groups = r => [...new Set(r.ph.map(p => p.g || 0))].filter(Boolean).sort((a, b) => a - b).map(g => ({g, ph:r.ph.filter(p => p.g === g)}));
  const both = j => j.part ? [j.part, j.id] : [j.id];   /* 写真の片付けは2行目から（1行目が完了になったのに2行目の写真だけ残るのを防ぐ） */
  const merge = a => a.filter(j => !j.id.endsWith(SUB) && j.id[0] !== "x").map(j => { const b = a.find(x => x.id === j.id + SUB); if(!b) return j; const p = [...new Set(ids(j).concat(ids(b)))]; return {...j, part:b.id, photos:JSON.stringify(p), count:String(p.length)}; });
  /* 1行目は24枚まで、残りは2行目。送り直しても同じ写真は二重に入らない */
  async function save(r){
    const id = r.join || r.id, has = x => { const j = raw.find(y => y.id === x); return j ? ids(j) : []; }, m = has(id), b = has(id + SUB);
    const add = r.ph.map(p => p.fid).filter(f => !m.includes(f) && !b.includes(f)), n = Math.max(0, ROW - m.length), put = (i, photos) => tries(() => api("pjSave", {rec:{id:i, code:r.code, photos, delOk:r.delOk}}), STOP.concat("network"));
    if(add.length > n) await put(id + SUB, add.slice(n));
    await put(id, add.slice(0, n));
    const g = groups(r).filter(x => x.ph.length > 1), cg = g.map(x => sortBy(x.ph, r.inn[x.g] || [], p => p.k).map(p => p.fid)), at = r.join ? [] : g.map(x => r.at[x.g] || 0);
    const o = r.join ? [] : r.ord.map(k => (r.ph.find(p => p.k === k) || {}).fid).filter(Boolean); const sf = k => (r.ph.find(p => p.k === k) || {}).fid, t = !r.join && RekilSamune.ok(r.sm) && sf(r.sm.b) && sf(r.sm.u) ? {b:sf(r.sm.b), u:sf(r.sm.u), x:r.sm.x, y:r.sm.y, s:r.sm.s, o:r.ph.filter(p => p.s).map(p => p.fid)} : null;
    if(!cg.length && !o.length && !t) return;
    const q = jobs.find(x => x.id === id), was = metaOf(q || {}), w = {c:[], a:[], o:[...new Set(was.o.concat(o))], t:t || was.t};
    was.c.forEach((x, i) => { if(!cg.some(y => y.some(f => x.includes(f)))){ w.c.push(x); w.a.push(was.a[i]); } }); cg.forEach((x, i) => { w.c.push(x); w.a.push(at[i] || 0); });
    await tries(() => api("pjStatus", {id, status:"pending", note:noteStr(noteOf(q), w)}), STOP.concat("network", "not_found"));
  }

  /* ---- 端末の置き場所 ---- */
  const open = () => new Promise(ok => { try{ const q = indexedDB.open("irai-photo", 1); q.onupgradeneeded = () => q.result.createObjectStore("rec", {keyPath:"id"}); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); }catch(_){ ok(null); } });
  const tx = (mode, fn) => new Promise((ok, ng) => { if(!db) return ok(null); const t = db.transaction("rec", mode), r = fn(t.objectStore("rec")); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ng(t.error || new Error("db")); });
  const keep = r => tx("readwrite", s => s.put(r)).catch(() => showErr("この端末に写真を置けませんでした（空き容量不足かもしれません）。画面を閉じずに「写真依頼」を押してください。"));
  const drop = r => { keepOrd(r, true); recs = recs.filter(x => x !== r); r.ph.forEach(p => { const u = urls.get(p.k); if(u){ URL.revokeObjectURL(u); urls.delete(p.k); } }); return tx("readwrite", s => s.delete(r.id)).catch(() => {}); };
  const ready0 = open().then(async d => { db = d; try{ const a = await tx("readonly", s => s.getAll()); const o = ls(K_ORD, "{}"); recs = (a || []).map(r => load(r, o[r.id])).filter(r => r.ph.length).concat(recs); }catch(_){} render(); run(); });

  /* ---- 状態 ---- */
  const byNew = (a, b) => (b.createdAt || "").localeCompare(a.createdAt || "");
  const jobOf = code => jobs.filter(j => j.code === code).sort(byNew)[0];
  const recOf = code => recs.find(r => r.code === code);
  function stage(d){
    const j = jobOf(d.code), r = recOf(d.code);
    if(r && r.state === "send") return "req";
    if(j && j.status !== "done") return "req";
    if(r) return "photo";
    return (j || String(d.result || "").includes(FIN)) ? "fin" : "photo";
  }
  /* 依頼一覧にない番号（アプリを使わずに作った下書き）も同じ一覧に出す */
  function extra(){
    const have = new Set(requests.map(r => r.data.code)), m = new Map();
    jobs.concat(recs).forEach(x => { if(!have.has(x.code)) m.set(x.code, {id:"free-" + safeId(x.code), data:{code:x.code, status:"done", free:true, createdAt:x.createdAt || ""}}); });
    return [...m.values()];
  }
  const errors = () => jobs.filter(j => j.status === "error").length;

  /* ---- 写真を選ぶ ---- */
  /* 画質は絶対に落とさない（2026-12-23 代表）：JPEG・PNG・WebP は縮めず、選んだファイルをそのまま送る。画面に出す小さい写真だけ別に作る。
     そのままでは開けない形式（HEIC など）だけ、大きさはそのままで JPEG に直す */
  async function shrink(file, small){
    let im, u = ""; const asIs = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size < 3e7;
    try{ im = await createImageBitmap(file, asIs ? {resizeWidth:480, resizeQuality:"high"} : {}); }   /* 画面を止めずに読み込む */
    catch(_){ u = URL.createObjectURL(file); im = await new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("img")); i.src = u; }); }
    try{
      const draw = k => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return c; };
      small(draw(Math.min(1, 400 / Math.max(im.width, im.height))).toDataURL("image/jpeg", .8));   /* 一覧用（大きい写真を並べるとスマホが重くなる） */
      if(asIs) return new Blob([await file.arrayBuffer()], {type:file.type});
      const c = draw(1), b = await new Promise(ok => c.toBlob(ok, "image/jpeg", .97)); c.width = c.height = 1; if(!b) throw new Error("img"); return b;
    }finally{ if(im && im.close) im.close(); if(u) URL.revokeObjectURL(u); }
  }
  function pick(code, g = 0){ target = {code, g}; const f = $("pjFile"); f.value = ""; f.click(); }
  /* サムネだけの写真で、もう使っていない物を外す。選んだ写真が外されたら、その側を空にする */
  function tidy(r){ const S = r.sm || {}; r.ph.filter(p => p.s && p.k !== S.b && p.k !== S.u).forEach(p => { if(p.fid) bin([p.fid]); }); r.ph = r.ph.filter(p => !p.s || p.k === S.b || p.k === S.u); }
  function setSm(r, v){ r.sm = v; if(v) Object.keys(r.at).forEach(g => { if(r.at[g] === 1) r.at[g] = 0; }); tidy(r); if(r.ph.length) keepOrd(r); else drop(r); }
  async function add(files){
    if(!target || !files.length) return; ed = null; const code = target.code; let g = target.g, sm = ""; if(/^s[bu2]$/.test(g)){ sm = files.length > 1 ? "2" : g[1]; g = 0; if(files.length > 2) toast("サムネは2枚までです。最初の2枚を入れました"); files = files.slice(0, 2); }
    await ready0;
    const j = jobOf(code), join = j && j.status !== "done" ? j : null;
    let r = recOf(code); if(r && r.state === "send"){ toast("この商品は送信中です。終わってから足してください"); return; }
    if(!r){ r = {id:uid(), code, state:"draft", join:join ? join.id : "", ph:[], nn:0, ord:[], at:{}, inn:{}, createdAt:new Date().toISOString()}; recs.push(r); }
    const room = MAX - (join ? ids(join).length : 0) - r.ph.length;
    if(files.length > room) toast("1商品" + MAX + "枚までです。" + (files.length - Math.max(0, room)) + "枚は入れていません");
    files = files.slice(0, Math.max(0, room)); if(!files.length){ if(!r.ph.length) recs = recs.filter(x => x !== r); return render(); }
    const next = () => Math.max(0, ...r.ph.map(p => p.g || 0)) + 1; if(g === "new") g = next();
    if(g && files.length > CG) toast("4枚ずつ、別のコラージュに分けました");
    /* 枠を先に全部出す（読み込みを待たずに番号も付けられる・依頼も押せる） */
    const todo = files.map(f => { if(g && r.ph.filter(p => p.g === g).length >= CG) g = next(); const p = {k:uid(), n:++r.nn, fid:"", g}; if(sm){ const z = sm !== "2" ? sm : files.length > 1 ? (f === files[0] ? "b" : "u") : r.sm && r.sm.b ? "u" : "b"; p.s = 1; r.sm = {...RekilSamune.DEF, b:"", u:"", ...r.sm, [z]:p.k}; if(sm === "2" && RekilSamune.ok(r.sm)) r.sm.a = 1; tidy(r); } r.ph.push(p); return [f, p]; });
    let ng = 0; comp += todo.length; if(photoOpen()) render(); else openPhoto(code);
    const tile = p => document.querySelector('.pjt[data-k="' + p.k + '"]');
    await Promise.all([0, 1].map(async () => { while(todo.length){ const [f, p] = todo.shift();
      if(r.ph.includes(p)) try{ p.blob = await shrink(f, th => { p.th = th; const c = tile(p); if(c){ c.classList.remove("wait"); const i = new Image(); i.alt = ""; i.src = th; c.prepend(i); } }); run(); }
        catch(_){ ng++; r.ph = r.ph.filter(x => x !== p); r.ord = r.ord.filter(k => k !== p.k); paint(); }
      comp--; upText(); } }));
    if(r.ph.length){ if(recs.includes(r)){ await keep(r); keepOrd(r); } } else await drop(r);
    if(ng) showErr("読み込めない写真が" + ng + "枚ありました（「" + code + "」）。JPEGで選び直してください。");
    if(!comp) render(); run();
  }

  /* ---- 順番 ---- ed：送ったあとの依頼の順番を直している途中（「この順番を保存」で送る） */
  let ed = null;
  const sortBy = (a, seq, key = x => x) => { const n = x => { const i = seq.indexOf(key(x)); return i < 0 ? 999 : i; }; return a.map((x, i) => [x, i]).sort((x, y) => n(x[0]) - n(y[0]) || x[1] - y[1]).map(x => x[0]); };
  const flip = (a, k) => { const i = a.indexOf(k); if(i < 0) a.push(k); else a.splice(i, 1); };
  const edOf = j => { if(ed && ed.id === j.id) return ed; const m = metaOf(j), at = {}; m.a.forEach((n, i) => { at[m.c[i][0]] = n; }); return {id:j.id, c:m.c, t:m.t, ord:[...m.o], at, inn:{}, dirty:false}; };
  function saveOrder(j){
    const e = ed; if(!e) return;
    send(j.id, async () => { await api("list"); const q = jobs.find(x => x.id === j.id); if(!q || !["pending","error"].includes(q.status)){ ed = null; toast("作業が始まっているため、順番は変えられません"); return; }
      await api("pjStatus", {id:q.id, status:q.status, reason:q.reason, note:noteStr(noteOf(q), {c:e.c.map(g => sortBy(g, e.inn[g[0]] || [])), a:e.c.map(g => e.at[g[0]] || 0), o:e.ord, t:RekilSamune.ok(e.t) ? {...e.t, o:(e.t.o || []).filter(f => f === e.t.b || f === e.t.u)} : null})}); ed = null; toast("順番を保存しました"); });
  }

  /* ---- 送る ---- */
  async function call(o){
    const c = new AbortController(), t = setTimeout(() => c.abort(), 240000); let j;
    try{ const res = await fetch(API_URL, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({pass, ...o}), signal:c.signal}); j = await res.json(); }
    catch(e){ throw new ApiError(e.name === "SyntaxError" ? "bad_response" : "network"); } finally{ clearTimeout(t); }
    if(!j.ok){ if(j.error === "passcode") showLock(j.error); throw new ApiError(j.error || "error"); } return j;
  }
  const STOP = ["passcode","passcode_not_set","no_api","unknown_action","too_many","no_photo","already_done"];
  async function tries(fn, stop){ for(let i = 0;; i++){ try{ return await fn(); }catch(e){ if(i >= 2 || stop.includes(e.code)) throw e; await new Promise(r => setTimeout(r, 1200 * (i + 1))); } } }
  const dataUrl = b => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ng; r.readAsDataURL(b); });
  /* 送る写真を順に：依頼を押した商品が先、次に選んだだけの商品（先に送っておく）。同時に4枚まで */
  const PAR = 4; let par = PAR, rt = 0, chain = Promise.resolve();
  const bad = new Set(), next1 = () => { for(const st of ["send", "draft"]) for(const r of recs) if(r.state === st && !bad.has(r.id)){ const p = r.ph.find(p => p.blob && !p.fid && !p.busy); if(p) return [r, p]; } return null; };
  const upText = () => { const e = document.getElementById("pjUp"); if(!e) return; const r = recOf(e.dataset.code); if(!r) return; const n = r.ph.filter(p => p.fid).length; e.textContent = r.ph.some(p => !p.blob && !p.fid) ? "読み込み中…（番号はもう付けられます）" : n < r.ph.length ? "自動で保存・先に送っています " + n + "/" + r.ph.length + "枚" : "✓ 自動で保存しました（一覧に戻っても残ります）"; };
  const fail = (r, e) => { bad.add(r.id); if(e.code === "already_done"){ r.join = ""; keepOrd(r); } if(r.state === "send"){ r.err = e.code === "too_many" ? "写真が" + MAX + "枚を超えています。" : errText(e) + (e.code === "network" ? "この画面を開いておくと、自動で続きから送ります。" : ""); paint(); } };
  const finish = r => { chain = chain.then(async () => { if(!recs.includes(r) || r.state !== "send" || bad.has(r.id) || !r.ph.length || !r.ph.every(p => p.fid)) return; try{ await save(r); await drop(r); paint(); }catch(e){ fail(r, e); } }); return chain; };
  async function run(){
    if(sending){ again = true; return; } if(!pass || !ready) return; sending = true; bad.clear(); let stop = false;
    try{ do{ again = false; recs.forEach(r => { if(r.state === "send") r.err = ""; });
      await Promise.all(Array.from({length:par}, async () => { let x; while(!stop && (x = next1())){ const [r, p] = x; p.busy = true;
        try{ const n = p.n - 1, key = r.id + (Math.floor(n / 99) || ""), fid = (await tries(async () => call({action:"pjPhoto", key, n:n % 99 + 1, photoData:await dataUrl(p.blob)}), STOP.concat("network"))).fileId;
          if(!fid) throw new ApiError("network");   /* 写真のIDが返らなければ「送れた」にしない（2026-12-24 同じ写真を永久に送り続けて「送信中」のまま止まった） */
          if(recs.includes(r) && r.ph.includes(p)){ p.fid = fid; keepOrd(r); if(r.state === "send") paint(); else upText(); } else bin([fid]); }
        catch(e){ if(["network", "passcode"].includes(e.code)) stop = true; if(e.code === "network"){ clearTimeout(rt); rt = setTimeout(() => { if(document.visibilityState === "visible") run(); }, 5000); } fail(r, e); }
        p.busy = false; if(r.state === "send") await finish(r); } }));
      for(const r of recs.filter(r => r.state === "send")) await finish(r);
    }while(again && !stop); par = stop ? 1 : PAR;   /* 電波が弱くて止まったら、次は1枚ずつ送る。全部送れたら4枚ずつに戻す */
      if(!stop) await empty(); }finally{ sending = false; if(recs.some(r => r.state === "send")) paint(); }
  }
  /* 先に送ったあとで外した写真の片付け */
  const bin = fids => { fids = fids.filter(Boolean); if(!fids.length) return; const a = ls(K_BIN, "[]"); for(let i = 0; i < fids.length; i += ROW) a.push({id:"x" + uid(), f:fids.slice(i, i + ROW)}); try{ localStorage.setItem(K_BIN, JSON.stringify(a)); }catch(_){} };
  async function empty(){ for(const b of ls(K_BIN, "[]")){ try{ await call({action:"pjSave", rec:{id:b.id, code:"片付け", photos:b.f}}); await call({action:"pjDelete", ids:[b.id]}); }catch(_){ return; } try{ localStorage.setItem(K_BIN, JSON.stringify(ls(K_BIN, "[]").filter(x => x.id !== b.id))); }catch(_){} } }
  /* eBayに入る枚数（コラージュは1組で1枚）。24枚を超えたら依頼を送らず知らせる（2026-12-23 代表） */
  const outOf = code => { const j = jobOf(code), r = recOf(code), live = j && j.status !== "done" ? j : null;
    return (live ? ids(live).length : 0) + (r ? r.ph.length : 0) + (live ? smN(metaOf(live).t, onlyOf(metaOf(live)).length) : 0) + (r ? smN(r.sm, r.ph.filter(p => p.s).length) : 0) - (live ? colOf(live) : []).concat(r ? groups(r).map(x => x.ph) : []).reduce((n, g) => n + g.length - 1, 0); };
  const smN = (t, only) => (RekilSamune.ok(t) ? 1 : 0) - only;   /* サムネで1枚増え、サムネだけの写真は数えない */
  const overMsg = n => "枚数オーバーしています（" + n + "／" + OUT + "枚）。規定内の枚数にしてください。あと" + (n - OUT) + "枚分、写真を外すかコラージュにまとめてください。";
  const drafts = code => recs.filter(r => r.state === "draft" && r.ph.length && (!code || r.code === code));
  function submit(code){
    let a = drafts(code); if(!a.length) return;
    const over = a.filter(r => outOf(r.code) > OUT); a = a.filter(r => !over.includes(r));
    if(over.length) alert(over.map(r => r.code + "\n" + overMsg(outOf(r.code))).join("\n\n") + (a.length ? "\n\nほかの" + a.length + "商品は依頼しました。" : ""));
    if(!a.length) return;
    const half = a.find(r => r.sm && !RekilSamune.ok(r.sm)); if(half){ alert(half.code + "\nサムネの写真がまだそろっていません。①元の写真と②アップの写真を両方選ぶか、「やめる」を押してください。"); return; }
    if(!ready){ showErr("写真依頼は、データ側の準備がまだ終わっていないため送れません。選んだ写真はこの端末に残っています。"); toast("まだ送れません"); return; }
    a.forEach(r => { r.state = "send"; r.delOk = true;   /* 下書きに入れ終わったら、ドライブの控えは自動でゴミ箱へ（2026-12-23 代表「自動削除にして全て」） */
       keepOrd(r); });
    showErr(""); toast(a.length > 1 ? a.length + "商品の写真を依頼しました" : a[0].code + " の写真を依頼しました" + (comp ? "。読み込みが終わるまで画面は開いたままにしてください" : "")); if(code) closePhoto(); render(); run();
  }

  /* ---- 表示 ---- */
  const btn = (t, cls, fn) => { const b = el("button", "btn small " + cls, t); b.type = "button"; b.onclick = fn; return b; };
  const tappable = (c, fn, no) => { c.classList.add("tap"); c.tabIndex = 0; c.setAttribute("role", "button"); c.setAttribute("aria-label", no ? no + "番。押すと番号を外す" : "次の番号を付ける"); c.onclick = fn; c.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); fn(); } }; };
  const LB = {pending:"未処理", working:"作業中", error:"確認が必要"};
  function thumbs(list){ const g = el("div", "pjg"); list.forEach(x => { const c = el("div", "pjt"); if(x.k) c.dataset.k = x.k; if(x.src){ const i = new Image(); i.alt = ""; i.loading = "lazy"; i.decoding = "async"; i.referrerPolicy = "no-referrer"; i.src = x.src; c.append(i); } else c.classList.add("wait");
    if(x.del){ const b = el("button", null, "×"); b.type = "button"; b.setAttribute("aria-label", "この写真を外す"); b.onclick = e => { e.stopPropagation(); x.del(); }; c.append(b); } if(x.ok) c.append(el("span", "ok", "✓")); if(x.no) c.append(el("span", "no", x.no)); if(x.tap) tappable(c, x.tap, x.no); g.append(c); }); return g; }
  const POS = {2:"1 左　2 右", 3:"1 左　2 右上　3 右下", 4:"1 左上　2 右上　3 左下　4 右下"};
  const drv = f => "https://drive.google.com/thumbnail?id=" + encodeURIComponent(f) + "&sz=w400";
  const send = (id, fn) => act(() => tries(fn, STOP.concat("network", "not_found"))).finally(() => render());
  /* 写真の枠：V＝{one:[{k,src,ok,del}], col:[{id, list, more}], ord, at, inn, edit, save} */
  function boxes(B, V){
    const real = V.col.filter(c => c.list.length > 1), used = (V.sm ? [1] : []).concat(real.map(c => V.at[c.id] || 0).filter(Boolean)), sl = slots(V.ord.length, used), hit = fn => V.edit ? () => { fn(); V.save(); render(); } : null;
    const A = el("div", "pjc one"); A.append(el("b", null, "1枚ずつ入れる写真" + (V.one.length ? "（" + V.one.length + "枚）" : "")));
    if(V.one.length) A.append(thumbs(V.one.map(x => { const i = V.ord.indexOf(x.k); return {...x, no:i < 0 ? 0 : sl[i], tap:hit(() => flip(V.ord, x.k))}; })));
    if(V.add) A.append(V.add); if(V.one.length || V.add) B.append(A);
    V.col.forEach((c, i) => { const n = c.list.length, C = el("div", "pjc"), inn = V.inn[c.id] = V.inn[c.id] || [];
      C.append(el("b", null, "コラージュ" + (V.base + i + 1) + (n > 1 ? "（" + n + "枚 → 1枚）" : "（1枚だけなので、ふつうの写真になります）")));
      if(n > 1){ const L = el("label", "pjat", "何枚目に入れる？"), S = document.createElement("select"), at = V.at[c.id] || 0; S.append(new Option("おまかせ", 0)); for(let k = 1; k <= OUT; k++){ const o = new Option(k + "枚目", k); o.disabled = k !== at && used.includes(k); S.append(o); }
        S.value = at; S.disabled = !V.edit; if(at) S.classList.add("on"); S.onchange = () => { S.blur(); V.at[c.id] = +S.value; V.save(); render(); }; L.append(S); C.append(L); }
      C.append(thumbs(c.list.map(x => ({...x, no:inn.indexOf(x.k) + 1, tap:n > 1 ? hit(() => flip(inn, x.k)) : null}))));
      if(n > 1 && V.edit) C.append(el("span", "note", "中の並び（押した順）：" + POS[n])); if(c.more) C.append(c.more); B.append(C); });
  }
  /* 詳細の画面（写真待ち・写真依頼中）と、完了商品の写真の行 */
  function block(d, s){
    const B = el("div", "pjb"), row = el("div", "row"), j = jobOf(d.code), r = recOf(d.code), live = j && j.status !== "done" ? j : null, S = r && r.state === "send"; let SM = null;   /* サムネの枠は「コラージュを追加」の下に置く（2026-12-30 代表） */
    const total = (live ? ids(live).length : 0) + (r ? r.ph.length : 0), can = s !== "fin" && !S && !(live && live.status === "working"), room = can && total < MAX;
    const addOne = () => { const b = btn(total ? "＋ 写真を足す" : "＋ 写真をまとめて選ぶ", "ghost pjadd", () => pick(d.code)); return b; };
    if(s === "photo" && !total) B.append(el("p", "note", "写真は順番バラバラでまとめて選べます（1商品" + MAX + "枚まで）。底の角4枚など、1枚にまとめたい写真は「コラージュを追加」から1組ずつ選びます。依頼のときの1枚目の写真は区別用なので、eBayには入りません。"));
    if(live && !S){
      const h = el("div", "pjs " + live.status); h.append(el("b", null, LB[live.status] || live.status), document.createTextNode("　写真" + ids(live).length + "枚")); B.append(h);
      if(live.status === "error") B.append(el("div", "pjerr", live.reason || "理由の記録がありません"));
      const e = edOf(live), inC = new Set(e.c.flat()), edit = !r && live.status !== "working", it = f => ({k:f, src:drv(f)});
      boxes(B, {one:ids(live).filter(f => !inC.has(f) && !(e.t && (e.t.o || []).includes(f))).map(it), sm:e.t, col:e.c.map(g => ({id:g[0], list:g.map(it)})), ord:e.ord, at:e.at, inn:e.inn, base:0, edit, save:() => { e.dirty = true; ed = e; }, add:room && !r ? addOne() : null});
      if(!r) SM = (RekilSamune.box({v:e.t, edit, list:ids(live).map(it), change:t => { e.t = t; if(t) Object.keys(e.at).forEach(g => { if(e.at[g] === 1) e.at[g] = 0; }); e.dirty = true; ed = e; render(); }}));
      if(e.dirty && edit){ const q = el("div", "row"); q.append(btn("この順番を保存", "", () => saveOrder(live)), btn("やめる", "ghost", () => { ed = null; render(); })); B.append(q); }
    }
    if(r){
      const sent = r.ph.filter(p => p.fid).length;
      B.append(el("div", "pjs " + (S ? "working" : ""), S ? (r.err ? "送れていません（" + sent + "/" + r.ph.length + "枚）" : "送信中 " + sent + "/" + r.ph.length + "枚") : (live ? "足す写真 " : "選んだ写真 ") + r.ph.length + "枚"));
      if(!S){ const u = el("div", "meta"); u.id = "pjUp"; u.dataset.code = d.code; B.append(u); setTimeout(upText, 0);
        const top = el("div", "row"), no = btn("番号を全部消す", "ghost", () => { r.ord = []; r.at = {}; r.inn = {}; keepOrd(r); render(); });   /* 上に置く（2026-12-23 代表） */
        no.disabled = !r.ord.length && !Object.values(r.at).some(Boolean) && !Object.values(r.inn).some(a => a.length);
        top.append(btn("選んだ写真を全部外す", "ghost", () => confirmDelete(top, () => { bin(r.ph.map(p => p.fid)); drop(r); render(); run(); }))); if(!live) top.append(no); B.append(top); }
      if(r.err) B.append(el("div", "pjerr", r.err));
      const it = p => { if(!p.th && p.blob && !urls.has(p.k)) urls.set(p.k, URL.createObjectURL(p.blob)); return {k:p.k, src:p.th || urls.get(p.k), ok:S && p.fid, del:S ? null : () => {
        r.ph = r.ph.filter(x => x !== p); r.ord = r.ord.filter(k => k !== p.k); if(p.g){ r.inn[p.g] = (r.inn[p.g] || []).filter(k => k !== p.k); if(!r.ph.some(x => x.g === p.g)) delete r.at[p.g]; }
        if(urls.has(p.k)){ URL.revokeObjectURL(urls.get(p.k)); urls.delete(p.k); } if(p.fid) bin([p.fid]); if(r.sm){ ["b", "u"].forEach(s => { if(r.sm[s] === p.k) r.sm[s] = ""; }); tidy(r); } if(r.ph.length) keepOrd(r); else drop(r); render(); run(); }}; };
      boxes(B, {one:r.ph.filter(p => !p.g && !p.s).map(it), sm:r.sm, col:groups(r).map(x => ({id:x.g, list:x.ph.map(it), more:!S && x.ph.length < CG && total < MAX ? btn("このコラージュに足す（あと" + (CG - x.ph.length) + "枚まで）", "ghost", () => pick(d.code, x.g)) : null})),
        ord:r.ord, at:r.at, inn:r.inn, base:live ? colOf(live).length : 0, edit:!S && !live, save:() => keepOrd(r), add:room ? addOne() : null});
      if(!live || r.sm) SM = (RekilSamune.box({v:r.sm, edit:!S && !live, list:r.ph.map(it), upload:total < MAX ? s => pick(d.code, "s" + s) : null, change:v => { setSm(r, v); render(); run(); }}));
      if(live && !S) B.append(el("p", "note", "足した写真も、Claudeが正しい順番に並べて入れます。"));
      if(r.err) row.append(btn("送り直す", "", () => run()));
    }
    if(can && !total) B.append(addOne());
    if(can && !r && !live) SM = RekilSamune.box({v:null, edit:true, list:[], upload:z => pick(d.code, "s" + z), change(){}});   /* 写真がまだ無くても、サムネから先に選べる */
    if(room) B.append(btn("＋ コラージュを追加（2〜4枚を1枚に）", "ghost pjadd", () => pick(d.code, "new")));
    if(SM) B.append(SM);
    if(can && total){ const out = outOf(d.code);;
      B.append(el("div", out > OUT ? "pjerr" : "meta", "eBayに入る枚数：" + out + "／" + OUT + "枚"));
      if(!(live && r)) B.append(el("p", "note", "順番はそのままで大丈夫です。Claudeが出品中の商品と同じ順番に並べ直して入れます。場所を決めたい写真があるときだけ、押して番号を付けてください（" + ((r && r.sm) || (live && metaOf(live).t) ? "1枚目はサムネなので2番から" : "1番がメイン写真") + "。もう一度押すと外れます）。")); }
    if(live && live.status === "error" && !r) row.append(btn("このまま進める", "ghost", () => send(live.id, () => api("pjStatus", {id:live.id, status:"pending", note:"このまま進めてOK：" + live.reason + tagOf(live)}))));
    if(live && live.status !== "working" && !r) row.append(btn("写真依頼を取り消す", "danger", () => confirmDelete(row, () => send(live.id, () => api("pjDelete", {ids:both(live)})))));
    if(s === "photo" && !r && !d.free) row.append(btn("写真は入れ済み（完了にする）", "ghost", () => { closePhoto(); mark([d], true); }));
    if(s === "fin"){
      if(j){ B.append(el("div", "meta", "写真：" + (j.result || "入れました") + (j.doneAt ? "（" + new Date(j.doneAt).toLocaleDateString("ja-JP") + "）" : "")));
        if(ids(j).length) row.append(btn("ドライブの写真を削除（" + ids(j).length + "枚）", "danger", () => confirmDelete(row, () => send(j.id, () => api("pjClean", {ids:both(j)})))));
        row.append(btn("写真を入れ直す", "ghost", () => pick(d.code)));
        if(d.free) row.append(btn("記録を消す", "danger", () => confirmDelete(row, () => send(j.id, () => api("pjDelete", {ids:jobs.filter(x => x.code === d.code).flatMap(both)})))));
      }else row.append(btn("写真待ちに戻す", "ghost", () => mark([d], false)));
    }
    if(row.children.length) B.append(row); return B;
  }
  /* 写真待ちの一覧の1行に出す言葉 */
  function line(d){
    const j = jobOf(d.code), r = recOf(d.code), n = r ? r.ph.length : 0, out = outOf(d.code);
    if(out > OUT && !(r && r.state === "send") && !(j && j.status === "working")) return ["err", "枚数オーバー（" + out + "／" + OUT + "枚）。規定内の枚数にしてください"];
    if(r && r.state === "send") return r.err ? ["err", "送れていません：" + r.err] : ["go", "送信中 " + r.ph.filter(p => p.fid).length + "/" + n + "枚"];
    if(j && j.status === "error") return ["err", "確認が必要：" + (j.reason || "")];
    if(j && j.status !== "done") return ["go", LB[j.status] + "　写真" + ids(j).length + "枚" + (n ? "（まだ送っていない写真" + n + "枚）" : "")];
    return n ? ["go", "選んだ写真" + n + "枚（まだ依頼していません）"] : ["", "写真を入れる"];
  }
  const isErr = d => line(d)[0] === "err";
  /* 「完了にする」：結果の文末に印を足す（外すときは消す）。押した瞬間に反映し、送信は裏で */
  async function mark(ds, on){
    const want = d => String(d.result || "").split(FIN).join("") + (on ? FIN : ""), g = new Map(), bak = new Map();
    ds.forEach(d => { const w = want(d); bak.set(d.code, d.result); if(!g.has(w)) g.set(w, []); g.get(w).push(safeId(d.code)); d.result = w; });
    render(); toast(ds.length + "件を" + (on ? "完了商品に移しました" : "写真待ちに戻しました"));
    try{ for(const [w, all] of g) for(let i = 0; i < all.length; i += 15) await tries(() => call({action:"setStatus", ids:all.slice(i, i + 15), status:"done", result:w}), STOP.concat("network", "not_found")); }
    catch(e){ requests.forEach(r => { if(bak.has(r.data.code)) r.data.result = bak.get(r.data.code); }); render(); showErr("一部を移せませんでした。" + errText(e)); }
    refresh();
  }
  function draw(fl, code){
    $("pjTop").hidden = !!code || !(photoMode && fl === "photo");
    $("pjNote").textContent = "下書きができて、写真を待っている商品です。商品を押すと、写真と順番を入れる画面が開きます。";
    $("pjCopyNote").hidden = !!code || !(photoMode && fl === "req");
    const a = drafts(code), B = $("pjBar"); B.hidden = !photoMode || !a.length; B.replaceChildren(); if(!a.length) return;
    const n = a.reduce((s, r) => s + r.ph.length, 0), b = el("button", "btn", code ? "この商品を写真依頼する（" + n + "枚）" : "まとめて写真依頼（" + a.length + "商品・" + n + "枚）"); b.type = "button"; b.onclick = () => submit(code); if(code && outOf(code) > OUT) B.append(el("div", "pjerr", overMsg(outOf(code)))); B.append(b);
  }
  $("pjFile").addEventListener("change", e => add([...e.target.files]));
  window.rekilCanReload = () => !comp && !sending && !photoOpen();   /* 詳細を開いている間は読み直さない */
  setInterval(() => { if(document.visibilityState === "visible" && !sending && recs.some(r => r.state === "send" || r.ph.some(p => p.blob && !p.fid))) run(); }, 30000);   /* 送れなかった分は自動でやり直す */
  addEventListener("online", run); document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") run(); });
  return {
    take(j){ ready = Array.isArray(j.photoJobs); raw = j.photoJobs || []; jobs = merge(raw); if(ready) setTimeout(run, 0); },
    stage, extra, errors, paint, block, line, isErr, draw, over:code => drafts(code).length && outOf(code) > OUT ? overMsg(outOf(code)) : "", leave(){ ed = null; }, mark, isReady:() => ready,
    /* Claude用（PCのChromeのこの画面で使う）：未処理の一覧／状態の変更。例 await PJ.set("id","done",{result:"12枚入れました"}) */
    todo:() => jobs.filter(j => j.status === "pending" || j.status === "working").sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "")).map(j => ({id:j.id, code:j.code, status:j.status, note:noteOf(j), result:j.result, photos:ids(j), collage:colOf(j), order:orderOf(j), samune:metaOf(j).t})),
    async set(id, status, o = {}){ const q = jobs.find(x => x.id === id);
      if(q && q.part && status === "done") await tries(() => api("pjStatus", {id:q.part, status}), STOP.concat("network", "not_found"));
      await tries(() => api("pjStatus", {id, status, ...o}), STOP.concat("network", "not_found")); let j = jobs.find(x => x.id === id);
      if(j && status === "done" && ids(j).length) await tries(() => api("pjClean", {ids:both(j)}), STOP.concat("network", "not_found"));   /* 前に「残す」で送った依頼も片付ける */
      j = jobs.find(x => x.id === id); return j ? j.code + "：" + j.status : "なし"; }
  };
})();
