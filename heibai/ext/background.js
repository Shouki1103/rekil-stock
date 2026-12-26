/* ReKiL 併売ガード（2026-12-25 代表「片方で売れたら片方を自動で出品停止してほしい」）
   1分ごとに：①併売管理の登録（__heibai）を読む ②eBayの注文一覧を見て、登録した商品が売れていたら「売れた」を付ける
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
function rows(h){ return h.split(/<tr[\s>]/).slice(1).map(r => { const id = (r.match(/\/itm\/(\d{12})/) || [])[1]; if(!id) return null;
  const t = r.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " "), y = (t.match(/JPY\s*([\d,]+)/) || [])[1]; return y ? {id, jpy: +y.replace(/,/g, "")} : null; }).filter(Boolean); }
async function active(){ const all = []; for(let off = 0; off < 6000; off += 200){ const a = rows(await ebay("/sh/lst/active?limit=200&offset=" + off)); all.push(...a); if(a.length < 190) break; await sleep(800); } return all; }
const isActive = async id => rows(await ebay("/sh/lst/active?keyword=" + id)).some(x => x.id === id);
/* 説明文の Item No.（ドイツは Art.-Nr.）。どの国の出品でも同じ */
async function itemNo(id){ const c = await get("nos", {}); if(c[id]) return c[id];
  const h = await fetch("https://itm.ebaydesc.com/itmdesc/" + id, {signal: AbortSignal.timeout(20000)}).then(r => r.text());
  const t = h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " "), no = ((t.match(/(?:Item No\.|Art\.-Nr\.)\s*:?\s*([A-Za-z0-9][A-Za-z0-9-]*)/i) || [])[1] || "").toUpperCase();
  if(no){ const k = Object.keys(c); if(k.length > 1500) k.slice(0, 500).forEach(x => delete c[x]); c[id] = no; await L.set({nos: c}); } return no; }

/* ---- 画面を開いて止める ---- */
async function withTab(url, func, args){ const tab = await chrome.tabs.create({url, active: false});
  try{ for(let i = 0; i < 60; i++){ await sleep(500); const t = await chrome.tabs.get(tab.id); if(t.status === "complete") break; }
    await sleep(2500); const [r] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func, args}); return r && r.result || {err: "画面を操作できませんでした"}; }
  finally{ await chrome.tabs.remove(tab.id).catch(() => {}); } }
/* eBay：出品中の一覧でその番号だけを出し、「出品を終了」→ 確認画面の「出品を終了」 */
async function endEbay(id, live){
  const wait = async f => { for(let i = 0; i < 30; i++){ const x = f(); if(x) return x; await new Promise(r => setTimeout(r, 400)); } return null; }, vis = e => e.offsetHeight > 0, tx = e => (e.innerText || "").trim();
  const row = await wait(() => [...document.querySelectorAll("tbody tr")].find(r => r.querySelector('a[href*="/itm/' + id + '"]'))); if(!row) return {gone: true};
  const ids = new Set([...document.querySelectorAll('tbody tr a[href*="/itm/"]')].map(a => (a.getAttribute("href").match(/\d{12}/) || [])[0])); if(ids.size !== 1 || !ids.has(id)) return {err: "一覧がこの商品だけになりませんでした"};
  const more = [...row.querySelectorAll("button")].find(b => /Show other actions|その他/.test(tx(b) + (b.getAttribute("aria-label") || ""))); if(!more) return {err: "メニューのボタンが見つかりません"}; more.click();
  /* メニューは行の外に出る（2026-12-26 実画面で確認）。一覧はこの商品だけと確かめてあるので画面全体から探し、見えているものが1つのときだけ押す */
  const ends = () => [...document.querySelectorAll("button,a")].filter(b => vis(b) && !b.closest("[role=dialog]") && /^(出品を終了|End listing)$/.test(tx(b)));
  await wait(() => ends().length); const e1 = ends(); if(e1.length !== 1) return {err: e1.length ? "「出品を終了」が" + e1.length + "つあり、決められません" : "「出品を終了」が見つかりません"}; e1[0].click();
  const dlg = await wait(() => [...document.querySelectorAll("[role=dialog]")].find(d => vis(d) && /出品を終了してよろしいですか|end this listing/i.test(tx(d)))); if(!dlg) return {err: "確認画面が出ませんでした"};
  const btn = t => [...dlg.querySelectorAll("button")].find(b => vis(b) && t.test(tx(b)));
  if(!live){ const c = btn(/^(キャンセル|Cancel)$/); if(c) c.click(); return {dry: true}; }
  const ok = btn(/^(出品を終了|End listing)$/); if(!ok) return {err: "確認のボタンが見つかりません"}; ok.click(); await wait(() => !vis(dlg)); await new Promise(r => setTimeout(r, 2500)); return {done: true}; }
