/**
 * ReKiL 私物管理（shibutsu）のデータ側（2026-12-27）
 * 1. https://script.google.com で「新しいプロジェクト」→ このコードを全部貼り付けて保存（名前は「ReKiL 私物管理」）
 * 2. 左の歯車「プロジェクトの設定」→「スクリプト プロパティ」に PASSCODE = 社内の暗証番号（ほかのアプリと同じ）を追加
 * 3. 上の関数の選択で setup を選んで「実行」→ Googleの許可画面で許可
 * 4. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」／実行：自分／アクセス：全員 → 出たURLをClaudeに送る
 *
 * 記帳先：在庫/売上管理シートの「私物」シートの私物購入（J〜P列）。Q列はアプリが商品を見分けるためのID（隠し列）。
 * 販売側（A〜H列）には一切書かない。行の削除はせず、購入側のマスだけを上に詰める。
 * 写真はドライブの「ReKiL 私物 写真」に保存（リンク共有しない）。写真の一覧は隠しシート「私物写真」。
 */
const SS_ID = "1Q7bbCB5SuTXzHFlastxGbBy0nHyGYcdyMAm2hmxRIyY";
const SHEET = "私物", PSHEET = "私物写真", FOLDER = "ReKiL 私物 写真", PREFIX = "私物_";
const TOP = 3, COL = 10, W = 8;                       // 3行目から。J列から8列（J〜Q）
const C = {done:10, date:11, name:12, price:13, shop:14, memo:15, pay:16, id:17};
const PAYS = ["法人クレカ","私用クレカ","法人振込"];
const RID = /^[a-z0-9]{8,40}$/;

function setup(){ const s = ss_(); idCol_(s.getSheetByName(SHEET)); psheet_(s); folder_(); Logger.log("準備できました"); }

function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  const pass = PropertiesService.getScriptProperties().getProperty("PASSCODE");
  if(!pass) return out_({ok:false, error:"passcode_not_set"});
  if(String(p.pass || "") !== String(pass)) return out_({ok:false, error:"passcode"});
  try{
    if(p.action === "list") return out_({ok:true, items:list_()});
    if(p.action === "thumbs") return out_({ok:true, thumbs:thumbs_(p.fids || [])});
    if(p.action === "full") return out_({ok:true, data:full_(p.fid)});
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try{
      if(p.action === "save"){ save_(p.rec || {}, p.base); SpreadsheetApp.flush(); return out_({ok:true, items:list_()}); }
      if(p.action === "delete"){ del_(String(p.id || ""), p.base); SpreadsheetApp.flush(); return out_({ok:true, items:list_()}); }
      if(p.action === "photo") return out_({ok:true, fid:photo_(p)});
      if(p.action === "photoDel"){ photoDel_([String(p.fid || "")]); return out_({ok:true}); }
      return out_({ok:false, error:"unknown_action"});
    }finally{ lock.releaseLock(); }
  }catch(err){ return out_({ok:false, error:String(err && err.message || err)}); }
}

