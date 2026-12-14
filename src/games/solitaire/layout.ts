import type { CardState, Loc, SolitaireState } from './logic/types';

/** A card with a stable id, so React can animate it as it moves between piles. */
export type TableCard = CardState & { id?: number };

export type Slot = { loc: Loc; x: number; y: number; w: number; h: number; label?: string };
export type Placed = { card: TableCard; key: string; loc: Loc; index: number; x: number; y: number; z: number };
export type Layout = { cw: number; ch: number; slots: Slot[]; cards: Placed[] };

/** Gives every card in a fresh deal a unique id (kept through moves, undo and saves). */
export function withIds<S extends SolitaireState>(state: S): S {
  let n = 0;
  const tag = (p: CardState[]) => p.map((c) => ({ ...c, id: n++ }));
  const s = { ...state, tableau: state.tableau.map(tag), foundations: state.foundations.map(tag) } as S;
  if (s.variant === 'klondike') return { ...s, stock: tag(s.stock), waste: tag(s.waste) };
  if (s.variant === 'spider') return { ...s, stock: tag(s.stock) };
  return { ...s, cells: s.cells.map((c) => (c ? { ...c, id: n++ } : null)) };
}

/**
 * Stacking order. The top row counts up from 0; each column has its own fixed band, so a card's
 * order in its column does not shift when cards leave other piles; foundation cards sit above
 * everything. Piles never overlap at rest, but a card flying home then passes over the columns
 * instead of slipping behind them. (A table never holds more than 104 cards.)
 */
const TABLEAU_Z = 200;
const COLUMN_Z = 110;
const FOUNDATION_Z = 2000;

const keyOf = (c: TableCard, fallback: string) => (c.id !== undefined ? `c${c.id}` : fallback);

/**
 * Positions every pile and card for a table of size W × H (pixels).
 * `ratio` is the deck's height / width.
 */
export function layout(state: SolitaireState, W: number, H: number, ratio: number): Layout {
  const cols = state.variant === 'spider' ? 10 : state.variant === 'freecell' ? 8 : 7;
  const gapU = 0.14;
  const marginU = 0.3;
  // Width-limited card size, then limit by height so the top row and ~3.2 cards of column fit.
  // FreeCell's top row has a wider gap between the free cells and the foundations.
  const splitU = state.variant === 'freecell' ? 0.7 : 0;
  let cw = W / (cols + (cols - 1) * gapU + 2 * marginU + splitU);
  cw = Math.min(cw, H / (ratio * 3.9 + 0.5), 180);
  const ch = cw * ratio;
  const gap = cw * gapU;
  const totalW = cols * cw + (cols - 1) * gap;
  const left = (W - totalW) / 2;
  const top = cw * marginU * 0.8;
  const colX = (i: number) => left + i * (cw + gap);
  const split = (splitU * cw) / 2;
  const topX = (i: number) => colX(i) + (i < 4 ? -split : split);
  const tableauY = top + ch + gap * 2.2;

  const slots: Slot[] = [];
  const cards: Placed[] = [];
  let z = 0;
  const put = (card: TableCard, loc: Loc, index: number, x: number, y: number) =>
    cards.push({
      card, key: keyOf(card, `${loc.pile}${loc.index}-${index}`), loc, index, x, y,
      z: loc.pile === 'tableau' ? TABLEAU_Z + loc.index * COLUMN_Z + index : z++ + (loc.pile === 'foundation' ? FOUNDATION_Z : 0),
    });

  // ── Top row ──
  if (state.variant === 'freecell') {
    state.cells.forEach((c, i) => {
      const loc: Loc = { pile: 'cell', index: i };
      slots.push({ loc, x: topX(i), y: top, w: cw, h: ch, });
      if (c) put(c, loc, 0, topX(i), top);
    });
    state.foundations.forEach((p, i) => {
      const loc: Loc = { pile: 'foundation', index: i };
      slots.push({ loc, x: topX(4 + i), y: top, w: cw, h: ch, label: 'A' });
      p.forEach((c, j) => put(c, loc, j, topX(4 + i), top));
    });
  } else if (state.variant === 'klondike') {
    const stockLoc: Loc = { pile: 'waste', index: -1 }; // the stock is clicked, never dropped on
    slots.push({ loc: stockLoc, x: colX(0), y: top, w: cw, h: ch, label: '↻' });
    state.stock.forEach((c, j) => put(c, stockLoc, j, colX(0), top));
    const waste: Loc = { pile: 'waste', index: 0 };
    slots.push({ loc: waste, x: colX(1), y: top, w: cw, h: ch });
    const fanFrom = state.draw === 3 ? Math.max(0, state.waste.length - 3) : state.waste.length;
    state.waste.forEach((c, j) => put(c, waste, j, colX(1) + Math.max(0, j - fanFrom) * cw * 0.28, top));
    state.foundations.forEach((p, i) => {
      const loc: Loc = { pile: 'foundation', index: i };
      slots.push({ loc, x: colX(3 + i), y: top, w: cw, h: ch, label: 'A' });
      p.forEach((c, j) => put(c, loc, j, colX(3 + i), top));
    });
  } else {
    // Spider: completed runs on the left (one slot each), stock on the right fanned by deals left.
    for (let i = 0; i < 8; i++) {
      const loc: Loc = { pile: 'foundation', index: i };
      const x = left + i * cw * 0.32;
      if (i === 0) slots.push({ loc, x, y: top, w: cw, h: ch, label: '' });
      // Draw the run with its King on top, as the classic game shows it.
      const run = state.foundations[i] ?? [];
      [...run].reverse().forEach((c, k) => put(c, loc, run.length - 1 - k, x, top));
    }
    const stockLoc: Loc = { pile: 'waste', index: -1 };
    const deals = Math.ceil(state.stock.length / 10);
    const sx = colX(9) - (Math.max(deals, 1) - 1) * cw * 0.18;
    slots.push({ loc: stockLoc, x: colX(9), y: top, w: cw, h: ch, label: '' });
    state.stock.forEach((c, j) => put(c, stockLoc, j, sx + Math.floor(j / 10) * cw * 0.18, top));
  }

  // ── Tableau ──
  const avail = H - tableauY - top;
  state.tableau.forEach((p, i) => {
    const loc: Loc = { pile: 'tableau', index: i };
    slots.push({ loc, x: colX(i), y: tableauY, w: cw, h: Math.max(ch, avail) });
    let up = ch * 0.27;
    let down = ch * 0.1;
    const downs = p.filter((c) => !c.up).length;
    const ups = Math.max(0, p.length - downs - 1);
    const need = downs * down + ups * up + ch;
    if (need > avail && p.length > 1) {
      const k = Math.max(0.2, (avail - ch) / (need - ch));
      up *= k;
      down *= k;
    }
    let y = tableauY;
    p.forEach((c, j) => {
      put(c, loc, j, colX(i), y);
      y += c.up ? up : down;
    });
  });

  return { cw, ch, slots, cards };
}
