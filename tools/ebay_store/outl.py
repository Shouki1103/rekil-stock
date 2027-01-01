import re,glob
src=open('mk.py').read().split('with sync_playwright')[0]; exec(src)
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
FT={('CG','700'):'cormorant-garamond-latin-700',('JO','500'):'jost-latin-500',('JO','400'):'jost-latin-400'}
def conv(m):
    a=dict(re.findall(r'([\w-]+)="([^"]*)"',m[1])); f=TTFont(glob.glob(f"f/*/package/files/{FT[(a['font-family'],a['font-weight'])]}-normal.woff2")[0]); cm=f.getBestCmap(); gs=f.getGlyphSet(); s=float(a['font-size'])/f['head'].unitsPerEm; ls=float(a['letter-spacing'])
    kern={}
    tx=m[2]; adv=[gs[cm[ord(c)]].width*s+ls for c in tx]; x=float(a['x'])-(sum(adv)/2 if a['text-anchor']=='middle' else 0); y=float(a['y']); pen=SVGPathPen(gs,ntos=lambda v:('%.1f'%v).rstrip('0').rstrip('.'))
    for c,w in zip(tx,adv): gs[cm[ord(c)]].draw(TransformPen(pen,(s,0,0,-s,x,y))); x+=w
    return f'<path d="{pen.getCommands()}" fill="{a["fill"]}"/>'
o=re.sub(r'<text ([^>]*)>([^<]*)</text>',conv,B); open('B.svg','w').write(o); print(len(o))
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1280,'height':290}); g.set_content(f'<style>body{{margin:0}}svg{{display:block}}</style>{o}'); g.screenshot(path='Bsvg.png'); b.close()
