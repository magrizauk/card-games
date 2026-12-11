import { ALL_RANKS, ALL_SUITS } from '../../cards/types';
import { type Card, cardKey, type HeartsState, type Seat, sameCard } from './logic/hearts';

/** Where each of the 52 cards is drawn. Every card always exists, so it can animate between places. */
export type PlacedCard = {
  card: Card;
  key: string;
  x: number;
  y: number;
  z: number;
  faceUp: boolean;
  /** Collected into a won pile: fades out at the winner's seat. */
  gone: boolean;
  where: 'hand' | 'trick' | 'taken';
  seat: Seat;
};

/** A name tag position; `translate` places the tag relative to the point. */
export type Anchor = { x: number; y: number; translate: string };
export type HeartsLayout = { cw: number; ch: number; cards: PlacedCard[]; labels: Anchor[]; trickCentre: { x: number; y: number }; statusY: number };

const DECK: Card[] = ALL_SUITS.flatMap((suit) => ALL_RANKS.map((rank) => ({ rank, suit })));

export function heartsLayout(s: HeartsState, W: number, H: number, ratio: number, raised: Card[]): HeartsLayout {
  const cw = Math.min(W / 13, H / (ratio * 4.6), 120);
  const ch = cw * ratio;
  const m = cw * 0.25;
  const cx = W / 2;
  const cy = H / 2 - ch * 0.15;

  // Seat anchors: centre of each player's hand.
  const southY = H - ch - m;
  const northY = m;
  const sideX = { west: m, east: W - cw - m };

  const out = new Map<string, Omit<PlacedCard, 'card' | 'key'>>();
  let z = 0;

  // South: your hand, fanned left to right.
  const south = s.hands[0]!;
  const step = Math.min(cw * 0.62, (W * 0.72 - cw) / Math.max(1, 12));
  const southLeft = cx - ((south.length - 1) * step + cw) / 2;
  south.forEach((c, i) => {
    const up = raised.some((r) => sameCard(r, c)) ? ch * 0.18 : 0;
    out.set(cardKey(c), { x: southLeft + i * step, y: southY - up, z: 100 + i, faceUp: true, gone: false, where: 'hand', seat: 0 });
  });

  // North: a row of backs.
  const north = s.hands[2]!;
  const nStep = cw * 0.22;
  const northLeft = cx - ((north.length - 1) * nStep + cw) / 2;
  north.forEach((c, i) => out.set(cardKey(c), { x: northLeft + i * nStep, y: northY, z: z++, faceUp: false, gone: false, where: 'hand', seat: 2 }));

  // West and east: columns of backs.
  const vStep = ch * 0.13;
  for (const [seat, x] of [[1, sideX.west], [3, sideX.east]] as const) {
    const hand = s.hands[seat]!;
    const top = cy - ((hand.length - 1) * vStep + ch) / 2 + ch * 0.1;
    hand.forEach((c, i) => out.set(cardKey(c), { x, y: top + i * vStep, z: z++, faceUp: false, gone: false, where: 'hand', seat }));
  }

  // The trick in the middle, each card nudged towards the player who played it.
  const off: Record<Seat, [number, number]> = { 0: [0, ch * 0.32], 1: [-cw * 0.72, 0], 2: [0, -ch * 0.32], 3: [cw * 0.72, 0] };
  s.trick.forEach((p, i) => {
    const [dx, dy] = off[p.seat];
    out.set(cardKey(p.card), { x: cx - cw / 2 + dx, y: cy - ch / 2 + dy, z: 500 + i, faceUp: true, gone: false, where: 'trick', seat: p.seat });
  });

  // Won cards fly to their winner and fade away.
  const seatPoint: Record<Seat, [number, number]> = {
    0: [cx - cw / 2, southY],
    1: [sideX.west, cy - ch / 2],
    2: [cx - cw / 2, northY],
    3: [sideX.east, cy - ch / 2],
  };
  s.taken.forEach((cards, seat) => {
    const [x, y] = seatPoint[seat as Seat];
    cards.forEach((c, i) => out.set(cardKey(c), { x, y, z: 400 + i, faceUp: true, gone: true, where: 'taken', seat: seat as Seat }));
  });

  const cards: PlacedCard[] = DECK.map((card) => {
    const p = out.get(cardKey(card)) ?? { x: cx - cw / 2, y: cy - ch / 2, z: 0, faceUp: false, gone: true, where: 'taken' as const, seat: 0 as Seat };
    return { card, key: cardKey(card), ...p };
  });

  const sideTop = (seat: 1 | 3) => cy - ((Math.max(1, s.hands[seat]!.length) - 1) * vStep + ch) / 2 + ch * 0.1 - 10;
  const labels: Anchor[] = [
    { x: Math.min(southLeft, cx - cw / 2) - 14, y: southY + ch / 2, translate: '-100% -50%' },
    { x: sideX.west, y: sideTop(1), translate: '0 -100%' },
    { x: cx, y: northY + ch + 10, translate: '-50% 0' },
    { x: sideX.east + cw, y: sideTop(3), translate: '-100% -100%' },
  ];
  return { cw, ch, cards, labels, trickCentre: { x: cx, y: cy }, statusY: southY - ch * 0.18 - 46 };
}
