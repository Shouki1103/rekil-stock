#!/usr/bin/env python3
"""eBay 取引明細・送金明細・対応表（税理士報告用）を作る。
使い方: cd 作業フォルダ && python3 /path/ebay_zeiri.py 出力フォルダ YYMM [YYMM ...]
作業フォルダに置くもの:
  tr_YYMM.csv   … eBay Transaction report（月ごと。出力月の前後の月もあると照合が正確）
  urikyaku.csv  … 在庫/売上管理シート「eBay売却一覧」A:M のCSV（1行目見出し）
  orders_trk.json … Seller Hub 注文一覧から取った [注文番号, 商品ID, 送り状番号, 真贋保証1/0, 状態] の配列
"""
import sys,os,re
OUTDIR=os.path.abspath(sys.argv[1]); OUTM=sys.argv[2:]
import csv,json,re,datetime as dt
def num(x):
    x=(x or '').replace(',','').strip()
    try: return float(x)
    except: return None
def load_tr(m):
    r=list(csv.reader(open(f'tr_{m}.csv',encoding='utf-8-sig')))
    i=[k for k,x in enumerate(r) if x and x[0]=='Transaction creation date'][0]
    h=r[i]; return h,[dict(zip(h,x)) for x in r[i+1:] if len(x)>5]
def pd(s): return dt.datetime.strptime(s.strip(),'%b %d, %Y').date()
sheet=[x for x in csv.reader(open('urikyaku.csv'))][1:]
S=[dict(no=x[0],name=x[1],date=dt.datetime.strptime(x[8],'%Y/%m/%d').date() if x[8] else None,jpy=num(x[9]),fee=num(x[12]),src=x[10]) for x in sheet]
import unicodedata
BR={'LOUIS VUITTON':['louis vuitton','lv '],'CHRISTIAN DIOR':['dior'],'DIOR':['dior'],'COACH':['coach'],'CHLOÉ':['chlo'],'CHLOE':['chlo'],'MCM':['mcm'],'LOEWE':['loewe'],'ロエベ':['loewe'],'HERMES':['hermes','hermès'],'エルメス':['hermes'],'GUCCI':['gucci'],'グッチ':['gucci'],'PRADA':['prada'],'プラダ':['prada'],'FENDI':['fendi'],'フェンディ':['fendi'],'CELINE':['celine'],'セリーヌ':['celine'],'CHANEL':['chanel'],'シャネル':['chanel'],'BOTTEGA VENETA':['bottega'],'ボッテガ':['bottega'],'MULBERRY':['mulberry'],'マルベリー':['mulberry'],'BURBERRY':['burberry'],'バーバリー':['burberry'],'MIKIMOTO':['mikimoto'],'ミキモト':['mikimoto'],'VERSACE':['versace'],'DIESEL':['diesel'],'BALENCIAGA':['balenciaga'],'バレンシアガ':['balenciaga'],'SALVATORE FERRAGAMO':['ferragamo'],'FERRAGAMO':['ferragamo'],'フェラガモ':['ferragamo'],'YSL':['saint laurent','ysl'],'SAINT LAURENT':['saint laurent','ysl'],'GIVENCHY':['givenchy'],'VALENTINO':['valentino'],'MIU MIU':['miu miu'],'ミュウミュウ':['miu miu'],'TIFFANY':['tiffany'],'ティファニー':['tiffany'],'CARTIER':['cartier'],'カルティエ':['cartier'],'DOLCE':['dolce'],'GOYARD':['goyard'],'ゴヤール':['goyard'],'BALLY':['bally'],'TOD':['tod'],'KATE SPADE':['kate spade'],'MARC JACOBS':['marc jacobs'],'VIVIENNE':['vivienne'],'PRIMA CLASSE':['prima classe'],'ANTEPRIMA':['anteprima'],'FURLA':['furla'],'TORY BURCH':['tory'],'LONGCHAMP':['longchamp'],'ロンシャン':['longchamp'],'JIMMY CHOO':['jimmy choo'],'ETRO':['etro'],'エトロ':['etro'],'LANVIN':['lanvin'],'MOSCHINO':['moschino'],'BVLGARI':['bvlgari','bulgari'],'ブルガリ':['bvlgari','bulgari'],'CELINE':['celine'],'POLO':['polo','ralph'],'OLD COACH':['coach']}
KW={'ネヴァーフル':'neverfull','スピーディ':'speedy','パピオン':'papillon','トロッター':'trotter','サドル':'saddle','ダミエ':'damier','モノグラム':'monogram','アルマ':'alma','キーポル':'keepall','ノエ':'noe','ポシェット':'pochette','ブーローニュ':'boulogne','トートバッグ':'tote','ショルダー':'shoulder','財布':'wallet','ストリートシック':'street chic','ロマンティック':'romantique','パディントン':'paddington','バケット':'bucket','エピ':'epi','ヴェルニ':'vernis','ボストン':'boston','リュック':'backpack','クラッチ':'clutch','ポーチ':'pouch','ハンドバッグ':'handbag','ネクタイ':'tie','スカーフ':'scarf','ストール':'stole','リング':'ring','ブローチ':'brooch','ベルト':'belt','ピンク':'pink','ブラウン':'brown','ブラック':'black','黒':'black','ネイビー':'navy','ホワイト':'white','白':'white','レッド':'red','赤':'red','ベージュ':'beige','グレー':'gray','トワル':'toile','キャンバス':'canvas','ハンティング':'hunting','オブリーク':'oblique','カナパ':'canapa','ピコタン':'picotin','バーキン':'birkin','ケリー':'kelly','ラゲージ':'luggage','カバ':'cabas','マトラッセ':'matelasse','ジャッキー':'jackie','バンブー':'bamboo','GG':'gg','ルコ':'lucco','ミニ':'mini','PM':' pm','MM':' mm','GM':' gm'}
def brands(name):
    u=unicodedata.normalize('NFKC',name).upper()
    out=set()
    for k,v in BR.items():
        if k in u: out|=set(v)
    return out
