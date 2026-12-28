#!/usr/bin/env python3
"""eBayの売上・手数料が、在庫/売上管理シートに正しく入っているかを注文ごとに照合する（2026-12-26 代表依頼。毎月5日、取引明細の作成のあと）。
使い方: cd 作業フォルダ && python3 -I /path/ebay_shogo.py 出力フォルダ 商品リスト.json YYMM [YYMM ...]
  作業フォルダ … tr_YYMM.csv（eBay Transaction report。月ごと）
  出力フォルダ … ebay_zeiri.py で作った「YYMM_eBay送金明細・対応表.xlsx」（注文とシートの行の対応に使う）
  商品リスト.json … get_spreadsheet（ranges 商品リスト!A4:M6000、fields sheets.data.startRow・rowData.values.formattedValue・rowData.values.note）の結果のファイル
正しい金額：売上＝商品＋購入者が払った送料−クーポン割引−一部返金（売上税は足しも引きもしない）、手数料＝売上−eBayの手取り。
一部返金は、販売の行から引いてあっても、返金した月にマイナスの行で記帳してあっても正しいとする。
外貨の注文（2026-12-28、商品リストのT列「通貨」で UK・EU・CA・AU の売上を入れるようになった）は、レートも手数料もドルと基準が違うので
合っている・違うの判定をせず、「外貨・要確認」（shogo.json の fx）に出すだけ。fix には入れない＝自動で直さない。外貨のレートはドルのレートの計算にも使わない。
出力：直すもの（shogo.json の fix）・外貨で要確認のもの（同 fx）と画面。シートは書き換えない。
"""
import sys,os,csv,json,re,datetime as dt,collections,statistics,openpyxl
OUT,MEMO,MS=sys.argv[1],sys.argv[2],sys.argv[3:]
def num(x):
    x=re.sub(r'[,¥￥\s]','',str(x if x is not None else ''))
    try: return float(x)
    except ValueError: return 0.0
def day(s): return dt.datetime.strptime(s.strip(),'%b %d, %Y').date()
# --- シート（行番号・元のドル・レートのメモ）
s=open(MEMO,encoding='utf-8').read(); g=json.loads(s[s.index('{'):s.rindex('}')+1]); g=g.get('content',g)
D=g['sheets'][0]['data'][0]; st=D.get('startRow',3); SH=[]
def note(n):
    n=(n or '').split('【')[0]
    u=re.search(r'元USD: *\$?(-?[\d,.]+)',n); r=re.search(r'= *([\d.]+)円',n)
    if gaika(n): return (None,None)   # 外貨のレートをドルのレートに混ぜない
    return (num(u[1]) if u else None, float(r[1]) if r else None)
def gaika(n):
    m=re.search(r'元(?!USD)([A-Z]{3}): *(.+)',(n or '').split('【')[0]); return f'{m[1]} {m[2].strip()}' if m else ''
for i,r in enumerate(D['rowData']):
    v=r.get('values',[])+[{}]*13; t=[c.get('formattedValue','') for c in v]
    if t[10]!='eBay' or not re.match(r'\d{4}/\d+/\d+$',t[8]): continue
    SH.append(dict(row=st+i+1,no=t[0],name=t[1],date=dt.date(*map(int,t[8].split('/'))),sale=num(t[9]),fee=num(t[12]),us=note(v[9].get('note')),uf=note(v[12].get('note')),fx=gaika(v[9].get('note')) or gaika(v[12].get('note')),used=False))
RT=collections.defaultdict(list)
for x in SH:
    if x['us'][1]: RT[x['date']].append(x['us'][1])
def rate(d):
    if not RT: return 155.0
    k=min(RT,key=lambda k:abs((k-d).days)); return statistics.median(RT[k])
# --- eBay
T=[]
for f in sorted(os.listdir('.')):
    if re.fullmatch(r'tr_\d{4}\.csv',f):
        L=list(csv.reader(open(f,encoding='utf-8-sig'))); k=[i for i,x in enumerate(L) if x and x[0]=='Transaction creation date'][0]
        T+=[dict(zip(L[k],x),_m=f[3:7]) for x in L[k+1:] if len(x)>5]
