"""Split a Vector Playing Cards 3.2 face sheet (LGPL-3.0) into one SVG per card.

Sources: "FACES (BORDERED)/SHINY HAPPY FACES - BORDERED/SHINY HAPPY PEOPLE--<COLOR|BLACK-WHITE|GRAYSCALE|INVERTED|PLATINUM>_52_FACES.svg"
(public/decks/vector, vector-bw, vector-grey, vector-inverted, vector-platinum)
from https://totalnonsense.com/open-source-vector-playing-cards/ (Chris Aguilar).

Usage:
  node scripts/vector_cards_boxes.cjs <sheet.svg> boxes.json   # measures every shape in Chromium
  python3 -I scripts/split_vector_cards.py <sheet.svg> boxes.json public/decks/<id>/faces

The sheet is a grid: rows Clubs, Hearts, Spades, Diamonds; columns A to K; jokers below.
Each card keeps only the shapes whose centre lies on it, with Inkscape-only attributes removed.
"""
import copy, json, re, sys, xml.etree.ElementTree as ET
SVG='http://www.w3.org/2000/svg'
ET.register_namespace('', SVG)
LEAF={'path','rect','circle','ellipse','polygon','polyline','line','text'}
src, boxes, out = sys.argv[1:4]
tree=ET.parse(src); root=tree.getroot()
items=json.load(open(boxes))['items']
loc=lambda t:t.split('}')[-1]
# drop editor-only bits
for el in list(root):
    if loc(el.tag) in ('namedview','metadata','title') or not el.tag.startswith('{'+SVG): root.remove(el)
leaves=[e for e in root.iter() if e.tag.startswith('{'+SVG) and loc(e.tag) in LEAF]
assert len(leaves)==len(items), (len(leaves),len(items))
for e,(t,x,y,w,h) in zip(leaves,items):
    assert loc(e.tag)==t.lower(); e.set('data-c', f'{x+w/2},{y+h/2}')
def strip(el):
    for k in list(el.attrib):
        if k.startswith('{') and not k.startswith('{http://www.w3.org/'): del el.attrib[k]
        elif k in ('id',): del el.attrib[k]
    for c in el: strip(c)
CW,CH=238.1,332.9
def cell(x,y,name,pad=1.5):
    r=copy.deepcopy(root)
    def prune(el):
        for c in list(el):
            if 'data-c' in c.attrib:
                cx,cy=map(float,c.get('data-c').split(','))
                if not (x<=cx<=x+CW and y<=cy<=y+CH): el.remove(c); continue
                del c.attrib['data-c']
            else:
                prune(c)
                if loc(c.tag)=='g' and len(c)==0: el.remove(c)
    prune(r); strip(r)
    for k in ('width','height','viewBox','version'): r.attrib.pop(k,None)
    r.set('viewBox',f'{x-pad:.2f} {y-pad:.2f} {CW+2*pad:.2f} {CH+2*pad:.2f}')
    r.set('width',f'{CW+2*pad:.2f}'); r.set('height',f'{CH+2*pad:.2f}')
    s=ET.tostring(r,encoding='unicode')
    s=re.sub(r'\s+\n','\n',s)
    open(f'{out}/{name}.svg','w').write(s)
# The 52 card outlines give the grid; the jokers sit in a row below it.
cards=[(x,y) for t,x,y,w,h in items if t=='rect' and 230<w<245 and 325<h<340]
xs=sorted({round(x,1) for x,y in cards}); ys=sorted({round(y,1) for x,y in cards})
assert len(xs)==13 and len(ys)==4, (xs,ys)
ROWS='CHSD'; RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K']
for j,s in enumerate(ROWS):
    for i,rk in enumerate(RANKS):
        cell(xs[i], ys[j], rk+s)
jokers=sorted({(round(x,1),round(y,1)) for t,x,y,w,h in items if t!='rect' and y>ys[-1]+CH and 230<w<245 and 325<h<340})
# The last two jokers are the jester pair: the plainer one first, the coloured one second.
(bx,by),(rx,ry)=jokers[-2],jokers[-1]
cell(bx,by,'joker-black'); cell(rx,ry,'joker-red')
