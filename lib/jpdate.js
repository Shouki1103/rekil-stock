/* 年月日・曜日・時刻の表示（土日祝は赤）。ReKiLホームと同じ形（2026-12-16 代表「各アプリの右上の時間も年月日表示に」）
   使い方：el.innerHTML = RekilDate.html(date)  …スマホ「26/12/16(水) 0:24」、PC（幅700以上）「2026年12月16日(水) 0:24」 */
(function(){
  function base(Y, M, D){
    var fx = {"1-1":1,"2-11":1,"2-23":1,"4-29":1,"5-3":1,"5-4":1,"5-5":1,"8-11":1,"11-3":1,"11-23":1};
    if(fx[M+"-"+D]) return true;
    var nth = function(n, y, m){ var f = new Date(y, m-1, 1).getDay(); return 1 + ((8 - f) % 7) + (n-1)*7; };
    if((M===1 && D===nth(2,Y,1)) || (M===7 && D===nth(3,Y,7)) || (M===9 && D===nth(3,Y,9)) || (M===10 && D===nth(2,Y,10))) return true;
    if(M===3 && D===Math.floor(20.8431 + 0.242194*(Y-1980) - Math.floor((Y-1980)/4))) return true;
    if(M===9 && D===Math.floor(23.2488 + 0.242194*(Y-1980) - Math.floor((Y-1980)/4))) return true;
    return false;
  }
  function holiday(y, m, d){
    if(base(y, m, d)) return true;
    var sh = function(k){ var t = new Date(y, m-1, d+k); return [t.getFullYear(), t.getMonth()+1, t.getDate()]; };
    for(var k=-1; k>=-7; k--){ var a = sh(k); if(!base(a[0],a[1],a[2])) break; if(new Date(a[0],a[1]-1,a[2]).getDay()===0) return true; }
    if(new Date(y, m-1, d).getDay()!==0){ var p = sh(-1), n = sh(1); if(base(p[0],p[1],p[2]) && base(n[0],n[1],n[2])) return true; }
    return false;
  }
  function parts(date){
    var j = new Date((date ? new Date(date).getTime() : Date.now()) + 9*3600e3);
    var y = j.getUTCFullYear(), m = j.getUTCMonth()+1, d = j.getUTCDate(), w = j.getUTCDay();
    return { y:y, m:m, d:d, w:"日月火水木金土"[w], red: w===0 || w===6 || holiday(y, m, d), t: j.getUTCHours()+":"+String(j.getUTCMinutes()).padStart(2,"0") };
  }
  function text(date, wide){ var p = parts(date); if(wide==null) wide = (window.innerWidth||0) >= 700;
    return { ds: wide ? p.y+"年"+p.m+"月"+p.d+"日("+p.w+")" : String(p.y).slice(2)+"/"+p.m+"/"+p.d+"("+p.w+")", t: p.t, red: p.red }; }
  function html(date, wide){ var x = text(date, wide); return '<span style="'+(x.red?'color:#ff6b6b':'')+'">'+x.ds+'</span> '+x.t; }
  window.RekilDate = { holiday: holiday, parts: parts, text: text, html: html };
})();
