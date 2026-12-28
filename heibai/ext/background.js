/* ReKiL 併売ガード（2026-12-25 代表「片方で売れたら片方を自動で出品停止してほしい」）
   2026-12-26 代表「止める速度をできる限り早く」（1.1.0）：30秒ごとに確認・各国の番号は売れる前に調べて覚えておく・5サイトを同時に止める・画面が出しだい押す
   30秒ごとに：①併売管理の登録（__heibai）を読む ②eBayの注文一覧を見て、登録した商品が売れていたら「売れた」を付ける
             ③売れて止まっていない商品の、もう片方の出品を止める ④止まったのを確かめて「停止済み」にする
   決まり：・商品番号か、説明文の Item No.（5サイト共通の管理番号）が一致したものだけを止める。似た商品名だけでは絶対に止めない
           ・「要確認」（chk）の商品は止めない ・ログインはしない（ログイン画面なら止まって知らせる）
           ・メルカリは「公開停止」だけ（削除しない）。売れたときしかメルカリを開かない（毎分見に行かない）
           ・はじめは「練習」：確認画面の手前まで行い、最後のボタンは押さない。ポップアップで「本番」にする */
const API = "https://script.google.com/macros/s/AKfycbzzmGd5tUgSpmr-glVqyCmjSr-657mbbVy6HH7GS6jDQ5cHLWtHS0_qLxG9r3d6KjBXHg/exec", ROW_ID = "__heibai", MAX_TRY = 5;
const L = chrome.storage.local, sleep = ms => new Promise(r => setTimeout(r, ms));
const nowS = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 16).replace("T", " ");
const get = async (k, d) => { const v = (await L.get(k))[k]; return v === undefined ? d : v; };
const log = async s => { const a = await get("log", []); if(a[0] && a[0].s === s){ a[0].t = nowS(); }else a.unshift({t: nowS(), s}); await L.set({log: a.slice(0, 40)}); };

/* ---- 併売管理の共有データ ---- */
async function api(body){ const pass = await get("pass", ""); if(!pass) throw new Error("暗証番号が入っていません");
  const r = await fetch(API, {method: "POST", headers: {"Content-Type": "text/plain;charset=utf-8"}, body: JSON.stringify({...body, pass}), signal: AbortSignal.timeout(40000)}), j = await r.json();
  if(!j.ok) throw new Error(j.error === "passcode" ? "暗証番号が違います" : "共有データ：" + j.error); return j; }
const items = j => ((((j.data || {}).lists) || []).find(l => l.id === ROW_ID) || {}).items2 || [];
/* 最新を読み直し、1件だけ変えて保存し、保存できたか確かめる。cond に合わなくなっていたら（人が先に変えた等）何もしない */
async function save(id, o, cond){
  for(let i = 0; i < 3; i++){ const its = items(await api({action: "get"})), t = its.find(x => x.id === id); if(!t || t.del || (cond && !cond(t))) return false;
    Object.assign(t, o, {upd: Date.now()});
    const b = items(await api({action: "save", list: {id: ROW_ID, auction: "cfg", status: "cfg", items2: its, items: []}})).find(x => x.id === id);
    if(b && +b.upd >= +t.upd) return true; await sleep(700); }
  throw new Error("共有データに保存できませんでした"); }

/* ---- eBay を読む ---- */
async function ebay(path){ const r = await fetch("https://www.ebay.com" + path, {credentials: "include", signal: AbortSignal.timeout(40000)}), h = await r.text();
  if(/signin\.ebay|\/signin/.test(r.url)) throw new Error("eBayにログインしていません"); return h; }
