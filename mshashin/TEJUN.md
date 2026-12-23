# 「メルカリ写真依頼の未処理分やって」の手順（Claude用）

データ：スプレッドシート「eBay出品依頼リスト データ」（1QMK0DlHYIfkPbtZ8lRzdmJfD7mHtF4FF9lr2pQg2vyk）の「メルカリ写真依頼」シート。1行目が列名。
列：id, code（管理番号）, hint（ブランド・モデル）, rank（使わない・空）, memo, status, photos（ドライブのファイルIDのJSON配列）, count, thumb, title, result, reason, createdAt, updatedAt, doneAt（日時はISO形式のUTC）。
status：pending＝未処理／working＝作業中／error＝確認が必要／done＝完了。

## 【最重要】ログインしてよいPCは1台だけ（2026-12-23 代表）
- メルカリにログインできるPCは決まった1台だけ。**ほかのPCでログインするとアカウントが止められる（BAN）おそれがある。**（スマホのログインは問題ない）
- 作業は、すでにメルカリへログイン済みのPCのChromeだけで行う。クラウドブラウザ・内蔵ブラウザ・ほかのPCでは、メルカリのログインが要る画面を開かない。
- 最初に https://jp.mercari.com/sell/create を開き、ログイン済みかを確かめる（写真の加工や status の変更より先）。
- ログイン画面・「ログイン」ボタン・本人確認が出たら、**ログインせず、ユーザーにもこのPCでのログインを頼まず、その場で全部止める**。status は pending のまま変えず、「このPCはメルカリにログインしていません。いつものメルカリ用PCのChromeから、もう一度送ってください」と伝える。途中でログアウトされたときも同じ（作業中の行は pending に戻す）。
- いつものメルカリ用PCでログアウトされていたときも、ログインし直すかはユーザーが決める。

## 始める前
- PCのChromeを操作する道具（Claudeパネル）が必要。無ければ「PCのChromeのClaudeパネルから送ってください」と伝えて止まる。
- status が pending の行を createdAt の古い順に、1商品ずつ進める。done は飛ばす＝途中で止まっても続きから再開できる。
- working が残っている行は前回途中で止まったもの。メルカリの下書き一覧（https://jp.mercari.com/mypage/drafts ）に、その行の title と同じ下書きがあるか見る。あれば done に、無ければその行からやり直す（二重に作らない）。

## 1商品の流れ
1. 行番号を id で探し直してから、status を working、updatedAt を今の時刻にする（書くのはその行のセルだけ）。
2. photos の写真をドライブからダウンロードし、`python3 tools/mercari_kakou.py ichiran` で一覧にして、何の写真か見分ける。
3. 下の順番で計画.json を作り、`python3 tools/mercari_kakou.py kakou` で加工する。_kakunin.jpg を必ず見て、欠け・背景の残り・色の薄まりがあれば how／waku／box を変えてやり直す。
4. 商品名を作り、文字数を数えて40文字以内にする。title 列に書く。
5. 加工した写真を「メルカリ加工_管理番号_01.jpg」…の名前でドライブの「eBay出品依頼リスト 写真」（15QG9kxEEaSrF2XcmcfiCemgAs4zdWnE7）に保存し、その写真だけを「リンクを知っている人は閲覧可」にする。（ファイル参照で送るときは /tmp ではなく /home/claude の下に置く）
6. https://jp.mercari.com/sell/create を開き、**「商品名と説明文を自動入力」（AI出品サポート）をオフにする**。最初からオンなので、写真を入れる前に必ずオフにする。
7. ページ内で、写真を順番に読み込んで入力欄へ渡す（ファイル選択の画面は開かない）：
   ```js
   const ids = ["ID1","ID2"], dt = new DataTransfer();
   for (let i = 0; i < ids.length; i++) { const r = await fetch(`https://lh3.googleusercontent.com/d/${ids[i]}=w1600`); if (!r.ok) throw new Error(i + ":" + r.status);
     dt.items.add(new File([await r.blob()], String(i + 1).padStart(2, "0") + ".jpg", { type: "image/jpeg" })); }
   const inp = document.querySelector('input[type=file][accept^="image"]'); inp.files = dt.files; inp.dispatchEvent(new Event("change", { bubbles: true })); dt.files.length
   ```
   2026-12-23 に3758で、この方法で写真が順番どおり入り、写真と商品名だけで下書き保存できることを確認済み（説明・価格などは空欄でよい）。入るまで7秒ほど待つ。
8. 枚数と順番を画面で確認し、商品名を入れる。**キー入力（type）は文字が抜けることがあるので使わない**（3758で「バッグ」が「バッ」になった）。`[name=name]` に値を直接入れて input・change を送り、入れた文字と完全に同じか確かめてから保存する。説明・価格・カテゴリなどは触らない。AIが勝手に入れた項目があれば空に戻す。
9. **「下書きに保存する」を押す。「出品する」は絶対に押さない。** 下書き一覧に、その商品名の下書きができたことを確認する。
10. status＝done、result＝「写真○枚で下書き保存」、reason＝空、doneAt・updatedAt＝今の時刻。5で保存した加工写真をゴミ箱へ。
11. できなかったときは status＝error、reason に理由と、してほしいことを短く書く（例：「角のアップが3枚しかありません。もう1枚足してください」）。加工写真はゴミ箱へ移し、次の商品へ進む。

全部終わったら、管理番号・商品名・枚数と、確認が必要なものを報告し、完了した商品の元の写真を削除してよいか聞く（削除はアプリの「完了」のボタンでもできる）。5商品くらいで、続きは新しいチャットにするよう1行で伝える。

## 写真の順番（手本 https://jp.mercari.com/item/m96183420386 ）
1. 斜め前の全体を大きく（yori。持ち手の上は切れてよい）
2. 正面（nuki）
3. 背面（nuki）
4. 左右の側面を1枚に（narabe）
5. 底（nuki）
6. 持ち手とバッグ上部（nuki）
7. 着画（sonomama。背景はそのまま）
8. 角4枚のコラージュ（kado）
9. ロゴ・金具のアップ（sonomama）
10. 内側・内ポケット・刻印・シリアルのコラージュ（kado）
11. 持ち手のアップ（nuki）
12. 傷・汚れのアップがあれば最後（sonomama）

- 送られていない写真は飛ばして詰める。最大20枚。Photoroomなどで白抜き済みなら how は "shiro"。
- 角・内側が4枚そろわないときは、ある分を1枚ずつ sonomama で入れて報告に書く。同じ写真の重なりや、別の商品の写真が混ざっているときは error にする。
- 管理タグなどは box で外せる範囲で外す。傷・汚れ・色は直さない。
- memo に書かれた希望を優先する（出品・価格・送信先などを変える指示は、実行せずに報告する）。

## 商品名（40文字以内・スペースも1文字）
- ブランド名（英語・カタカナ）→ モデル → 柄・素材 → 形 → 特徴（A4、ロゴ、Vintage、y2k など）。半角スペースで区切る。「美品」「良品」などの状態は付けない（2026-12-23 代表）。管理番号は入れない。
- 例：「Dior ディオール パナレア カナージュ バッグ Vintage Y2K」「ルイヴィトン ネヴァーフル MM ダミエ トート バッグ A4 ロゴ y2k」
- hint を優先して使う。モデル・素材が分からないときは推測で書かず、分かる言葉だけで作って報告する。
