import { describe, expect, it } from 'vitest';
import { newGame } from './logic/game';
import { layout, withIds } from './layout';

describe('layout', () => {
  for (const mode of ['freecell', 'spider4', 'klondike3'] as const) {
    it(`places every card of ${mode} inside the table with unique keys`, () => {
      const g = newGame(mode, 7);
      const L = layout(withIds(g.state), 1200, 800, 1.447);
      const total = mode === 'spider4' ? 104 : 52;
      expect(L.cards).toHaveLength(total);
      expect(new Set(L.cards.map((c) => c.key)).size).toBe(total);
      for (const c of L.cards) {
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.x + L.cw).toBeLessThanOrEqual(1200);
        expect(c.y + L.ch).toBeLessThanOrEqual(800);
      }
    });
  }
});