async function orders(){ const h = await ebay("/sh/ord/?filter=status:ALL_ORDERS&limit=50"), a = [...h.matchAll(/item-itemID[^>]*>(?:\s|<[^>]*>)*\(?(\d{12})/g)].map(m => m[1]);
  if(!a.length) throw new Error("eBayの注文一覧を読めませんでした"); return [...new Set(a)]; }
/* 一覧の商品番号。</tr> より後ろ（ページ末尾の別の部分）は見ない */
const rows = h => [...new Set(h.split(/<tr[\s>]/).slice(1).map(r => (r.split("</tr>")[0].match(/\/itm\/(\d{12})/) || [])[1]).filter(Boolean))];
/* 画面に出ている件数（結果 1-200/930、0件なら「結果: 0」）。読めなければ -1 */
const total = h => { const t = h.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), m = t.match(/(?:結果|Results?)\s*[:：]?\s*[\d,]+\s*-\s*[\d,]+\s*(?:\/|of)\s*([\d,]+)/i) || t.match(/(?:結果|Results?)\s*[:：]\s*(0)\b/i); return m ? +m[1].replace(/,/g, "") : -1; };
/* 出品中の全部。eBayの件数と合うまで（合わなければ失敗にする。黙って見落とさない） */
async function active(){ for(let k = 0; k < 2; k++){ const all = new Set(); let n = -1;
    for(let off = 0; off < 10000; off += 200){ const h = await ebay("/sh/lst/active?limit=200&offset=" + off), a = rows(h); n = Math.max(n, total(h)); a.forEach(x => all.add(x)); if(!a.length || (n >= 0 && all.size >= n)) break; await sleep(300); }
    if(n >= 0 && all.size >= n) return [...all]; await sleep(1500); }
  throw new Error("eBayの出品一覧を全部は読めませんでした"); }
/* まだ出品中か。画面を正しく読めたときだけ答える（読めないのに「止まった」としない） */
async function isActive(id){ const h = await ebay("/sh/lst/active?keyword=" + id), n = total(h); if(n < 0) throw new Error("eBayの一覧を読めませんでした"); return rows(h).includes(id); }
/* 説明文の Item No.（ドイツは Art.-Nr.）。どの国の出品でも同じ。読めたものは覚えておく */
let NOS = null;
const nos = async () => NOS || (NOS = await get("nos", {}));
async function itemNo(id){ const c = await nos(); if(c[id]) return c[id];
  const h = await fetch("https://itm.ebaydesc.com/itmdesc/" + id, {signal: AbortSignal.timeout(20000)}).then(r => r.text());
  const t = h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " "), no = ((t.match(/(?:Item No\.|Art\.-Nr\.)\s*:?\s*([A-Za-z0-9][A-Za-z0-9-]*)/i) || [])[1] || "").toUpperCase();
  if(no){ const k = Object.keys(c); if(k.length > 6000) k.slice(0, 1500).forEach(x => delete c[x]); c[id] = no; } return no; }
const saveNos = async () => { if(NOS) await L.set({nos: NOS}); };
/* 同じ Item No. の出品（アメリカ・イギリス・カナダ・オーストラリア・ドイツ）を探す。値段や商品名では絞らず、出品中の全部を照合する。
   読めた Item No. は覚えているので、2回目からは新しい出品だけ読む。ms を過ぎたら途中でやめる（late）。読めない物が残ったら bad に数える */
async function siblings(t, ms){ const end = Date.now() + ms, no = await itemNo(t.e), all = await active(), ids = all.includes(t.e) ? [t.e] : []; let bad = 0, late = false;
  if(!no) return {ids, no, done: true};
  const c = all.filter(x => x !== t.e), k = await nos(), todo = c.filter(x => !k[x]);
  for(let i = 0; i < todo.length; i += 5){ if(Date.now() > end){ late = true; break; }
    (await Promise.all(todo.slice(i, i + 5).map(x => itemNo(x).catch(() => null)))).forEach(n => { if(n === null) bad++; }); if(i % 50 === 45) await saveNos(); }
  c.forEach(x => { if(k[x] === no) ids.push(x); }); await saveNos(); return {ids, no, done: !late && !bad, late}; }

