/* 出品データ：「登録済み」なのにドライブに保存されていないリストのExcelを作る（定期タスク用）
   ① 作る:   node tools/shuppin_drive.cjs build sheet.json 出力フォルダ
      sheet.json = {"lists": シート「リスト」A:H の値（get_values の values）, "items": シート「商品」A:G の値}
      出力フォルダに Excel と manifest.json（[{id, row, file, name, folder, mime}]）を作る。
   ② 書き戻し: node tools/shuppin_drive.cjs writeback sheet.json uploaded.json
      uploaded.json = [{id, driveId, driveUrl, name}] → シートに書く [{range, value}] を出す（H列の JSON に driveId 等を足す）
   必要: npm i @xmldom/xmldom （作業用フォルダで） → NODE_PATH で渡す */
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "shuppin");
const JSZip = require(path.join(__dirname, "..", "lib", "jszip.min.js"));
const {DOMParser, XMLSerializer} = require("@xmldom/xmldom");
const XL = require(path.join(root, "xl.js")), A = require(path.join(root, "auc.js"));
const [, , mode, inp, outDir] = process.argv;
const sh = JSON.parse(fs.readFileSync(inp, "utf8"));
const by = {}; (sh.items || []).slice(1).forEach(r => { try{ (by[r[0]] = by[r[0]] || []).push(JSON.parse(r[6])); }catch(_){} });
const lists = (sh.lists || []).map((r, k) => { if(k === 0 || !r[0]) return null; let m = {}; try{ m = JSON.parse(r[7]); }catch(_){ return null; }
  m.id = String(r[0]); m.items = by[m.id] || []; m._row = k + 1; return m; }).filter(Boolean);
if(mode === "writeback"){
  const up = JSON.parse(fs.readFileSync(outDir, "utf8")), d = new Date(Date.now() + 9 * 3600e3).toISOString(), at = d.slice(5, 10).replace("-", "/") + " " + d.slice(11, 16);
  const res = up.filter((u, i) => up.findIndex(x => x.id === u.id) === i).map(u => { const more = up.filter(x => x.id === u.id).slice(1).map(x => ({id: x.driveId, url: x.driveUrl, name: x.name}));   /* コメ兵はバッグと小物で2つ */ const k = (sh.lists || []).findIndex(r => String(r[0]) === u.id); if(k < 1) return null;
    const m = JSON.parse(sh.lists[k][7]); Object.assign(m, {driveId: u.driveId, driveUrl: u.driveUrl, driveName: u.name, driveAt: at, updated: Date.now()}, more.length ? {driveMore: more} : {});
    return {range: `リスト!H${k + 1}`, value: JSON.stringify(m)}; }).filter(Boolean);
  console.log(JSON.stringify(res)); process.exit(0); }
fs.mkdirSync(outDir, {recursive: true});
const jst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const yy = d => String(d || jst).slice(2, 10).replace(/-/g, "");
(async () => {
  const man = [];
  for(const L of lists){
    if(!L || L.status !== "done" || L.driveId) continue;
    const a = A.AUC.find(x => x.id === L.auction), dv = A.DRIVE[L.auction];
    if(!a || a.noXl || !dv || !(L.items || []).length) continue;
    for(const pt of A.parts(L, L.items)){
    const tpl = a.csv ? null : fs.readFileSync(path.join(root, pt ? pt.file : a.file));   // モノバンクはCSV（雛形ファイルなし）
    const book = await A.build(L, L.items, {JSZip, DOMParser, XMLSerializer, XL}, tpl, pt);
    const buf = await book.save("nodebuffer");
    const name = `${dv.name(yy(a.id.startsWith("eco") ? A.reqDay(L) : jst), yy(L.date))}${pt ? "_" + pt.label : ""}.${a.ext}`, file = path.join(outDir, `${L.id}${pt ? "_" + pt.key : ""}.${a.ext}`);
    fs.writeFileSync(file, buf);
    man.push({id: L.id, row: L._row, file: path.resolve(file), name, folder: dv.folder,
      mime: a.csv ? "text/csv" : a.ext === "xlsm" ? "application/vnd.ms-excel.sheet.macroEnabled.12" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
    } }
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(man, null, 1));
  console.log(`作成 ${man.length}件`);
})().catch(e => { console.error(e); process.exit(1); });
