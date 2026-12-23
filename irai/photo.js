/* eBay出品依頼：写真待ち → 写真依頼 → 完了商品（2026-12-23 代表）
   ・依頼一覧の「作成済み」を3つに分ける。状態は保存せず、表示のたびにその場で決める
       写真待ち   … 下書きはできたが、写真がまだ
       写真依頼中 … 「写真依頼」を押した（未処理／作業中／確認が必要）
       完了商品   … 写真も入った（写真依頼が完了、または結果に【写真済み】の印）
   ・選んだ写真は端末（IndexedDB）に置き、「写真依頼」で裏から送る。途中で閉じても、次に開いたとき残りだけ送る
   ・1商品40枚まで（コラージュ用の写真を多めに入れるため）。データ側は1行24枚までなので、25枚目からは id の末尾に _2 を付けた2行目に入れ、
     読み込むとき1つの依頼にまとめる（merge）。状態・理由は1行目だけを見る。eBayに入れるのは加工後で24枚まで
   ・コラージュ（2026-12-23 代表「コラージュは違うブロックでアップロード」）：1ブロック2〜4枚＝eBayでは1枚。どの写真が組かは note の末尾の
     「〔コラージュ〕{"c":[[写真ID,…],…],"o":[写真ID,…]}」に入れる（データ側に列を足さない）。PJ.todo() では collage・order に出る
   ・順番（2026-12-23 代表「順番も選択できるように、コラージュ含め」）：押した順に番号。o は番号順の写真ID（コラージュは組の中のどれか1枚）。番号なしは後ろ
   ・データは「写真依頼」シート。依頼・登録モデルのデータは変えない（「完了にする」だけ結果の文末に印を足す） */