/* ---- 画面を開いて止める ---- */
/* 読み込みの終わりを待たず、画面の土台ができたらすぐ始める（ボタンが出るのは func の中で待つ） */
async function withTab(url, func, args){ const tab = await chrome.tabs.create({url, active: false});
  try{ for(let i = 0; i < 100; i++){ await sleep(150); const t = await chrome.tabs.get(tab.id); if(t.status === "complete" || (i > 12 && t.url && t.url !== "about:blank")) break; }
    const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func, args}); return r && r.result || {err: "画面を操作できませんでした"}; }
  finally{ await chrome.tabs.remove(tab.id).catch(() => {}); } }
/* eBay：出品中の一覧でその番号だけを出し、「出品を終了」→ 確認画面の「出品を終了」 */
async function endEbay(id, live){
  const wait = (f, ms) => new Promise(ok => { const t0 = Date.now(); let end = 0, last = 0; const go = force => { if(end || (!force && Date.now() - last < 40)) return; last = Date.now(); const x = f(); if(x || Date.now() - t0 > (ms || 15000)){ end = 1; mo.disconnect(); clearInterval(iv); ok(x || null); } }, mo = new MutationObserver(() => go()), iv = setInterval(() => go(1), 200); mo.observe(document, {subtree: true, childList: true, attributes: true}); go(1); }), vis = e => e.offsetHeight > 0, tx = e => (e.innerText || "").trim();
  const row = await wait(() => [...document.querySelectorAll("tbody tr")].find(r => r.querySelector('a[href*="/itm/' + id + '"]'))); if(!row) return {gone: true};
  const ids = new Set([...document.querySelectorAll('tbody tr a[href*="/itm/"]')].map(a => (a.getAttribute("href").match(/\d{12}/) || [])[0])); if(ids.size !== 1 || !ids.has(id)) return {err: "一覧がこの商品だけになりませんでした"};
  const moreB = () => { const w = [...document.querySelectorAll("tbody tr")].find(r => r.querySelector('a[href*="/itm/' + id + '"]')); return w && [...w.querySelectorAll("button")].find(b => /Show other actions|その他/.test(tx(b) + (b.getAttribute("aria-label") || ""))); };
  if(!await wait(moreB, 6000)) return {err: "メニューのボタンが見つかりません"};
  /* メニューは行の外に出る（2026-12-26 実画面で確認）。一覧はこの商品だけと確かめてあるので画面全体から探し、見えているものが1つのときだけ押す */
  const ends = () => [...document.querySelectorAll("button,a")].filter(b => vis(b) && !b.closest("[role=dialog]") && /^(出品を終了|End listing)$/.test(tx(b)));
  /* 画面ができた直後は押しても反応しないことがあるので、メニューが出るまで押し直す */
  for(let k = 0; k < 6 && !ends().length; k++){ const m = moreB(); if(m && m.getAttribute("aria-expanded") !== "true") m.click(); await wait(() => ends().length, 2000); }
  const e1 = ends(); if(e1.length !== 1) return {err: e1.length ? "「出品を終了」が" + e1.length + "つあり、決められません" : "「出品を終了」が見つかりません"}; e1[0].click();
  const dlg = await wait(() => [...document.querySelectorAll("[role=dialog]")].find(d => vis(d) && /出品を終了してよろしいですか|end this listing/i.test(tx(d)))); if(!dlg) return {err: "確認画面が出ませんでした"};
  const btn = t => [...dlg.querySelectorAll("button")].find(b => vis(b) && t.test(tx(b)));
  if(!live){ const c = btn(/^(キャンセル|Cancel)$/); if(c) c.click(); return {dry: true}; }
  const ok = btn(/^(出品を終了|End listing)$/); if(!ok) return {err: "確認のボタンが見つかりません"}; ok.click(); await wait(() => !vis(dlg)); await new Promise(r => setTimeout(r, 1200)); return {done: true}; }