def kws(name):
    n=unicodedata.normalize('NFKC',name); return [v for k,v in KW.items() if k in n]
months=sorted(f[3:7] for f in os.listdir('.') if re.fullmatch(r'tr_\d{4}\.csv',f))
O=[]
for m in months:
    h,R=load_tr(m)
    for x in R:
        if x['Type']=='Order':
            x['_m']=m; x['_d']=pd(x['Transaction creation date']); x['_usd']=(num(x['Item subtotal']) or 0)+(num(x['Shipping and handling']) or 0); O.append(x)
# 全額返金の注文（eBayの表示が「Partially refunded」でも、返金の合計が注文の金額と同じなら全額返金＝販売の対象外。2026-12-22）
RF={};OT={}
for m in months:
    for x in load_tr(m)[1]:
        if x['Type'] in ('Refund','Claim','Payment dispute'): RF[x['Order number']]=RF.get(x['Order number'],0)-(num(x['Gross transaction amount']) or 0)
for o in O: OT[o['Order number']]=OT.get(o['Order number'],0)+o['_usd']
FULLREF={k for k,v in RF.items() if OT.get(k,0)>0 and v>=OT[k]-0.01}
# 注文番号→管理番号を確定させる（eBayの商品ページの ITEM NO で確認したもの等。照合は「一致」になる。2026-12-22）
#  ・売上が有効なのにeBayの表示が「返金」「返品」の注文もここに入れる：販売した月の売上のまま残し、返金は返金した月にシートでマイナス記帳する
#  ・3番目は「注文の状態」の表示（空なら eBay の表示のまま）
#  ・シートの No. は行を足すとずれるので、No. ではなく「売却日＋売上（円）」で書く（2026-12-26）
FIX={'04-15442-65277':('2026-11-14',95847,''),                       # ITEM NO O887-2425（オークネット887）
     '06-15357-59187':('2026-10-27',102725,'返金(eBay補填)'),          # 配送中の紛失。購入者への返金はeBayが負担し、売上金は受取＝10月の売上のまま
     '22-15401-43586':('2026-11-13',91842,'返品・返金済み(12月にマイナス記帳)')}     # ITEM NO O880-2808。11月の売上のまま。12/24に全額返金＝シートで12/24付けのマイナス記帳済み
