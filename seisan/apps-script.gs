/**
 * ReKiL 記帳の手伝い・湿度の記録 用 Apps Script（2026-12-28）
 * できること：① アプリ「精算書」から、確認して押した売上を 在庫/売上管理シート に入れる ② SwitchBot の温湿度を30分ごとに記録し、高い状態が続いたらメール
 * 準備（1回だけ・rekil か shouki110329 など、在庫/売上管理シートを直せるアカウントで）
 *  1. https://script.google.com →「新しいプロジェクト」→ このコードを全部貼り付けて保存
 *  2. 左の歯車「プロジェクトの設定」→「スクリプト プロパティを追加」
 *       PASSCODE        = ほかのReKiLアプリと同じ暗証番号
 *       SWITCHBOT_TOKEN = SwitchBotアプリのトークン   ┐ 湿度を使うときだけ。鍵はチャットにもコードにも書かない
 *       SWITCHBOT_SECRET= SwitchBotアプリのシークレット┘
 *  3. 上の関数選びで「setup」を選んで「実行」→ 許可する（湿度の記録が始まる）
 *  4. 「デプロイ」→「新しいデプロイ」→ ウェブアプリ／実行：自分／アクセス：全員 → 出てきたURLをチャットに送る
 */
const SS_ID = "1Q7bbCB5SuTXzHFlastxGbBy0nHyGYcdyMAm2hmxRIyY", LIST = "商品リスト", MAIL_TO = "rekil.usedclothing@gmail.com", HIGH = 65, HOURS = 3;

function doPost(e){
  let p = {}; try{ p = JSON.parse(e.postData.contents || "{}"); }catch(_){}
  const pass = P_().getProperty("PASSCODE"); if(!pass) return out_({ok:false, error:"passcode_not_set"}); if(String(p.pass || "") !== String(pass)) return out_({ok:false, error:"passcode"});
  try{
    if(p.action === "humid") return out_({ok:true, devices:humid_()});
    if(p.action === "sell") return out_({ok:true, result:sell_(p.items || [])});
    return out_({ok:false, error:"unknown_action"});
  }catch(err){ return out_({ok:false, error:String(err && err.message || err)}); }
}
function doGet(){ return out_({ok:true, app:"ReKiL 記帳の手伝い"}); }
function out_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function P_(){ return PropertiesService.getScriptProperties(); }

/* ---- 売上を入れる ----
   商品名・仕入値・仕入先・仕入日が全部同じで「出品中」の行だけを書き換える。無ければ何も書かずに not_found を返す（行番号では決めない）。
   op：1件ごとの番号。同じ op は二度と書かない（まとめ箱は同じ名前・同じ値段の行がいくつもあるため） */
