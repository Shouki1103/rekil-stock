/**
 * ReKiL 連絡（作業依頼ボード＋申し送り帳）用 Apps Script
 * 1. https://script.google.com で「新しいプロジェクト」→ このコードを全部貼り付けて保存
 * 2. 歯車「プロジェクトの設定」→「スクリプト プロパティ」に
 *      PASSCODE   = 社内の暗証番号（ReKiL Stockなどと同じ番号）
 *      LINE_TOKEN = LINEのチャネルアクセストークン（LINEで通知するときだけ。後からでOK）
 * 3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *      次のユーザーとして実行：自分 ／ アクセスできるユーザー：全員
 *    → 「ウェブアプリのURL」をチャットに送る
 * LINEのグループに公式アカウントを入れて、グループで何か1回送ると、そのグループが通知先として自動で登録されます。
 */
const SHEET_ID = "1-9cXihe9UWxdlBoZqMYHrrhmjNDb4p1eKdVq30i4hHs";
const T_COLS = ["id","title","assignee","due","memo","done","doneAt","createdBy","createdAt"];
const N_COLS = ["id","text","author","createdAt","to"];
const P = PropertiesService.getScriptProperties();

function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  // LINE からの通知（グループに招待・メッセージ）→ 通知先グループを登録
  if(p.events){ (p.events||[]).forEach(ev=>{ const s = ev.source||{}; if(s.type==="group" && s.groupId) P.setProperty("LINE_GROUP_ID", s.groupId); if(s.type==="user"){ try{ ebayLine_(ev); }catch(_){} } }); return out({ok:true}); }
  if(/^ebay/.test(p.action||"")) return out(ebayApi_(p)); // eBay翻訳からの呼び出し
  const pass = P.getProperty("PASSCODE");
  if(!pass) return out({ok:false, error:"passcode_not_set"});
  if(String(p.pass||"") !== String(pass)) return out({ok:false, error:"passcode"});
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try{
    const ss = SpreadsheetApp.openById(SHEET_ID), ts = ss.getSheetByName("依頼"), ns = ss.getSheetByName("申し送り");
    let result = null;
    if(p.action === "saveTask"){
      const r = p.item || {}; const row = T_COLS.map(k => String(r[k] ?? ""));
      const i = ids(ts).indexOf(row[0]);
      if(i >= 0){ ts.getRange(i+2,1,1,T_COLS.length).setValues([row]); }
      else { ts.appendRow(row); line(`【作業依頼】${r.assignee ? r.assignee+"さんへ" : "全員へ"}\n${r.title}${r.due ? "\n期限："+r.due : ""}${r.memo ? "\n"+r.memo : ""}\n（依頼：${r.createdBy||""}）`); }
    }else if(p.action === "saveTasks"){
      const items = p.items || []; const existing = ids(ts);
      items.forEach(r=>{ const row = T_COLS.map(k => String(r[k] ?? "")); const i = existing.indexOf(row[0]);
        if(i >= 0){ ts.getRange(i+2,1,1,T_COLS.length).setValues([row]); } else { ts.appendRow(row); existing.push(row[0]); } });
      if(items.length){ const r0 = items[0];
        const head = `【作業依頼 ${items.length}件】${r0.assignee ? r0.assignee+"さんへ" : "全員へ"}`;
        const body = items.map((r,ix)=>`${ix+1}. ${r.title}${r.due ? "（期限 "+r.due+"）" : ""}`).join("\n");
        line(`${head}\n${body}${r0.memo ? "\n"+r0.memo : ""}\n（依頼：${r0.createdBy||""}）`); }
      result = {saved: items.length};
    }else if(p.action === "doneTask"){
      const i = ids(ts).indexOf(String(p.id)); if(i >= 0){ ts.getRange(i+2,6,1,2).setValues([[p.done?"1":"", p.done?new Date().toISOString():""]]);
        if(p.done){ const r = ts.getRange(i+2,1,1,T_COLS.length).getValues()[0]; line(`【完了】${r[1]}（${p.by||r[2]||""}）`); } }
    }else if(p.action === "removeTask"){
      const i = ids(ts).indexOf(String(p.id)); if(i >= 0) ts.deleteRow(i+2);
    }else if(p.action === "addNote"){
      const r = p.item || {}; ns.appendRow(N_COLS.map(k => String(r[k] ?? "")));
      line(`【申し送り】${r.author||""}${r.to ? "→"+r.to : ""}\n${r.text}`);
    }else if(p.action === "removeNote"){
      const i = ids(ns).indexOf(String(p.id)); if(i >= 0) ns.deleteRow(i+2);
    }
    return out({ok:true, result, tasks: rows(ts, T_COLS), notes: rows(ns, N_COLS).slice(-300), line: !!(P.getProperty("LINE_TOKEN") && P.getProperty("LINE_GROUP_ID"))});
  }finally{ lock.releaseLock(); }
}
function ids(sh){ const n = sh.getLastRow()-1; return n>0 ? sh.getRange(2,1,n,1).getValues().map(r=>String(r[0])) : []; }
function rows(sh, cols){ const n = sh.getLastRow()-1; if(n<=0) return []; return sh.getRange(2,1,n,cols.length).getValues().map(r=>{ const o={}; cols.forEach((k,i)=>o[k]=r[i] instanceof Date ? r[i].toISOString() : String(r[i]??"")); return o; }); }
function line(text){
  const token = P.getProperty("LINE_TOKEN"), to = P.getProperty("LINE_GROUP_ID"); if(!token || !to) return;
  try{ UrlFetchApp.fetch("https://api.line.me/v2/bot/message/push", {method:"post", contentType:"application/json", headers:{Authorization:"Bearer "+token}, payload: JSON.stringify({to, messages:[{type:"text", text: String(text).slice(0,4900)}]}), muteHttpExceptions:true}); }catch(_){}
}
function out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- eBayのメッセージをLINEで知らせる・LINEの返信をバイヤーへ送る（2026/12/29） ----------
 * eBay翻訳 →（ebayPush）→ 代表のLINE（1対1）。そのお知らせに「リプライ」すると → eBay翻訳の reply → バイヤー
 * 登録：ebayLineCode を実行して出た番号を、LINEの「ReKiL 連絡」に「eBay登録 123456」の形で送る
 * eBay翻訳とつなぐ：ebayPairOpen を実行 → 10分以内に eBay翻訳の lineSetup を実行 */
