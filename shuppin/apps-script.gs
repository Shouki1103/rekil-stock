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
    let result = null;
    if(p.action === "save"){ (p.lists || (p.list ? [p.list] : [])).forEach(L => saveList_(ls, is, L)); result = true; }
    else if(p.action === "remove"){ removeList_(ls, is, String(p.id || "")); result = true; }
    return out({ok:true, result, data:{lists: load_(ls, is)}, sheet: ss.getUrl()});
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