function ss_(){ return SpreadsheetApp.openById(SS_ID); }
function sh_(){ const s = ss_().getSheetByName(SHEET); if(!s) throw new Error("no_sheet"); if(String(s.getRange(2, C.name).getValue()) !== "商品名" || String(s.getRange(2, C.pay).getValue()) !== "支払方法") throw new Error("columns_moved"); return s; }
function idCol_(s){ const r = s.getRange(2, C.id); if(String(r.getValue()) !== "ID"){ if(String(r.getValue())) throw new Error("columns_moved"); r.setValue("ID"); s.hideColumns(C.id); } }
// 購入側の全行。商品名か購入日か金額があるものだけ
function rows_(s){
  const n = s.getLastRow() - TOP + 1; if(n <= 0) return [];
  const r = s.getRange(TOP, COL, n, W), v = r.getValues(), d = r.getDisplayValues();
  return v.map((x, i) => { const date = String(d[i][1] || "").trim().replace(/\//g, "-"), name = String(d[i][2] || "").trim(), price = typeof x[3] === "number" ? x[3] : Number(String(x[3] || "").replace(/[^\d.-]/g, "")) || 0;
    return {row:TOP + i, id:String(x[7] || ""), done:x[0] === true, date:date, name:name, price:price, shop:String(d[i][4] || ""), memo:String(d[i][5] || ""), pay:String(d[i][6] || ""), sig:[date, name, price].join("|")}; })
    .filter(x => x.date || x.name || x.price);
}
function list_(){
  const ph = {}; prow_().forEach(r => (ph[r.id] = ph[r.id] || []).push({f:r.fid, n:r.n}));
  return rows_(sh_()).map(x => { x.photos = x.id ? (ph[x.id] || []).sort((a, b) => a.n < b.n ? -1 : 1) : []; return x; });
}
// id で探す。シートに直接書いた行（IDなし）は、内容（sig）が同じ行を探す
function find_(s, id, base){
  const L = rows_(s), a = L.filter(x => x.id && x.id === id)[0]; if(a) return a;
  if(!base) return null;
  const same = L.filter(x => !x.id && x.sig === base.sig); return same.filter(x => x.row === base.row)[0] || same[0] || null;
}
function put_(s, row, k, v){
  const c = s.getRange(row, C[k]);
  if(k === "done") c.setValue(v === true);
  else if(k === "price") c.setValue(Math.round(Number(v) || 0));
  else if(k === "date") c.setValue(Utilities.parseDate(v, s.getParent().getSpreadsheetTimeZone(), "yyyy-MM-dd"));
  else c.setValue(v === "" ? "" : "'" + v);            // 「201/165」などが日付や式に変わらないよう、必ず文字で入れる
}
// 送られてきた項目だけを書く。新規は最後の商品のすぐ下。同じ id は上書きなので、送り直しても二重にならない
function save_(rec, base){
  const id = String(rec.id || ""); if(!RID.test(id)) throw new Error("no_id");
  const r = {}; ["date","name","shop","memo","pay"].forEach(k => { if(rec[k] != null) r[k] = String(rec[k]).trim().slice(0, 500); });
  if(rec.price != null) r.price = rec.price; if(rec.done != null) r.done = rec.done === true;
  if(r.date != null && !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) throw new Error("bad_date");
  if(r.pay && PAYS.indexOf(r.pay) < 0) throw new Error("bad_pay");
  const s = sh_(); idCol_(s);
  let t = find_(s, id, base), row;
  if(t) row = t.row;
  else{
    if(base || !rec.isNew) throw new Error("not_found");
    if(!r.name || !r.date) throw new Error("no_name");
    const L = rows_(s); row = L.length ? L[L.length - 1].row + 1 : TOP;
    if(row > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 20);
  }
  if(!t || t.id !== id) s.getRange(row, C.id).setValue(id);
  Object.keys(r).forEach(k => put_(s, row, k, r[k]));
}
function del_(id, base){
  const s = sh_(), t = find_(s, id, base); photoDel_(prow_().filter(r => r.id === id).map(r => r.fid));
  if(t) s.getRange(t.row, COL, 1, W).deleteCells(SpreadsheetApp.Dimension.ROWS);     // 販売側（A〜H列）は動かさない
}

/* ---- 写真 ---- */
function psheet_(s){ let p = s.getSheetByName(PSHEET); if(!p){ p = s.insertSheet(PSHEET, s.getNumSheets()); p.getRange(1, 1, 1, 5).setValues([["写真ID","商品ID","番号","小さい写真","登録日時"]]); p.hideSheet(); } return p; }
function prow_(){ const p = ss_().getSheetByName(PSHEET), n = p ? p.getLastRow() - 1 : 0; return n > 0 ? p.getRange(2, 1, n, 3).getValues().map((r, i) => ({row:i + 2, fid:String(r[0]), id:String(r[1]), n:String(r[2])})).filter(r => r.fid) : []; }
function folder_(){ const P = PropertiesService.getScriptProperties(), id = P.getProperty("FOLDER_ID"); if(id){ try{ const f = DriveApp.getFolderById(id); if(!f.isTrashed()) return f; }catch(_){} } const f = DriveApp.createFolder(FOLDER); P.setProperty("FOLDER_ID", f.getId()); return f; }
function photo_(p){
  const id = String(p.id || ""), n = String(p.n || ""); if(!RID.test(id) || !RID.test(n)) throw new Error("no_id");
  const had = prow_().filter(r => r.id === id && r.n === n)[0]; if(had) return had.fid;       // 送り直しでも二重にしない
  const m = String(p.data || "").match(/^data:(image\/jpeg);base64,(.+)$/); if(!m) throw new Error("no_photo");
  const th = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,45000}$/.test(String(p.thumb || "")) ? p.thumb : "";
  const f = folder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], PREFIX + id + "_" + n + ".jpg"));
  psheet_(ss_()).appendRow([f.getId(), id, n, th, Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm")]);
  return f.getId();
}
function thumbs_(fids){ const o = {}, p = ss_().getSheetByName(PSHEET); if(!p) return o; const want = fids.slice(0, 40).map(String); prow_().forEach(r => { if(want.indexOf(r.fid) >= 0) o[r.fid] = String(p.getRange(r.row, 4).getValue()); }); return o; }
function full_(fid){ if(!prow_().some(r => r.fid === String(fid))) throw new Error("not_found"); const b = DriveApp.getFileById(String(fid)).getBlob(); return "data:image/jpeg;base64," + Utilities.base64Encode(b.getBytes()); }
function photoDel_(fids){ if(!fids.length) return; const p = ss_().getSheetByName(PSHEET);
  prow_().filter(r => fids.indexOf(r.fid) >= 0).reverse().forEach(r => { try{ DriveApp.getFileById(r.fid).setTrashed(true); }catch(_){} p.deleteRow(r.row); }); }
function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