const PJ = (() => {
  const MAX = 40, ROW = 24, SUB = "_2", CG = 4, OUT = 24, TAG = "〔コラージュ〕", SIDE = 2400, FIN = "【写真済み】", K_DEL = "irai-pj-del";
  let jobs = [], ready = false, recs = [], db = null, target = null, comp = 0, pt = 0, sending = false, bar = "";
  const urls = new Map();
  const paint = () => { if(!pt) pt = setTimeout(() => { pt = 0; render(); }, 250); };   /* 写真1枚ごとに一覧を作り直さない */
  const uid = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return "p" + Date.now().toString(36) + [...a].map(x => (x % 36).toString(36)).join(""); };
  const ids = j => { try{ const a = JSON.parse(j.photos || "[]"); return Array.isArray(a) ? a : []; }catch(_){ return []; } };
  let raw = [];
  const noteOf = j => String(j && j.note || "").split(TAG)[0], tagOf = j => { const t = String(j && j.note || "").split(TAG)[1]; return t ? TAG + t : ""; };
  const metaOf = j => { try{ const have = ids(j), a = JSON.parse(tagOf(j).slice(TAG.length) || "{}"); return {c:(a.c || []).map(g => g.filter(f => have.includes(f))).filter(g => g.length > 1), o:(a.o || []).filter(f => have.includes(f))}; }catch(_){ return {c:[], o:[]}; } };
  const colOf = j => metaOf(j).c, noteStr = (t, c, o) => t + (c.length || o.length ? TAG + JSON.stringify({c, o}) : "");
  const orderOf = j => { const {c, o} = metaOf(j), used = new Set(), out = []; o.forEach(f => { if(used.has(f)) return; const g = c.find(x => x.includes(f)); (g || [f]).forEach(x => used.add(x)); out.push(g || f); }); return out; };
  const groups = r => [...new Set(r.ph.map(p => p.g || 0))].filter(Boolean).sort((a, b) => a - b).map(g => ({g, ph:r.ph.filter(p => p.g === g)}));
  const both = j => j.part ? [j.part, j.id] : [j.id];   /* 写真の片付けは2行目から（1行目が完了になったのに2行目の写真だけ残るのを防ぐ） */
  const merge = a => a.filter(j => !j.id.endsWith(SUB)).map(j => { const b = a.find(x => x.id === j.id + SUB); if(!b) return j; const p = [...new Set(ids(j).concat(ids(b)))]; return {...j, part:b.id, photos:JSON.stringify(p), count:String(p.length)}; });
  /* 1行目は24枚まで、残りは2行目。送り直しても同じ写真は二重に入らない */
  async function save(r){
    const id = r.join || r.id, has = x => { const j = raw.find(y => y.id === x); return j ? ids(j) : []; }, m = has(id), b = has(id + SUB);
    const add = r.ph.map(p => p.fid).filter(f => !m.includes(f) && !b.includes(f)), n = Math.max(0, ROW - m.length), put = (i, photos) => tries(() => api("pjSave", {rec:{id:i, code:r.code, photos, delOk:r.delOk}}), STOP.concat("network"));
    if(add.length > n) await put(id + SUB, add.slice(n));
    await put(id, add.slice(0, n));
    const cg = groups(r).filter(x => x.ph.length > 1).map(x => x.ph.map(p => p.fid)); const o = (r.ord || []).map(k => (r.ph.find(p => p.k === k) || {}).fid).filter(Boolean); if(!cg.length && !o.length) return;
    const q = jobs.find(x => x.id === id), was = metaOf(q || {}), old = was.c.filter(a => !cg.some(b => b.some(f => a.includes(f))));
    await tries(() => api("pjStatus", {id, status:"pending", note:noteStr(noteOf(q), old.concat(cg), [...new Set(was.o.concat(o))])}), STOP.concat("network", "not_found"));
  }
  const getDel = () => { try{ return localStorage.getItem(K_DEL); }catch(_){ return null; } };
  const setDel = v => { try{ localStorage.setItem(K_DEL, v); }catch(_){} };

  /* ---- 端末の置き場所 ---- */
  const open = () => new Promise(ok => { try{ const q = indexedDB.open("irai-photo", 1); q.onupgradeneeded = () => q.result.createObjectStore("rec", {keyPath:"id"}); q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null); }catch(_){ ok(null); } });
  const tx = (mode, fn) => new Promise((ok, ng) => { if(!db) return ok(null); const t = db.transaction("rec", mode), r = fn(t.objectStore("rec")); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ng(t.error || new Error("db")); });
  const keep = r => tx("readwrite", s => s.put(r)).catch(() => showErr("この端末に写真を置けませんでした（空き容量不足かもしれません）。画面を閉じずに「写真依頼」を押してください。"));
  const drop = r => { recs = recs.filter(x => x !== r); r.ph.forEach(p => { const u = urls.get(p.k); if(u){ URL.revokeObjectURL(u); urls.delete(p.k); } }); return tx("readwrite", s => s.delete(r.id)).catch(() => {}); };
  const ready0 = open().then(async d => { db = d; try{ const a = await tx("readonly", s => s.getAll()); recs = (a || []).concat(recs); }catch(_){} render(); run(); });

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
  async function shrink(file){
    const u = URL.createObjectURL(file);
    try{
      const im = await new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error("img")); i.src = u; });
      const s = Math.min(1, SIDE / Math.max(im.width, im.height)), c = document.createElement("canvas");
      c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
      const b = await new Promise(ok => c.toBlob(ok, "image/jpeg", .87)); if(!b) throw new Error("img");
      const k = 160 / Math.max(c.width, c.height), m = document.createElement("canvas"); m.width = Math.max(1, Math.round(c.width * k)); m.height = Math.max(1, Math.round(c.height * k));
      m.getContext("2d").drawImage(c, 0, 0, m.width, m.height); c.width = c.height = 1; return {blob:b, th:m.toDataURL("image/jpeg", .7)};   /* th＝一覧用の小さい写真（大きい写真を並べるとスマホが重くなる） */
    }finally{ URL.revokeObjectURL(u); }
  }
  function pick(code, g = 0){ target = {code, g}; const f = $("pjFile"); f.value = ""; f.click(); }
  async function add(files){
    if(!target || !files.length) return; const code = target.code; let g = target.g;
    await ready0;
    const j = jobOf(code), join = j && j.status !== "done" ? j : null;
    let r = recOf(code); if(r && r.state === "send"){ toast("この商品は送信中です。終わってから足してください"); return; }
    if(!r){ r = {id:uid(), code, state:"draft", join:join ? join.id : "", ph:[], createdAt:new Date().toISOString()}; recs.push(r); }
    const room = MAX - (join ? ids(join).length : 0) - r.ph.length;
    if(files.length > room) toast("1商品" + MAX + "枚までです。" + (files.length - Math.max(0, room)) + "枚は入れていません");
    let ng = 0; files = files.slice(0, Math.max(0, room)); comp += files.length; render();
    const next = () => Math.max(0, ...r.ph.map(p => p.g || 0)) + 1; if(g === "new") g = next();
    if(g && files.length > CG) toast("4枚ずつ、別のコラージュに分けました");
    for(const f of files){ try{ const x = await shrink(f); if(g && r.ph.filter(p => p.g === g).length >= CG) g = next(); r.ph.push({k:uid(), ...x, fid:"", g}); }catch(_){ ng++; } comp--; paint(); }
    if(r.ph.length) await keep(r); else recs = recs.filter(x => x !== r);
    if(ng) showErr("読み込めない写真が" + ng + "枚ありました（「" + code + "」）。JPEGで選び直してください。");
    render();
  }

  /* ---- 順番（押した順に番号） ---- ord：{code, src:"r"端末の写真／"j"送った依頼, grp:組の中だけ並べるとき その組の写真, seq:押した順} */
  let ord = null;
  const at = (seq, ks) => seq.findIndex(k => ks.includes(k)) + 1;
  const tap = ks => { const i = at(ord.seq, ks); if(i) ord.seq.splice(i - 1, 1); else ord.seq.push(ks[0]); render(); };
  const sortBy = (a, seq, key = x => x) => { const n = x => { const i = seq.indexOf(key(x)); return i < 0 ? 999 : i; }; return a.map((x, i) => [x, i]).sort((x, y) => n(x[0]) - n(y[0]) || x[1] - y[1]).map(x => x[0]); };
  function decide(){
    const o = ord; ord = null; if(!o) return;
    if(o.src === "r"){ const r = recOf(o.code); if(!r || r.state === "send") return render();
      if(o.grp){ const a = sortBy(r.ph.filter(p => o.grp.includes(p.k)), o.seq, p => p.k); r.ph = r.ph.map(p => o.grp.includes(p.k) ? a.shift() : p); } else r.ord = o.seq;
      keep(r); render(); return; }
    const j = jobOf(o.code); if(!j) return render();
    send(j.id, async () => { await api("list"); const q = jobs.find(x => x.id === j.id); if(!q || !["pending","error"].includes(q.status)){ toast("作業が始まっているため、順番は変えられません"); return; }
      const m = metaOf(q), c = o.grp ? m.c.map(g => g.some(f => o.grp.includes(f)) ? sortBy(g, o.seq) : g) : m.c;
      await api("pjStatus", {id:q.id, status:q.status, reason:q.reason, note:noteStr(noteOf(q), c, o.grp ? m.o : o.seq)}); toast("順番を保存しました"); });
  }

  /* ---- 送る ---- */
  async function call(o){
    const c = new AbortController(), t = setTimeout(() => c.abort(), 90000); let j;
    try{ const res = await fetch(API_URL, {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({pass, ...o}), signal:c.signal}); j = await res.json(); }
    catch(e){ throw new ApiError(e.name === "SyntaxError" ? "bad_response" : "network"); } finally{ clearTimeout(t); }
    if(!j.ok){ if(j.error === "passcode") showLock(j.error); throw new ApiError(j.error || "error"); } return j;
  }
  const STOP = ["passcode","passcode_not_set","no_api","unknown_action","too_many","no_photo","already_done"];
  async function tries(fn, stop){ for(let i = 0;; i++){ try{ return await fn(); }catch(e){ if(i >= 2 || stop.includes(e.code)) throw e; await new Promise(r => setTimeout(r, 1200 * (i + 1))); } } }
  const dataUrl = b => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ng; r.readAsDataURL(b); });
  async function run(){
    if(sending || !pass || !ready) return; sending = true;
    try{
      for(const r of recs.filter(x => x.state === "send")){
        try{
          r.err = "";
          const left = r.ph.map((p, i) => [p, i + 1]).filter(x => !x[0].fid); let bad = null;
          await Promise.all([0,1,2].map(async () => { while(left.length && !bad){ const [p, n] = left.shift();
            try{ p.fid = (await tries(async () => call({action:"pjPhoto", key:r.id, n, photoData:await dataUrl(p.blob)}), STOP.concat("network"))).fileId; await keep(r); paint(); }catch(e){ bad = e; } } }));
          if(bad) throw bad;
          await save(r);
          await drop(r);
        }catch(e){ if(e.code === "already_done"){ r.join = ""; keep(r); } r.err = e.code === "too_many" ? "写真が" + MAX + "枚を超えています。" : errText(e); render(); if(["network","passcode"].includes(e.code)) break; }
      }
    }finally{ sending = false; render(); }
  }
  const drafts = () => recs.filter(r => r.state === "draft" && r.ph.length);
  function submit(){
    if(comp){ toast("写真を読み込み中です。少し待ってください"); return; }
    if(ord && ord.src === "r") decide();
    const a = drafts(); if(!a.length) return;
    if(!ready){ showErr("写真依頼は、データ側の準備がまだ終わっていないため送れません。選んだ写真はこの端末に残っています。"); toast("まだ送れません"); return; }
    if(getDel() === null){ bar = "ask"; render(); return; }
    a.forEach(r => { r.state = "send"; r.delOk = getDel() === "1"; keep(r); });
    showErr(""); toast(a.length + "商品の写真を依頼しました"); render(); run();
  }

  /* ---- 表示 ---- */
  const btn = (t, cls, fn) => { const b = el("button", "btn small " + cls, t); b.type = "button"; b.onclick = fn; return b; };
  const tappable = (c, fn, no) => { c.classList.add("tap"); c.tabIndex = 0; c.setAttribute("role", "button"); c.setAttribute("aria-label", no ? no + "番目。押すと番号を外す" : "次の番号を付ける"); c.onclick = fn; c.onkeydown = e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); fn(); } }; };
  const LB = {pending:"未処理", working:"作業中", error:"確認が必要"};
  function thumbs(list){ const g = el("div", "pjg"); list.forEach(x => { const c = el("div", "pjt"), i = new Image(); i.alt = ""; i.loading = "lazy"; i.referrerPolicy = "no-referrer"; i.src = x.src; c.append(i);
    if(x.del){ const b = el("button", null, "×"); b.type = "button"; b.setAttribute("aria-label", "この写真を外す"); b.onclick = x.del; c.append(b); } if(x.ok) c.append(el("span", "ok", "✓")); if(x.no) c.append(el("span", "no", x.no)); if(x.tap) tappable(c, x.tap, x.no); g.append(c); }); return g; }
  function cbox(t, list, no, fn){ const c = el("div", "pjc"), h = el("b", null, t); if(no) h.prepend(el("span", "no", no)); c.append(h, thumbs(list)); if(fn) tappable(c, fn, no); return c; }
  const POS = {2:"左 → 右", 3:"左 → 右上 → 右下", 4:"左上 → 右上 → 左下 → 右下"};
  const drv = f => "https://drive.google.com/thumbnail?id=" + encodeURIComponent(f) + "&sz=w200";
  const send = (id, fn) => act(() => tries(fn, STOP.concat("network", "not_found"))).finally(() => render());
  function block(d, s){
    const B = el("div", "pjb"), row = el("div", "row"), j = jobOf(d.code), r = recOf(d.code), live = j && j.status !== "done" ? j : null;
    const total0 = (live ? ids(live).length : 0) + (r ? r.ph.length : 0);
    if(live && !(r && r.state === "send")){
      const h = el("div", "pjs " + live.status); h.append(el("b", null, LB[live.status] || live.status), document.createTextNode("　写真" + ids(live).length + "枚")); B.append(h);
      if(live.status === "error") B.append(el("div", "pjerr", live.reason || "理由の記録がありません"));
      const m0 = metaOf(live), cs = m0.c, inC = new Set(cs.flat()), one = ids(live).filter(f => !inC.has(f)), M = ord && ord.code === d.code && ord.src === "j" ? ord : null, W = M && !M.grp, seq = W ? M.seq : m0.o;
      if(one.length) B.append(thumbs(one.map(f => ({src:drv(f), no:at(seq, [f]), tap:W ? () => tap([f]) : null}))));
      cs.forEach((g, i) => { const I = M && M.grp && M.grp[0] === g[0], c = cbox("コラージュ" + (i + 1) + "（" + g.length + "枚 → 1枚）", g.map(f => ({src:drv(f), no:I ? at(M.seq, [f]) : 0, tap:I ? () => tap([f]) : null})), at(seq, g), W ? () => tap(g) : null);
        if(!M && !r && live.status !== "working") c.append(btn("組の中の順番を変える", "ghost", () => { ord = {code:d.code, src:"j", grp:g, seq:[]}; render(); })); B.append(c); });
    }
    if(r){
      const sent = r.ph.filter(p => p.fid).length, S = r.state === "send";
      B.append(el("div", "pjs " + (S ? "working" : ""), S ? (r.err ? "送れていません（" + sent + "/" + r.ph.length + "枚）" : "送信中 " + sent + "/" + r.ph.length + "枚") : (live ? "足す写真 " : "選んだ写真 ") + r.ph.length + "枚" + (comp && target && target.code === d.code ? "（読み込み中…）" : "")));
      if(r.err) B.append(el("div", "pjerr", r.err));
      const M = ord && ord.code === d.code && ord.src === "r" && !S ? ord : null, W = M && !M.grp, seq = W ? M.seq : (r.ord || []), G = groups(r);
      const show = (p, one) => { if(!p.th && !urls.has(p.k)) urls.set(p.k, URL.createObjectURL(p.blob)); return {src:p.th || urls.get(p.k), ok:S && p.fid, no:one === true ? at(seq, [p.k]) : M && M.grp && M.grp.includes(p.k) ? at(M.seq, [p.k]) : 0, tap:M && (one === true ? W : M.grp && M.grp.includes(p.k)) ? () => tap([p.k]) : null, del:S || M ? null : async () => { r.ph = r.ph.filter(x => x !== p);
        const nx = p.g && r.ph.find(x => x.g === p.g); r.ord = (r.ord || []).map(k => k === p.k ? (nx ? nx.k : "") : k).filter(Boolean); if(urls.has(p.k)){ URL.revokeObjectURL(urls.get(p.k)); urls.delete(p.k); } if(r.ph.length) await keep(r); else await drop(r); render(); }}; };
      const one = r.ph.filter(p => !p.g), base = live ? colOf(live).length : 0; if(one.length) B.append(thumbs(one.map(p => show(p, true))));
      G.forEach((x, i) => { const n = x.ph.length, ks = x.ph.map(p => p.k), c = cbox("コラージュ" + (base + i + 1) + (n > 1 ? "（" + n + "枚 → 1枚）" : "（1枚だけなので、ふつうの写真になります）"), x.ph.map(p => show(p)), at(seq, ks), W ? () => tap(ks) : null);
        if(!S && !M && n > 1) c.append(btn("組の中の順番を変える", "ghost", () => { ord = {code:d.code, src:"r", grp:ks, seq:[]}; render(); }));
        if(!S && !M && n < CG && total0 < MAX) c.append(btn("このコラージュに足す（あと" + (CG - n) + "枚まで）", "ghost", () => pick(d.code, x.g))); B.append(c); });
      if(r.err) row.append(btn("送り直す", "", () => run()));
      if(!S) row.append(btn("選んだ写真を全部外す", "ghost", async () => { await drop(r); render(); }));
    }
    const total = total0, can = s !== "fin" && !(r && r.state === "send") && !(live && live.status === "working");
    if(can && total){ const out = total - (live ? colOf(live) : []).concat(r ? groups(r).map(x => x.ph) : []).reduce((n, g) => n + g.length - 1, 0);
      B.append(el("div", out > OUT ? "pjerr" : "meta", "eBayに入る枚数：" + out + "／" + OUT + "枚" + (out > OUT ? "　あと" + (out - OUT) + "枚分、コラージュにまとめるか外してください" : ""))); }
    if(ord && ord.code === d.code && (ord.src === "j" ? live && live.status !== "working" && !r : r && r.state !== "send")){
      B.append(el("div", "pjord", ord.grp ? "この組の中で、入れたい順に押してください（" + POS[ord.grp.length] + "）。もう一度押すと番号が外れます。" : "eBayに入れたい順に押してください（1番がメイン写真）。コラージュは1組で1つの番号です。もう一度押すと外れます。番号を付けない写真は、その後ろにClaudeが並べます。"));
      row.replaceChildren(btn("この順番にする", "", decide), btn("番号を全部外す", "ghost", () => { ord.seq = []; render(); }), btn("やめる", "ghost", () => { ord = null; render(); })); B.append(row); return B;
    }
    if(can && total > 1 && !(live && r)) row.append(btn((r ? r.ord || [] : metaOf(live).o).length ? "順番を直す" : "順番を決める", "ghost", () => { ord = {code:d.code, src:r ? "r" : "j", grp:null, seq:[...(r ? r.ord || [] : metaOf(live).o)]}; render(); }));
    if(can && total < MAX) row.prepend(btn(total ? "写真を足す" : "写真をまとめて入れる", total ? "ghost" : "", () => pick(d.code)), btn("コラージュの写真を入れる", "ghost", () => pick(d.code, "new")));
    if(live && live.status === "error" && !r) row.append(btn("このまま進める", "ghost", () => send(live.id, () => api("pjStatus", {id:live.id, status:"pending", note:"このまま進めてOK：" + live.reason + tagOf(live)}))));
    if(live && live.status !== "working" && !r) row.append(btn("写真依頼を取り消す", "danger", () => confirmDelete(row, () => send(live.id, () => api("pjDelete", {ids:both(live)})))));
    if(s === "photo" && !r && !d.free) row.append(btn("写真は入れ済み（完了にする）", "ghost", () => mark([d], true)));
    if(s === "fin"){
      if(j){ B.append(el("div", "meta", "写真：" + (j.result || "入れました") + (j.doneAt ? "（" + new Date(j.doneAt).toLocaleDateString("ja-JP") + "）" : "")));
        if(ids(j).length) row.append(btn("ドライブの写真を削除（" + ids(j).length + "枚）", "danger", () => confirmDelete(row, () => send(j.id, () => api("pjClean", {ids:both(j)})))));
        row.append(btn("写真を入れ直す", "ghost", () => pick(d.code)));
        if(d.free) row.append(btn("記録を消す", "danger", () => confirmDelete(row, () => send(j.id, () => api("pjDelete", {ids:jobs.filter(x => x.code === d.code).flatMap(both)})))));
      }else row.append(btn("写真待ちに戻す", "ghost", () => mark([d], false)));
    }
    if(row.children.length) B.append(row); return B;
  }
  /* 「完了にする」：結果の文末に印を足す（外すときは消す）。押した瞬間に反映し、送信は裏で */
  async function mark(ds, on){
    const want = d => String(d.result || "").split(FIN).join("") + (on ? FIN : ""), g = new Map(), bak = new Map();
    ds.forEach(d => { const w = want(d); bak.set(d.code, d.result); if(!g.has(w)) g.set(w, []); g.get(w).push(safeId(d.code)); d.result = w; });
    render(); toast(ds.length + "件を" + (on ? "完了商品に移しました" : "写真待ちに戻しました"));
    try{ for(const [w, all] of g) for(let i = 0; i < all.length; i += 15) await tries(() => call({action:"setStatus", ids:all.slice(i, i + 15), status:"done", result:w}), STOP.concat("network", "not_found")); }
    catch(e){ requests.forEach(r => { if(bak.has(r.data.code)) r.data.result = bak.get(r.data.code); }); render(); showErr("一部を移せませんでした。" + errText(e)); }
    refresh();
  }
  function draw(fl){
    const F = $("pjTop"), show = !wipMode && (fl === "photo" || fl === "req"); F.hidden = !show; $("pjFree").hidden = fl !== "photo";
    $("pjNote").textContent = fl === "req" ? "PCのChromeのClaudeパネルで「写真依頼の未処理分やって」と送ると、加工して下書きに入れます。" : "下書きができた商品です。写真を順番バラバラで1商品" + MAX + "枚まで入れて、下の「写真依頼」を押してください。1枚にまとめたい写真（底の角4枚など）は「コラージュの写真を入れる」から、1組ずつ（2〜4枚）選びます。下書きに入るのはここで入れた写真だけです（依頼のときの1枚目は区別用なので入りません）。";
    const v = getDel(), D = $("pjDel"); D.replaceChildren(); if(v !== null){ D.append(document.createTextNode("完了した商品のドライブの写真：" + (v === "1" ? "自動で削除" : "残す") + " "), btn("変える", "ghost", () => { setDel(v === "1" ? "0" : "1"); render(); })); }
    const a = drafts(), B = $("pjBar"); B.hidden = wipMode || !a.length; B.replaceChildren(); if(!a.length){ bar = ""; return; }
    if(bar === "ask"){ const c = x => () => { setDel(x); bar = ""; submit(); };
      B.append(el("b", "pjq", "完了した商品の写真は、ドライブから自動で削除してよいですか？（eBayに入れた写真は消えません。ゴミ箱に30日残ります）"), btn("削除してよい", "", c("1")), btn("残しておく", "ghost", c("0")));
    }else{ const n = a.reduce((s, r) => s + r.ph.length, 0), b = el("button", "btn", comp ? "写真を読み込み中…（残り" + comp + "枚）" : "写真依頼（" + a.length + "商品・" + n + "枚）"); b.type = "button"; b.disabled = !!comp; b.onclick = submit; B.append(b); }
  }
  $("pjFile").addEventListener("change", e => add([...e.target.files]));
  $("pjFree").addEventListener("submit", e => { e.preventDefault(); const c = $("pjCode").value.normalize("NFKC").trim(); if(!c){ toast("管理番号を入れてください"); return; }
    const hit = requests.filter(r => r.data.code === c || r.data.code.endsWith("-" + c)); $("pjCode").value = ""; $("pjCode").blur(); pick(hit.length === 1 ? hit[0].data.code : c); });
  window.rekilCanReload = () => !comp && !sending && !ord;
  addEventListener("online", run); document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") run(); });
  return {
    take(j){ ready = Array.isArray(j.photoJobs); raw = j.photoJobs || []; jobs = merge(raw); if(ready) setTimeout(run, 0); },
    stage, extra, errors, block, draw, mark, isReady:() => ready,
    /* Claude用（PCのChromeのこの画面で使う）：未処理の一覧／状態の変更。例 await PJ.set("id","done",{result:"12枚入れました"}) */
    todo:() => jobs.filter(j => j.status === "pending" || j.status === "working").sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || "")).map(j => ({id:j.id, code:j.code, status:j.status, note:noteOf(j), result:j.result, photos:ids(j), collage:colOf(j), order:orderOf(j)})),
    async set(id, status, o = {}){ const q = jobs.find(x => x.id === id);
      if(q && q.part && status === "done") await tries(() => api("pjStatus", {id:q.part, status}), STOP.concat("network", "not_found"));
      await tries(() => api("pjStatus", {id, status, ...o}), STOP.concat("network", "not_found")); const j = jobs.find(x => x.id === id); return j ? j.code + "：" + j.status : "なし"; }
  };
})();
