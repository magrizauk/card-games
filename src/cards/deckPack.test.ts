import { describe, expect, it } from 'vitest';
import { cardCodeFromFileName, FACE_CODES, facePath, inferManifest, slugify, svgSize, validateManifest } from './deckPack';

const faces = new Set(FACE_CODES.map((c) => `faces/${c}.svg`));
const base = { format: 1, id: 'my-deck', name: 'Mine', width: 2, height: 3 };

describe('validateManifest', () => {
  it('accepts a full face pack with a template', () => {
    expect(validateManifest({ ...base, faces: 'faces/{code}.svg' }, faces).problems).toEqual([]);
  });
  it('accepts a backs-only pack', () => {
    const r = validateManifest({ ...base, backs: [{ id: 'b', name: 'Blue', file: 'b.svg' }] }, new Set(['b.svg']));
    expect(r.manifest?.name).toBe('Mine');
  });
  it('reports every missing face', () => {
    const some = new Set([...faces].slice(0, 50));
    expect(validateManifest({ ...base, faces: 'faces/{code}.svg' }, some).problems).toHaveLength(2);
  });
  it('rejects paths that leave the pack or are not SVG', () => {
    const r = validateManifest({ ...base, backs: [{ id: 'x', name: 'X', file: '../x.svg' }, { id: 'y', name: 'Y', file: 'y.png' }] }, new Set());
    expect(r.problems).toHaveLength(2);
  });
  it('needs faces or backs, and a valid id', () => {
    expect(validateManifest({ ...base, id: 'Bad Id' }, faces).problems).toHaveLength(2);
  });
});

describe('inferManifest (no deck.json)', () => {
  const size = { width: 63, height: 88 };
  const fronts = FACE_CODES.map((c) => `My Deck/${c.toLowerCase()}.svg`);

  it('finds 52 fronts by name, whatever the case, and backs that start with "back"', () => {
    const r = inferManifest([...fronts, 'My Deck/back-blue.svg', 'My Deck/Back_red.svg', 'My Deck/notes.txt'], 'My Deck', size);
    expect(r.problems).toEqual([]);
    expect(r.manifest?.id).toBe('my-deck');
    expect(r.manifest?.name).toBe('My Deck');
    expect(facePath(r.manifest!, '10H')).toBe('My Deck/10h.svg');
    expect(r.manifest?.backs?.map((b) => b.name).sort()).toEqual(['Blue', 'Red']);
  });
  it('accepts T for ten and backs in a backs folder', () => {
    const paths = FACE_CODES.map((c) => `${c.replace('10', 'T')}.svg`).concat(['backs/stars.svg', 'back.svg']);
    const r = inferManifest(paths, 'x', size);
    expect(r.problems).toEqual([]);
    expect(r.manifest?.backs?.map((b) => b.name).sort()).toEqual(['Back', 'Stars']);
  });
  it('makes a backs-only deck', () => {
    expect(inferManifest(['back.svg'], 'Just backs', size).manifest?.faces).toBeUndefined();
  });
  it('lists missing fronts on one line', () => {
    const r = inferManifest(fronts.filter((p) => !p.endsWith('/7h.svg') && !p.endsWith('/qd.svg')), 'd', size);
    expect(r.problems).toEqual(['Found 50 of the 52 fronts. Missing: 7H.svg, QD.svg.']);
  });
  it('explains PNGs and unknown names', () => {
    expect(inferManifest(['d/ace.png'], 'd', size).problems[0]).toMatch(/not SVG/);
    expect(inferManifest(['d/ace.svg'], 'd', size).problems[0]).toMatch(/AS\.svg/);
  });
  it('flags two pictures for one card', () => {
    expect(inferManifest([...fronts, 'other/AS.svg'], 'd', size).problems[0]).toMatch(/ace of spades/);
  });
});

describe('helpers', () => {
  it('reads card codes from file names', () => {
    expect(['as', '10h', 'TH', 'qd', 'Kc', 'ace', '1S'].map(cardCodeFromFileName)).toEqual(['AS', '10H', '10H', 'QD', 'KC', undefined, undefined]);
  });
  it('reads the size from viewBox, then width/height', () => {
    expect(svgSize('<svg viewBox="0 0 169.075 244.64">')).toEqual({ width: 169.075, height: 244.64 });
    expect(svgSize('<svg width="200" height="300">')).toEqual({ width: 200, height: 300 });
    expect(svgSize('nope')).toEqual({ width: 63, height: 88 });
  });
  it('slugifies names', () => {
    expect(slugify('  My Lovely Deck!! ')).toBe('my-lovely-deck');
  });
});