function ebayPairOpen(){ P.setProperty("EB_PAIR_UNTIL", String(Date.now()+10*60*1000)); Logger.log("10分以内に eBay翻訳 の lineSetup を実行してください"); }
function ebayLineCode(){ const c = String(100000+Math.floor(Math.random()*900000)); P.setProperties({EB_CODE:c, EB_CODE_UNTIL:String(Date.now()+24*3600*1000), EB_TRY:"0"}); Logger.log("LINEで送る文字：eBay登録 "+c); }
function ebayApi_(p){
  if(p.action === "ebayPair"){
    if(Date.now() > Number(P.getProperty("EB_PAIR_UNTIL")||0)) return {ok:false, error:"pair_closed"};
    if(String(p.key||"").length < 30 || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(p.url||"")) return {ok:false, error:"pair_bad"};
    P.setProperties({EB_KEY:String(p.key), EB_URL:p.url}); P.deleteProperty("EB_PAIR_UNTIL"); return {ok:true};
  }
  const key = P.getProperty("EB_KEY"); if(!key || String(p.key||"") !== key) return {ok:false, error:"key"};
  if(p.action === "ebayPush"){
    const uid = P.getProperty("EB_UID"); if(!uid) return {ok:false, error:"no_user"};
    const r = lineApi_("push", {to:uid, messages:[{type:"text", text:String(p.text||"").slice(0,4900)}]});
    if(!r.ok) return {ok:false, error:"line_"+r.code};
    const id = (((r.body||{}).sentMessages||[])[0]||{}).id;
    if(id && p.orig) P.setProperty("ebm_"+id, JSON.stringify({o:String(p.orig), b:String(p.buyer||""), t:Date.now()}));
    ebayClean_(); return {ok:true};
  }
  return {ok:false, error:"action"};
}
function ebayLine_(ev){
  const m = ev.message||{}, uid = (ev.source||{}).userId||"", text = String(m.text||"").trim();
  if(ev.type !== "message" || !uid) return;
  const say = t => lineApi_("reply", {replyToken:ev.replyToken, messages:[{type:"text", text:String(t).slice(0,4900)}]});
  const reg = text.normalize("NFKC").match(/^ebay\s*登録\s*(\d{6})$/i);
  if(reg){
    const n = Number(P.getProperty("EB_TRY")||0)+1; P.setProperty("EB_TRY", String(n));
    if(n > 5 || !P.getProperty("EB_CODE") || Date.now() > Number(P.getProperty("EB_CODE_UNTIL")||0) || reg[1] !== P.getProperty("EB_CODE")){ say("登録の番号が違うか、期限が切れています。"); return; }
    P.setProperty("EB_UID", uid); P.deleteProperty("EB_CODE");
    say("登録しました。eBayで自動返信できなかったメッセージを、ここにお知らせします。\n\n返事をするときは、お知らせを長押し →「リプライ」で日本語を送ってください。翻訳してバイヤーへ送ります。"); return;
  }
  if(uid !== P.getProperty("EB_UID")) return;
  if(!m.id || P.getProperty("ebd_"+m.id)) return; // 同じ返信を2回送らない
  P.setProperty("ebd_"+m.id, String(Date.now()));
  if(m.type !== "text"){ if(m.quotedMessageId || m.type === "image") say("文字だけ送れます。写真やスタンプはバイヤーに届きません。"); return; }
  if(!m.quotedMessageId){ say("まだ送っていません。どのバイヤーへの返事か分かるように、お知らせを長押し →「リプライ」で送ってください。"); return; }
  const hit = P.getProperty("ebm_"+m.quotedMessageId);
  if(!hit){ say("まだ送っていません。eBayのメッセージのお知らせにリプライしてください（30日より古いものには返信できません）。"); return; }
  const h = JSON.parse(hit); let r = {};
  try{ r = JSON.parse(UrlFetchApp.fetch(P.getProperty("EB_URL"), {method:"post", contentType:"application/json", payload:JSON.stringify({key:P.getProperty("EB_KEY"), action:"reply", id:m.id, orig:h.o, text}), muteHttpExceptions:true}).getContentText()); }catch(e){ r = {ok:false, error:"返事を確認できませんでした。eBayの画面で、送られたか確かめてください"}; }
  say(r.ok ? `✅ ${h.b} さんへ送りました${r.test ? "（テスト：実際には送っていません）" : ""}\n\n${r.out||""}` : `⚠️ ${h.b} さんへ送れていません\n理由：${r.error||"不明"}${r.link ? "\n\n下のリンクから、この文章を貼り付けて送ってください\n"+r.link+"\n\n"+(r.out||"") : ""}`);
}
function ebayClean_(){ const now = Date.now(), all = P.getProperties(); Object.keys(all).forEach(k=>{ let t = 0; if(k.indexOf("ebd_")===0) t = Number(all[k]); else if(k.indexOf("ebm_")===0){ try{ t = JSON.parse(all[k]).t; }catch(_){} } else return; if(now-t > 30*24*3600*1000) P.deleteProperty(k); }); }
function lineApi_(kind, payload){
  try{ const r = UrlFetchApp.fetch("https://api.line.me/v2/bot/message/"+kind, {method:"post", contentType:"application/json", headers:{Authorization:"Bearer "+P.getProperty("LINE_TOKEN")}, payload:JSON.stringify(payload), muteHttpExceptions:true});
    let b = {}; try{ b = JSON.parse(r.getContentText()); }catch(_){} return {ok:r.getResponseCode()===200, code:r.getResponseCode(), body:b}; }catch(e){ return {ok:false, code:"net"}; }
}
