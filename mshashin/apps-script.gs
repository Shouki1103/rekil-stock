/********* メルカリ写真依頼（mshashin）のデータ側（2026-12-23） *********
 * 置き場所：Apps Script「無題のプロジェクト」1kledMMQG0s9mRTOWMiL7vXm7_plEZR8oGQyUDyldn64tJ-_wJJ9kizWn（eBay出品依頼と同じ）の
 *           コードの末尾。本体側の変更は doPost の1行だけ：
 *   if(String(p.action || "").indexOf("mc") === 0) return mcHandle_(p);   ← return handle_(p); の前
 * 保存先：スプレッドシート「eBay出品依頼リスト データ」の「メルカリ写真依頼」シート。依頼・登録商品のシートには書き込まない。
 * 写真はドライブの同じ写真フォルダに「メルカリ依頼_…」の名前で保存（リンク共有はしない）。
 **********************************************************************/
const MC_SHEET = "メルカリ写真依頼";
const MC_COLS = ["id","code","hint","rank","memo","status","photos","count","thumb","title","result","reason","createdAt","updatedAt","doneAt"];
const MC_MAX = 40, MC_PREFIX = "メルカリ依頼_";

function mcHandle_(p){
  if(String(p.pass || "") !== PASSCODE) return out_({ok:false, error:"passcode"});
  if(p.action === "mcPhoto") return mcPhoto_(p);          // 写真は順番待ちなし（3枚ずつ同時に送れる）
  const lock = LockService.getScriptLock();
  try{
    lock.waitLock(20000);
    let result = null;
    switch(p.action){
      case "mcList": break;
      case "mcSave":   result = mcSave_(p.rec || {}); break;
      case "mcStatus": result = mcStatus_(p); break;
      case "mcDelete": result = mcDelete_(p.ids || []); break;
      case "mcClean":  result = mcClean_(p.ids || []); break;
      default: return out_({ok:false, error:"unknown_action"});
    }
    return out_({ok:true, result:result, jobs:rows_(MC_SHEET, MC_COLS)});
  }catch(err){ return out_({ok:false, error:String(err && err.message || err)}); }
  finally{ try{ lock.releaseLock(); }catch(_){} }
}
function mcIds_(v){ try{ const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a.map(String).filter(String) : []; }catch(_){ return []; } }
function mcRow_(id){ return rows_(MC_SHEET, MC_COLS).filter(r => r.id === String(id))[0]; }
// 写真1枚を保存。同じ名前がもうあればそれを返す＝送り直しても二重にならない
function mcPhoto_(p){
  try{
    const n = String(p.n || "");
    if(!/^[A-Za-z0-9]{6,40}$/.test(String(p.key || "")) || !/^[A-Za-z0-9]{1,20}$/.test(n)) throw new Error("bad_request");
    const m = String(p.photoData || "").match(/^data:(image\/[a-z+]+);base64,(.*)$/);
    if(!m) throw new Error("no_photo");
    const name = MC_PREFIX + p.key + "_" + n + ".jpg", f = folder_(), it = f.getFilesByName(name);
    let file = null;
    while(it.hasNext() && !file){ const x = it.next(); if(!x.isTrashed()) file = x; }
    if(!file) file = f.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name));
    return out_({ok:true, fileId:file.getId()});
  }catch(err){ return out_({ok:false, error:String(err && err.message || err)}); }
}
// 依頼を「未処理」で保存。終わっていない同じ id なら写真を足して「未処理」に戻す
function mcSave_(rec){
  const id = String(rec.id || ""), code = String(rec.code || "").trim();
  if(!/^[A-Za-z0-9]{6,40}$/.test(id)) throw new Error("no_id");
  if(!code) throw new Error("no_code");
  const prev = mcRow_(id);
  if(prev && prev.status === "done") return prev;
  const ids = prev ? mcIds_(prev.photos) : [];
  (rec.photos || []).map(String).forEach(x => { if(x && ids.indexOf(x) < 0) ids.push(x); });
  if(!ids.length) throw new Error("no_photo");
  if(ids.length > MC_MAX) throw new Error("too_many");
  const thumb = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{1,40000}$/.test(String(rec.thumb || "")) ? rec.thumb : (prev ? prev.thumb : "");
  return write_(MC_SHEET, MC_COLS, {id:id, code:code, hint:String(rec.hint || "").trim(), rank:String(rec.rank || ""), memo:String(rec.memo || "").trim(),
    status:"pending", photos:JSON.stringify(ids), count:ids.length, thumb:thumb, title:prev ? prev.title : "", result:"", reason:"",
    createdAt:(prev && prev.createdAt) || now_(), updatedAt:now_(), doneAt:""});
}
// pending＝未処理／working＝作業中／error＝確認が必要／done＝完了
function mcStatus_(p){
  if(["pending","working","error","done"].indexOf(p.status) < 0) throw new Error("bad_status");
  const f = {status:p.status, reason:p.status === "error" ? String(p.reason || "") : "", doneAt:p.status === "done" ? now_() : ""};
  if(p.title != null) f.title = String(p.title);
  if(p.result != null) f.result = String(p.result);
  return patch_(MC_SHEET, MC_COLS, p.id, f);
}
// 完了した依頼の写真だけゴミ箱へ（依頼の記録は残す）
function mcClean_(ids){
  return ids.map(id => { const r = mcRow_(id); if(!r || r.status !== "done") return null;
    mcIds_(r.photos).forEach(mcTrash_); return patch_(MC_SHEET, MC_COLS, id, {photos:"[]"}); });
}
function mcDelete_(ids){
  ids.forEach(id => { const r = mcRow_(id); if(r) mcIds_(r.photos).forEach(mcTrash_); });
  return deleteRows_(MC_SHEET, MC_COLS, ids);
}
// このアプリで保存した写真だけを消す（ほかのファイルは名前が違うので触らない）
function mcTrash_(fid){ try{ const f = DriveApp.getFileById(fid); if(f.getName().indexOf(MC_PREFIX) === 0) f.setTrashed(true); }catch(_){} }
// 下書き保存（doneAt）から3日を過ぎた「完了」の写真だけを、毎日1回ゴミ箱へ（2026-12-26 代表「依頼せずに自動で削除」）。
// トリガー（時計のマーク）から毎日 午前3時〜4時に動く。1商品ずつ順番待ちを取り、利用者の保存を長く待たせない
function mcAutoClean(){
  const lim = Date.now() - 3 * 24 * 3600 * 1000;
  const old = r => { const t = new Date(r.doneAt || "").getTime(); return r.status === "done" && mcIds_(r.photos).length > 0 && t > 0 && t <= lim; };
  const ids = rows_(MC_SHEET, MC_COLS).filter(old).map(r => r.id);
  let n = 0;
  ids.forEach(id => { const lock = LockService.getScriptLock();
    try{ lock.waitLock(20000); const r = mcRow_(id); if(r && old(r)){ mcClean_([id]); n++; } }
    catch(e){ Logger.log(id + " は次の日にやり直します：" + e); }
    finally{ try{ lock.releaseLock(); }catch(_){} } });
  Logger.log("自動削除：対象" + ids.length + "商品 / 片付けた" + n + "商品");
}
