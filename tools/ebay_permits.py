#!/usr/bin/env python3
"""輸出許可書PDF（DHL・DHL真贋保証分など、税関の輸出許可通知書）から 許可日・輸出申告番号・参照番号(ESJP等)・荷受人・金額 を読み、
eBay取引明細（tr_YYMM.csv）の注文と荷受人名（Buyer name）で突き合わせて permit_map.json を作る（tools/ebay_zeiri.py が読む）。
使い方: cd 作業フォルダ（tr_YYMM.csv がある） && python3 ebay_permits.py 保存先の表示名=PDFのパス [保存先の表示名=PDFのパス ...]
  例: python3 ebay_permits.py "2611_DHL真贋保証分_輸出許可書_45件.pdf=/tmp/a.pdf" "DHL/8998056174.pdf=/tmp/b.pdf"
既に permit_map.json があれば追記する（同じ注文は上書き）。pdftotext（poppler-utils）が必要。"""
import subprocess,re,json,sys,os,csv
def pages(f):
    n=int(re.search(r'Pages:\s+(\d+)',subprocess.run(['pdfinfo',f],capture_output=True,text=True).stdout).group(1))
    for p in range(1,n+1):
        yield p,subprocess.run(['pdftotext','-layout','-f',str(p),'-l',str(p),f,'-'],capture_output=True,text=True).stdout
P=[]
for arg in sys.argv[1:]:
    name,f=arg.split('=',1)
    for p,t in pages(f):
        r={'file':name,'page':p}
        m=re.search(r'(\d{4}/\d{2}/\d{2})\s+(\d{3} \d{4} \d{4})',t)
        if not m: continue
        r['no']=m.group(2)
        ds=re.findall(r'^\s*(\d{4}/\d{2}/\d{2})\s+\S*税関',t,re.M)
        r['date']=ds[-1] if ds else m.group(1)
        m=re.search(r'USD\s*-\s*([\d,]+\.\d+)',t); r['usd']=float(m.group(1).replace(',','')) if m else 0
        m=re.search(r'\b(ESJP\d+|\d{6,12})\s+(DD[PU])-USD',t) or re.search(r'\b(ECE-BYJP\d+)',t) or re.search(r'ＨＡＷＢ番号\s*([\d-]+)',t)
        r['ref']=m.group(1) if m else ''
        m=re.search(r'\n\s*-\s+-\s+-\s*\n\s*-\s+([^\n]+?)\s*\n',t) or re.search(r'仕向人\s+([^\n]+?)\s*\n',t)
        r['consignee']=m.group(1).strip() if m else ''
        m2=re.search(r'輸出許可年月日\s+(\d{4}/\d{2}/\d{2})',t)
        if m2: r['date']=m2.group(1)
        P.append(r)
def num(x):
    try: return float((x or '').replace(',',''))
    except: return None
O=[]
for f in sorted(os.listdir('.')):
    if re.fullmatch(r'tr_\d{4}\.csv',f):
        rows=list(csv.reader(open(f,encoding='utf-8-sig')))
        i=[k for k,x in enumerate(rows) if x and x[0]=='Transaction creation date'][0]; h=rows[i]
        O+=[d for d in (dict(zip(h,x)) for x in rows[i+1:] if len(x)>5) if d['Type']=='Order' and (num(d['Item subtotal']) or 0)>0]
import unicodedata
norm=lambda s:re.sub(r'[^A-Z]','',unicodedata.normalize('NFKD',(s or '').upper()).replace('Ø','O').replace('Æ','AE'))
# 発送前にキャンセルされた注文には許可書を付けない（同じ人がキャンセル後に買い直した場合に正しい注文へ付けるため。返品は輸出済みなので付ける）
BAD=set()
if os.path.exists('orders_trk.json'):
    _st={}
    for o_ in json.load(open('orders_trk.json')):
        _st.setdefault(o_[0],[]).append((o_[4] or '').startswith('Canceled') and not o_[2])
    BAD={k for k,v in _st.items() if all(v)}  # 注文の全商品が発送前キャンセル（送り状なし）のときだけ
O=[o for o in O if o['Order number'] not in BAD]
M={(x['order'],x['item']):x for x in (json.load(open('permit_map.json')) if os.path.exists('permit_map.json') else [])}
used=set(); un=[]
for p in sorted(P,key=lambda p:p['usd']):
    c=norm(p['consignee'])
    cand=[o for o in O if norm(o['Buyer name'])==c and (o['Order number'],o['Item ID']) not in used] or \
         [o for o in O if c and len(norm(o['Buyer name']))>4 and (c in norm(o['Buyer name']) or norm(o['Buyer name']) in c) and (o['Order number'],o['Item ID']) not in used]
    cand.sort(key=lambda o:abs((num(o['Item subtotal']) or 0)-p['usd']))
    if not cand: un.append(p); continue
    o=cand[0]; used.add((o['Order number'],o['Item ID']))
    M[(o['Order number'],o['Item ID'])]={'order':o['Order number'],'item':o['Item ID'],'ref':p['ref'],'no':p['no'],'date':p['date'],'file':p['file'],'page':p['page']}
json.dump(list(M.values()),open('permit_map.json','w'),ensure_ascii=False)
print(json.dumps({'permits':len(P),'matched':len(P)-len(un),'unmatched':[[u['consignee'],u['usd'],u['date'],u['file'],u['page']] for u in un]},ensure_ascii=False))