/* メルカリ：編集画面の「出品を一時停止する」。もう止まっていれば「出品を再開する」が出ている */
async function stopMercari(id, live){
  const wait = (f, ms) => new Promise(ok => { const t0 = Date.now(); let end = 0, last = 0; const go = force => { if(end || (!force && Date.now() - last < 40)) return; last = Date.now(); const x = f(); if(x || Date.now() - t0 > (ms || 15000)){ end = 1; mo.disconnect(); clearInterval(iv); ok(x || null); } }, mo = new MutationObserver(() => go()), iv = setInterval(() => go(1), 200); mo.observe(document, {subtree: true, childList: true, attributes: true}); go(1); }), tx = e => (e.innerText || "").trim(), btns = () => [...document.querySelectorAll("button")].filter(b => b.offsetHeight > 0);
  if(/login|signin|signup/.test(location.href) || /^ログイン/.test(document.title)) return {err: "メルカリにログインしていません（このPCでは止められません）", stop: true};
  const b = await wait(() => btns().find(b => /^出品を(一時停止|再開)する$/.test(tx(b))));
  if(location.pathname.indexOf(id) < 0) return {err: "この商品の編集画面が開けません（売れた・消した可能性）"};
  if(!b) return {err: "「出品を一時停止する」が見つかりません"}; if(/再開/.test(tx(b))) return {done: true, already: true}; if(!live) return {dry: true};
  /* 押したら商品ページへ移る。反応が無ければ押し直す。止まったかは、このあと開き直して確かめる */
  const left = () => location.pathname.indexOf("/sell/edit/") < 0, now = () => btns().find(b => /^出品を(一時停止|再開)する$/.test(tx(b)));
  const yes = () => { const d = [...document.querySelectorAll("[role=dialog]")].find(d => d.offsetHeight > 0); return d && [...d.querySelectorAll("button")].find(b => /^(出品を)?一時停止する$|^はい$|^OK$/.test(tx(b))); };
  for(let k = 0; k < 4 && !left(); k++){ const c = now(); if(c && /再開/.test(tx(c))) break; if(c && !c.disabled) c.click();
    await wait(() => left() || yes(), 3000); const y = yes(); if(y){ y.click(); await wait(left, 5000); } }
  await new Promise(r => setTimeout(r, 500)); return {done: true}; }
const mUrl = m => "https://jp.mercari.com/sell/edit/" + m;

async function stopOther(t, live){
  if(t.sold === "e"){ if(!t.m) return {done: true};
    const r = await withTab(mUrl(t.m), stopMercari, [t.m, live]); if(!r.done || r.already) return r;
    const v = await withTab(mUrl(t.m), stopMercari, [t.m, false]); return v.already ? r : {err: "メルカリが止まったことを確かめられませんでした"}; }
  if(!t.e) return {done: true};
  /* eBay：前もって調べた番号を、まず同時に全部止める。そのあと1回だけ探し直し、あとから増えた国の出品も止める。
     探し直しは1回だけ（止めたあとに同じ商品を出し直しても、その新しい出品は止めないため） */
  const all = await get("tgt", {}), g = all[t.id] && all[t.id].e === t.e ? all[t.id] : {e: t.e, ids: []}, no = await itemNo(t.e).catch(() => g.no || ""), did = new Set(); let dry = false;
  const endAll = async list => { const rs = await Promise.all(list.filter(id => !did.has(id)).map(async (id, k) => { did.add(id); await sleep(k * 250);
      const r = await withTab("https://www.ebay.com/sh/lst/active?keyword=" + id, endEbay, [id, live]).catch(e => ({err: e.message})); if(r.err || r.dry) return r;
      for(let i = 0; i < 8; i++){ if(!await isActive(id)) return r; await sleep(2000); } return {err: "eBayの " + id + " が終了していません"}; }));   // 一覧に出なくなるまで少し待つ
    if(rs.some(r => r.dry)) dry = true; return rs.find(r => r.err); };
  const known = async () => { const o = [t.e]; for(const id of g.ids) if(id !== t.e && no && await itemNo(id).catch(() => "") === no) o.push(id); return o; };
  const e1 = await endAll(await known()); let e2 = null;
  if(!g.swept){ const s2 = await siblings(t, 12e4); g.ids = [...new Set([...g.ids, ...s2.ids])]; e2 = await endAll(s2.ids);
    if(!e2 && !s2.no) e2 = {err: "説明文に管理番号が無いので、ほかの国の出品があるか確かめられません（出ていれば手で止めてください）"}; if(!e2 && !s2.done) e2 = {err: "ほかの国の出品を全部は調べられませんでした"}; if(live && s2.done && s2.no) g.swept = true;
    const a2 = await get("tgt", {}); a2[t.id] = {...g, at: Date.now()}; await L.set({tgt: a2}); }
  const e = e1 || e2; if(e) return e;
  return dry ? {dry: true, n: did.size} : {done: true, n: did.size}; }