G=collections.defaultdict(float); REF=collections.defaultdict(float); NET=collections.defaultdict(float); CUR={}
for t in T:
    o=t['Order number']
    if t['Type'] in('Payout','Hold') or not re.match(r'\d\d-',o): continue
    NET[o]+=num(t['Net amount'])
    c=(t.get('Transaction currency') or '').strip().upper()
    if re.fullmatch('[A-Z]{3}',c) and c!='USD': CUR[o]=c   # ドル以外のサイトで売れた注文
    if t['Type']=='Order': G[o]+=num(t['Item subtotal'])+num(t['Shipping and handling'])
    elif t['Type'] in('Refund','Claim','Payment dispute'): REF[o]+=num(t['Gross transaction amount'])   # マイナス
# --- 対応表：注文 → シートの行
bad=[];lost=[];ok=0;recs=[]
for m in MS:
    ws=openpyxl.load_workbook(f'{OUT}/{m}_eBay送金明細・対応表.xlsx',data_only=True).worksheets[0]
    R=list(ws.iter_rows(values_only=True)); h={n:i for i,n in enumerate(R[0])}
    B=collections.OrderedDict()
    for r in R[1:]: B.setdefault(r[h['注文番号']],[]).append(r)
    for o,rs in B.items():
        xs=[]
        for r in rs:
            if not r[h['管理番号']] and r[h['管理番号']]!=0: continue
            q=[x for x in SH if not x['used'] and x['date'].strftime('%Y/%m/%d')==r[h['売却日(シート)']] and x['sale']==num(r[h['売上円(シート)']]) and x['name']==r[h['商品名(在庫売上シート)']]]
            if q: q[0]['used']=True; xs.append(q[0])
        if not xs:
            if any('該当なし' in str(r[h['照合']]) for r in rs): lost.append((m,o,rs[0][h['商品名(eBay)']],round(G[o],2)))
            continue
        recs.append(dict(m=m,o=o,x=xs,guess=any('推定' in str(r[h['照合']]) for r in rs)))
NEG=[x for x in SH if x['sale']<0]
def judge(o,xs):
    d=xs[0]['date']; R=xs[0]['us'][1] or rate(d); sale=sum(x['sale'] for x in xs); fee=sum(x['fee'] for x in xs)
    full=G[o]; net=NET[o]; ref=REF[o]; fus=full+ref-net   # 手数料ドル
    rs=[R] if xs[0]['us'][1] else [R]+[statistics.median(RT[k]) for k in RT if abs((k-d).days)<=3]
    tol=max(250,sale*0.0025) if xs[0]['us'][1] else max(400,abs(sale)*0.012)
    c=[(abs(sale-u*q),u,q) for u in ({full+ref,full}) for q in rs]; e,u,q=min(c)
    if e<=tol and u==full and ref<0 and u!=full+ref:
        # 返金前の金額で記帳：マイナスの行があるか
        if not any(abs(n['sale']-ref*(n['us'][1] or rate(n['date'])))<max(300,abs(n['sale'])*0.03) and n['date']>=d for n in NEG):
            return dict(why=f'一部返金 ${-ref:.2f} が引かれていない・マイナスの行も見つからない',S=round((full+ref)*R),F=round(fus*R),R=R)
        u=full
    good=e<=tol
    fr=[xs[0]['uf'][1] or R]+rs; fe=min(abs(fee-fus*q) for q in fr); fok=fe<=max(300,fus*R*0.012)
    if good and fok: return None
    why=[]
    if not good: why.append(f'売上：シート {sale:,.0f}円（約${sale/R:.2f}） / eBay ${full+ref:.2f}')
    if not fok: why.append(f'手数料：シート {fee:,.0f}円（約${fee/R:.2f}） / eBay ${fus:.2f}')
    return dict(why='、'.join(why),S=round((full+ref)*R) if not good else sale,F=round(fus*R) if not fok else fee,R=R)
