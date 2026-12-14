/**
 * ReKiL 管理番号シール ― シール発行の「依頼」用 Apps Script（2026-12-15）
 * 1. https://script.google.com で「新しいプロジェクト」→ このコードを全部貼り付けて保存
 *    （プロジェクト名は「ReKiL シール依頼」など）
 * 2. 左の歯車「プロジェクトの設定」→「スクリプト プロパティ」に
 *      PASSCODE = 社内の暗証番号（ReKiL Stock・採寸帳などと同じ番号）
 *    を追加（コードには番号を書かない）
 * 3. 「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *      次のユーザーとして実行：自分 ／ アクセスできるユーザー：全員
 *    → 表示された「ウェブアプリのURL」をClaudeのチャットに送る
 *
 * データはスプレッドシート「ReKiL 管理番号シール 依頼データ」の1枚目のシートに入ります。
 * 発行したものは状態が「発行済」になり、アプリの依頼一覧から消えます（60日たった発行済の行は自動で消します）。
 */
const SHEET_ID = "1aY9yLP3eIX_wnlFRJ8C8SzaI1GODAfUdb2SOQz1wr6M";
const COLS = ["id","num","text","qty","memo","by","reqAt","status","doneAt"];
const HEAD = ["ID","管理番号","テキスト","枚数","メモ","依頼者","依頼日時","状態","発行日時"];

function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  const pass = PropertiesService.getScriptProperties().getProperty("PASSCODE");
  if(!pass) return out({ok:false, error:"passcode_not_set"});
  if(String(p.pass||"") !== String(pass)) return out({ok:false, error:"passcode"});
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try{
    const sh = sheet_();
    if(p.action === "add"){
      const list = p.items || (p.item ? [p.item] : []), have = ids_(sh);
      list.forEach(r=>{ const id = String(r.id || ("s" + Date.now().toString(36) + Math.random().toString(36).slice(2,6)));
        if(have.indexOf(id) >= 0) return;   /* 同じ依頼を二重に入れない */
        sh.appendRow(COLS.map(k => k==="id" ? id : k==="reqAt" ? (r.reqAt || now_()) : k==="status" ? "依頼中" : k==="doneAt" ? "" : k==="qty" ? String(Math.max(1, Math.min(100, parseInt(r.qty)||1))) : String(r[k] ?? "")));
        have.push(id); });
    }else if(p.action === "done"){
      const want = (p.ids || [p.id]).map(String), have = ids_(sh), t = now_();
      want.forEach(id=>{ const i = have.indexOf(id); if(i >= 0) sh.getRange(i+2, 8, 1, 2).setValues([["発行済", t]]); });
    }else if(p.action === "remove"){
      const i = ids_(sh).indexOf(String(p.id||"")); if(i >= 0) sh.deleteRow(i+2);
    }
    cleanup_(sh);
    return out({ok:true, items: rows_(sh).filter(r => r.status !== "発行済")});
  }finally{ lock.releaseLock(); }
}
function sheet_(){ const sh = SpreadsheetApp.openById(SHEET_ID).getSheets()[0];
  if(sh.getLastRow() < 1 || String(sh.getRange(1,1).getValue()) !== "ID") sh.getRange(1,1,1,HEAD.length).setValues([HEAD]);
  return sh; }
function ids_(sh){ const n = sh.getLastRow()-1; return n>0 ? sh.getRange(2,1,n,1).getValues().map(r=>String(r[0])) : []; }
function rows_(sh){ const n = sh.getLastRow()-1; if(n<=0) return [];
  return sh.getRange(2,1,n,COLS.length).getDisplayValues().filter(r=>r[0]).map(r=>{ const o={}; COLS.forEach((k,i)=>o[k]=String(r[i]??"")); return o; }); }
function cleanup_(sh){ const n = sh.getLastRow()-1; if(n<=0) return; const v = sh.getRange(2,1,n,COLS.length).getDisplayValues(), lim = Date.now() - 60*864e5;
  for(let i=v.length-1;i>=0;i--){ if(v[i][7]==="発行済"){ const d = new Date(String(v[i][8]).replace(/\//g,"-").replace(" ","T")+"+09:00"); if(!isNaN(d) && d.getTime() < lim) sh.deleteRow(i+2); } } }
function now_(){ return Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy/MM/dd HH:mm"); }
function out(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
