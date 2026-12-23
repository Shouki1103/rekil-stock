/********* eBay出品依頼（irai）データ側に足した「写真依頼」の部分（2026-12-23） *********
 * 本体は Apps Script「無題のプロジェクト」1kledMMQG0s9mRTOWMiL7vXm7_plEZR8oGQyUDyldn64tJ-_wJJ9kizWn
 * （依頼・登録商品の処理と暗証番号は本体側。ここには写真依頼の部分だけを控えとして置く）
 * 本体側の変更は3か所だけ：
 *   1) handle_ の暗証番号の確認のすぐ後：if(p.action === "pjPhoto") return pjPhoto_(p);
 *   2) switch に case "pjSave" / "pjStatus" / "pjDelete" / "pjClean"
 *   3) 返す内容に photoJobs:rows_(PJ_SHEET, PJ_COLS)
 * 「依頼」「登録商品」のシートには書き込まない。
 ****************************************************************************/
const PJ_SHEET = "写真依頼";
const PJ_COLS = ["id","code","status","photos","count","reason","result","note","delOk","createdAt","updatedAt","doneAt"];
const PJ_MAX = 24, PJ_PREFIX = "写真依頼_";

function pjIds_(v){ try{ const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a.map(String).filter(String) : []; }catch(_){ return []; } }
function pjRow_(id){ return rows_(PJ_SHEET, PJ_COLS).filter(r => r.id === String(id))[0]; }
// 写真1枚を保存（順番待ちをしないので3枚ずつ同時に送れる）。同じ名前の写真がもうあれば、それを返す＝送り直しても二重にならない
function pjPhoto_(p){
  try{
    const key = safeId_(p.key), n = Number(p.n);
    if(!p.key || !(n >= 1 && n <= 99)) throw new Error("bad_request");
    const m = String(p.photoData || "").match(/^data:(image\/[a-z+]+);base64,(.*)$/);
    if(!m) throw new Error("no_photo");
    const name = PJ_PREFIX + key + "_" + ("0" + n).slice(-2) + ".jpg", f = folder_(), it = f.getFilesByName(name);
    let file = null;
    while(it.hasNext() && !file){ const x = it.next(); if(!x.isTrashed()) file = x; }
    if(!file) file = f.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name));
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return out_({ok:true, fileId:file.getId()});
  }catch(err){ return out_({ok:false, error:String(err && err.message || err)}); }
}
// 依頼を「未処理」で保存。同じ id がまだ終わっていなければ写真を足して「未処理」に戻す（送り直しても二重にならない）
function pjSave_(rec){
  const code = String(rec.code || "").trim(), id = safeId_(rec.id);
  if(!code) throw new Error("no_code");
  if(!rec.id) throw new Error("no_id");
  const prev = pjRow_(id);
  if(prev && prev.status === "done") throw new Error("already_done");   // 終わった依頼に混ぜない（アプリが新しい依頼として送り直す）
  const ids = prev ? pjIds_(prev.photos) : [];
  (rec.photos || []).map(String).forEach(x => { if(x && ids.indexOf(x) < 0) ids.push(x); });
  if(!ids.length) throw new Error("no_photo");
  if(ids.length > PJ_MAX) throw new Error("too_many");
  return write_(PJ_SHEET, PJ_COLS, {id:id, code:code, status:"pending", photos:JSON.stringify(ids), count:ids.length, reason:"", result:"",
    note:prev ? prev.note : "", delOk:rec.delOk ? "1" : "", createdAt:(prev && prev.createdAt) || now_(), updatedAt:now_(), doneAt:""});
}
// 状態を変える（pending＝未処理／working＝作業中／error＝確認が必要／done＝完了）。完了で「削除してよい」なら写真をゴミ箱へ
function pjStatus_(p){
  if(["pending","working","error","done"].indexOf(p.status) < 0) throw new Error("bad_status");
  if(!pjRow_(p.id)) throw new Error("not_found");
  const f = {status:p.status, reason:p.status === "error" ? String(p.reason || "") : "", doneAt:p.status === "done" ? now_() : ""};
  if(p.result != null) f.result = String(p.result);
  if(p.note != null) f.note = String(p.note);
  const r = patch_(PJ_SHEET, PJ_COLS, p.id, f);
  return (p.status === "done" && r.delOk === "1") ? pjClean_([p.id]) : r;
}
// 写真だけゴミ箱へ（完了した依頼だけ）
function pjClean_(ids){
  return ids.map(id => { const r = pjRow_(id); if(!r || r.status !== "done") return null;
    pjIds_(r.photos).forEach(pjTrash_);
    return patch_(PJ_SHEET, PJ_COLS, id, {photos:"[]"}); });
}
function pjDelete_(ids){
  ids.forEach(id => { const r = pjRow_(id); if(r) pjIds_(r.photos).forEach(pjTrash_); });
  return deleteRows_(PJ_SHEET, PJ_COLS, ids);
}
// 写真依頼で保存した写真だけを消す（ほかのファイルは名前が違うので触らない）
function pjTrash_(fid){ try{ const f = DriveApp.getFileById(fid); if(f.getName().indexOf(PJ_PREFIX) === 0) f.setTrashed(true); }catch(_){} }
