/* ReKiL 出品データ：オークションの雛形Excel（xlsx/xlsm）のセルだけを書き換える小さな道具
   書式・プルダウン・マクロはそのまま残し、値だけを入れ替えます。
   ブラウザでもNode（雛形の掃除用）でも動くように、JSZip と DOMParser を外から受け取ります。 */
(function(root){
const NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
function colNum(s){ let n = 0; for(const ch of s) n = n*26 + (ch.charCodeAt(0)-64); return n; }
function colName(n){ let s = ""; while(n > 0){ const m = (n-1) % 26; s = String.fromCharCode(65+m) + s; n = Math.floor((n-1)/26); } return s; }
function splitRef(ref){ const m = /^([A-Z]+)(\d+)$/.exec(ref); return {c: colNum(m[1]), r: +m[2]}; }
/* Excelの日付（シリアル値）：1900年基準 */
function dateSerial(iso){ const t = Date.parse(iso + "T00:00:00Z"); return Math.round(t/864e5) + 25569; }

class Book{
  constructor(zip, env){ this.zip = zip; this.env = env; this.docs = {}; }
  static async open(data, env){ const zip = await env.JSZip.loadAsync(data); const b = new Book(zip, env); await b._index(); return b; }
  async _xml(path){ if(!this.docs[path]){ const t = await this.zip.file(path).async("string"); this.docs[path] = new this.env.DOMParser().parseFromString(t, "application/xml"); } return this.docs[path]; }
  async _index(){
    const wb = await this._xml("xl/workbook.xml");
    const rels = await this._xml("xl/_rels/workbook.xml.rels");
    const map = {}; for(const r of Array.from(rels.getElementsByTagName("Relationship"))) map[r.getAttribute("Id")] = r.getAttribute("Target");
    this.sheets = {};
    for(const s of Array.from(wb.getElementsByTagName("sheet"))){
      let t = map[s.getAttributeNS(RNS, "id") || s.getAttribute("r:id")]; t = t.replace(/^\/?xl\//, "").replace(/^\//, "");
      this.sheets[s.getAttribute("name")] = "xl/" + t;
    }
  }
  /* シートを丸ごと複製して一番後ろに足す（アプレの飛び番の箱番用）。複製したシートを返す */
  async copySheet(src, name, after, area){
    const sp = this.sheets[src]; if(!sp) throw new Error("シートがありません：" + src);
    const ser = new this.env.XMLSerializer(), P = new this.env.DOMParser();
    const nums = Object.keys(this.zip.files).concat(Object.keys(this.docs)).map(f => (/^xl\/worksheets\/sheet(\d+)\.xml$/.exec(f) || [])[1]).filter(Boolean).map(Number);
    const n = Math.max(0, ...nums) + 1, np = `xl/worksheets/sheet${n}.xml`;
    const doc = P.parseFromString(ser.serializeToString(await this._xml(sp)), "application/xml");
    for(const v of Array.from(doc.getElementsByTagName("sheetView"))) v.removeAttribute("tabSelected");
    for(const v of Array.from(doc.getElementsByTagName("sheetPr"))) v.removeAttribute("codeName");
    /* 複製元と同じ識別子（xr:uid）が重なるとExcelが修復を求めるので外す */
    for(const el of Array.from(doc.getElementsByTagName("*"))) for(const at of Array.from(el.attributes)) if(at.localName === "uid") el.removeAttributeNode(at);
    this.docs[np] = doc;
    const rp = sp.replace(/worksheets\/(sheet\d+\.xml)$/, "worksheets/_rels/$1.rels");
    /* 印刷設定などの付属ファイルは別名で複製してつなぐ（同じファイルを2つのシートで共有しない） */
    if(this.zip.file(rp)){ let t = await this.zip.file(rp).async("string");
      for(const m of [...t.matchAll(/Target="\.\.\/printerSettings\/(printerSettings\d+)\.bin"/g)]){
        const k = Math.max(0, ...Object.keys(this.zip.files).map(f => +((/printerSettings(\d+)\.bin$/.exec(f) || [0, 0])[1]))) + 1;
        this.zip.file(`xl/printerSettings/printerSettings${k}.bin`, await this.zip.file(`xl/printerSettings/${m[1]}.bin`).async("uint8array"));
        t = t.replace(m[0], `Target="../printerSettings/printerSettings${k}.bin"`); }
      this.zip.file(`xl/worksheets/_rels/sheet${n}.xml.rels`, t); }
    const rels = await this._xml("xl/_rels/workbook.xml.rels"), RL = rels.documentElement;
    const ids = Array.from(rels.getElementsByTagName("Relationship")).map(r => +(/(\d+)$/.exec(r.getAttribute("Id")) || [0, 0])[1]);
    const rid = "rId" + (Math.max(0, ...ids) + 1);
    const rel = rels.createElementNS(RL.namespaceURI, "Relationship"); rel.setAttribute("Id", rid);
    rel.setAttribute("Type", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet"); rel.setAttribute("Target", `worksheets/sheet${n}.xml`); RL.appendChild(rel);
    const wb = await this._xml("xl/workbook.xml"), sheets = wb.getElementsByTagName("sheets")[0];
    const sid = Math.max(0, ...Array.from(wb.getElementsByTagName("sheet")).map(x => +x.getAttribute("sheetId"))) + 1;
    const sh = wb.createElementNS(NS, "sheet"); sh.setAttribute("name", name); sh.setAttribute("sheetId", String(sid)); sh.setAttributeNS(RNS, "r:id", rid);
    /* after のシートのすぐ後ろに入れる（印刷範囲などのシート番号 localSheetId もずらす） */
    const list = Array.from(sheets.getElementsByTagName("sheet")), at = after ? list.findIndex(x => x.getAttribute("name") === after) : -1;
    if(at >= 0 && at < list.length - 1){ sheets.insertBefore(sh, list[at + 1]);
      for(const d of Array.from(wb.getElementsByTagName("definedName"))){ const k = d.getAttribute("localSheetId"); if(k !== null && +k > at) d.setAttribute("localSheetId", String(+k + 1)); } }
    else sheets.appendChild(sh);
    /* area：印刷範囲も写す（JBAの時計・宝石） */
    if(area){ const names = () => Array.from(sheets.getElementsByTagName("sheet")).map(x => x.getAttribute("name")), si = names().indexOf(src), ni = names().indexOf(name), dn = Array.from(wb.getElementsByTagName("definedName")).find(d => d.getAttribute("name") === "_xlnm.Print_Area" && +d.getAttribute("localSheetId") === si);
      if(dn){ const c = dn.cloneNode(true); c.setAttribute("localSheetId", String(ni)); c.textContent = `'${name}'!` + dn.textContent.split("!").pop(); dn.parentNode.insertBefore(c, dn.nextSibling); } }
    const ct = await this._xml("[Content_Types].xml"), CT = ct.documentElement;
    const ov = ct.createElementNS(CT.namespaceURI, "Override"); ov.setAttribute("PartName", "/" + np); ov.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"); CT.appendChild(ov);
    this.sheets[name] = np; return new Sheet(doc);
  }
  /* 開いたときに見えるシートを決める */
  async activate(name){ const wb = await this._xml("xl/workbook.xml"), at = Array.from(wb.getElementsByTagName("sheet")).findIndex(x => x.getAttribute("name") === name); if(at < 0) return;
    for(const v of Array.from(wb.getElementsByTagName("workbookView"))){ v.setAttribute("activeTab", String(at)); v.setAttribute("firstSheet", "0"); }
    for(const [n, p] of Object.entries(this.sheets)) for(const v of Array.from((await this._xml(p)).getElementsByTagName("sheetView"))){ if(n === name) v.setAttribute("tabSelected", "1"); else v.removeAttribute("tabSelected"); } }
  async sheet(name){ const p = this.sheets[name]; if(!p) throw new Error("シートがありません：" + name); return new Sheet(await this._xml(p)); }
  async sharedStrings(){ return this.zip.file("xl/sharedStrings.xml") ? await this._xml("xl/sharedStrings.xml") : null; }
  async save(type){
    /* 開いたときに計算し直してもらう（箱番の式など） */
    const wb = await this._xml("xl/workbook.xml");
    let cp = wb.getElementsByTagName("calcPr")[0];
    if(!cp){ cp = wb.createElementNS(NS, "calcPr"); wb.documentElement.appendChild(cp); }
    cp.setAttribute("fullCalcOnLoad", "1");
    /* 計算順の記録（calcChain）を消す。式のセルに値を入れると記録と合わなくなり、Excelで「一部の内容に問題」になるため（開くとExcelが作り直す） */
    if(this.zip.file("xl/calcChain.xml")){ this.zip.remove("xl/calcChain.xml");
      const rels = await this._xml("xl/_rels/workbook.xml.rels"); for(const r of Array.from(rels.getElementsByTagName("Relationship"))) if(/calcChain/.test(r.getAttribute("Target") || "")) r.parentNode.removeChild(r);
      const ct = await this._xml("[Content_Types].xml"); for(const o of Array.from(ct.getElementsByTagName("Override"))) if(/calcChain/.test(o.getAttribute("PartName") || "")) o.parentNode.removeChild(o); }
    const ser = new this.env.XMLSerializer();
    for(const [p, d] of Object.entries(this.docs)) this.zip.file(p, ser.serializeToString(d));
    return this.zip.generateAsync({type, compression: "DEFLATE"});
  }
}
class Sheet{
  constructor(doc){ this.doc = doc; this.data = doc.getElementsByTagName("sheetData")[0]; this.rows = new Map();
    for(const r of Array.from(this.data.getElementsByTagName("row"))) this.rows.set(+r.getAttribute("r"), r); }
  _row(n, make){
    let r = this.rows.get(n); if(r || !make) return r;
    r = this.doc.createElementNS(NS, "row"); r.setAttribute("r", String(n));
    let next = null; for(const [k, el] of this.rows) if(k > n && (!next || k < +next.getAttribute("r"))) next = el;
    this.data.insertBefore(r, next); this.rows.set(n, r); return r;
  }
  _cell(ref, make){
    const {c, r} = splitRef(ref); const row = this._row(r, make); if(!row) return null;
    let after = null;
    for(const el of Array.from(row.getElementsByTagName("c"))){
      const cc = splitRef(el.getAttribute("r")).c;
      if(cc === c) return el; if(cc > c){ after = el; break; }
    }
    if(!make) return null;
    const el = this.doc.createElementNS(NS, "c"); el.setAttribute("r", ref);
    /* 行の書式を引き継ぐ */
    row.insertBefore(el, after); row.removeAttribute("spans"); return el;
  }
  hasFormula(ref){ const el = this._cell(ref, false); return !!(el && el.getElementsByTagName("f").length); }
  /* 値を入れる。null・"" は空にする（書式は残す）。式の入ったセルは keepFormula のとき触らない */
  set(ref, v, opt = {}){
    const empty = v === null || v === undefined || v === "";
    let el = this._cell(ref, !empty); if(!el) return;
    if(opt.keepFormula && el.getElementsByTagName("f").length) return;
    while(el.firstChild) el.removeChild(el.firstChild);
    el.removeAttribute("t");
    if(empty) return;
    if(typeof v === "number" && isFinite(v)){
      const x = this.doc.createElementNS(NS, "v"); x.textContent = String(v); el.appendChild(x);
    }else{
      el.setAttribute("t", "inlineStr");
      const is = this.doc.createElementNS(NS, "is"), t = this.doc.createElementNS(NS, "t");
      /* XMLに使えない制御文字（コピーした文字に混ざるもの）があるとExcelが修復を求めるので取り除く */
      t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve"); t.textContent = String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "").slice(0, 32000); is.appendChild(t); el.appendChild(is);
    }
  }
  /* 範囲の値を空にする（式は残す） */
  clear(c1, c2, r1, r2){
    const a = colNum(c1), b = colNum(c2);
    for(const [n, row] of this.rows){ if(n < r1 || n > r2) continue;
      for(const el of Array.from(row.getElementsByTagName("c"))){
        const cc = splitRef(el.getAttribute("r")).c; if(cc < a || cc > b) continue;
        if(el.getElementsByTagName("f").length) continue;
        while(el.firstChild) el.removeChild(el.firstChild); el.removeAttribute("t");
      } }
  }
}
const XL = {Book, colNum, colName, dateSerial};
if(typeof module !== "undefined") module.exports = XL; else root.XL = XL;
})(this);
