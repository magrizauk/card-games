import { describe, expect, it } from 'vitest';
import { parseCard } from './deck';
import { dealFreeCell } from './freecell';
import { dealSpider } from './spider';
import { isStuck } from './stuck';
import type { FreeCellState, KlondikeState } from './types';

const col = (codes: string) => codes.split(' ').map((c) => parseCard(c));

/** Black-only tops (nothing stacks), aces buried, cells as given. */
function dead(cells: (string | null)[]): FreeCellState {
  return {
    variant: 'freecell',
    dealNumber: 1,
    cells: cells.map((c) => (c ? parseCard(c) : null)),
    foundations: [[], [], [], []],
    tableau: [col('AC 6C 2C'), col('AS 6S 2S'), col('AH 7C 3C'), col('AD 7S 3S'), col('8C 4C'), col('8S 4S'), col('9C 5C'), col('9S 5S')],
  };
}

describe('isStuck', () => {
  it('is false for a fresh deal', () => {
    expect(isStuck(dealFreeCell(1))).toBe(false);
    expect(isStuck(dealSpider(5, 4))).toBe(false);
  });
  it('is true with no legal moves at all', () => {
    expect(isStuck(dead(['KS', 'KH', 'KD', 'KC']))).toBe(true);
  });
  it('is true when the only moves shuffle cards to a free cell and back', () => {
    expect(isStuck(dead(['KS', 'KH', 'KD', null]))).toBe(true);
  });
  it('is false when a buried ace can be dug out', () => {
    expect(isStuck(dead(['KS', 'KH', null, null]))).toBe(false);
  });
});

describe('isStuck in Solitaire', () => {
  it('never judges before the player has been through the stock', async () => {
    const { dealKlondike } = await import('./klondike');
    const s = dealKlondike(3, 1);
    expect(isStuck({ ...s, tableau: s.tableau.map((p) => p.map((c) => ({ ...c }))) })).toBe(false);
  });
  it('counts turning a face-down card over as progress', () => {
    const k = (code: string, up = true) => parseCard(code, up);
    const base: KlondikeState = {
      variant: 'klondike', seed: 1, draw: 1, passes: 1, stock: [], waste: [], foundations: [[], [], [], []],
      tableau: [[k('8C', false), k('4H')], [k('5S')], [], [], [], [], []],
    };
    // 4H onto 5S turns the 8C over: progress, so not stuck.
    expect(isStuck(base)).toBe(false);
    // Without the face-down card, moving 4H back and forth leads nowhere.
    expect(isStuck({ ...base, tableau: [[k('8C'), k('4H')], [k('5S')], [], [], [], [], []] })).toBe(true);
  });
});