FULLREF-=set(FIX)
SE=[s for s in S if s['src']=='eBay' and s['date'] and s['date']>=dt.date(2026,4,1)]
ordst={(a,b):e for a,b,c,d,e in json.load(open('orders_trk.json'))}
BAD=('Returned','Canceled','Refunded','Return')
cands=[]
for i,o in enumerate(O):
    if o['Order number'] in FULLREF: continue
    t=o['Item title'].lower()
    for j,s in enumerate(SE):
        dd=(s['date']-o['_d']).days
        if dd<-12 or dd>28: continue
        if o['_usd']<=0: continue
        r=(s['jpy']/o['_usd']) if s['jpy'] else 152
        b=brands(s['name']); bm = 1 if b and any(z in t for z in b) else (0 if not b else -1)
        if bm<0: continue
        ks=kws(s['name']); kh=sum(1 for k in ks if k in t); km=sum(1 for k in ks if k not in t and k not in ('tote','handbag','shoulder','canvas',' pm',' mm',' gm','mini'))
        sc=bm*3+kh*1.0-km*1.2-min(abs(dd-0.5),2.5)*0.6-max(0,abs(dd-0.5)-2.5)*0.2-abs(r-152)/8
        if r<110 or r>200: sc-=5
        stt=ordst.get((o['Order number'],o['Item ID']),'')
        if stt.startswith(BAD) or 'Returned by' in stt: sc-=2.5
        if not s['jpy']: sc-=0.5
        cands.append((sc,i,j,dd,r))
cands.sort(reverse=True)
ui,uj,M={},set(),{}
for sc,i,j,dd,r in cands:
    if i in ui or j in uj: continue
    if sc<-4: continue
    ui[i]=(j,sc,dd,r); uj.add(j)
from collections import defaultdict
import statistics
# 日ごとのレート（シート売却日ごとに、確度の高い組の比率の中央値）
d=defaultdict(list)
for i,(j,sc,dd,r) in ui.items():
    if sc>=0 and abs(dd)<=4: d[SE[j]['date']].append(r)
RATE={}
for k,v in d.items():
    v=sorted(v); m=statistics.median(v)
    v=[x for x in v if abs(x/m-1)<0.01]
    if v: RATE[k]=statistics.median(v)
def rate(day):
    if day in RATE: return RATE[day],0
    ks=sorted(RATE,key=lambda k:abs((k-day).days)); return RATE[ks[0]],abs((ks[0]-day).days)
def usd_variants(o):
    a=num(o['Item subtotal']) or 0; b=num(o['Shipping and handling']) or 0
    base={a,a+b}
    out=set(base)
    for x in base:
        for dsc in (0.05,0.10,0.15,0.20,0.25,0.30):
            out.add(round(x/(1-dsc),4))
    return out
def rexact(s,o):
    if not s['jpy'] or s['jpy']<=0: return 0
    R,gap=rate(s['date']); tol=0.0035 if gap==0 else 0.004+0.002*gap
    a=num(o['Item subtotal']) or 0; b=num(o['Shipping and handling']) or 0
    if any(u>0 and abs(s['jpy']/u/R-1)<tol for u in (a,a+b)): return 2
    if any(u>0 and abs(s['jpy']/u/R-1)<tol for u in usd_variants(o)): return 1
    return 0