function sell_(L){
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try{
    const ss = SpreadsheetApp.openById(SS_ID), s = ss.getSheetByName(LIST), tz = ss.getSpreadsheetTimeZone(), n = s.getLastRow() - 3; if(n < 1) throw new Error("empty_sheet");
    const V = s.getRange(4, 1, n, 13).getValues(), F = s.getRange(4, 13, n, 1).getFormulas(), done = JSON.parse(P_().getProperty("OPS") || "[]");
    const day = v => v instanceof Date ? Utilities.formatDate(v, tz, "yyyy-MM-dd") : String(v || "").replace(/\//g, "-");
    const R = L.slice(0, 100).map(i => {
      if(done.indexOf(i.op) >= 0) return {op:i.op, ok:true, again:true};
      if(!(i.sale > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(i.sold || "") || !i.ch) return {op:i.op, ok:false, error:"bad_item"};
      const k = V.findIndex(v => String(v[1]) === i.name && Number(v[2]) === Number(i.cost) && String(v[3]).trim() === i.src && day(v[4]) === i.buy && v[7] === "出品中" && !v[8] && !v[9]);
      if(k < 0) return {op:i.op, ok:false, error:"not_found"};
      const r = k + 4; s.getRange(r, 8, 1, 4).setValues([["売却済み", Utilities.parseDate(i.sold, tz, "yyyy-MM-dd"), Number(i.sale), i.ch]]);
      if(!F[k][0] && i.fee != null) s.getRange(r, 13).setValue(Number(i.fee));   // 手数料が数式で自動計算されている行は触らない
      V[k][7] = "売却済み"; done.push(i.op); return {op:i.op, ok:true, no:String(V[k][0])};
    });
    P_().setProperty("OPS", JSON.stringify(done.slice(-400))); return R;
  }finally{ lock.releaseLock(); }
}

/* ---- 湿度 ---- */
function setup(){ ScriptApp.getProjectTriggers().forEach(t => { if(t.getHandlerFunction() === "record") ScriptApp.deleteTrigger(t); }); SpreadsheetApp.openById(SS_ID).getName(); if(P_().getProperty("SWITCHBOT_TOKEN")){ ScriptApp.newTrigger("record").timeBased().everyMinutes(30).create(); record(); Logger.log("湿度の記録を始めました：" + JSON.stringify(humid_().map(d => d.name))); } else Logger.log("売上の書き込みだけ使えます（SwitchBotの鍵はまだ入っていません）"); }
function api_(path){
  const t = P_().getProperty("SWITCHBOT_TOKEN"), sec = P_().getProperty("SWITCHBOT_SECRET"), ms = String(Date.now()), nonce = Utilities.getUuid();
  const sign = Utilities.base64Encode(Utilities.computeHmacSha256Signature(t + ms + nonce, sec));
  const r = JSON.parse(UrlFetchApp.fetch("https://api.switch-bot.com/v1.1" + path, {headers:{Authorization:t, sign:sign, t:ms, nonce:nonce}, muteHttpExceptions:true}).getContentText());
  if(r.statusCode !== 100) throw new Error("switchbot_" + r.statusCode + " " + (r.message || "")); return r.body;
}
function book_(){ const id = P_().getProperty("LOG_ID"); if(id){ try{ return SpreadsheetApp.openById(id).getSheets()[0]; }catch(_){} } const ss = SpreadsheetApp.create("ReKiL 湿度の記録"); P_().setProperty("LOG_ID", ss.getId()); const s = ss.getSheets()[0]; s.appendRow(["日時", "場所", "ID", "温度", "湿度"]); s.setFrozenRows(1); return s; }
function record(){
  const D = (api_("/devices").deviceList || []).filter(d => /Meter|Hub 2|Hub 3|WoIOSensor/i.test(d.deviceType)), s = book_(), now = new Date(), rows = [];
  D.forEach(d => { try{ const b = api_("/devices/" + d.deviceId + "/status"); if(b.humidity > 0) rows.push([now, d.deviceName, d.deviceId, b.temperature, b.humidity]); }catch(err){ console.error(err); } });
  if(rows.length) s.getRange(s.getLastRow() + 1, 1, rows.length, 5).setValues(rows);
  const extra = s.getLastRow() - 1 - 20000; if(extra > 0) s.deleteRows(2, extra);
  warn_();
}
function humid_(){ const s = book_(), n = Math.min(s.getLastRow() - 1, 48 * 7 * 6), by = {}; if(n > 0) s.getRange(s.getLastRow() - n + 1, 1, n, 5).getValues().forEach(v => { if(Date.now() - v[0] > 7 * 864e5) return; const d = by[v[2]] = by[v[2]] || {id:v[2], name:v[1], log:[]}; d.name = v[1]; d.log.push([+v[0], v[3], v[4]]); }); return Object.keys(by).map(k => by[k]); }
/* 65%以上が3時間続いたら、場所ごとに1日1回だけメール（8〜22時） */
function warn_(){
  const h = Number(Utilities.formatDate(new Date(), "Asia/Tokyo", "H")), day = Utilities.formatDate(new Date(), "Asia/Tokyo", "yyyy-MM-dd"); if(h < 8 || h >= 22) return; const sent = JSON.parse(P_().getProperty("SENT") || "{}");
  const L = humid_().filter(d => { const w = d.log.filter(x => Date.now() - x[0] <= HOURS * 36e5 + 6e5); return w.length >= HOURS * 2 - 1 && w.every(x => x[2] >= HIGH) && sent[d.id] !== day; }); if(!L.length) return;
  MailApp.sendEmail(MAIL_TO, "【在庫の湿度】" + L.map(d => d.name + " " + d.log[d.log.length - 1][2] + "%").join("・") + "：除湿をお願いします", "湿度" + HIGH + "%以上が" + HOURS + "時間続いています。革のカビ・ベタつきを防ぐため、除湿機か換気をお願いします。\n\n" + L.map(d => "・" + d.name + "：湿度 " + d.log[d.log.length - 1][2] + "%／" + d.log[d.log.length - 1][1] + "℃").join("\n") + "\n\n動きを見る：https://shouki1103.github.io/rekil-stock/shitsudo/");
  L.forEach(d => sent[d.id] = day); P_().setProperty("SENT", JSON.stringify(sent));
}