/* 出品データから「止めて」と頼まれた物（共有の行 __teishi、2026-12-29）。頼まれた番号だけを止める。1回に5件まで */
const TROW = "__teishi", tRow = j => (((j.data || {}).lists) || []).find(l => l.id === TROW);
async function saveT(id, o){ for(let i = 0; i < 3; i++){ const r = tRow(await api({action: "get"})), t = r && (r.recs || []).find(x => x.id === id); if(!t || t.del || t.st !== "req") return false; Object.assign(t, o, {upd: Date.now()});
    const b = tRow(await api({action: "save", list: {id: TROW, auction: "cfg", status: "cfg", recs: r.recs, items: []}})), c = b && (b.recs || []).find(x => x.id === id); if(c && +c.upd >= +t.upd) return true; await sleep(700); } throw new Error("共有データに保存できませんでした"); }
async function requests(j, live){ const q = ((tRow(j) || {}).recs || []).filter(x => !x.del && x.st === "req").slice(0, 5), tries = await get("ttry", {}); let err = "";
  for(const x of q){ const k = x.id + "|" + x.at + (live ? "" : "-dry"); if((tries[k] || 0) >= (live ? 3 : 1)) continue; tries[k] = (tries[k] || 0) + 1; await L.set({ttry: Object.fromEntries(Object.entries(tries).slice(-300))}); const nm = (x.name || x.i) + "（" + x.i + "）", to = x.s === "eb" ? "eBay" : "メルカリ"; let r;
    /* stopOther は「売れた側」の反対を止める作りなので、止める側だけを渡す */
    try{ r = await stopOther(x.s === "eb" ? {id: "t-" + x.id, sold: "m", e: String(x.i), m: ""} : {id: "t-" + x.id, sold: "e", m: String(x.i), e: ""}, live); }catch(e){ r = {err: e.message}; }
    if(r.done){ await saveT(x.id, {st: "done", doneAt: Date.now(), by: "自動停止", err: ""}); await log(`業者に出すため${to}を止めました：` + nm); }
    else if(r.dry) await log(`【練習】業者に出す${to}の商品を止める手前まで確認できました：` + nm);
    else{ err = r.err; await log(`業者に出す${to}の商品を止められませんでした（${tries[k]}回目）：${r.err}：` + nm); if(tries[k] >= 3 || r.stop){ tries[k] = 3; await L.set({ttry: tries}); if(!r.stop) await saveT(x.id, {st: "err", err: r.err, by: "自動停止"}); note("⚠️ " + to + "を手で止めてください", nm + "\n" + r.err); } }
    await sleep(2000 + Math.random() * 3000); }
  return err; }

/* 発送通知した商品を、発送待ちリストから自動で外す（2026-12-29 代表）。見るだけで、eBay・メルカリの操作は何もしない。「練習」でも動く
   ・対象は、売れたメールの見張りが入れた __sold のうち、__hassou で済んでいない物（15日以内）。済んだ物は __hassou に {id, d:日付, by:"自動"} を書く
   ・人が「戻す」で d を空にした物は、もう自動で付けない ・読めない時は「発送した」としない
   ・eBay：注文一覧に送り状番号（Tracking）が出たら発送済み。5分に1回
   ・メルカリ：取引画面を1件ずつ。同じ商品は1時間に1回まで・前の1件から4〜9分あける・9〜23時だけ（続けて何度も見に行かない） */
