/* ReKiL 共通：保存をサクサクにする部品（新しいアプリは最初からこれを使う）
   使い方：
     const saver = RekilFastSave({
       key: "アプリ名-pending",            // 未送信分を端末に残すときの名前
       send: rec => api("save", {record: rec}),   // 実際の送信（Promiseを返す）
       apply: rec => { 画面のデータを書き換えて再描画 },  // 押した瞬間の反映
       onChange: n => { 「送信待ち n件」などの表示 },
       toast: msg => toast(msg)
     });
     saver.save(rec);          // 押した瞬間に apply → 裏で送信（最大3件ずつ並行）
     saver.busy()              // 送信待ちがあるか（データの読み直しを止めるのに使う）
   ・混み合い等の失敗は少し待って最大3回まで送り直す。電波なし・暗証番号エラーはすぐ止め、未送信分を残して電波が戻ったら自動で再送
   ・同じ id の保存が続いたら新しい方だけ送る（rec.id または rec.key で判定）
   ・「追加」系で二重登録になる送信には使わない（id を先に決めてから「保存（上書き）」として送る） */
(function(){
  window.RekilFastSave = function(o){
    const K = o.key || "rekil-fastsave";
    const idOf = r => r && (r.id || r.key);
    let Q = []; try{ Q = JSON.parse(localStorage.getItem(K) || "[]"); }catch(_){}
    let running = 0;
    const keep = () => { try{ localStorage.setItem(K, JSON.stringify(Q.map(t=>({rec:t.rec})))); }catch(_){} };
    const changed = () => { keep(); o.onChange && o.onChange(Q.length); };
    function pump(){
      while(running < 3){
        const t = Q.find(x => !x.busy && !x.wait); if(!t) return;
        t.busy = true; running++;
        (async () => {
          try{ await o.send(t.rec); Q = Q.filter(x => x !== t); }
          catch(err){
            const c = err && (err.code || err.message) || "";
            if(c === "network" || c === "passcode" || c === "nopass"){ t.wait = true; o.toast && o.toast(c === "network" ? "電波が弱いため未送信の分があります。電波が戻ると自動で送ります" : "暗証番号を入れ直してください（未送信の分は残しています）"); }
            else if((t.tries = (t.tries||0) + 1) < 3){ await new Promise(r => setTimeout(r, 800 * t.tries)); }
            else { t.wait = true; o.toast && o.toast("保存できなかった分があります。あとで自動で送り直します"); }
          }finally{ t.busy = false; running--; changed(); if(Q.some(x => !x.wait)) pump(); else if(!running && !Q.length && o.onDone) o.onDone(); }
        })();
      }
    }
    function save(rec){
      o.apply && o.apply(rec);
      const id = idOf(rec); if(id) Q = Q.filter(t => t.busy || idOf(t.rec) !== id);
      Q.push({rec}); changed(); pump();
    }
    function retry(){ Q.forEach(t => { t.wait = false; }); changed(); pump(); }
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && Q.length) retry(); });
    if(Q.length) setTimeout(retry, 1500);
    return { save, retry, busy: () => Q.length > 0, count: () => Q.length };
  };
})();
