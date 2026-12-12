/**
 * ReKiL メルカリ値下げ・再出品 用 Apps Script
 * 1. スプレッドシート「ReKiL メルカリ値下げ・再出品」を開く →「拡張機能」→「Apps Script」
 *    → 最初からあるコードを消して、このコードを全部貼り付けて保存
 * 2. 左の歯車「プロジェクトの設定」→「スクリプト プロパティ」に
 *      PASSCODE = 社内の暗証番号（ReKiL Stockなどと同じ番号）
 *    を追加（コードには番号を書かない）
 * 3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *      次のユーザーとして実行：自分 ／ アクセスできるユーザー：全員
 *    → 表示された「ウェブアプリのURL」をチャットに送る
 * ※ 暗証番号がないとデータは一切返しません。
 * 依頼（状態「依頼中」）は、PCのClaudeデスクトップアプリに「メルカリの依頼中を処理して」と頼むと、その場で作業します（定期タスクは使わない）。
 */
const SHEET_ID = "1pzEzEHKWe_G5uCfsW_R6unXPjNaHeYqGPhxhrrT07cI";
const COLS = ["id","at0","kind","at","sale","theme","end","items","state","memo","upd","reqDate"];
const TZ = "Asia/Tokyo";

function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  const pass = PropertiesService.getScriptProperties().getProperty("PASSCODE");
  if(!pass) return out({ok:false, error:"passcode_not_set"});
  if(String(p.pass || "") !== String(pass)) return out({ok:false, error:"passcode"});
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try{
    const sh = SpreadsheetApp.openById(SHEET_ID).getSheetByName("依頼");
    const now = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd HH:mm"), today = now.slice(0,10);
    let result = null;
    if(p.action === "add"){
      const r = p.req || {};
      const kind = String(r.kind || "");
      if(["コメント投稿","コメント削除","再出品"].indexOf(kind) < 0) return out({ok:false, error:"kind"});
      const items = Array.isArray(r.items) ? r.items.slice(0, 10) : [];
      if(kind === "再出品"){
        const used = rows_(sh).filter(x => x.kind === "再出品" && x.reqDate === today && x.state !== "失敗" && x.state !== "取消").reduce((n,x) => n + x.items.length, 0);
        if(used + items.length > 10) return out({ok:false, error:"limit", left: Math.max(0, 10 - used)});
      }
      const id = Utilities.getUuid().replace(/-/g,"").slice(0,8);
      sh.appendRow([id, now, kind, String(r.at || (kind === "再出品" ? "" : "今すぐ")), String(r.sale || ""), String(r.theme || ""), String(r.end || ""),
        items.length ? JSON.stringify(items.map(x => ({m: String(x.m || ""), url: String(x.url || ""), price: Number(x.price) || 0}))) : "", "依頼中", "", now, today]);
      result = id;
    } else if(p.action === "resend" || p.action === "cancel"){
      const all = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues().map(v => String(v[0]));
      const i = all.indexOf(String(p.id || ""));
      if(i < 0) return out({ok:false, error:"notfound"});
      const st = String(sh.getRange(i + 2, 9).getValue());
      if(p.action === "cancel" && st === "依頼中") sh.getRange(i + 2, 9, 1, 3).setValues([["取消", "アプリで取り消し", now]]);
      if(p.action === "resend" && (st === "失敗" || st === "取消")) sh.getRange(i + 2, 9, 1, 4).setValues([["依頼中", "もう一度送りました", now, today]]);
    }
    return out({ok:true, result, rows: rows_(sh).reverse().slice(0, 80), today});
  } finally { lock.releaseLock(); }
}
function doGet(){ return out({ok:false, error:"post_only"}); }
function rows_(sh){
  const n = sh.getLastRow() - 1; if(n < 1) return [];
  return sh.getRange(2, 1, n, COLS.length).getDisplayValues().filter(v => v[0]).map(v => {
    const o = {}; COLS.forEach((k, j) => o[k] = v[j]);
    try{ o.items = o.items ? JSON.parse(o.items) : []; }catch(_){ o.items = []; }
    o.state = o.state || "依頼中"; return o;
  });
}
function out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