C2=[]
for i,o in enumerate(O):
    if o['_usd']<=0 or o['Order number'] in FULLREF: continue
    t=o['Item title'].lower()
    stt=ordst.get((o['Order number'],o['Item ID']),'')
    bad= stt.startswith(BAD) or 'Returned by' in stt
    if stt.startswith(('Canceled','Refunded','Returned by','Awaiting return','Return')) or 'Returned by' in stt: continue
    for j,s in enumerate(SE):
        dd=(s['date']-o['_d']).days
        if dd<-12 or dd>28: continue
        b=brands(s['name']); bm = 1 if b and any(z in t for z in b) else (0 if not b else -1)
        if bm<0: continue
        ks=kws(s['name']); kh=sum(1 for k in ks if k in t); km=sum(1 for k in ks if k not in t and k not in ('tote','handbag','shoulder','canvas',' pm',' mm',' gm','mini'))
        ex=rexact(s,o) if -2<=dd<=5 else 0
        sc=bm*3+kh-km*1.2-min(abs(dd-0.5),2.5)*0.4-max(0,abs(dd-0.5)-2.5)*0.15
        if ex==2: sc+=6
        elif ex==1: sc+=2.5
        elif s['jpy']: sc-=2
        if bad: sc-=2.5
        C2.append((sc,i,j,dd,ex))
C2.sort(reverse=True)
U2={};J2=set();FIXI=set()
for i,o in enumerate(O):
    if o['Order number'] in FIX and o['_usd']>0:
        fd,fy,_=FIX[o['Order number']]
        js=[j for j,s in enumerate(SE) if s['date'].isoformat()==fd and s['jpy']==fy]
        if len(js)!=1: print('要確認：FIX の注文',o['Order number'],'に合うシートの行が',len(js),'件'); continue
        j=js[0]
        if j in J2: continue
        U2[i]=(j,99,(SE[j]['date']-o['_d']).days,2); J2.add(j); FIXI.add(i)
for sc,i,j,dd,ex in C2:
    if i in U2 or j in J2 or sc<-3: continue
    U2[i]=(j,sc,dd,ex); J2.add(j)
# あいまいさ：同じ注文に、同点近くで別のシート行（またはその逆）があるか
def ambiguous(i):
    j,sc,dd,ex=U2[i]
    alt=[x for x in C2 if x[1]==i and x[2]!=j and x[0]>=sc-1.0 and x[4]==ex] + [x for x in C2 if x[2]==j and x[1]!=i and x[0]>=sc-1.0 and x[4]==ex]
    return alt
def cls(i):
    if i in FIXI: return '一致'
    j,sc,dd,ex=U2[i]; a=ambiguous(i)
    if ex==2 and not a: return '一致'
    if ex==1 and not a: return '一致'
    if not a and sc>=1.5 and abs(dd)<=3: return '一致'
    return '推定(要確認)'
from openpyxl import Workbook
from openpyxl.styles import Font,PatternFill,Alignment,Border,Side
from openpyxl.utils import get_column_letter
import os,shutil,zipfile
ref=set()
ALL={}
for m in months:
    h,R=load_tr(m); ALL[m]=R
months_out=OUTM
trk={(a,b):(re.sub(r'ZIP$','',c),d,e) for a,b,c,d,e in json.load(open('orders_trk.json'))}
def stj(s):
    s=s or ''
    for k,v in [('Partially refunded','一部返金'),('Returned by authenticator','鑑定機関から返送'),('Return','返品'),('Refunded','返金'),('Canceled','キャンセル'),('Delivered','配達済み'),('Authenticated','鑑定済・発送'),('Inspected','検品済・発送'),('Shipped','発送済み'),('Awaiting','返品待ち')]:
        if s.startswith(k): return v
    return s[:20]
PERMIT={(x['order'],x['item']):x for x in (json.load(open('permit_map.json')) if os.path.exists('permit_map.json') else [])}
PERMIT_O={}
for (o_,i_),x in PERMIT.items(): PERMIT_O.setdefault(o_,x)  # 同じ注文（同梱）の他の商品にも同じ許可書
HF=Font(bold=True,color='FFFFFF');HB=PatternFill('solid',fgColor='305496');thin=Side(style='thin',color='BBBBBB')
YEL=PatternFill('solid',fgColor='FFF2CC');GRY=PatternFill('solid',fgColor='EDEDED')
def sheet(ws,head,rows,widths,fills=None):
    ws.append(head)
    for c in ws[1]: c.font=HF;c.fill=HB;c.alignment=Alignment(horizontal='center',vertical='center',wrap_text=True)
    for k,r in enumerate(rows):
        ws.append(r)
        if fills and fills[k]:
            for c in ws[ws.max_row]: c.fill=fills[k]
    for i,w in enumerate(widths,1): ws.column_dimensions[get_column_letter(i)].width=w
    ws.freeze_panes='A2'; ws.auto_filter.ref=ws.dimensions
    for row in ws.iter_rows():
        for c in row: c.border=Border(top=thin,bottom=thin,left=thin,right=thin)
