"""Split the svg-cards sprite (LGPL-2.1) into one standalone SVG per card.

Usage: python3 -I scripts/split_svg_cards.py <svg-cards.svg> <out-dir>

Each output file holds only the card's own group plus the shapes it references,
so the app can draw every card with a plain <img>, which is fast and cached.
"""
import copy, re, sys, xml.etree.ElementTree as ET

SVG = 'http://www.w3.org/2000/svg'
XLINK = 'http://www.w3.org/1999/xlink'
ET.register_namespace('', SVG)
ET.register_namespace('xlink', XLINK)
REF = re.compile(r'#([A-Za-z_][\w.\-]*)')

SUITS = {'S': 'spade', 'H': 'heart', 'D': 'diamond', 'C': 'club'}
RANKS = {'A': '1', 'J': 'jack', 'Q': 'queen', 'K': 'king', **{str(n): str(n) for n in range(2, 11)}}

def refs(el):
    out = set()
    for node in el.iter():
        for k, v in node.attrib.items():
            if k in ('href', f'{{{XLINK}}}href') or 'url(#' in v:
                out.update(REF.findall(v))
    return out

def main(src, out_dir):
    root = ET.parse(src).getroot()
    by_id = {el.get('id'): el for el in root.iter() if el.get('id')}
    w, h = root.get('width'), root.get('height')

    def build(card_id, name):
        target = by_id[card_id]
        seen, todo = set(), list(refs(target))
        while todo:
            r = todo.pop()
            if r in seen or r not in by_id:
                continue
            seen.add(r)
            todo.extend(refs(by_id[r]))
        svg = ET.Element(f'{{{SVG}}}svg', {'width': w, 'height': h, 'viewBox': f'0 0 {w} {h}'})
        defs = ET.SubElement(svg, f'{{{SVG}}}defs')
        for r in sorted(seen):
            defs.append(copy.deepcopy(by_id[r]))
        svg.append(copy.deepcopy(target))
        ET.ElementTree(svg).write(f'{out_dir}/{name}.svg', xml_declaration=False, encoding='unicode')

    for s, sn in SUITS.items():
        for r, rn in RANKS.items():
            build(f'{sn}_{rn}', r + s)
    build('joker_red', 'joker-red')
    build('joker_black', 'joker-black')

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
