# トレカ相場の調べ方（Claude用。合図「トレカ相場更新して」）

**2026-12-31：eBayは実際のページで読み取りを確認済み（リザードンex 201/165）。メルカリはまだ試していない**（メルカリ用のPCかどうかの返事待ち）。メルカリも確かめてから予定タスクを作る。

1. 共有データ「ReKiL 出品データ」（1q8VQpCiC3a3_kQE5APNlxsGI5AGczCeIKjCyD9fLn6U）の「リスト」の id「__soba」の行を読み、H列の recs を作業用フォルダ（リポジトリの外）に保存する。シートは読むだけ。
2. `python3 -I tools/soba_add.py --due recs.json 今日` で、今日調べるカードを出す（未調査か、前回から14日以上）。0件なら終わり。1回に20枚まで。残りは次の回。
3. eBay：PCのChromeで、アプリの ebUrl() と同じページを開く。1枚につき4ページ：「Graded=No」＋状態3つ（Near Mint or Better／Lightly Played (Excellent)／Moderately Played (Very Good)）と、PSA（Professional Grader だけ。Grade は付けず、10と9をまとめて読む）。
   ・一覧の状態の文字は「中古品」としか出ないので使わない。**どの絞り込みで開いたか**を cond に入れる（PSAのページは cond なし）。絞り込みが効いたか、上の札（「いいえ」「新品同様以上」など）で必ず確かめる。値の大文字・小文字が違うと効かず、全部が出る。
   ・表示は5秒ほど待つ。1件＝`ul.srp-results > li.s-card`。商品番号＝/itm/の数字、日付＝「販売済み ○年○月○日」（英語表示なら Sold）、値段＝最初の `.s-card__price`、商品名＝`.s-card__title` の1行目。先頭の「Shop on eBay」（123456）は商品ではない。「一致する語が少ない結果」の見出しより下は読まない。
   ・`.s-card__price` に strikethrough が付いた物は、値下げ交渉で売れた物で実際の値段が分からない。bo:1 を付ける（道具が外す）。
   ・US $ の物だけ読む（GBP・AU $ などは読まない）。値段が幅の物も読まない。
   ・Chromeの道具は1つの文字列が1,000文字で切れるので、1件ずつ短い文字にした配列で返す（1ページ25件まで）。
   ・商品名に PSA と無い鑑定品が、たまに「鑑定なし」に混ざる（出品者の入れまちがい）。値段が大きく外れた時は写真を見る。
4. メルカリ：**メルカリ用の決まった1台のPCのChromeだけ**で、mcUrl() と同じ検索ページ（売り切れ）を開く。ほかのPC・内蔵・クラウドのブラウザでは開かない。見るだけで、何も押さない。商品番号・商品名・値段・状態（1＝新品、未使用 2＝未使用に近い 3＝目立った傷や汚れなし 4＝やや傷や汚れあり）・日時を読む。売れた日が出ない時は一覧の更新日を使う。
5. 1ページごとに4〜10秒のランダムな間隔をあける。同じページを読み直さない。制限・確認画面・ログイン画面が出たら、そのサイトはその回は止め、回避しない。読めなかったサイトは入れない（0件と混ぜない）。
6. ドル円はその日の三菱UFJの仲値。`python3 -I tools/soba_add.py recs.json 集めた.json 今日 ドル円` → 結果の件数を見て、値段が大きく外れた物は商品ページで確かめる → ver.json を `date +%s` で更新 → commit・push → __live の行を書く（CLAUDE.md「送った瞬間に反映」）。
7. 調べた枚数・読めなかったカードを短く報告する。
・新しい弾が出たら tools/soba_cards.py でカード一覧を作り直し、index.html の CARDS_VER と APP_VERSION を上げる。

# カードの一覧の更新（新しい弾の追加。毎週の予定タスク）

1. 作業用フォルダ（リポジトリの外）に3つを浅く clone：https://github.com/tcgdex/cards-database 、https://github.com/buhbbl/punk-records （japanese・english）、https://github.com/type-null/PTCG-database （大きいので数分かかる）。
2. `python3 tools/soba_cards.py tcgdexの場所 punkの場所 ptcgの場所`。「止めました」と出たら（枚数が減った・弾が消えた）、書き込まれていないので、そのまま報告して終わる。guard を外して通さない。
3. 発売済みの新しい弾があるかを WebSearch で確かめる（ポケモンカード・ワンピースカードとも、発売日が今日以前の弾）。一覧にまだ無い弾は、カードリストのページから番号・名前・レアリティを読み、tools/soba_extra.py の SETS に足す（形は M7 と同じ）。
   ・公表の枚数と合うこと、別のページと番号・名前を10枚以上見比べて合うことを確かめる。そろわない・合わない時は足さず「まだ足せない弾」として報告し、次の週にもう一度やる。推測で埋めない。ワンピースは punk-records に入るのを待つ。
4. git の差が無ければ「新しい弾なし」で終わる。あれば index.html の CARDS_VER（今日の日付）と APP_VERSION を上げ、koushin/changelog.json に「○○（弾の名前）を追加しました」と足し、`python3 -m http.server 8111` で soba を開いて新しい弾の番号で探せることを確かめる。
5. ver.json を `date +%s` で更新 → commit → `git pull --rebase` → main に push → __live の行を書く（CLAUDE.md「送った瞬間に反映」）。
