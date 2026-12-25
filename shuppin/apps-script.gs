/**
 * ReKiL 出品データ 用 Apps Script
 * 1. https://script.google.com で「新しいプロジェクト」→ このコードを全部貼り付けて保存
 * 2. 左の歯車「プロジェクトの設定」→「スクリプト プロパティを追加」
 *      PASSCODE = （ほかのReKiLアプリと同じ暗証番号）
 * 3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *      次のユーザーとして実行：自分 ／ アクセスできるユーザー：全員
 *    → 表示された「ウェブアプリのURL」をチャットに送る
 * データ用のスプレッドシート「ReKiL 出品データ」は最初の通信で自動で作られます（マイドライブ）。
 */
const LIST_HEAD = ["id", "オークション", "開催日", "状態", "点数", "指値合計", "更新", "データ"];
const ITEM_HEAD = ["リストid", "順", "管理番号", "ブランド", "商品名", "指値", "データ"];

function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  const pass = PropertiesService.getScriptProperties().getProperty("PASSCODE");
  if(!pass) return out({ok:false, error:"passcode_not_set"});
  if(String(p.pass || "") !== String(pass)) return out({ok:false, error:"passcode"});
  /* 写真（商品ごとに1枚。売上入力のときに見分けるため。Googleドライブの「ReKiL 出品データ 写真」フォルダに保存） */
  if(p.action === "photo"){ try{ const f = photoFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(p.image), "image/jpeg", "shuppin_" + Date.now() + ".jpg"));
      f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); return out({ok:true, result:{id: f.getId()}}); }catch(err){ return out({ok:false, error:String(err && err.message || err)}); } }
  /* 作ったExcelを各業者の「出品依頼」フォルダに保存（同じリストの前のファイルはゴミ箱へ） */
  if(p.action === "savefile"){ try{ const f = DriveApp.getFolderById(String(p.folder)).createFile(Utilities.newBlob(Utilities.base64Decode(p.data), String(p.mime || "application/octet-stream"), String(p.name)));
      if(p.oldId){ try{ DriveApp.getFileById(String(p.oldId)).setTrashed(true); }catch(_){} }
      return out({ok:true, result:{id: f.getId(), url: f.getUrl()}}); }catch(err){ return out({ok:false, error:String(err && err.message || err)}); } }
  if(p.action === "delphoto"){ try{ if(p.id) DriveApp.getFileById(String(p.id)).setTrashed(true); }catch(_){} return out({ok:true}); }
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try{
    const ss = book_(); const ls = sheet_(ss, "リスト", LIST_HEAD), is = sheet_(ss, "商品", ITEM_HEAD);
    let result = null, tick = null;
    if(p.action === "save"){ (p.lists || (p.list ? [p.list] : [])).forEach(L => { const ch = tickChanged_(ls, L); saveList_(ls, is, L); if(ch) tick = tickRun_(L, tick); }); result = true; }
    else if(p.action === "list") tickRetry_(ls);
    else if(p.action === "remove"){ removeList_(ls, is, String(p.id || "")); result = true; }
    return out({ok:true, result, tick, data:{lists: load_(ls, is)}, sheet: ss.getUrl()});
  }catch(err){ return out({ok:false, error:String(err && err.message || err)}); }
  finally{ lock.releaseLock(); }
}
function doGet(){ return out({ok:true, app:"ReKiL 出品データ"}); }

