import { type Card, cardKey, fullDeck, type Seat, type WhistState } from './logic/whist';

/** Where each of the 52 cards is drawn. Every card always exists, so it can animate between places. */
export type PlacedCard = {
  card: Card;
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  faceUp: boolean;
  /** Not on the table (still in the pack, or gathered into a won trick): faded out. */
  gone: boolean;
  where: 'hand' | 'trick' | 'pack' | 'taken';
  seat: Seat;
  /** Dealing: how many cards were dealt before this one. */
  dealOrder: number | null;
};

export type SeatSpot = { x: number; y: number; angle: number };
export type WhistLayout = { cw: number; ch: number; cards: PlacedCard[]; seats: SeatSpot[]; labels: { x: number; y: number; translate: string }[]; centre: { x: number; y: number }; statusY: number; packAt: (seat: Seat) => { x: number; y: number } };

const DECK = fullDeck();

/**
 * Seats round an oval table: you at the bottom, the others spread clockwise from your left,
 * over the top, to your right. Their hands are small rows of backs.
 */
export function whistLayout(s: WhistState, W: number, H: number, ratio: number, mineFaceUp: boolean): WhistLayout {
  const n = s.opts.players;
  const cw = Math.min(W / 11, H / (ratio * 4.4), 112);
  const ch = cw * ratio;
  const sw = cw * 0.52; // the others' cards
  const sh = sw * ratio;
  const m = cw * 0.2;
  const cx = W / 2;
  const cy = H * 0.44;

  // Your hand.
  const southY = H - ch - m;
  const mine = s.hands[0] ?? [];
  const step = Math.min(cw * 0.7, (W * 0.6 - cw) / Math.max(1, mine.length - 1));
  const southLeft = cx - ((mine.length - 1) * step + cw) / 2;

  // The others round the top of an oval, from lower left (clockwise) to lower right.
  const rx = W / 2 - m - sw * 2.2;
  const ry = cy - m - sh / 2 - 20;
  const spots: SeatSpot[] = [{ x: cx, y: southY + ch / 2, angle: 90 }];
  for (let i = 1; i < n; i++) {
    const a = n === 2 ? 270 : 165 + ((i - 1) * 210) / (n - 2);
    const r = (a * Math.PI) / 180;
    spots.push({ x: cx + rx * Math.cos(r), y: cy + ry * Math.sin(r), angle: a });
  }

  const out = new Map<string, Omit<PlacedCard, 'card' | 'key'>>();
  const dealing = s.trickNo === 0 && s.trick.length === 0 && s.hands.every((h) => h.length === s.rounds[s.roundNo]!.cards);
  const dealOrder = (seat: Seat, i: number) => (dealing ? i * n + ((seat - s.dealer - 1 + n) % n) : null);

  mine.forEach((c, i) => out.set(cardKey(c), { x: southLeft + i * step, y: southY, w: cw, h: ch, z: 300 + i, faceUp: mineFaceUp, gone: false, where: 'hand', seat: 0, dealOrder: dealOrder(0, i) }));
  for (let seat = 1; seat < n; seat++) {
    const hand = s.hands[seat] ?? [];
    const st = sw * 0.24;
    const left = spots[seat]!.x - ((hand.length - 1) * st + sw) / 2;
    hand.forEach((c, i) => out.set(cardKey(c), { x: left + i * st, y: spots[seat]!.y - sh / 2, w: sw, h: sh, z: 100 + seat * 10 + i, faceUp: false, gone: false, where: 'hand', seat, dealOrder: dealOrder(seat, i) }));
  }

  // The trick: each card nudged from the centre towards the player who played it.
  const tx = Math.min(cw * 1.15, rx * 0.4);
  const ty = ch * 0.42;
  s.trick.forEach((p, i) => {
    const a = (spots[p.seat]!.angle * Math.PI) / 180;
    out.set(cardKey(p.card), { x: cx - cw / 2 + tx * Math.cos(a), y: cy - ch / 2 + ty * Math.sin(a), w: cw, h: ch, z: 500 + i, faceUp: true, gone: false, where: 'trick', seat: p.seat, dealOrder: null });
  });

  const seatPoint = (seat: Seat) => (seat === 0 ? { x: cx - cw / 2, y: southY } : { x: spots[seat]!.x - sw / 2, y: spots[seat]!.y - sh / 2 });
  s.taken.forEach((cards, seat) => {
    const p = seatPoint(seat);
    cards.forEach((c, i) => out.set(cardKey(c), { ...p, w: seat === 0 ? cw : sw, h: seat === 0 ? ch : sh, z: 400 + i, faceUp: true, gone: true, where: 'taken', seat, dealOrder: null }));
  });

  // Undealt cards wait, face down and unseen, in front of the dealer.
  const pack = seatPoint(s.dealer);
  const cards: PlacedCard[] = DECK.map((card) => {
    const p = out.get(cardKey(card)) ?? { ...pack, w: s.dealer === 0 ? cw : sw, h: s.dealer === 0 ? ch : sh, z: 0, faceUp: false, gone: true, where: 'pack' as const, seat: s.dealer, dealOrder: null };
    return { card, key: cardKey(card), ...p };
  });

  const labels = spots.map((p, seat) => {
    if (seat === 0) return { x: Math.min(southLeft, cx - cw / 2) - 14, y: southY + ch / 2, translate: '-100% -50%' };
    // Name tags sit on the side of the hand towards the middle of the table.
    return p.y < cy - ry * 0.5 ? { x: p.x, y: p.y + sh / 2 + 8, translate: '-50% 0' } : { x: p.x, y: p.y - sh / 2 - 8, translate: '-50% -100%' };
  });
  return { cw, ch, cards, seats: spots, labels, centre: { x: cx, y: cy }, statusY: southY - 92, packAt: seatPoint };
}
