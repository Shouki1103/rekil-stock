/* ReKiL 共通：記帳のおかしな所・返金の付け忘れ・古物台帳の下書き・買っていい上限（2026-12-28）
   入力は RekilZaiko.row の形。計算だけで、何も書き換えない。tools からも使える（node） */
(function(root){
  const nk = s => String(s || "").normalize("NFKC"), key = s => nk(s).toLowerCase().replace(/[\s・･\-ー_.]/g, ""), AUC = /^(オークネット|エコリング|エコトレ|JDS|WGA|JWA|JBA|コメ兵|アプレ|モノバンク|ものバンク|プライム|大吉|リバオク|ペンギン|スターバイヤーズ|スタバ|トレファクオークション|ダイバーシティ|浜屋|タイムレス|おたからや)/;
  const shopOf = s => { const m = nk(s).match(AUC); return m ? m[0].replace("ものバンク", "モノバンク").replace("スタバ", "スターバイヤーズ") : nk(s).replace(/\s*\d{6}$/, ""); };
  const yen = n => Math.round(n).toLocaleString("ja-JP") + "円", dd = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5), md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "";
  const isRet = r => r.sale < 0 || r.cost < 0 || /返品分|部分返金|一部返金/.test(r.memo + r.name);
  const lev = (a, b) => { if(Math.abs(a.length - b.length) > 1) return 9; let p = Array.from({length:b.length + 1}, (_, i) => i); for(let i = 1; i <= a.length; i++){ const q = [i]; for(let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };

  /* ---- おかしな記帳 ---- */
  function check(R, today){ const O = [], add = (r, kind, why, lv) => O.push({id:`${kind}|${r.no}|${key(r.name).slice(0, 24)}|${r.src}`, kind, why, lv:lv || 1, r});
    const cnt = {}, buyM = {}; R.forEach(r => { if(r.src) cnt[r.src] = (cnt[r.src] || 0) + 1; });
    const byK = {}; Object.keys(cnt).forEach(s => (byK[key(s)] = byK[key(s)] || []).push(s)); const big = Object.keys(cnt).filter(s => cnt[s] >= 8 && !/\d{2,}$/.test(s)), odd = {};
    Object.keys(cnt).forEach(s => { const L = byK[key(s)]; if(L.length > 1){ const top = L.slice().sort((a, b) => cnt[b] - cnt[a])[0]; if(top !== s) odd[s] = top; } else if(cnt[s] <= 2 && !/\d{2,}$/.test(s) && s.length >= 5){ const t = big.find(b => b !== s && lev(b, s) === 1); if(t) odd[s] = t; } });
    R.forEach(r => { const ret = isRet(r), sold = r.st === "売却済み", scrap = r.ch === "廃棄";
      if(!r.name.trim()) add(r, "商品名なし", "商品名が空です", 2);
      if(isNaN(r.cost)) add(r, "仕入値なし", "仕入値が空か、数字ではありません", 2);
      else if(!ret && r.cost >= 2000000) add(r, "桁違いかも", `仕入値が ${yen(r.cost)} です`, 2);
      else if(!ret && r.cost > 0 && r.cost < 50) add(r, "桁違いかも", `仕入値が ${yen(r.cost)} です`, 1);
      if(!r.src) add(r, "仕入先なし", "仕入先が空です", 2); else if(odd[r.src]) add(r, "仕入先の書き方", `「${r.src}」→「${odd[r.src]}」と同じでは？`, 1);
      if(!r.buy) add(r, "仕入日なし", r.buyRaw ? `仕入日「${r.buyRaw}」が日付になっていません` : "仕入日が空です", 2); else if(r.buy > today) add(r, "日付が変", `仕入日が先の日付（${r.buy}）です`, 2);
      if(sold){ if(!r.sold) add(r, "売却日なし", "売却済みなのに売却日が空です", 2); if(isNaN(r.sale) && !scrap) add(r, "売上なし", "売却済みなのに売上が空です", 2); if(!r.ch) add(r, "販売先なし", "売却済みなのに販売先が空です", 2);
        if(r.sold && r.buy && r.sold < r.buy && !ret) add(r, "日付が変", `売却日（${r.sold}）が仕入日（${r.buy}）より前です`, 2); if(r.sold > today) add(r, "日付が変", `売却日が先の日付（${r.sold}）です`, 2);
        if(!ret && !scrap && r.cost > 3000 && r.sale > 0 && (r.sale > r.cost * 12 || r.sale < r.cost / 12)) add(r, "桁違いかも", `仕入 ${yen(r.cost)} → 売上 ${yen(r.sale)}`, 2); }
      else if(r.sold || r.sale > 0 || r.ch) add(r, "売却済みにし忘れ", `「${r.st || "空"}」なのに、${[r.sold && "売却日", r.sale > 0 && "売上", r.ch && "販売先"].filter(Boolean).join("・")}が入っています`, 2);
      /* 二重記帳：まとめ箱は同じ名前・同じ値段が普通なので、業者オークションは見ない */
      if(!ret && r.cost > 0 && r.buy && !AUC.test(nk(r.src))){ const k = [key(r.name), r.cost, r.src, r.buy].join("|"); (buyM[k] = buyM[k] || []).push(r); } });
    Object.values(buyM).forEach(L => L.slice(1).forEach(r => add(r, "二重かも", `No.${L[0].no} と、商品名・仕入値・仕入先・仕入日が同じです`, 1)));
    return O.sort((a, b) => b.lv - a.lv || (b.r.buy || "").localeCompare(a.r.buy || "")); }

  /* ---- 返金の付け忘れ ---- H：出品・返品・外注の data */
  function refunds(R, H, today){ const O = [], sh = (H && H.shiire) || [], fr = (H && H.frima) || [];
    const bySrc = {}; R.forEach(r => (bySrc[r.src] = bySrc[r.src] || []).push(r)); const used = new Set();
    sh.forEach(h => { const amt = +nk(h.shiireAmt).replace(/[^\d]/g, "") || +nk(h.refund).replace(/[^\d]/g, "") || 0, m = nk(h.orderNo).match(/(\d{3,4})回/), src = /エコリング/.test(h.vendor) && m ? "エコリング" + m[1] : "", lb = `${h.vendor || ""}${m ? " " + m[1] + "回" : ""}`;
      const from = h.sentDate || h.applyDate || h.shiireDate || String(h.created || "").slice(0, 10), n = from ? dd(from, today) : 0;
      if(!["返金済み", "返品不可"].includes(h.status)){ if(h.refundDue ? h.refundDue < today : n >= 14) O.push({id:"w|" + h.id, kind:"返金がまだ", name:h.item, sub:lb, amt, why:h.refundDue ? `返金予定 ${md(h.refundDue)} を過ぎています` : `${md(from)} から ${n}日たっています（${h.status}）`, u:"../henpin/?t=shiire"}); }
      else if(h.status === "返金済み" && src && amt){ const L = (bySrc[src] || []).filter(r => r.cost === amt && !used.has(r.no) && r.st === "出品中" && !/返品/.test(r.memo)), minus = (bySrc[src] || []).some(r => r.cost === -amt);
        if(L.length && !minus){ used.add(L[0].no); O.push({id:"l|" + h.id, kind:"記帳が残っている", name:h.item, sub:lb, amt, why:`返金済みなのに、No.${L.map(x => x.no).join("・")}「${L[0].name}」が在庫に残っています${L.length > 1 ? "（同じ値段が複数あるので、どれか確かめてください）" : ""}`, u:"../zaiko/?q=" + encodeURIComponent(L[0].name)}); } } });
    fr.forEach(h => { if(h.status !== "返金完了" || String(h.kicho || "").trim()) return; const usd = +h.refundUsd || +(nk(h.memo).match(/US\$([\d,.]+)の返金送付済み/) || [])[1]?.replace(/,/g, "") || +(nk(h.memo).match(/一部返金US\$([\d,.]+)/) || [])[1] || 0, jpy = +nk(h.price).replace(/[^\d]/g, "") || 0; if(!usd && !jpy) return;
      O.push({id:"m|" + h.id, kind:"マイナス計上の確認", name:h.item, sub:h.site || "", amt:usd ? 0 : jpy, usd, why:`${md(h.refundDate || String(h.updated || "").slice(0, 10))} に返金。売上のマイナス計上に印が付いていません`, u:"../henpin/?t=frima"}); });
    return O; }

  /* ---- 古物台帳の下書き ---- */
  const DECO = /美品|極美品|良品|Vintage|ヴィンテージ|y2k|Y2K|ビジネス|人気|希少|レア|正規品|送料無料/g;
  function kobutsu(R, ym){ return R.filter(r => r.st === "売却済み" && /メルカリ/.test(r.ch) && r.sold.slice(0, 7) === ym && r.sale > 0).sort((a, b) => a.sold.localeCompare(b.sold)).map(r => ({d:r.sold.replace(/-/g, "/"), n:nk(r.name).replace(DECO, "").replace(/\s+/g, " ").trim(), q:1, y:Math.round(r.sale), no:r.no})); }

  /* ---- 買っていい上限 ---- */
  const KIND = [["財布・小物", /財布|ウォレット|wallet|キーケース|カードケース|コインケース|ポーチ|小物|チャーム|キーホルダー|手帳|名刺/i], ["靴", /靴|スニーカー|パンプス|ブーツ|サンダル|ミュール|ローファー|ヒール|シューズ|スリングバック/], ["時計", /時計|watch|ウォッチ/i], ["アクセサリー", /ネックレス|リング|ピアス|イヤリング|ブレスレット|バングル|ブローチ|サングラス/], ["マフラー・帽子", /マフラー|ストール|スカーフ|帽子|キャップ|ハット|手袋|ベルト|ツイリー/], ["衣料", /コート|ジャケット|ダウン|ニット|シャツ|ワンピース|スカート|パンツ|カーディガン|ブルゾン|ブラウス|セーター|パーカー|デニム|Tシャツ|スーツ|ベスト|カットソー/], ["バッグ", /バッグ|bag|トート|リュック|ショルダー|ボストン|クラッチ|スピーディ|ネヴァーフル|パピヨン|パディントン|サンルイ|ハンドバ|ホーボー|バケット|アルマ|ズッカ|トロッター/i]];
  const kind = n => (KIND.find(k => k[1].test(nk(n))) || ["その他"])[0];
  const MODEL = ["ネヴァーフル", "スピーディ", "パピヨン|パピオン", "アルマ", "サンルイ", "パディントン", "トロッター", "ズッカ", "ズッキーノ", "マンマバケット", "マトラッセ", "カンボン", "ココマーク", "イントレチャート", "アマソナ", "ガーデンパーティ", "エールバッグ|エールライン", "ノエ", "モンスリ", "キーポル", "バケット", "シグネチャー", "カナパ", "テスート", "ジャッキー", "バンブー", "オフィディア", "シティ", "フラメンコ", "パズル", "ダッフル", "アナグラム", "ロックスタッズ", "シャーリーン|シャルリーヌ", "ヴェルニ", "ダミエアズール", "ダミエ", "エピ", "モノグラム"].map(p => [p.split("|")[0], new RegExp(p)]);
  const SIZE = /(?:スピーディ|キーポル|パピヨン|アマソナ|アルマ)\D{0,8}(\d{2})|(PM|MM|GM|BB)(?![A-Za-z])/;
  function model(n){ const t = nk(n), m = MODEL.find(x => x[1].test(t)); if(!m) return ""; const s = t.match(SIZE); return m[0] + (s ? (s[1] || s[2]) : ""); }
  const med = a => { const s = [...a].sort((x, y) => x - y), h = s.length >> 1; return !s.length ? NaN : s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  /* 手取り＝売上−（売上−仕入−利益）。シートの利益は 売上−仕入−手数料−送料 なので、手取り＝利益＋仕入 */
  const net = r => isFinite(r.profit) && isFinite(r.cost) ? r.profit + r.cost : r.sale;
  const good = r => r.st === "売却済み" && r.sale > 0 && r.cost > 0 && r.ch !== "廃棄" && !isRet(r);
  function sum(L, want){ const N = L.map(net), D = L.filter(r => r.buy && r.sold).map(r => dd(r.buy, r.sold)).filter(d => d >= 0), low = [...N].sort((a, b) => a - b)[Math.floor(N.length * .25)], m = med(N);
    const ch = {}; L.forEach(r => { const c = r.ch.replace(/【.*?】/, ""); (ch[c] = ch[c] || []).push(net(r)); }); const best = Object.entries(ch).filter(x => x[1].length >= Math.min(3, Math.ceil(L.length / 3))).map(([c, v]) => [c, med(v), v.length]).sort((a, b) => b[1] - a[1]);
    /* 上限：真ん中の手取りから、ほしい利益率を引く。安く売れた4分の1の値段でも赤字にならない額を超えない */
    const max = Math.max(0, Math.min(m * (1 - want), low)); return {n:L.length, sale:med(L.map(r => r.sale)), net:m, low, cost:med(L.map(r => r.cost)), days:med(D), max:Math.floor(max / 500) * 500, best, loss:L.filter(r => net(r) < r.cost).length}; }
  /* まとめて確認済みにした時は、1セルの上限（5万字）に収めるため、IDを短い印にして1件にまとめる */
  const hash = s => { let h = 5381; for(const c of String(s)) h = (Math.imul(h, 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
  const api = {hash, check, refunds, kobutsu, kind, model, med, net, good, sum, shopOf, isRet, key, nk, AUC, dd}; if(typeof module !== "undefined" && module.exports) module.exports = api; root.Tenken = api;
})(typeof window !== "undefined" ? window : globalThis);
