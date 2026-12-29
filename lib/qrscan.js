/* ReKiL 共通：QRを読む部品（2026-12-28）。jsQR はシールの写真をほとんど読めなかったため、ZXing（lib/zxing。zxing-wasm 3.1.9・MIT）を使う
   ・RekilScan.ready() … カメラを開く時に先に呼んでおく（約1MB。2回目からは端末の保存分）
   ・await RekilScan.read(video か canvas か img) → 読めた文字。読めなければ ""
   ・await RekilScan.grid(canvas か img) → {text, n, dark}。QRの白黒のます目をそのまま取り出す（同じQRを印刷し直す時に使う）。2つ以上写っていたら {many:true}
   ・await RekilScan.code(img) → 発送コード（QRか縦線の Code128）。{text, n, dark, box} か {text, bars:[太さ…], mods, box}。縦線は太さをそのまま取り出す
   ・read(v, max, true) は縦線の Code128 も読む */
(function(){
  if(window.RekilScan) return;
  const me = document.currentScript.src, at = p => new URL(p, me).href; let R = null, det = null, det2 = null, bad = false; const c = document.createElement("canvas"), g = c.getContext("2d", {willReadFrequently:true});
  try{ if("BarcodeDetector" in window) { det = new BarcodeDetector({formats:["qr_code"]}); det2 = new BarcodeDetector({formats:["qr_code", "code_128"]}); } }catch(_){}
  const js = u => new Promise((ok, ng) => { const s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = ng; document.head.append(s); });
  const ready = () => R || (R = (async () => { if(!window.ZXingWASM) await js(at("zxing/reader.js?v=3.1.9")); await ZXingWASM.prepareZXingModule({overrides:{locateFile:(p, d) => p.endsWith(".wasm") ? at("zxing/zxing_reader.wasm?v=3.1.9") : d + p}, fireImmediately:true}); })().catch(e => { R = null; bad = true; throw e; }));
  function shot(v, max){ const w = v.videoWidth || v.naturalWidth || v.width, h = v.videoHeight || v.naturalHeight || v.height; if(!w) return null; const k = Math.min(1, max / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(v, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); }
  async function read(v, max = 1280, bar){
    if(det) try{ const r = await (bar ? det2 || det : det).detect(v); if(r[0]) return r[0].rawValue; if(v.videoWidth) return ""; }catch(_){ det = null; }
    const d = shot(v, max); if(!d) return "";
    try{ await ready(); const r = await ZXingWASM.readBarcodes(d, {formats:bar ? ["QRCode", "Code128"] : ["QRCode"], maxNumberOfSymbols:1, tryHarder:true}); return r[0] ? r[0].text : ""; }
    catch(_){ if(typeof jsQR === "function"){ const r = jsQR(d.data, d.width, d.height, {inversionAttempts:"dontInvert"}); return r ? r.data : ""; } return ""; }
  }
  async function grid(v, max = 3000){ await ready(); for(const m of [max, 1280]){ const d = shot(v, m); if(!d) return null; const r = (await ZXingWASM.readBarcodes(d, {formats:["QRCode"], maxNumberOfSymbols:4, tryHarder:true})).filter(x => x.isValid !== false && x.symbol && x.symbol.data && x.symbol.width === x.symbol.height && x.symbol.width >= 21);
    if(new Set(r.map(x => x.text)).size > 1) return {many:true}; if(r[0]) return {text:r[0].text, n:r[0].symbol.width, dark:Array.from(r[0].symbol.data, b => b === 0)}; } return null; }
  /* 縦線：真ん中の1行の白黒の太さを、6本＝11のきまり（Code128）で整数に直す。3行で同じになった時だけ使う */
  function bars(d, p){ const row = y => { const at = x => { const i = (y * d.width + x) * 4; return d.data[i] * .3 + d.data[i+1] * .59 + d.data[i+2] * .11 < 128; }; let a = Math.max(0, Math.round(p.topLeft.x) - 8), b = Math.min(d.width - 1, Math.round(p.topRight.x) + 8); while(a < b && !at(a)) a++; while(b > a && !at(b)) b--;
      const r = []; let n = 1; for(let x = a + 1; x <= b; x++) if(at(x) === at(x - 1)) n++; else{ r.push(n); n = 1; } r.push(n); if((r.length - 7) % 6 || r.length < 25) return null;
      const o = []; for(let i = 0; i < r.length;){ const last = r.length - i === 7, g = r.slice(i, i + (last ? 7 : 6)), u = g.reduce((s, v) => s + v, 0) / (last ? 13 : 11), w = g.map(v => Math.max(1, Math.round(v / u))); if(w.reduce((s, v) => s + v, 0) !== (last ? 13 : 11)) return null; o.push(...w); i += g.length; } return o; };
    const t = p.topLeft.y, h = p.bottomLeft.y - t, L = [.3, .4, .5, .6, .7].map(k => row(Math.round(t + h * k))).filter(Boolean).map(r => r.join()); const w = L.find(s => L.filter(x => x === s).length >= 3); return w ? w.split(",").map(Number) : null; }
  async function code(v, max = 3000){ await ready(); const d = shot(v, max); if(!d) return null; const r = (await ZXingWASM.readBarcodes(d, {formats:["QRCode", "Code128"], maxNumberOfSymbols:6, tryHarder:true})).filter(x => x.isValid !== false); if(new Set(r.map(x => x.text)).size > 1) return {many:true}; const x = r[0]; if(!x) return null;
    const p = x.position, k = (v.naturalWidth || v.width) / d.width, box = {x:Math.min(p.topLeft.x, p.bottomLeft.x) * k, y:Math.min(p.topLeft.y, p.topRight.y) * k, w:(p.topRight.x - p.topLeft.x) * k};
    if(/QR/i.test(x.format)){ const g = await grid(v, max); return g && g.text === x.text ? {...g, box} : null; } const b = bars(d, p); return b ? {text:x.text, bars:b, mods:b.reduce((s, n) => s + n, 0), box} : null; }
  window.RekilScan = {ready, read, grid, code, get failed(){ return bad; }};
})();
