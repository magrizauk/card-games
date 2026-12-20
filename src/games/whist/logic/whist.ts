import { ALL_RANKS, ALL_SUITS, type CardFace, type Suit } from '../../../cards/types';

/**
 * Nomination Whist (the "Oh Hell!" family), with two family variants:
 * - Knock-knock: everyone bids at once (knock three times, then show your fingers). Hands go
 *   up from 1 card to 7, then three 7-card hands (normal, no trumps, blind: bid before you see
 *   your cards), then back down to 1.
 * - Misère: bids are made in turn starting left of the dealer, so you know what has been bid.
 *   A bid of nothing is "misère" and scores more the more cards there are.
 * Trumps are chosen by cutting the deck before each deal. You must follow suit; the highest
 * trump wins, otherwise the highest card of the suit led. Aces are high.
 * Seat 0 is you; seats go clockwise. The dealer moves one seat left each hand and the player
 * to the dealer's left bids first and leads the first trick.
 * All functions are pure: they return new states and never mutate.
 */
export type Card = CardFace;
export type Seat = number;
export type Variant = 'knock' | 'misere';
export type RoundKind = 'normal' | 'noTrumps' | 'blind';
export type Round = { cards: number; kind: RoundKind };
export type Phase = 'cut' | 'bidding' | 'reveal' | 'playing' | 'trickDone' | 'roundOver' | 'gameOver';
export type Play = { seat: Seat; card: Card };

export type WhistOptions = {
  variant: Variant;
  players: number; // 3–7
  maxCards: number; // the biggest hand, 7 by default
  /** simultaneous = Knock-knock (hidden bids shown together); inTurn = Misère (bids made in order). */
  bidding: 'simultaneous' | 'inTurn';
  /** The extra 7-card hands at the top: no trumps, then a blind bid. */
  specials: boolean;
  /** The dealer, bidding last, may not make the bids add up to the number of tricks. */
  hook: boolean;
  perTrick: number; // points for each trick of a bid you make (5)
  madeBonus: number; // extra points for making any bid (0)
  penalty: number; // points lost for each trick over or under (5)
  /**
   * What a made misère scores. rising: perTrick for hands of 1–4 cards, twice that for 5–8 (the
   * default: with seven players a zero bid is made about as often as a bid of one in the big hands,
   * and far more often in the small ones); one: always perTrick; perCard: perTrick × cards in the
   * hand (much too generous: it makes misère the best bid almost every time).
   */
  misere: 'rising' | 'one' | 'perCard';
  blindDouble: boolean; // blind bids score double
};

export const DEFAULT_OPTIONS: Record<Variant, WhistOptions> = {
  knock: { variant: 'knock', players: 7, maxCards: 7, bidding: 'simultaneous', specials: true, hook: false, perTrick: 5, madeBonus: 0, penalty: 5, misere: 'rising', blindDouble: false },
  misere: { variant: 'misere', players: 7, maxCards: 7, bidding: 'inTurn', specials: false, hook: false, perTrick: 5, madeBonus: 0, penalty: 5, misere: 'rising', blindDouble: false },
};

export type RoundResult = { bids: number[]; won: number[]; points: number[] };

export type WhistState = {
  seed: number;
  opts: WhistOptions;
  rounds: Round[];
  roundNo: number; // index into rounds
  dealer: Seat;
  phase: Phase;
  cutCard: Card | null;
  trump: Suit | null;
  hands: Card[][];
  bids: (number | null)[];
  /** In-turn bidding: whose bid it is. */
  bidTurn: Seat;
  trick: Play[];
  leader: Seat;
  turn: Seat;
  trickNo: number;
  won: number[];
  /** Cards each seat has gathered this hand (for the animation of tricks flying to their winner). */
  taken: Card[][];
  trickWinner: Seat | null;
  scores: number[];
  history: RoundResult[];
};

export const ACE_HIGH = (c: Card) => (c.rank === 'A' ? 14 : ALL_RANKS.indexOf(c.rank) + 1);
export const sameCard = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;
export const cardKey = (c: Card) => c.rank + c.suit;
export const seats = (s: { opts: WhistOptions }) => Array.from({ length: s.opts.players }, (_, i) => i);
export const nextSeat = (s: { opts: WhistOptions }, seat: Seat) => (seat + 1) % s.opts.players;

/** Order in a hand: alternating colours, trumps on the right, low to high. */
export function sortHand(cards: Card[], trump: Suit | null): Card[] {
  const base: Suit[] = ['C', 'H', 'S', 'D'];
  const order = trump ? [...base.filter((x) => x !== trump), trump] : base;
  return [...cards].sort((a, b) => order.indexOf(a.suit) - order.indexOf(b.suit) || ACE_HIGH(a) - ACE_HIGH(b));
}