/* メルカリ：編集画面の「出品を一時停止する」。もう止まっていれば「出品を再開する」が出ている */
async function stopMercari(id, live){
  const wait = async f => { for(let i = 0; i < 40; i++){ const x = f(); if(x) return x; await new Promise(r => setTimeout(r, 500)); } return null; }, tx = e => (e.innerText || "").trim(), btns = () => [...document.querySelectorAll("button")].filter(b => b.offsetHeight > 0);
  if(/login|signin|signup/.test(location.href) || /^ログイン/.test(document.title)) return {err: "メルカリにログインしていません（このPCでは止められません）", stop: true};
  const b = await wait(() => btns().find(b => /^出品を(一時停止|再開)する$/.test(tx(b))));
  if(location.pathname.indexOf(id) < 0) return {err: "この商品の編集画面が開けません（売れた・消した可能性）"};
  if(!b) return {err: "「出品を一時停止する」が見つかりません"}; if(/再開/.test(tx(b))) return {done: true, already: true}; if(!live) return {dry: true};
  b.click(); await new Promise(r => setTimeout(r, 1500));
  const dlg = [...document.querySelectorAll("[role=dialog]")].find(d => d.offsetHeight > 0); if(dlg){ const ok = [...dlg.querySelectorAll("button")].find(b => /^(出品を)?一時停止する$|^はい$|^OK$/.test(tx(b))); if(!ok) return {err: "確認画面のボタンが分かりません"}; ok.click(); }
  await new Promise(r => setTimeout(r, 4000)); return {done: true}; }
const mUrl = m => "https://jp.mercari.com/sell/edit/" + m;

async function stopOther(t, live){
  if(t.sold === "e"){ if(!t.m) return {done: true};
    const r = await withTab(mUrl(t.m), stopMercari, [t.m, live]); if(!r.done || r.already) return r;
    const v = await withTab(mUrl(t.m), stopMercari, [t.m, false]); return v.already ? r : {err: "メルカリが止まったことを確かめられませんでした"}; }
  if(!t.e) return {done: true};
  /* eBay：同じ Item No. の出品を全部（アメリカ・イギリス・カナダ・オーストラリア・ドイツ） */
  const no = await itemNo(t.e), all = await active(), base = all.find(x => x.id === t.e), ids = base ? [t.e] : [];
  if(no) for(const x of all.filter(x => x.id !== t.e && (!base || Math.abs(x.jpy / base.jpy - 1) < .05))) if(await itemNo(x.id) === no) ids.push(x.id);
  let dry = false; for(const id of ids){ const r = await withTab("https://www.ebay.com/sh/lst/active?keyword=" + id, endEbay, [id, live]); if(r.err) return r; if(r.dry) dry = true; else if(!r.gone && await isActive(id)) return {err: "eBayの " + id + " が終了していません"}; await sleep(1500); }
  return dry ? {dry: true, n: ids.length} : {done: true, n: ids.length}; }