# 対応表
TH=['注文日(米国時間)','注文番号','商品ID','商品名(eBay)','数量','売上USD(商品+送料)','手取りUSD','送金ID','送金日','発送方法','送り状番号','注文の状態','輸出許可日','輸出申告番号','参照番号(ESJP等)','輸出許可書（ファイル・ページ）','管理番号','商品名(在庫売上シート)','売却日(シート)','売上円(シート)','照合']
TW=[13,17,14,48,6,12,11,13,12,12,30,14,12,15,16,34,9,36,12,12,12]
def taiou(m):
    rows,fills=[],[]
    for i,o in enumerate(O):
        if o['_m']!=m or o['_usd']<=0: continue
        tk,ag,st=trk.get((o['Order number'],o['Item ID']),('',None,''))
        meth='真贋保証(鑑定機関経由)' if ag==1 else ('直送' if ag==0 else '')
        sj=stj(st)
        if sj=='一部返金' and o['Order number'] in FULLREF: sj='全額返金'
        if o['Order number'] in FIX and FIX[o['Order number']][2]: sj=FIX[o['Order number']][2]
        if i in U2:
            j,sc,dd,ex=U2[i]; s=SE[j]; ok=cls(i)
            mk=[s['no'],s['name'],s['date'].strftime('%Y/%m/%d'),s['jpy']]
            if ok!='一致':
                alt=[SE[x[2]]['no'] for x in ambiguous(i) if x[1]==i]
                if alt: ok='推定(要確認) 候補:'+','.join([s['no']]+alt[:4])
        else:
            ok='返品・キャンセル(シート対象外)' if sj in('鑑定機関から返送','返品','返金','全額返金','キャンセル','返品待ち') else 'シートに該当なし(要確認)'
            mk=['','','','']
        pm=PERMIT.get((o['Order number'],o['Item ID'])) or PERMIT_O.get(o['Order number'],{})
        pmc=[pm.get('date',''),pm.get('no',''),pm.get('ref',''),(f"{pm['file']} {pm['page']}ページ" if pm else '')]
        rows.append([o['_d'].strftime('%Y/%m/%d'),o['Order number'],o['Item ID'],o['Item title'],num(o['Quantity']),o['_usd'],num(o['Net amount']),o['Payout ID'],o['Payout date'],meth,tk,sj]+pmc+mk+[ok])
        fills.append(YEL if '要確認' in ok else (GRY if '対象外' in ok else None))
    return rows,fills
# 送金
PH=['送金処理日','送金ID','送金額USD','送金先','状態']
def payouts(m):
    seen={};
    for x in ALL[m]:
        if x['Type']=='Payout' and x['Payout ID'] not in seen:
            seen[x['Payout ID']]=[x['Transaction creation date'],x['Payout ID'],-num(x['Net amount']),x['Payout method'],x['Payout status']]
    return sorted(seen.values(),key=lambda r:pd(r[0]))
def utxt(m):
    rows=[]
    for x in ALL[m]:
        if x['Type']=='Payout': continue
        rows.append([x['Transaction creation date'],x['Type'],x['Order number'],x['Item title'] if x['Item title']!='--' else x['Description'],num(x['Gross transaction amount']),num(x['Net amount']),x['Payout ID'],x['Payout date']])
    return rows