function photoFolder_(){
  const pr = PropertiesService.getScriptProperties(); const id = pr.getProperty("PHOTO_FOLDER");
  if(id){ try{ return DriveApp.getFolderById(id); }catch(_){} }
  const f = DriveApp.createFolder("ReKiL 出品データ 写真"); pr.setProperty("PHOTO_FOLDER", f.getId()); return f;
}
function book_(){
  const pr = PropertiesService.getScriptProperties(); let id = pr.getProperty("SHEET_ID");
  if(id){ try{ return SpreadsheetApp.openById(id); }catch(_){} }
  const ss = SpreadsheetApp.create("ReKiL 出品データ"); pr.setProperty("SHEET_ID", ss.getId());
  const first = ss.getSheets()[0]; first.setName("リスト"); return ss;
}
function sheet_(ss, name, head){
  let sh = ss.getSheetByName(name); if(!sh) sh = ss.insertSheet(name);
  if(sh.getLastRow() === 0){ sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function rows_(sh, n){ const m = sh.getLastRow() - 1; return m > 0 ? sh.getRange(2, 1, m, n).getValues() : []; }
function rewrite_(sh, n, rows){
  const m = sh.getLastRow() - 1; if(m > 0) sh.getRange(2, 1, m, n).clearContent();
  if(rows.length) sh.getRange(2, 1, rows.length, n).setValues(rows);
}
function saveList_(ls, is, L){
  if(!L || !L.id) return;
  const items = L.items || []; const meta = Object.assign({}, L); delete meta.items;
  const sum = items.reduce((a, i) => a + (+String(i.price || "").replace(/[^\d]/g, "") || 0), 0);
  const row = [L.id, L.auction || "", L.date || "", L.status || "draft", items.length, sum, new Date(), JSON.stringify(meta)];
  const lr = rows_(ls, LIST_HEAD.length); const k = lr.findIndex(r => String(r[0]) === L.id);
  const prev = k >= 0 ? String(lr[k][3]) : "";
  let pm = {}; if(k >= 0){ try{ pm = JSON.parse(lr[k][7]) || {}; }catch(_){} }
  if(L.status === "sashine" && prev !== "sashine") notify_(L, items);
  if(L.reqId && L.reqId !== pm.reqId) request_(L, items, false);
  if(L.backId && L.backId !== pm.backId) request_(L, items, true);
  if(k >= 0) ls.getRange(k + 2, 1, 1, LIST_HEAD.length).setValues([row]); else ls.appendRow(row);
  const keep = rows_(is, ITEM_HEAD.length).filter(r => String(r[0]) !== L.id);
  items.forEach((it, i) => keep.push([L.id, i + 1, it.kanri || "", it.brand || "", it.name || "", it.price || "", JSON.stringify(it)]));
  rewrite_(is, ITEM_HEAD.length, keep);
}
/* 俊輔の入力が終わって「祥貴へ渡す」を押したら、指値入力のお願いをメールで送る */
const MAIL_TO = "rekil.usedclothing@gmail.com";
const AUC_NAME = {jds:"JDS【新宿】", jds_osaka:"JDS【大阪】", jwa:"JWA", apre:"アプレ", prime:"プライム", ecooku:"エコオク【ブランド】", ecotre:"エコトレ【道具】", auknet:"オークネット"};
const aucName_ = L => L.aucName || AUC_NAME[L.auction] || L.auction;
function notify_(L, items){
  try{
    const d = L.date ? (+L.date.slice(5,7)) + "/" + (+L.date.slice(8,10)) : "開催日なし", name = aucName_(L);
    if(L.auction === "auknet") return aucnetMail_(L, items, d, name);
    const empty = items.filter(i => String(i.price || "").trim() === "").length;
    const url = "https://shouki1103.github.io/rekil-stock/shuppin/?open=" + encodeURIComponent(L.id);
    const lines = items.map((i, n) => (n + 1) + ". " + [i.brand, i.name, i.model].filter(Boolean).join(" ") + (i.kanri ? "（" + i.kanri + "）" : "") + "　指値：" + (String(i.price || "").trim() ? Number(i.price).toLocaleString("ja-JP") + "円" : "未入力"));
    MailApp.sendEmail(MAIL_TO, "【出品データ】指値の入力をお願いします：" + d + " " + name + "（" + items.length + "点）",
      "俊輔の出品リストの入力が終わりました。指値を入れてください。\n\n" + d + " " + name + "　" + items.length + "点（指値が未入力 " + empty + "点）\n" + (L.memo ? "メモ：" + L.memo + "\n" : "") +
      "\n開く：" + url + "\n\n" + lines.join("\n") + "\n\n指値を入れ終わったら「Excelを作る」で出力し、業者への登録が終わったら「登録済みにする」を押してください。");
  }catch(err){ console.error(err); }
}
/* オークネット：俊輔の入力が終わったら、祥貴へ指値入力のお願い（指値を入れたら Claude がオークネットに在庫登録する） */
function aucnetMail_(L, items, d, name){
  const url = "https://shouki1103.github.io/rekil-stock/shuppin/?open=" + encodeURIComponent(L.id);
  const empty = items.filter(i => String(i.price || "").trim() === "").length;
  const lines = items.map((i, n) => (n + 1) + ". " + [i.brand, i.line, i.shape, i.name, i.model].filter(Boolean).join(" ") + "　付属品：" + (i.accyn === "有" && i.acc ? i.acc : "なし") + "　指値：" + (String(i.price || "").trim() ? Number(i.price).toLocaleString("ja-JP") + "円" : "未入力"));
  MailApp.sendEmail(MAIL_TO, "【出品データ】オークネット 指値の入力をお願いします：" + d + " " + name + "（" + items.length + "点）",
    "俊輔のオークネット出品リストの入力が終わりました。アプリで各番号の指値を入れてください（指値が未入力 " + empty + "点）。\n\n" + d + " " + name + "　" + items.length + "点\n" + (L.memo ? "メモ：" + L.memo + "\n" : "") +
    "\n開く：" + url + "\n\n" + lines.join("\n") + "\n\n指値を入れ終わったら「指値入力おわり → オークネットに登録（Claudeに依頼）」を押し、PCのChromeでオークネットを開いてチャットで「オークネット登録して」と送ってください。");
}
/* 祥貴→俊輔：出品リストの作成依頼（「俊輔に戻す」ときも俊輔に送る） */
const SHUN_TO = "saku02233@gmail.com";
function request_(L, items, back){
  try{
    const d = L.date ? (+L.date.slice(5,7)) + "/" + (+L.date.slice(8,10)) : "開催日なし", name = aucName_(L);
    const url = "https://shouki1103.github.io/rekil-stock/shuppin/?open=" + encodeURIComponent(L.id);
    const subj = back ? "【出品データ】出品リストの手直しをお願いします：" + d + " " + name : "【出品データ】出品リストの作成をお願いします：" + d + " " + name;
    const body = (back ? "祥貴から出品リストが戻されました。直して、終わったらもう一度「入力おわり → 祥貴へ渡す」を押してください。\n\n"
                       : "祥貴から出品リストの作成依頼です。商品を入れて、終わったら「入力おわり → 祥貴へ渡す」を押してください（指値は空のままでOK）。\n\n") +
      "オークション：" + name + "\n開催日：" + d + "\n" + (L.boxes ? "箱番：" + L.boxes + "\n" : "") + (L.tracking ? "追跡番号：" + L.tracking + "\n" : "") + ((L.relist || []).length ? "再出品日：" + L.relist.map(x => (+x.slice(5,7)) + "/" + (+x.slice(8,10))).join("・") + "\n" : "") + (L.due ? "★出品商品の着荷締切：" + (+L.due.slice(5,7)) + "/" + (+L.due.slice(8,10)) + "\n" : "") +
      (L.memo ? "メモ・依頼内容：" + L.memo + "\n" : "") + (items.length ? "今入っている商品：" + items.length + "点\n" : "") + "\n開く：" + url;
    MailApp.sendEmail(SHUN_TO, subj, body);
  }catch(err){ console.error(err); }
}
function removeList_(ls, is, id){
  const lr = rows_(ls, LIST_HEAD.length); const k = lr.findIndex(r => String(r[0]) === id);
  if(k >= 0) ls.deleteRow(k + 2);
  rewrite_(is, ITEM_HEAD.length, rows_(is, ITEM_HEAD.length).filter(r => String(r[0]) !== id));
}
function load_(ls, is){
  const by = {};
  rows_(is, ITEM_HEAD.length).forEach(r => { try{ (by[r[0]] = by[r[0]] || []).push(JSON.parse(r[6])); }catch(_){} });
  return rows_(ls, LIST_HEAD.length).filter(r => r[0]).map(r => { let m = {}; try{ m = JSON.parse(r[7]); }catch(_){}
    m.id = String(r[0]); m.items = by[m.id] || []; return m; });
}
function out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ==== TickTick：開催日・再出品日を変えた瞬間に、TickTick のタスクも動かす（2026-12-25 代表「変えた瞬間に」） ====
   準備（1回だけ）：TickTick の Web版 → 設定 → アカウントとセキュリティ → API Token で作ったトークンを、
   スクリプト プロパティ TICKTICK_TOKEN に入れる（トークンはチャットにもコードにも書かない）→ tickTest を1回実行して許可する。
   ・対象は「登録済み」のリストだけ（ヤフオクは除く）。今日以降の日付だけ。1日につき 10:00 出品日／15:00・18:00 出品・保留操作
   ・登録記録（TICK_LOG）は毎晩21:37の定期タスクと共通。キー「リストid|日付|時刻」が同じなので二重に入らない。I列＝タスクID、J列＝プロジェクトID
   ・日付の変更は消して作り直さず、同じタスクの日付を動かす（タグ・メモが残る）
   ・失敗したら TICK_PENDING に残し、次の読み込み（アプリを開いている間は10秒ごと）でやり直す。5回だめならメールで知らせる */
const TICK_LOG = "1IOVRnR2bNBlech71-7UUD0HYHZPBisRNKsoQ78U5Brk", TICK_API = "https://api.ticktick.com/open/v1";
const TICK_AT = [["10:00", n => n + "出品日"], ["15:00", n => n + "オークション出品/保留操作する"], ["18:00", n => n + "オークション出品/保留操作する"]];
const tickToken_ = () => PropertiesService.getScriptProperties().getProperty("TICKTICK_TOKEN");
const tickDates_ = L => String(L.status) === "done" && L.auction !== "yahoo" && L.date ? [L.date].concat((L.relist || []).filter(d => d > L.date)) : [];
function tickChanged_(ls, L){
  if(!L || !L.id || String(L.id).indexOf("__") === 0 || !tickToken_() || String(L.status) !== "done") return false;
  const r = rows_(ls, LIST_HEAD.length).find(x => String(x[0]) === L.id); let old = []; if(r){ try{ old = tickDates_(JSON.parse(r[7])); }catch(_){} }
  return JSON.stringify(old) !== JSON.stringify(tickDates_(L));
}
function tickRun_(L, sum){
  sum = sum || {moved: 0, added: 0, removed: 0, missing: 0};
  try{ const r = tickSync_(L); Object.keys(r).forEach(k => sum[k] += r[k]); tickPend_(L.id, 0); }
  catch(err){ console.error(err); sum.error = String(err && err.message || err); tickPend_(L.id, 1, sum.error); }
  return sum;
}
function tickPend_(id, fail, why){
  const pr = PropertiesService.getScriptProperties(); let q = {}; try{ q = JSON.parse(pr.getProperty("TICK_PENDING") || "{}"); }catch(_){}
  if(!fail){ if(!q[id]) return; delete q[id]; }
  else { const n = (q[id] ? q[id].n : 0) + 1; q[id] = {n, at: Date.now()};
    if(n === 5) try{ MailApp.sendEmail(MAIL_TO, "【出品データ】TickTickの日付を変えられませんでした", "出品データで変えた日付を、TickTickに反映できませんでした（5回やり直しました）。\nTickTickのタスクの日付を確認してください。\n\n理由：" + why + "\nhttps://shouki1103.github.io/rekil-stock/shuppin/?open=" + encodeURIComponent(id)); }catch(_){} }
  pr.setProperty("TICK_PENDING", JSON.stringify(q));
}
function tickRetry_(ls){
  if(!tickToken_()) return; let q = {}; try{ q = JSON.parse(PropertiesService.getScriptProperties().getProperty("TICK_PENDING") || "{}"); }catch(_){}
  const id = Object.keys(q).find(k => q[k].n < 5 && Date.now() - q[k].at > 60000 * q[k].n); if(!id) return;
  const r = rows_(ls, LIST_HEAD.length).find(x => String(x[0]) === id); let L = null; if(r){ try{ L = JSON.parse(r[7]); L.id = id; }catch(_){} }
  if(L && String(L.status) === "done") tickRun_(L); else tickPend_(id, 0);
}
function tickCall_(method, path, body){
  const r = UrlFetchApp.fetch(TICK_API + path, {method, contentType: "application/json", headers: {Authorization: "Bearer " + tickToken_()}, muteHttpExceptions: true, ...(body ? {payload: JSON.stringify(body)} : {})});
  const c = r.getResponseCode(), t = r.getContentText(); if(c === 404) return null;
  if(c < 200 || c > 299) throw new Error("TickTick " + c + (c === 401 ? "（トークンが無効です。作り直してください）" : "")); return t ? JSON.parse(t) : {};
}
const tickMs_ = (d, t) => Date.parse(d + "T" + t + ":00+09:00"), tickWhen_ = (d, t) => d + "T" + t + ":00+0900";
const tickToday_ = () => Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd");
function tickSync_(L){
  const sh = SpreadsheetApp.openById(TICK_LOG).getSheets()[0], today = tickToday_(), name = aucName_(L), st = {moved: 0, added: 0, removed: 0, missing: 0};
  /* シートが日付・時刻に直してしまうことがあるので、キー（文字）から読む */
  const rows = rows_(sh, 10).map((r, i) => { const k = String(r[0]).split("|"); return {n: i + 2, id: k[0], d: k[1], t: k[2], name: String(r[6]), tid: String(r[8] || ""), pid: String(r[9] || "")}; });
  const mine = rows.filter(r => r.id === L.id && r.d >= today), days = tickDates_(L), want = [];
  days.filter(d => d >= today).forEach(d => TICK_AT.forEach(a => want.push({d, t: a[0], title: a[1](name), kind: d === L.date ? "開催日" : "再出品日"})));
  const gone = mine.filter(r => !want.some(w => w.d === r.d && w.t === r.t)), add = want.filter(w => !mine.some(r => r.d === w.d && r.t === w.t)); if(!gone.length && !add.length) return st;
  let box = null; const inbox = () => box || (box = tickCall_("get", "/project/inbox/data") || {tasks: []});
  const same = (x, r) => x.title === r.name && Date.parse(String(x.dueDate || x.startDate || "").replace(/\+0000$/, "Z")) === tickMs_(r.d, r.t);
  const find = r => { if(r.tid && r.pid){ const x = tickCall_("get", "/project/" + r.pid + "/task/" + r.tid); if(x && x.id && x.status !== 2) return x; } return (inbox().tasks || []).find(x => same(x, r)) || null; };
  const stamp = () => Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm") + "（アプリから自動）";
  const line = (w, x) => [L.id + "|" + w.d + "|" + w.t, L.id, name, "'" + w.d, w.kind, "'" + w.t, w.title, stamp(), x.id, x.projectId], del = [];
  const make = w => { const ref = (inbox().tasks || []).find(x => /出品日$|オークション出品\/保留操作する$/.test(x.title || "") && (x.tags || []).length);
    const x = tickCall_("post", "/task", {title: w.title, startDate: tickWhen_(w.d, w.t), dueDate: tickWhen_(w.d, w.t), isAllDay: false, timeZone: "Asia/Tokyo", reminders: ["TRIGGER:PT0S"], ...(ref ? {tags: ref.tags} : {})});
    if(!x || !x.id) throw new Error("TickTick にタスクを作れませんでした"); return x; };
  gone.forEach(r => { const x = find(r), k = add.findIndex(w => w.t === r.t), w = k >= 0 ? add.splice(k, 1)[0] : null; if(!x) st.missing++;
    if(w){ let y = x; if(x){ y = tickCall_("post", "/task/" + x.id, {...x, title: w.title, startDate: tickWhen_(w.d, w.t), dueDate: tickWhen_(w.d, w.t), isAllDay: false, timeZone: "Asia/Tokyo", reminders: ["TRIGGER:PT0S"]}); if(!y) throw new Error("TickTick のタスクを変えられませんでした"); y = {id: x.id, projectId: x.projectId}; st.moved++; } else { y = make(w); st.added++; }
      sh.getRange(r.n, 1, 1, 10).setValues([line(w, y)]); }
    else { if(x){ tickCall_("delete", "/project/" + x.projectId + "/task/" + x.id); st.removed++; } del.push(r.n); } });
  add.forEach(w => { const x = (inbox().tasks || []).find(z => same(z, {name: w.title, d: w.d, t: w.t})) || make(w); st.added++; sh.appendRow(line(w, x)); });
  del.sort((a, b) => b - a).forEach(n => sh.deleteRow(n));
  return st;
}
/* 最初に1回だけ手で実行：つながるか、登録済みのタスクが見つかるかを見るだけ（TickTick は変えない） */
function tickTest(){
  if(!tickToken_()){ Logger.log("スクリプト プロパティ TICKTICK_TOKEN がありません"); return; }
  const box = tickCall_("get", "/project/inbox/data"); Logger.log("受信トレイ：" + (box && box.tasks ? box.tasks.length : "読めません") + "件"); if(!box) return;
  const sh = SpreadsheetApp.openById(TICK_LOG).getSheets()[0], today = tickToday_();
  rows_(sh, 10).forEach(r => { const k = String(r[0]).split("|"); if(k[1] < today) return; const x = (box.tasks || []).find(x => x.title === String(r[6]) && Date.parse(String(x.dueDate || x.startDate || "").replace(/\+0000$/, "Z")) === tickMs_(k[1], k[2]));
    Logger.log((x ? "○ " : "× 見つからない ") + k[1] + " " + k[2] + " " + r[6] + (x ? " タグ：" + (x.tags || []).join("・") + " お知らせ：" + (x.reminders || []).join(",") : "")); });
}