let busy = 0;
async function tick(){
  if(busy && Date.now() - busy < 8 * 6e4) return; busy = Date.now(); let err = "";
  try{
    const all = items(await api({action: "get"})).filter(t => !t.del && !t.stopAt), live = (await get("mode", "dry")) === "on", name = t => t.name || t.mt || t.et || t.m || t.e;
    /* ① eBayで売れたか（併売の登録があるときだけ見に行く） */
    if(all.some(t => t.e)){
      const now = await orders(), seen = await get("seen", null);
      if(!seen){ await L.set({seen: now}); await log("見張りを始めました（今までの注文は対象外）"); }
      else for(const id of now.filter(x => !seen.includes(x))){
        const no = await itemNo(id), hit = [];
        for(const t of all.filter(t => t.e)) if(t.e === id || (no && await itemNo(t.e) === no)) hit.push(t);
        for(const t of hit.filter(t => !t.sold)){ if(await save(t.id, {sold: "e", soldAt: nowS(), soldBy: "自動停止", chk: ""}, x => !x.sold && !x.stopAt)){ Object.assign(t, {sold: "e", soldBy: "自動停止", chk: ""}); await log("eBayで売れました：" + name(t)); } }
        const okm = await get("oks", {}); hit.filter(t => t.sold === "e").forEach(t => { okm[t.id] = Date.now(); }); Object.keys(okm).forEach(k => { if(Date.now() - okm[k] > 30 * 864e5) delete okm[k]; }); await L.set({oks: okm});   // 注文で確かめられた商品
        seen.unshift(id); await L.set({seen: seen.slice(0, 600)}); }
      const s2 = await get("seen", []), okm = await get("oks", {}); all.forEach(t => { if(t.sold === "e" && (okm[t.id] || s2.includes(t.e))) t.ok = true; });
    }
    /* ② 売れて止まっていない商品の、もう片方を止める */
    const tries = await get("tries", {});
    for(const t of all.filter(t => t.sold && !t.chk)){
      if(t.soldBy === "見張り" && t.sold === "e" && !t.ok){ await log("確認待ち：メールでは売れたことになっていますが、eBayの注文一覧に見つかりません（自動では止めません）：" + name(t)); continue; }
      const k = t.id + (live ? "" : "-dry"); if((tries[k] || 0) >= (live ? MAX_TRY : 1)) continue;
      tries[k] = (tries[k] || 0) + 1; await L.set({tries});
      let r; try{ r = await stopOther(t, live); }catch(e){ r = {err: e.message}; } const to = t.sold === "e" ? "メルカリ" : "eBay";
      if(r.done){ await save(t.id, {stopAt: nowS(), stopBy: "自動停止"}, x => x.sold && !x.stopAt); delete tries[k]; await L.set({tries}); await log(`${to}を止めました${r.n ? "（" + r.n + "サイト）" : ""}：` + name(t)); note(to + "を自動で止めました", name(t)); }
      else if(r.dry) await log(`【練習】${to}を止める手前まで確認できました${r.n ? "（" + r.n + "サイト）" : ""}：` + name(t));
      else{ err = r.err; if(r.stop){ tries[k] = MAX_TRY; await L.set({tries}); } await log(`${to}を止められませんでした（${tries[k]}回目）：${r.err}：` + name(t)); if(tries[k] >= MAX_TRY || tries[k] === 1) note("⚠️ " + to + "を手で止めてください", name(t) + "\n" + r.err); }
    }
  }catch(e){ err = e.message || String(e); await log("⚠️ " + err); }
  finally{ busy = 0; await L.set({last: nowS(), err}); chrome.action.setBadgeText({text: err ? "!" : ""}); chrome.action.setBadgeBackgroundColor({color: "#d33"}); } }
function note(title, message){ try{ chrome.notifications.create({type: "basic", iconUrl: "icon.png", title, message: String(message).slice(0, 200), requireInteraction: true}); }catch(_){} }
const arm = () => chrome.alarms.create("tick", {periodInMinutes: 1, delayInMinutes: .1});
chrome.runtime.onInstalled.addListener(arm); chrome.runtime.onStartup.addListener(arm);
chrome.alarms.onAlarm.addListener(a => { if(a.name === "tick") return tick(); });
chrome.runtime.onMessage.addListener((m, s, done) => { if(m === "tick"){ tick().then(() => done(1)); return true; } if(m === "retry"){ L.set({tries: {}}).then(tick).then(() => done(1)); return true; } });