FX=[r for r in recs if any(x['fx'] for x in r['x']) or r['o'] in CUR]   # 外貨の注文は判定しない（自動で直さない）
recs=[r for r in recs if not any(r is f for f in FX)]
fx=[]
for r in FX:
    x=r['x'][0]; cur=next((z['fx'] for z in r['x'] if z['fx']),'')
    fx.append(dict(month=r['m'],order=r['o'],row=x['row'],rows=[z['row'] for z in r['x']],no=x['no'],name=x['name'],date=str(x['date']),sheet=cur,ebay_cur=CUR.get(r['o'],''),
        sale=sum(z['sale'] for z in r['x']),fee=sum(z['fee'] for z in r['x']),gross=round(G[r['o']],2),refund=round(REF[r['o']],2),net=round(NET[r['o']],2),
        why='' if cur else f'eBayは{CUR[r["o"]]}の注文なのに、シートの通貨がドルのまま'))
for r in recs: r['j']=judge(r['o'],r['x'])
# 同じ型の商品どうしの取り違え（対応のしかたの違い）は間違いにしない
B=[r for r in recs if r['j']]
for i,a in enumerate(B):
    for b in B[i+1:]:
        if a['j'] and b['j'] and len(a['x'])==len(b['x'])==1 and abs((a['x'][0]['date']-b['x'][0]['date']).days)<=4 and not judge(a['o'],b['x']) and not judge(b['o'],a['x']): a['j']=b['j']=None
res=[]
for r in recs:
    if not r['j']: ok+=1; continue
    x=r['x'][0]; j=r['j']; s0=sum(z['sale'] for z in r['x']); f0=sum(z['fee'] for z in r['x'])
    res.append(dict(month=r['m'],order=r['o'],row=x['row'],rows=[z['row'] for z in r['x']],no=x['no'],name=x['name'],date=str(x['date']),sale=s0,sale_ok=j['S'],fee=f0,fee_ok=j['F'],rate=j['R'],gross=round(G[r['o']],2),refund=round(REF[r['o']],2),net=round(NET[r['o']],2),why=j['why'],guess=r['guess'] or len(r['x'])>1))
lo={dt.date(2000+int(m[:2]),int(m[2:]),1) for m in MS}
extra=[x for x in SH if not x['used'] and x['sale']>0 and any(x['date'].year==d.year and x['date'].month==d.month for d in lo)]
store=[(t['Transaction creation date'],num(t['Net amount'])) for t in T if t['_m'] in MS and 'Store (' in t.get('Description','')]
json.dump(dict(fix=res,fx=fx,lost=lost,extra=[dict(row=x['row'],no=x['no'],name=x['name'],date=str(x['date']),sale=x['sale']) for x in extra],store=store),open('shogo.json','w'),ensure_ascii=False,indent=1)
print(f'照合 {len(recs)}件：合っている {ok}件・違う {len(res)}件（売上の差 {sum(r["sale_ok"]-r["sale"] for r in res):+,.0f}円・手数料の差 {sum(r["fee_ok"]-r["fee"] for r in res):+,.0f}円）')
for r in res: print(f'・{r["row"]}行 No.{r["no"]} {r["date"]} {r["name"][:22]} {r["order"]}｜売上 {r["sale"]:,.0f}→{r["sale_ok"]:,.0f}・手数料 {r["fee"]:,.0f}→{r["fee_ok"]:,.0f}｜{r["why"]}'+('｜対応が推定なので先に確認' if r['guess'] else ''))
if fx: print(f'外貨・要確認 {len(fx)}件（自動で直さない）')
for r in fx: print(f'・{r["row"]}行 No.{r["no"]} {r["date"]} {r["name"][:22]} {r["order"]}｜シート {r["sheet"] or "ドル扱い"}＝売上 {r["sale"]:,.0f}円・手数料 {r["fee"]:,.0f}円｜eBay 商品+送料 {r["gross"]:,.2f}・手取り {r["net"]:,.2f}{"（"+r["ebay_cur"]+"の注文）" if r["ebay_cur"] else ""}'+(f'｜{r["why"]}' if r['why'] else ''))
print('eBayで売れたのにシートに無い',len(lost),lost)
print('シートにあるのにeBayの注文が見つからない',len(extra),[(x['row'],x['name'][:16],str(x['date']),x['sale']) for x in extra])
print('ストア利用料（売上金から引かれた分）',store)