/** The hands of a whole game: up to the top, the special hands, then back down. */
export function roundPlan(o: WhistOptions): Round[] {
  const top = Math.max(1, Math.min(o.maxCards, Math.floor(51 / o.players)));
  const up: Round[] = Array.from({ length: top }, (_, i) => ({ cards: i + 1, kind: 'normal' }));
  const specials: Round[] = o.specials ? [{ cards: top, kind: 'noTrumps' }, { cards: top, kind: 'blind' }] : [];
  const down: Round[] = Array.from({ length: top - 1 }, (_, i) => ({ cards: top - 1 - i, kind: 'normal' }));
  return [...up, ...specials, ...down];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const fullDeck = (): Card[] => ALL_SUITS.flatMap((suit) => ALL_RANKS.map((rank) => ({ rank, suit })));
export function shuffled<T>(items: T[], rng: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function newGame(seed: number, opts: WhistOptions): WhistState {
  const o = { ...opts, players: Math.max(3, Math.min(7, opts.players)) };
  const rng = mulberry32(seed);
  const s: WhistState = {
    seed,
    opts: o,
    rounds: roundPlan(o),
    roundNo: 0,
    dealer: Math.floor(rng() * o.players),
    phase: 'cut',
    cutCard: null,
    trump: null,
    hands: [],
    bids: [],
    bidTurn: 0,
    trick: [],
    leader: 0,
    turn: 0,
    trickNo: 0,
    won: [],
    taken: [],
    trickWinner: null,
    scores: Array(o.players).fill(0),
    history: [],
  };
  return startRound(s);
}

export const round = (s: WhistState) => s.rounds[s.roundNo]!;
export const tricksInRound = (s: WhistState) => round(s).cards;

/** Cuts for trumps; the cards are dealt when the cut has been seen (deal). */
function startRound(s: WhistState): WhistState {
  const rng = mulberry32(s.seed * 1000 + s.roundNo);
  const r = s.rounds[s.roundNo]!;
  const cutCard = fullDeck()[Math.floor(rng() * 52)]!;
  const n = s.opts.players;
  return {
    ...s,
    phase: 'cut',
    cutCard,
    trump: r.kind === 'noTrumps' ? null : cutCard.suit,
    hands: Array.from({ length: n }, () => []),
    bids: Array(n).fill(null),
    bidTurn: (s.dealer + 1) % n,
    trick: [],
    leader: (s.dealer + 1) % n,
    turn: (s.dealer + 1) % n,
    trickNo: 0,
    won: Array(n).fill(0),
    taken: Array.from({ length: n }, () => []),
    trickWinner: null,
  };
}

/** After the cut, the cards are dealt; in a blind hand everyone bids first and the cards come after. */
export function deal(s: WhistState): WhistState {
  if (s.phase !== 'cut') return s;
  if (round(s).kind === 'blind') return { ...s, phase: 'bidding' };
  return { ...s, phase: 'bidding', hands: dealCards(s) };
}

/** One card at a time, starting left of the dealer. */
function dealCards(s: WhistState): Card[][] {
  const rng = mulberry32(s.seed * 1000 + s.roundNo + 500);
  const deck = shuffled(fullDeck(), rng);
  const n = s.opts.players;
  const k = round(s).cards;
  const hands: Card[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < k * n; i++) hands[(s.dealer + 1 + i) % n]!.push(deck[i]!);
  return hands.map((h) => sortHand(h, s.trump));
}

// ── Bidding ──

/** The bids a seat may make now (the hook rule can take one away from the dealer). */
export function legalBids(s: WhistState, seat: Seat): number[] {
  const k = tricksInRound(s);
  const all = Array.from({ length: k + 1 }, (_, i) => i);
  if (!s.opts.hook || seat !== s.dealer || s.opts.bidding !== 'inTurn') return all;
  const others = s.bids.reduce<number>((t, b, i) => (i === seat ? t : t + (b ?? 0)), 0);
  return all.filter((b) => b + others !== k);
}

export function whyBidIllegal(s: WhistState, seat: Seat, bid: number): string | null {
  if (s.phase !== 'bidding') return 'It is not time to bid.';
  if (s.opts.bidding === 'inTurn' && s.bidTurn !== seat) return 'Wait for your turn to bid.';
  if (s.bids[seat] !== null) return 'You have already bid.';
  if (!legalBids(s, seat).includes(bid)) return `As dealer you can't bid ${bid}: the bids would add up to exactly ${tricksInRound(s)}.`;
  return null;
}

export function makeBid(s: WhistState, seat: Seat, bid: number): WhistState {
  if (whyBidIllegal(s, seat, bid)) return s;
  const bids = s.bids.map((b, i) => (i === seat ? bid : b));
  const done = bids.every((b) => b !== null);
  const next: WhistState = { ...s, bids, bidTurn: nextSeat(s, seat) };
  if (!done) return next;
  if (round(s).kind === 'blind') next.hands = dealCards(s);
  return s.opts.bidding === 'simultaneous' ? { ...next, phase: 'reveal' } : startPlay(next);
}

/** After the knock-knock reveal, play begins. */
export function finishReveal(s: WhistState): WhistState {
  return s.phase === 'reveal' ? startPlay(s) : s;
}

function startPlay(s: WhistState): WhistState {
  const lead = (s.dealer + 1) % s.opts.players;
  return { ...s, phase: 'playing', leader: lead, turn: lead };
}

export const totalBid = (s: WhistState) => s.bids.reduce<number>((t, b) => t + (b ?? 0), 0);

// ── Playing ──

export function legalPlays(s: WhistState, seat: Seat): Card[] {
  if (s.phase !== 'playing' || s.turn !== seat) return [];
  const hand = s.hands[seat]!;
  if (s.trick.length === 0) return hand;
  const led = s.trick[0]!.card.suit;
  const follow = hand.filter((c) => c.suit === led);
  return follow.length ? follow : hand;
}

export function whyIllegal(s: WhistState, seat: Seat, card: Card): string | null {
  if (s.phase !== 'playing' || s.turn !== seat) return 'Wait for your turn.';
  if (legalPlays(s, seat).some((c) => sameCard(c, card))) return null;
  const led = s.trick[0]!.card.suit;
  return `You must follow suit: play a ${SUIT_WORD[led]}.`;
}
const SUIT_WORD: Record<Suit, string> = { S: 'spade', H: 'heart', D: 'diamond', C: 'club' };

/** Which play is winning a trick so far. */
export function winningPlay(trick: Play[], trump: Suit | null): Play {
  const led = trick[0]!.card.suit;
  return trick.reduce((best, p) => {
    const bt = best.card.suit === trump;
    const pt = p.card.suit === trump;
    if (pt && !bt) return p;
    if (bt && !pt) return best;
    if (p.card.suit === best.card.suit && ACE_HIGH(p.card) > ACE_HIGH(best.card)) return p;
    if (!bt && p.card.suit === led && best.card.suit !== led) return p;
    return best;
  });
}

export function playCard(s: WhistState, seat: Seat, card: Card): WhistState {
  if (whyIllegal(s, seat, card)) return s;
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((c) => !sameCard(c, card)) : h));
  const trick = [...s.trick, { seat, card }];
  if (trick.length < s.opts.players) return { ...s, hands, trick, turn: nextSeat(s, seat) };
  return { ...s, hands, trick, phase: 'trickDone', trickWinner: winningPlay(trick, s.trump).seat };
}

