import { describe, expect, it } from 'vitest';
import { FACE_CODES, validateManifest } from './deckPack';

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
