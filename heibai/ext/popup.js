const $ = i => document.getElementById(i), L = chrome.storage.local;
async function draw(){ const s = await L.get(["pass", "mode", "last", "err", "log"]), on = s.mode === "on";
  $("st").textContent = !s.pass ? "最初に暗証番号を入れてください" : "最後の確認：" + (s.last || "まだ") + "（30秒ごと）"; $("err").textContent = s.err ? "⚠️ " + s.err : "";
  $("on").className = on ? "on" : ""; $("dry").className = on ? "" : "on"; $("pass").placeholder = s.pass ? "暗証番号は保存済み" : "暗証番号（出品データと同じ）";
  $("log").replaceChildren(...(s.log || []).map(x => { const d = document.createElement("div"); d.textContent = x.t.slice(5) + "　" + x.s; return d; })); }
$("sv").onclick = async () => { const v = $("pass").value.trim(); if(!v) return; await L.set({pass: v}); $("pass").value = ""; draw(); chrome.runtime.sendMessage("tick"); };
$("dry").onclick = async () => { await L.set({mode: "dry"}); draw(); };
$("on").onclick = async () => { if(confirm("本番にすると、売れた商品のもう片方の出品を自動で止めます。よろしいですか？")){ await L.set({mode: "on"}); draw(); } };
$("now").onclick = () => { $("st").textContent = "確認しています…"; chrome.runtime.sendMessage("tick"); }; $("re").onclick = () => chrome.runtime.sendMessage("retry");
chrome.storage.onChanged.addListener(draw); draw();