UH=['取引日','種類','注文番号','内容','総額USD','手取りUSD','送金ID','送金日']
out=OUTDIR; shutil.rmtree(out,ignore_errors=True); os.makedirs(out)
summary=[]
allT=[];allTf=[];allP=[]
for m in months_out:
    y='20'+m[:2]; mo=int(m[2:])
    shutil.copy(f'tr_{m}.csv',f'{out}/{m}_eBay取引明細_TransactionReport.csv')
    wb=Workbook(); ws=wb.active; ws.title='対応表(管理番号・注文・送り状)'
    tr,tf=taiou(m); sheet(ws,TH,tr,TW,tf)
    ws2=wb.create_sheet('送金明細(Payout)'); pr=payouts(m); sheet(ws2,PH,pr,[14,14,12,22,12])
    ws2.append([]); ws2.append(['合計','',round(sum(r[2] for r in pr),2)]); ws2.cell(ws2.max_row,1).font=Font(bold=True)
    ws3=wb.create_sheet('取引内訳(注文・手数料・返金等)'); sheet(ws3,UH,utxt(m),[13,11,17,50,11,11,13,12])
    for w in (ws,ws2,ws3):
        for row in w.iter_rows(min_row=2):
            for c in row:
                if isinstance(c.value,float): c.number_format='#,##0.00'
    wb.save(f'{out}/{m}_eBay送金明細・対応表.xlsx')
    cnt={k:sum(1 for r in tr if r[-1].startswith(k)) for k in ['一致','推定(要確認)','返品・キャンセル(シート対象外)','シートに該当なし(要確認)']}
    summary.append([f'{y}年{mo}月',len(tr),round(sum(r[5] for r in tr),2),len(pr),round(sum(r[2] for r in pr),2),cnt['一致'],cnt['推定(要確認)'],cnt['返品・キャンセル(シート対象外)'],cnt['シートに該当なし(要確認)']])
    allT+=[[f'{y}/{mo:02d}']+r for r in tr]; allTf+=tf; allP+=[[f'{y}/{mo:02d}']+r for r in pr]
wb=Workbook(); ws=wb.active; ws.title='月別まとめ'
sheet(ws,['月','注文(商品)数','売上USD合計','送金回数','送金額USD合計','管理番号 一致','推定(要確認)','返品・キャンセル','シートに該当なし'],summary,[12,12,14,10,14,12,12,14,14])
for row in ws.iter_rows(min_row=2):
    for c in row:
        if isinstance(c.value,float): c.number_format='#,##0.00'
ws.append([]); 
for t in ['・取引明細は各月の eBay Transaction report（CSV、eBay出力そのまま）です。',
          '・送金明細は Transaction report の Payout 行（Payoneer への送金）を送金IDごとにまとめたものです。',
          '・管理番号は在庫/売上管理シート「eBay売却一覧」と照合しました（シートの円の売上＝ドル×その日のレートが合うものを一致とし、同じモデルが同じ値段で売れている等で決めきれないものは黄色「推定（要確認）」で候補の管理番号を表示）。',
          '・真贋保証の注文の送り状番号は、鑑定機関あての番号です。',
          '・日付はeBayの表示（米国時間）なので、日本時間と1日ずれることがあります。']:
    ws.append([t])
w2=wb.create_sheet('対応表(全期間)'); sheet(w2,['月']+TH,allT,[9]+TW,allTf)
w3=wb.create_sheet('送金明細(全期間)'); sheet(w3,['月']+PH,allP,[9,14,14,12,22,12])
for w in (w2,w3):
    for row in w.iter_rows(min_row=2):
        for c in row:
            if isinstance(c.value,float): c.number_format='#,##0.00'
wb.save(f'{out}/{OUTM[0]}-{OUTM[-1]}_eBay取引・送金・対応表まとめ.xlsx' if len(OUTM)>1 else f'{out}/{OUTM[0]}_eBay取引・送金・対応表まとめ.xlsx')
with zipfile.ZipFile(f'{out}/{OUTM[0]}-{OUTM[-1]}_eBay取引明細・送金明細・対応表（税理士提出用）.zip' if len(OUTM)>1 else f'{out}/{OUTM[0]}_eBay取引明細・送金明細・対応表（税理士提出用）.zip','w',zipfile.ZIP_DEFLATED) as z:
    for f in sorted(os.listdir(out)):
        if not f.endswith('.zip'): z.write(f'{out}/{f}',f)
for s in summary: print(s)
