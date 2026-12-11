import { applyMove, autoFoundation, isWon, legalMoves } from './moves';
import type { Pile, SolitaireState } from './types';

/**
 * A position is stuck when no sequence of moves can ever put another card home (or deal from the
 * stock): every legal move only shuffles cards between the same few positions, or there are none.
 *
 * It explores every position reachable from here (breadth first). Reaching one with more cards home
 * means it is not stuck. Running out of new positions means it is. A large search is cut off and
 * treated as "not stuck", since a position with that many options is very unlikely to be dead.
 */
export function isStuck(state: SolitaireState, limit = 2500): boolean {
  if (isWon(state)) return false;
  const start = progress(state);
  const seen = new Set<string>([key(state)]);
  const queue: SolitaireState[] = [state];
  while (queue.length) {
    const s = queue.shift()!;
    for (const m of legalMoves(s)) {
      if (m.kind === 'move' && m.from.pile === 'foundation') continue; // taking a card back is never progress
      let next = applyMove(s, m);
      next = autoFoundation(next).reduce<SolitaireState>((x, a) => applyMove(x, a), next);
      if (progress(next) > start) return false;
      const k = key(next);
      if (seen.has(k)) continue;
      if (seen.size >= limit) return false;
      seen.add(k);
      queue.push(next);
    }
  }
  return true;
}

/** Cards home, plus (Spider) cards still to deal, counted so a deal is progress too. */
function progress(s: SolitaireState): number {
  const home = s.foundations.reduce((n, f) => n + f.length, 0);
  return s.variant === 'spider' ? home * 2 + (50 - s.stock.length) : home;
}

const pileKey = (p: Pile) => p.map((c) => (c.up ? '' : '~') + c.rank + c.suit).join(',');

/** Same layout ⇒ same key. Ignores counters (Klondike passes) and which free cell holds a card. */
function key(s: SolitaireState): string {
  const t = s.tableau.map(pileKey).join('|');
  if (s.variant === 'freecell') {
    const cells = s.cells.map((c) => (c ? c.rank + c.suit : '')).sort().join(',');
    return `${t}#${cells}`;
  }
  if (s.variant === 'klondike') return `${t}#${pileKey(s.stock)}#${pileKey(s.waste)}`;
  return `${t}#${s.stock.length}`;
}