/** Gathers a finished trick to its winner; the winner leads next. Ends the hand after the last. */
export function collectTrick(s: WhistState): WhistState {
  if (s.phase !== 'trickDone' || s.trickWinner === null) return s;
  const w = s.trickWinner;
  const won = s.won.map((n, i) => (i === w ? n + 1 : n));
  const taken = s.taken.map((t, i) => (i === w ? [...t, ...s.trick.map((p) => p.card)] : t));
  const base = { ...s, won, taken, trick: [], trickWinner: null, trickNo: s.trickNo + 1 };
  if (base.trickNo < tricksInRound(s)) return { ...base, phase: 'playing', leader: w, turn: w };
  const points = scoreRound(s.opts, round(s), s.bids as number[], won);
  const scores = s.scores.map((v, i) => v + points[i]!);
  const history = [...s.history, { bids: s.bids as number[], won, points }];
  const last = s.roundNo === s.rounds.length - 1;
  return { ...base, scores, history, phase: last ? 'gameOver' : 'roundOver' };
}

export function misereValue(o: WhistOptions, cards: number): number {
  if (o.misere === 'perCard') return o.perTrick * cards;
  if (o.misere === 'one') return o.perTrick;
  return o.perTrick * Math.ceil(cards / 4);
}

export function scoreBid(o: WhistOptions, r: Round, bid: number, won: number): number {
  let p: number;
  if (bid !== won) p = -o.penalty * Math.abs(bid - won);
  else if (bid === 0) p = misereValue(o, r.cards) + o.madeBonus;
  else p = o.perTrick * bid + o.madeBonus;
  return r.kind === 'blind' && o.blindDouble ? p * 2 : p;
}

export const scoreRound = (o: WhistOptions, r: Round, bids: number[], won: number[]) => bids.map((b, i) => scoreBid(o, r, b, won[i]!));

export function nextRound(s: WhistState): WhistState {
  if (s.phase !== 'roundOver') return s;
  return startRound({ ...s, roundNo: s.roundNo + 1, dealer: nextSeat(s, s.dealer) });
}

export function winners(s: WhistState): Seat[] {
  const best = Math.max(...s.scores);
  return seats(s).filter((i) => s.scores[i] === best);
}
