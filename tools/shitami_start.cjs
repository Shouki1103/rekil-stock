// 使い方: node tools/shitami_start.cjs YYYY-MM-DD
// 下見アプリ（shitami/index.html）の日程表から、その日に下見が始まる大会を JSON で出す。
// 日程はアプリの「開催日・下見開始日」と同じもの（SCHED_FIXED＋buildSched）を使う。
const fs = require("fs"), path = require("path");
const T = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(T || "")) { console.error("日付 YYYY-MM-DD を渡してください"); process.exit(1); }
const html = fs.readFileSync(path.join(__dirname, "..", "shitami", "index.html"), "utf8");
const a = html.indexOf("const SCHED_FIXED=[");
const b0 = html.indexOf("function buildSched(){", a);
const b = html.indexOf("_sched=out;_schedDay=t;return out;", b0);
const e = html.indexOf("}", b) + 1;
if (a < 0 || b0 < 0 || b < 0) { console.error("日程表が見つかりません"); process.exit(1); }
const code = html.slice(a, e) + "\nreturn buildSched();";
const fn = new Function("today", code);
const all = fn(() => T);
const seen = new Set();
const out = all.filter(x => x.prev === T).filter(x => {
  const k = x.date + "|" + x.auc + "|" + x.tk; if (seen.has(k)) return false; seen.add(k); return true;
}).sort((x, y) => (x.date + x.auc + x.tk).localeCompare(y.date + y.auc + y.tk));
console.log(JSON.stringify(out, null, 1));
