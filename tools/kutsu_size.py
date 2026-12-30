"""靴のサイズを日本のcmに直す（メルカリの靴のサムネ用。2026-12-30 代表「36とサイズあるなら全部日本のcm表記に直して」）
使い方：python3 tools/kutsu_size.py CHANEL レディース 36
決まり（上から順に）：
 1) 箱・中敷き・刻印に cm／JP の表記があれば、その数字を使う（換算しない）
 2) 下の表にあるブランドのレディースは、この表（2026-12-30 に公開されている換算表で確認。CHANEL 36＝23cm は出品中の商品の書き方とも同じ）
 3) 表に無いブランド・メンズは、そのブランドの公式サイズ表をその場で調べる。ブランドによって違う（同じ36でもHERMES・LOUIS VUITTONは0.5cmずれる資料がある）ので、ほかのブランドの表で代用しない
 4) 調べても決まらない・資料どうしで違う・数字が読めないときは、推測で書かず、サイズの文字なしで下書きに入れて、番号を報告する（2026-12-30 代表）"""
import re, sys
IT = {"CHANEL", "GUCCI", "PRADA", "CHRISTIAN LOUBOUTIN"}          # レディース：36＝23cm、0.5ごとに0.5cm（34〜40.5）
FERRAGAMO = {"SALVATORE FERRAGAMO", "FERRAGAMO"}                   # レディース：5 1/2＝23cm（3.5〜9）
def cm(brand, sex, size):
    s = str(size).upper().replace("½", " 1/2"); m = re.fullmatch(r"\s*(\d+(?:\.5)?)\s*(1/2)?\s*[A-E]{0,3}\s*", s)
    if not m or sex != "レディース": return None
    n = float(m[1]) + (0.5 if m[2] else 0); b = brand.upper().strip()
    v = n-13 if b in IT and 34 <= n <= 40.5 else n+17.5 if b in FERRAGAMO and 3.5 <= n <= 9 else None
    return None if v is None else f"{v:g}cm"
if __name__ == "__main__":
    if len(sys.argv) != 4: raise SystemExit(__doc__)
    print(cm(*sys.argv[1:]) or "表にありません。公式のサイズ表を調べ、決まらなければサイズの文字なしにして、番号を報告してください")
