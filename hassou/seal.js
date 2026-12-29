/* メルカリの発送シール（2026-12-29 代表「テレコ発送が出る。確実になくしたい」）
   流れ：①手元の商品を確かめる → ②発送画面のスクショを入れる（バーコード・QR。写っている商品IDで商品違いも止める） → ③シールを1枚出す → ④貼ったシールを読み、中の商品と同じか確かめる
   ・外に貼るシールには、発送のコードと照合の番号だけ（代表「どんな商品かバレちゃう」）。商品名・写真は画面にだけ出す
   ・QRと商品の結び付きは共有の行 __hassouq。QRの文字そのものは残さず、印（q）だけを残す
     {id:"s番号", k:商品の印, q:QRの印, no:シールの番号, t:商品名の頭, b:①の確かめ方, m:スクショで分かった商品ID（控えの無い商品だけ）, ok:④が済んだ日, upd}。1セル5万字を超えないよう、置き場所は240個を使い回す（古い物から上書き）
   ・同じコードを2つの商品に使えない。④が済むまで「確認OK」にしない */
(function(){
const SLOT = 240, $ = s => document.querySelector(s);
/* 53ビットの印。同じ文字なら必ず同じ */
function sig(t){ let a = 0xdeadbeef, b = 0x41c6ce57; for(const c of new TextEncoder().encode(t)){ a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
const mOf = x => (/^mc(m\d{8,})$/.exec(x.key) || [])[1] || (/(m\d{8,})/.exec(x.url || "") || [])[1] || "";
/* シールに出す番号：管理番号 → 無ければメルカリの商品番号の下5桁（M12345）。商品リストの No. は行を足すとずれ、管理番号と見間違えるので使わない（2026-12-29） */
const noOf = (x, id) => { const n = String(x.rn || "").trim(), m = mOf(x) || id || ""; return n && n.length <= 12 ? n : m ? "M" + m.slice(-5) : ""; };
window.HassouSeal = function(o){
  const {esc} = o, Q = RekilShare("__hassouq", {onChange:() => ready && o.render()}); let ready = false, x = null, by = "", canvas = null, note = "", url = "", D = null, busy = false, hold = null, idok = "";
  setTimeout(() => { ready = true; o.render(); }, 0);
  const ofKey = k => Q.all().filter(r => r.k === k).sort((a, b) => b.upd - a.upd)[0], ofQ = q => Q.all().filter(r => r.q === q).sort((a, b) => b.upd - a.upd)[0];
  const has = k => !!ofKey(k), ok = k => { const r = ofKey(k); return !!(r && r.ok); };
  function save(k, q, no){ const old = ofKey(k); if(old && old.q === q) return; let id = old && old.id; if(!id){ const m = new Map(Q.all().map(r => [r.id, r.upd])), L = [...Array(SLOT)].map((_, i) => "s" + i).sort((a, b) => (m.get(a) || 0) - (m.get(b) || 0)).slice(0, 40); id = L[Math.floor(Math.random() * L.length)]; } Q.put(id, {k, q, no, t:x ? x.name.slice(0, 24) : "", b:by, m:x && x.sid || "", ok:""}); }
  function setBy(v){ by = v; const r = ofKey(x.key); if(r && r.b !== v) Q.put(r.id, {...r, b:v}); }
  function done(k){ const r = ofKey(k); if(!r) return; Q.put(r.id, {...r, ok:o.today()}); o.mark(k); }
  const idx = y => mOf(y) || y.sid || (ofKey(y.key) || {}).m || "", num = y => noOf(y, idx(y));
  const pic = y => { const m = idx(y), a = m ? `https://static.mercdn.net/item/detail/orig/photos/${m}_1.jpg` : y.img || ""; return a ? `<img src="${esc(a)}" data-b="${esc(y.img || "")}" alt="" style="display:block;width:100%;height:min(34vh,300px);object-fit:contain;background:#fff;border-radius:12px">` : '<div class="empty">写真はまだありません（スクショを入れると出ます）。商品名で確かめてください</div>'; };
  function ui(){ if(D) return; D = document.createElement("dialog"); D.className = "sheet"; D.style.cssText = "border:0;padding:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;color:inherit"; document.body.append(D); D.addEventListener("click", click); D.addEventListener("change", e => { if(e.target.id === "hsf" && e.target.files[0]) load(e.target.files[0]); });
    D.addEventListener("error", e => { const i = e.target; if(i.tagName !== "IMG" || !i.dataset || i.dataset.b === undefined) return; const b = i.dataset.b; i.dataset.b = ""; if(b && b !== i.src) i.src = b; else i.outerHTML = '<div class="empty">写真を読めませんでした。商品名で確かめてください</div>'; }, true); }
  const show = h => { ui(); D.innerHTML = `<div class="box">${h}</div>`; D.style.display = "flex"; if(!D.open) D.show(); }, shut = () => { if(!D) return; D.style.display = "none"; D.close(); D.innerHTML = ""; x = null; canvas = null; hold = null; busy = false; if(url) URL.revokeObjectURL(url); url = ""; o.render(); };
  const st = (n, t, f, b) => `<div class="card" style="margin:8px 0;${f === 2 ? "border-color:var(--ok)" : f === 1 ? "border-color:var(--accent)" : "opacity:.45"}"><b>${f === 2 ? "✓" : n} ${t}</b>${b && f ? `<div style="margin-top:8px;display:grid;gap:8px">${b}</div>` : ""}</div>`;
  const B = (a, t, p) => `<button class="btn ${p ? "p" : ""}" data-h="${a}" type="button" style="min-height:46px">${t}</button>`;
  function paint(){ const r = ofKey(x.key), m = mOf(x), fin = !!(r && r.ok), pr = !!(canvas && canvas.printed) || (!canvas && !!r), c1 = !!(by || (r && r.b)), top = D ? (D.querySelector(".box") || {}).scrollTop : 0, seal = /^[RT]\d{5}$/i.test(num(x));
    show(`${pic(x)}<h2 style="font-size:16px;margin:10px 0 2px">${esc(x.name)}</h2><div class="muted">シールの番号：<b style="color:var(--fg);font-size:15px">${num(x) ? esc(num(x)) : "スクショを入れると決まります"}</b>${num(x) ? x.rn && num(x) === String(x.rn).trim() ? "（管理番号）" : "（メルカリの商品番号の下5桁）" : ""}</div>
    ${fin ? '<div class="card" style="margin:8px 0;border-color:var(--ok);color:var(--ok);font-weight:700">シールと商品は合っています。発送してOKです</div>' : ""}
    ${st("①", "手元の商品を確かめる", c1 ? 2 : 1, c1 ? "" : (seal ? B("p1", "📷 商品のQRを読む", 1) : "") + B("p2", idx(x) ? "写真と同じ商品です" : "この商品です", !seal))}
    ${st("②", "発送画面のスクショを入れる", !c1 && !canvas && !hold && !note ? 0 : canvas || (r && !hold && !note) ? 2 : 1, `${m ? `<a class="btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none;min-height:46px" href="https://jp.mercari.com/transaction/${m}" target="_blank" rel="noopener">この商品の取引画面を開く ↗</a>` : ""}<label class="btn ${canvas || r ? "" : "p"}" style="display:flex;align-items:center;justify-content:center;min-height:46px">${canvas || r ? "スクショを入れ直す" : "スクショを選ぶ"}<input id="hsf" type="file" accept="image/*" style="position:absolute;width:1px;height:1px;opacity:0;min-height:0;padding:0"></label>${busy ? '<div style="font-weight:700">スクショを読んでいます…（最初の1回は10秒ほど）</div>' : ""}${canvas && idok === "id" ? '<div style="color:var(--ok);font-weight:700">スクショの商品IDも、この商品と同じです</div>' : ""}${hold ? `<div style="color:var(--accent);font-weight:700">${x.sid ? "この商品は、アプリに商品IDの控えがありません。下のスクショの商品名が、上の商品と同じか見てください" : "スクショの商品IDを読めませんでした。下のスクショが、上の商品と同じか見てください（切り抜かずに入れると、自動で確かめます）"}</div><img src="${url}" alt="" style="width:100%;max-height:46vh;object-fit:contain;background:#fff;border-radius:8px">${B("same", "同じ商品です", 1)}` : ""}${note ? `<div style="color:var(--danger);font-weight:700;white-space:pre-line">${esc(note)}</div>` : ""}${url && !hold ? `<details><summary class="muted" style="min-height:32px;cursor:pointer">入れたスクショを見る</summary><img src="${url}" alt="" style="width:100%;border-radius:8px"></details>` : ""}`)}
    ${st("③", "シールを1枚出す", !c1 || !canvas ? (r && c1 && !hold ? 2 : 0) : pr ? 2 : 1, canvas ? `<img src="${canvas.url || (canvas.url = canvas.toDataURL())}" alt="" style="width:100%;border-radius:6px">` + B("pr", pr ? "もう1枚出す" : "印刷する", !pr) + B("sh", "共有で印刷（ブラザーのアプリなど）") : '<div class="muted">出し直す時は、②でスクショを入れ直してください</div>')}
    ${st("④", "閉じる前に貼って、シールを読む", fin ? 2 : pr && c1 && !hold ? 1 : 0, fin ? "" : B("ck", "📷 貼ったシールを確かめる", 1))}
    ${B("x", "閉じる")}`); const b = D.querySelector(".box"); if(top) b.scrollTop = top; }
  /* スクショを読む：発送コード（QR・縦線）と、画面に写っている商品ID（m＋11桁前後） */
  async function shot(f){ const u = URL.createObjectURL(f), i = new Image(); i.src = u; let g = null, id = ""; try{ await i.decode(); g = await RekilScan.code(i); }catch(_){} if(g && g.text) try{ id = await idOf(i, g.box); }catch(_){} return {u, g, id}; }
  /* 端末の中で文字を読む（スクショは外に送らない）。コードより上だけを切り取って読む。15秒で打ち切り、読めなければ人が確かめる */
  let W = null; const ocr = () => W || (W = (async () => { if(!window.Tesseract) await new Promise((k, n) => { const e = document.createElement("script"); e.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"; e.onload = k; e.onerror = n; document.head.append(e); }); return Tesseract.createWorker("eng"); })().catch(e => { W = null; throw e; }));
  async function idOf(i, b){ const w = i.naturalWidth, y1 = Math.round(b.y), y0 = Math.max(0, Math.round(y1 - w * .75)); if(y1 - y0 < 40) return ""; const c = document.createElement("canvas"); c.width = w; c.height = y1 - y0; c.getContext("2d").drawImage(i, 0, y0, w, y1 - y0, 0, 0, w, y1 - y0);
    const t = await Promise.race([ocr().then(k => k.recognize(c)).then(x => x.data.text), new Promise((_, n) => setTimeout(() => n(new Error("時間切れ")), 15000))]); const m = String(t).replace(/[OＯ]/g, "0").match(/(?:m|rn)\s?(\d{10,12})(?!\d)/); return m ? "m" + m[1] : ""; }
  const near = (a, b) => a.length === b.length && [...a].filter((c, k) => c !== b[k]).length === 1;
  async function load(f, got){ const me = x; note = ""; canvas = null; hold = null; if(url) URL.revokeObjectURL(url); url = ""; if(!got){ busy = true; paint(); got = await shot(f); busy = false; } if(x !== me || !x) return URL.revokeObjectURL(got.u); url = got.u; const g = got.g, m = mOf(x), no = t => { note = t; paint(); };
    if(!g) return no("発送のバーコード・QRを読めませんでした。バーコード全体が写ったスクショを選んでください"); if(g.many) return no("バーコード・QRが2つ以上写っています。1つだけ写ったスクショを選んでください");
    if(/\/n\/\?/.test(g.text)) return no("これは管理番号のQRです。メルカリの発送画面のスクショを選んでください");
    const q = sig(g.text), u = ofQ(q); if(u && u.k !== x.key) return no(`このバーコードは、別の商品のシールで使っています。\n使った商品：${u.no} ${u.t || ""}\nこの商品の取引画面から、スクショを撮り直してください`);
    const other = got.id && o.list().find(y => y.key !== x.key && mOf(y) === got.id);
    if(got.id && got.id !== m && (other || (m && !near(got.id, m)))) return no(`違う商品のスクショです。\nスクショの商品：${other ? other.name : ""}（${got.id}）\nこの商品：${x.name}（${m}）`);
    if(!m && got.id) x.sid = got.id;
    const d = o.today().slice(5).replace("-", "/"), c = g.bars ? RekilLabel.hassouBar(g.bars, g.mods, g.text, num(x), d) : RekilLabel.hassou(g.n, g.dark, num(x), d);
    /* 作ったシールを自分で読み、元と同じ中身の時だけ出す */
    let t = null; try{ t = c && await RekilScan.code(c); }catch(_){} if(x !== me || !x) return; if(!t || t.text !== g.text) return no("シールのバーコードを正しく作れませんでした。もう一度スクショを撮ってください");
    if(got.id && got.id === m) commit(c, q, "id"); else{ hold = {c, q}; paint(); } }
  function commit(c, q, how){ const r = ofKey(x.key), ch = r && r.q !== q; save(x.key, q, num(x)); canvas = c; hold = null; idok = how; if(ch) note = "前に出したシールとバーコードが変わりました。前のシールは捨ててください"; paint(); }
  /* 一覧の上のボタン：スクショの商品IDから、どの商品かを自動で見つけて開く */
  async function fromShot(f){ show('<p style="font-weight:700;margin:0">スクショを読んでいます…</p><p class="muted">最初の1回だけ、10秒ほどかかることがあります</p>'); const g = await shot(f), y = g.id && o.list().find(v => mOf(v) === g.id); if(y && g.g){ open(y); return load(null, g); } URL.revokeObjectURL(g.u);
    show(`<p style="color:var(--danger);font-weight:700">${!g.g ? "発送のバーコード・QRを読めませんでした。" : !g.id ? "スクショの商品IDを読めませんでした。バーコードだけに切り抜かず、商品名と商品IDも写った画面のまま選んでください。" : `発送待ちに ${esc(g.id)} の商品がありません。`}</p><p>一覧の商品の「発送シールを出す」からも入れられます。</p>${B("x", "閉じる", 1)}`); }
  /* ④：貼ったシール（発送QR）→ 商品（QRのシールがあればQR、無ければ写真で） */
  function verify(){ const k = x.key, me = x; let s = false, p = false;
    RekilScanUI.open({raw:true, title:"貼った発送シールを読む", hint:"シールのバーコードを枠に映してください", onClose:() => { if(x) paint(); }, onCode:async t => { if(/\/n\/\?/.test(t)){ const no = RekilScanUI.noOf(t), i = await RekilScanUI.item(no); if(!i || !i.name) return {ok:false, t:`${no} は商品と結び付いていない番号です`}; if(!o.same(me, i, no)) return {ok:false, t:`中身が違います。発送しないでください\n\n売れた商品：${me.name}\n手元の商品：${i.name}（${no}）`}; p = true; if(!s) return {ok:true, t:"商品はOK。次は、貼った発送シールのバーコードを読んでください"}; }
      else{ const r = ofQ(sig(t)); if(!r) return {ok:false, t:"このアプリで出したシールではありません。発送しないで、シールを出し直してください"}; if(r.k !== k) return {ok:false, t:`貼り間違いです。発送しないでください\n\nこのシールの商品：${r.no} ${r.t || ""}\n今の商品：${num(me)} ${me.name}`}; s = true; if((by || (r.b || "")) === "qr" && !p) return {ok:true, t:"シールはOK。次は、中の商品のQRを読んでください"}; }
      if(p && s){ done(k); return {ok:true, t:"確認OK", close:true}; } setTimeout(() => ask(me), 0); return {ok:true, t:"シールはOK", close:true}; }}); }
  /* 写真での最後の確認 */
  function ask(y){ x = y; show(`${pic(y)}<h2 style="font-size:16px;margin:10px 0 2px">${esc(y.name)}</h2><p style="margin:6px 0 10px;font-weight:700">このシール（${esc(num(y))}）の中身は、この商品です。合っていますか？</p><div style="display:grid;gap:8px">${B("yes", "合っている", 1)}${B("no", "違う商品が入っている")}</div>`); }
  /* 一覧の上のボタン：貼ったシールを読むと、中に入っているはずの商品が出る */
  function check(){ let hit = null; RekilScanUI.open({raw:true, title:"貼った発送シールを読む", hint:"中に入っているはずの商品を出します", onClose:() => { if(hit) ask(hit); }, onCode:async t => { if(/\/n\/\?/.test(t)) return {ok:false, t:"これは管理番号のQRです。発送シールのバーコードを読んでください"}; const r = ofQ(sig(t)); if(!r) return {ok:false, t:"このアプリで出したシールではないので、中身を確かめられません"}; hit = o.list().find(y => y.key === r.k) || null; return hit ? {ok:true, t:"見つかりました", close:true} : {ok:false, t:`発送待ちにない商品のシールです\n${r.no} ${r.t || ""}`}; }}); }
  async function click(e){ const b = e.target.closest("[data-h]"); if(!b) return; const h = b.dataset.h;
    if(h === "x") return shut(); if(h === "p2"){ setBy("photo"); return paint(); } if(h === "same"){ if(hold) commit(hold.c, hold.q, "人"); return; }
    if(h === "p1"){ const me = x; return RekilScanUI.open({title:"商品のQRを読む", hint:`${num(x)} ${x.name}`, numOnly:true, onClose:() => { if(x) paint(); }, onCode:async no => { const i = await RekilScanUI.item(no); if(!i || !i.name) return {ok:false, t:`${no} は商品と結び付いていない番号です`}; if(!o.same(me, i, no)) return {ok:false, t:`違う商品です\n\n売れた商品：${me.name}\n手元の商品：${i.name}（${no}）`}; setBy("qr"); return {ok:true, t:"同じ商品です", close:true}; }}); }
    if(h === "pr"){ const c = canvas, r = ofKey(x.key); c.printed = true; if(r && r.ok) Q.put(r.id, {...r, ok:""}); await RekilLabel.print([c]); if(x) paint(); return; }
    if(h === "sh"){ const c = canvas; try{ const f = await RekilLabel.pdf([c], "hassou-" + num(x).replace(/[^\w-]/g, "")); if(navigator.canShare && navigator.canShare({files:[f]})) await navigator.share({files:[f]}); else{ const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); } c.printed = true; if(x) paint(); }catch(er){ if(er.name !== "AbortError") o.toast(er.name === "NotAllowedError" ? "もう一度押してください" : "共有できませんでした"); } return; }
    if(h === "ck") return verify();
    if(h === "yes"){ done(x.key); o.toast("確認OK。発送してOKです"); return paint(); }
    if(h === "no"){ const r = ofKey(x.key); if(r && r.ok) Q.put(r.id, {...r, ok:""}); show(`<p style="color:var(--danger);font-weight:700;font-size:17px">発送しないでください</p><p>貼ったシールをはがして、中の商品の分を出し直してください。ほかの商品のシールも入れ替わっているおそれがあるので、全部読んで確かめてください。</p>${B("x", "閉じる", 1)}`); }
  }
  function open(y){ x = y; by = ""; canvas = null; note = ""; hold = null; busy = false; idok = ""; if(url) URL.revokeObjectURL(url); url = ""; Q.pull(); RekilScan.ready().catch(() => {}); ocr().catch(() => {}); paint(); }
  return {has, ok, check, open, fromShot};
};
})();
