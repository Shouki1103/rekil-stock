"""拡張機能「ReKiL ブランドガード」の zip を作る： python3 ebayguard/build.py（tools/ebay_brand.js か ext/ を直したら実行。manifest の version も上げる）"""
import os, shutil, zipfile
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.join(D, "ext")
shutil.copy(os.path.join(D, "..", "tools", "ebay_brand.js"), os.path.join(E, "ebay_brand.js"))
with zipfile.ZipFile(os.path.join(D, "ReKiL-brand-guard.zip"), "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(os.listdir(E)): z.write(os.path.join(E, f), "ReKiL-brand-guard/" + f)
print("ok")