const HROW = "__hassou", recsOf = (j, id) => ((((((j.data || {}).lists) || []).find(l => l.id === id) || {}).recs) || []), jday = () => nowS().slice(0, 10);
async function shipSave(ids){ for(let i = 0; i < 3; i++){ const R = recsOf(await api({action: "get"}), HROW), add = []; for(const id of ids){ let r = R.find(x => x.id === id); if(r && !r.del && r.d !== undefined) continue; if(!r) R.push(r = {id}); delete r.del; Object.assign(r, {d: jday(), by: "自動", upd: Date.now()}); add.push(r); }
    if(!add.length) return []; const b = recsOf(await api({action: "save", list: {id: HROW, auction: "cfg", status: "cfg", recs: R, items: []}}), HROW); if(add.every(a => { const x = b.find(y => y.id === a.id); return x && +x.upd >= +a.upd; })) return add.map(a => a.id); await sleep(700); } throw new Error("発送済みを共有データに保存できませんでした"); }
/* 注文一覧の1行ずつ：注文番号（何点かまとめての注文は、2点目からは番号が無いので前の行のもの）と、送り状番号があるか */
function shippedOrders(h){ const out = new Map(); let last = ""; h.split(/<tr[\s>]/).slice(1).forEach(r => { r = r.split("</tr>")[0]; if(!/item-itemID/.test(r)) return; const t = r.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " "), m = t.match(/order number (\d{2}-\d{5}-\d{5})/i) || r.match(/orderid=(\d{2}-\d{5}-\d{5})/i); if(m) last = m[1]; if(!last) return; const ok = /(?:Tracking|追跡番号|追跡)\s*(?:number)?\s*[:：]\s*[A-Z0-9]{8,}/i.test(t); out.set(last, m ? ok : (out.get(last) && ok)); }); return out; }
/* メルカリの取引画面：発送したか。はっきり分かる言葉がある時だけ答える */
async function mercariShipped(id){ const end = Date.now() + 15000; let s = "";
  while(Date.now() < end){ if(/login|signin|signup/.test(location.href) || /^ログイン/.test(document.title)) return {err: "メルカリにログインしていません", stop: true};
    const t = (document.querySelector("main") || document.body).innerText.replace(/\s+/g, ""); if(location.pathname.indexOf(id) >= 0){
      if(/発送通知をする|発送をしてください|発送してください|発送方法を選択|発送用(?:2次元|二次元|QR)?コード/.test(t)) s = "no"; else if(/受取評価をお待ち|受取評価待ち|評価をお待ち|評価待ち|発送通知をしました|商品を発送しました|購入者の受取|取引が完了しました|購入者を評価/.test(t)) s = "yes"; }
    if(s) return {ship: s === "yes"}; await new Promise(r => setTimeout(r, 400)); } return {err: "取引の状態を読めませんでした"}; }
async function shipping(j){ const H = new Map(recsOf(j, HROW).filter(r => !r.del).map(r => [r.id, r])), wait = recsOf(j, "__sold").filter(r => !r.del && r.at > Date.now() - 15 * 864e5 && !(H.get(r.id) && H.get(r.id).d !== undefined)), at = await get("shipAt", {}), nm = new Map(wait.map(r => [r.id, (r.s === "eb" ? "eBay " : "メルカリ ") + (r.t || r.l)])), hit = []; let err = "";
  const E = wait.filter(r => r.s === "eb" && r.o); if(E.length && Date.now() - (at.eb || 0) > 5 * 6e4){ at.eb = Date.now(); await L.set({shipAt: at}); const o = shippedOrders(await ebay("/sh/ord/?filter=status:ALL_ORDERS&limit=200")); if(!o.size) err = "eBayの発送の状態を読めませんでした"; E.forEach(r => { if(o.get(r.o)) hit.push(r.id); }); }
  const hr = +nowS().slice(11, 13), M = at.m || {}, c = wait.filter(r => r.s === "mc" && r.l && Date.now() - r.at > 20 * 6e4 && Date.now() - (M[r.id] || 0) > 60 * 6e4).sort((a, b) => (M[a.id] || 0) - (M[b.id] || 0))[0];
  if(c && hr >= 9 && hr < 23 && Date.now() > (at.next || 0)){ const ids = new Set(wait.map(r => r.id)); Object.keys(M).forEach(k => { if(!ids.has(k)) delete M[k]; }); M[c.id] = Date.now(); at.m = M; at.next = Date.now() + (4 + Math.random() * 5) * 6e4; await L.set({shipAt: at});
    const r = await withTab("https://jp.mercari.com/transaction/" + c.l, mercariShipped, [c.l]).catch(e => ({err: e.message})); if(r.ship) hit.push(c.id); else if(r.err){ err = r.err; await log("発送の確認ができませんでした：" + r.err + "：" + nm.get(c.id)); if(r.stop){ at.next = Date.now() + 6 * 36e5; await L.set({shipAt: at}); } } }
  if(hit.length) for(const id of await shipSave(hit)) await log("発送済みにしました：" + nm.get(id)); return err; }

