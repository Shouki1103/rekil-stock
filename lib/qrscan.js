/* ReKiL 共通：QRを読む部品（2026-12-28）。jsQR はシールの写真をほとんど読めなかったため、ZXing（lib/zxing。zxing-wasm 3.1.9・MIT）を使う
   ・RekilScan.ready() … カメラを開く時に先に呼んでおく（約1MB。2回目からは端末の保存分）
   ・await RekilScan.read(video か canvas か img) → 読めた文字。読めなければ ""
   ・await RekilScan.grid(canvas か img) → {text, n, dark}。QRの白黒のます目をそのまま取り出す（同じQRを印刷し直す時に使う）。2つ以上写っていたら {many:true} */
(function(){
  if(window.RekilScan) return;
  const me = document.currentScript.src, at = p => new URL(p, me).href; let R = null, det = null, bad = false; const c = document.createElement("canvas"), g = c.getContext("2d", {willReadFrequently:true});
  try{ if("BarcodeDetector" in window) det = new BarcodeDetector({formats:["qr_code"]}); }catch(_){}
  const js = u => new Promise((ok, ng) => { const s = document.createElement("script"); s.src = u; s.onload = ok; s.onerror = ng; document.head.append(s); });
  const ready = () => R || (R = (async () => { if(!window.ZXingWASM) await js(at("zxing/reader.js?v=3.1.9")); await ZXingWASM.prepareZXingModule({overrides:{locateFile:(p, d) => p.endsWith(".wasm") ? at("zxing/zxing_reader.wasm?v=3.1.9") : d + p}, fireImmediately:true}); })().catch(e => { R = null; bad = true; throw e; }));
  function shot(v, max){ const w = v.videoWidth || v.naturalWidth || v.width, h = v.videoHeight || v.naturalHeight || v.height; if(!w) return null; const k = Math.min(1, max / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); g.drawImage(v, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); }
  async function read(v, max = 1280){
    if(det) try{ const r = await det.detect(v); if(r[0]) return r[0].rawValue; if(v.videoWidth) return ""; }catch(_){ det = null; }
    const d = shot(v, max); if(!d) return "";
    try{ await ready(); const r = await ZXingWASM.readBarcodes(d, {formats:["QRCode"], maxNumberOfSymbols:1, tryHarder:true}); return r[0] ? r[0].text : ""; }
    catch(_){ if(typeof jsQR === "function"){ const r = jsQR(d.data, d.width, d.height, {inversionAttempts:"dontInvert"}); return r ? r.data : ""; } return ""; }
  }
  async function grid(v, max = 3000){ await ready(); for(const m of [max, 1280]){ const d = shot(v, m); if(!d) return null; const r = (await ZXingWASM.readBarcodes(d, {formats:["QRCode"], maxNumberOfSymbols:4, tryHarder:true})).filter(x => x.isValid !== false && x.symbol && x.symbol.data && x.symbol.width === x.symbol.height && x.symbol.width >= 21);
    if(new Set(r.map(x => x.text)).size > 1) return {many:true}; if(r[0]) return {text:r[0].text, n:r[0].symbol.width, dark:Array.from(r[0].symbol.data, b => b === 0)}; } return null; }
  window.RekilScan = {ready, read, grid, get failed(){ return bad; }};
})();
