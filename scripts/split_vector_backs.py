"""Pull each card back out of the Vector Playing Cards 3.2 backs sheet (LGPL-3.0).

Usage:
  node scripts/vector_cards_boxes.cjs PLAYING_CARD_BACKS.svg boxes.json
  python3 -I scripts/split_vector_backs.py PLAYING_CARD_BACKS.svg boxes.json <out-dir>

Every back is its own top-level group (63 x 88 mm), drawn whole even where the sheet
fans it under another card. Each output holds that group plus the patterns, clip paths
and gradients it uses, and is named back-NN.svg in the sheet's drawing order.
"""
import copy, json, re, sys, xml.etree.ElementTree as ET
SVG='http://www.w3.org/2000/svg'; XLINK='http://www.w3.org/1999/xlink'
ET.register_namespace('', SVG); ET.register_namespace('xlink', XLINK)
LEAF={'path','rect','circle','ellipse','polygon','polyline','line','text'}
REF=re.compile(r'#([A-Za-z_][\w.\-]*)')
loc=lambda t:t.split('}')[-1]
src, boxes, out = sys.argv[1:4]
root=ET.parse(src).getroot()
items=json.load(open(boxes))['items']
leaves=[e for e in root.iter() if e.tag.startswith('{'+SVG) and loc(e.tag) in LEAF]
assert len(leaves)==len(items)
bb={id(e):b for e,b in zip(leaves,items)}
by_id={el.get('id'):el for el in root.iter() if el.get('id')}
def refs(el):
    o=set()
    for n in el.iter():
        for k,v in n.attrib.items():
            if k in ('href',f'{{{XLINK}}}href') or 'url(#' in v: o.update(REF.findall(v))
    return o
def box(el):
    xs=[bb[id(e)] for e in el.iter() if id(e) in bb]
    if not xs: return None
    x0=min(b[1] for b in xs); y0=min(b[2] for b in xs)
    return x0, y0, max(b[1]+b[3] for b in xs)-x0, max(b[2]+b[4] for b in xs)-y0
def strip(el):
    for k in list(el.attrib):
        if k.startswith('{') and not k.startswith('{http://www.w3.org/'): del el.attrib[k]
    for c in el: strip(c)
backs=[]
def find(parent, chain):
    for c in parent:
        if loc(c.tag)!='g': continue
        b=box(c)
        if not b: continue
        if 60<b[2]<66 and 85<b[3]<91: backs.append((c,b,chain))
        elif b[2]>66: find(c, chain+[c])
find(root, [])
n=0
for c,(x,y,w,h),g in backs:
    n+=1
    seen,todo=set(),list(refs(c))
    while todo:
        r=todo.pop()
        if r in seen or r not in by_id: continue
        seen.add(r); todo.extend(refs(by_id[r]))
    svg=ET.Element(f'{{{SVG}}}svg',{'viewBox':f'{x-0.4:.3f} {y-0.4:.3f} {w+0.8:.3f} {h+0.8:.3f}','width':f'{w+0.8:.3f}','height':f'{h+0.8:.3f}'})
    defs=ET.SubElement(svg,f'{{{SVG}}}defs')
    for r in sorted(seen): defs.append(copy.deepcopy(by_id[r]))
    wrap=svg
    for a in g:  # keep the transforms of any groups the back sits in
        wrap=ET.SubElement(wrap,f'{{{SVG}}}g',{k:v for k,v in a.attrib.items() if k=='transform'})
    wrap.append(copy.deepcopy(c))
    strip(svg)
    ET.ElementTree(svg).write(f'{out}/back-{n:02d}.svg',encoding='unicode')
print(n,'backs')