let busy = 0;
async function tick(){
  if(busy && Date.now() - busy < 8 * 6e4) return; busy = Date.now(); let err = "";
  try{
    /* 登録と注文一覧を同時に読む（前の回に eBay の登録があったときだけ先読みする） */
    const pre = await get("hasE", false) ? orders().then(v => ({v}), e => ({e})) : null, j0 = await api({action: "get"}), raw = items(j0);
    const all = raw.filter(t => !t.del && !t.stopAt), live = (await get("mode", "dry")) === "on", name = t => t.name || t.mt || t.et || t.m || t.e;
    /* ① eBayで売れたか（併売の登録があるときだけ見に行く） */
    if(all.some(t => t.e)){
      await L.set({hasE: true}); const po = pre && await pre; if(po && po.e) throw po.e; const now = po ? po.v : await orders(), seen = await get("seen", null);
      if(!seen){ await L.set({seen: now}); await log("見張りを始めました（今までの注文は対象外）"); }
      else for(const id of now.filter(x => !seen.includes(x))){
        const no = await itemNo(id), hit = [];
        for(const t of all.filter(t => t.e)) if(t.e === id || (no && await itemNo(t.e) === no)) hit.push(t);
        for(const t of hit.filter(t => !t.sold)){ if(await save(t.id, {sold: "e", soldAt: nowS(), soldBy: "自動停止", chk: ""}, x => !x.sold && !x.stopAt)){ Object.assign(t, {sold: "e", soldBy: "自動停止", chk: ""}); await log("eBayで売れました：" + name(t)); } }
        const okm = await get("oks", {}); hit.filter(t => t.sold === "e").forEach(t => { okm[t.id] = Date.now(); }); Object.keys(okm).forEach(k => { if(Date.now() - okm[k] > 30 * 864e5) delete okm[k]; }); await L.set({oks: okm});   // 注文で確かめられた商品
        seen.unshift(id); await L.set({seen: seen.slice(0, 600)}); }
      const s2 = await get("seen", []), okm = await get("oks", {}); all.forEach(t => { if(t.sold === "e" && (okm[t.id] || s2.includes(t.e))) t.ok = true; });
    }
    else await L.set({hasE: false});
    await saveNos();
    /* ② 売れて止まっていない商品の、もう片方を止める */
    const tries = await get("tries", {}), tryAt = await get("tryAt", {});
    for(const t of all.filter(t => t.sold && !t.chk)){
      if(t.soldBy === "見張り" && t.sold === "e" && !t.ok){ await log("確認待ち：メールでは売れたことになっていますが、eBayの注文一覧に見つかりません（自動では止めません）：" + name(t)); continue; }
      const k = t.id + (live ? "" : "-dry"); if((tries[k] || 0) >= (live ? MAX_TRY : 1) && !(live && Date.now() - (tryAt[k] || 0) > 10 * 6e4)) continue;   // 5回だめでも、あきらめず10分ごとにやり直す
      tries[k] = (tries[k] || 0) + 1; tryAt[k] = Date.now(); await L.set({tries, tryAt});
      const t0 = Date.now(); let r; try{ r = await stopOther(t, live); }catch(e){ r = {err: e.message}; } const to = t.sold === "e" ? "メルカリ" : "eBay";
      if(r.done){ await save(t.id, {stopAt: nowS(), stopBy: "自動停止"}, x => x.sold && !x.stopAt); delete tries[k]; await L.set({tries}); await log(`${to}を止めました（${r.n ? r.n + "サイト・" : ""}${Math.round((Date.now() - t0) / 1000)}秒）：` + name(t)); note(to + "を自動で止めました", name(t)); }
      else if(r.dry) await log(`【練習】${to}を止める手前まで確認できました（${r.n ? r.n + "サイト・" : ""}${Math.round((Date.now() - t0) / 1000)}秒）：` + name(t));
      else{ err = r.err; if(r.stop){ tries[k] = MAX_TRY; await L.set({tries}); } await log(`${to}を止められませんでした（${tries[k]}回目）：${r.err}：` + name(t)); if(tries[k] === MAX_TRY || tries[k] === 1) note("⚠️ " + to + "を手で止めてください", name(t) + "\n" + r.err); }
    }
    { const e = await requests(j0, live); if(e) err = e; }
    /* ③ 手が空いている回に、各国の番号を前もって調べて覚えておく（1回20秒まで。6時間ごとに調べ直す） */
    if(!all.some(t => t.sold)){ const g = await get("tgt", {}), ids = new Set(raw.filter(t => !t.del).map(t => t.id)); let ch = false; Object.keys(g).forEach(k => { if(!ids.has(k)){ delete g[k]; ch = true; } });
      const t = all.find(t => { const o = g[t.id]; return t.e && !(o && o.e === t.e && Date.now() < (o.next || 0)); });
      if(t){ const o = g[t.id] && g[t.id].e === t.e ? g[t.id] : null, s = await siblings(t, 2e4); ch = true;
        g[t.id] = {e: t.e, ids: s.ids, no: s.no, ok: s.done && !!s.no, at: Date.now(), next: s.late ? 0 : Date.now() + (s.done ? 6 * 36e5 : 6e5)};
        if(s.done && !(o && o.ok)) await log(!s.no ? `⚠️ 説明文に管理番号が無いので、ほかの国の出品は自動で止められません：` + name(t) : s.ids.includes(t.e) ? `準備できました（eBay ${s.ids.length}サイト）：` + name(t) : `⚠️ eBayの番号 ${t.e} が出品中にありません（番号が変わった可能性。アプリで直してください）：` + name(t)); }
      if(ch) await L.set({tgt: g}); }
    /* ④ 発送通知した商品を発送待ちから外す（失敗しても、上の「止める」作業には影響させない） */
    try{ const e = await shipping(j0); if(e && !err) err = e; }catch(e){ if(!err) err = e.message; await log("⚠️ 発送の確認：" + e.message); }
  }catch(e){ err = e.message || String(e); await log("⚠️ " + err); }
  finally{ busy = 0; await L.set({last: nowS(), err}); chrome.action.setBadgeText({text: err ? "!" : ""}); chrome.action.setBadgeBackgroundColor({color: "#d33"}); } }
function note(title, message){ try{ chrome.notifications.create({type: "basic", iconUrl: "icon.png", title, message: String(message).slice(0, 200), requireInteraction: true}); }catch(_){} }
const arm = () => chrome.alarms.create("tick", {periodInMinutes: .5, delayInMinutes: .5});
chrome.runtime.onInstalled.addListener(arm); chrome.runtime.onStartup.addListener(arm);
chrome.alarms.onAlarm.addListener(a => { if(a.name === "tick") return tick(); });
chrome.runtime.onMessage.addListener((m, s, done) => { if(m === "tick"){ tick().then(() => done(1)); return true; } if(m === "retry"){ L.set({tries: {}}).then(tick).then(() => done(1)); return true; } });
