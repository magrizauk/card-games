import { ALL_RANKS, ALL_SUITS, type CardFace, faceCode, type Suit } from '../../../cards/types';

/**
 * Hearts, with the rules of the classic Windows game:
 * - four players; seat 0 is you (south), then west, north, east, playing clockwise;
 * - pass three cards left, right, across, then hold, repeating;
 * - the 2♣ leads the first trick; nobody may play a heart or the Q♠ on it unless they have nothing else;
 * - hearts may not be led until one has been played (unless the leader holds only hearts);
 * - each heart is 1 point, the Q♠ 13; taking all 26 "shoots the moon" and gives everyone else 26;
 * - the game ends when someone reaches 100 at the end of a hand; the lowest score wins.
 * All functions are pure: they return new states and never mutate.
 */
export type Card = CardFace;
export type Seat = 0 | 1 | 2 | 3;
export type PassDir = 'left' | 'right' | 'across' | 'hold';
export type Phase = 'passing' | 'playing' | 'trickDone' | 'handOver' | 'gameOver';
export type Play = { seat: Seat; card: Card };

export type HeartsState = {
  seed: number;
  handNo: number;
  phase: Phase;
  passDir: PassDir;
  hands: Card[][];
  /** Cards each seat has chosen to pass (empty until chosen). */
  passing: Card[][];
  /** Cards you were passed this hand (for highlighting). */
  received: Card[];
  trick: Play[];
  leader: Seat;
  turn: Seat;
  trickNo: number;
  heartsBroken: boolean;
  /** Cards each seat has taken in tricks this hand. */
  taken: Card[][];
  /** Running totals, and the points from each finished hand. */
  scores: number[];
  history: number[][];
  lastTrick: Play[] | null;
  /** Who won the trick waiting to be collected. */
  trickWinner: Seat | null;
};

export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const PASS_ORDER: readonly PassDir[] = ['left', 'right', 'across', 'hold'];
export const GAME_OVER_AT = 100;

const rankValue = (c: Card) => (c.rank === 'A' ? 14 : ALL_RANKS.indexOf(c.rank) + 1); // 2 … 14 (ace high)
export const sameCard = (a: Card, b: Card) => a.rank === b.rank && a.suit === b.suit;
export const isQueenOfSpades = (c: Card) => c.rank === 'Q' && c.suit === 'S';
export const points = (c: Card) => (c.suit === 'H' ? 1 : isQueenOfSpades(c) ? 13 : 0);
export const value = rankValue;
export const nextSeat = (s: Seat): Seat => ((s + 1) % 4) as Seat;

/** Order in a hand: clubs, diamonds, spades, hearts, low to high (as Windows sorts them). */
const SUIT_ORDER: Record<Suit, number> = { C: 0, D: 1, S: 2, H: 3 };
export const sortHand = (cards: Card[]) => [...cards].sort((a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || rankValue(a) - rankValue(b));

export function passTarget(from: Seat, dir: PassDir): Seat {
  const step = dir === 'left' ? 1 : dir === 'across' ? 2 : dir === 'right' ? 3 : 0;
  return ((from + step) % 4) as Seat;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TWO_OF_CLUBS: Card = { rank: '2', suit: 'C' };

/** Deals a hand: a fresh shuffle from the game seed and hand number. */
function dealHand(base: Omit<HeartsState, 'hands' | 'passing' | 'received' | 'trick' | 'leader' | 'turn' | 'trickNo' | 'heartsBroken' | 'taken' | 'phase' | 'passDir' | 'lastTrick' | 'trickWinner'>): HeartsState {
  const rng = mulberry32(base.seed * 1000 + base.handNo);
  const deck: Card[] = ALL_SUITS.flatMap((suit) => ALL_RANKS.map((rank) => ({ rank, suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  const hands = SEATS.map((s) => sortHand(deck.slice(s * 13, s * 13 + 13)));
  const passDir = PASS_ORDER[(base.handNo - 1) % 4]!;
  const s: HeartsState = {
    ...base,
    hands,
    passDir,
    phase: passDir === 'hold' ? 'playing' : 'passing',
    passing: [[], [], [], []],
    received: [],
    trick: [],
    leader: 0,
    turn: 0,
    trickNo: 0,
    heartsBroken: false,
    taken: [[], [], [], []],
    lastTrick: null,
    trickWinner: null,
  };
  return passDir === 'hold' ? startPlay(s) : s;
}

export function newGame(seed: number): HeartsState {
  return dealHand({ seed, handNo: 1, scores: [0, 0, 0, 0], history: [] });
}

function startPlay(s: HeartsState): HeartsState {
  const leader = SEATS.find((seat) => s.hands[seat]!.some((c) => sameCard(c, TWO_OF_CLUBS)))!;
  return { ...s, phase: 'playing', leader, turn: leader };
}

// ── Passing ──

export function choosePass(s: HeartsState, seat: Seat, cards: Card[]): HeartsState {
  if (s.phase !== 'passing' || cards.length !== 3) return s;
  if (!cards.every((c) => s.hands[seat]!.some((h) => sameCard(h, c)))) return s;
  const passing = s.passing.map((p, i) => (i === seat ? [...cards] : p));
  return { ...s, passing };
}

/** Swaps the chosen cards once all four seats have chosen. */
export function completePass(s: HeartsState): HeartsState {
  if (s.phase !== 'passing' || s.passing.some((p) => p.length !== 3)) return s;
  const hands = s.hands.map((h, seat) => h.filter((c) => !s.passing[seat]!.some((p) => sameCard(p, c))));
  let received: Card[] = [];
  for (const from of SEATS) {
    const to = passTarget(from, s.passDir);
    hands[to] = [...hands[to]!, ...s.passing[from]!];
    if (to === 0) received = [...s.passing[from]!];
  }
  return startPlay({ ...s, hands: hands.map(sortHand), received });
}

// ── Playing ──

export function legalPlays(s: HeartsState, seat: Seat): Card[] {
  if (s.phase !== 'playing' || s.turn !== seat) return [];
  const hand = s.hands[seat]!;
  if (s.trickNo === 0 && s.trick.length === 0) return hand.filter((c) => sameCard(c, TWO_OF_CLUBS));
  if (s.trick.length === 0) {
    // Leading: no hearts until broken, unless that is all there is.
    const nonHearts = hand.filter((c) => c.suit !== 'H');
    return s.heartsBroken || nonHearts.length === 0 ? hand : nonHearts;
  }
  const led = s.trick[0]!.card.suit;
  const follow = hand.filter((c) => c.suit === led);
  if (follow.length) return follow;
  if (s.trickNo === 0) {
    // No points on the first trick if it can be helped.
    const clean = hand.filter((c) => points(c) === 0);
    if (clean.length) return clean;
  }
  return hand;
}

/**
 * True when the seat is on lead and must win every remaining trick, whatever the others play:
 * each of its cards beats every card of the same suit still in another hand (Hearts has no trumps).
 */
export function canClaimRest(s: HeartsState, seat: Seat): boolean {
  if (s.phase !== 'playing' || s.turn !== seat || s.trick.length !== 0) return false;
  const mine = s.hands[seat]!;
  if (mine.length < 2) return false;
  const others = s.hands.filter((_, i) => i !== seat).flat();
  return mine.every((c) => others.every((o) => o.suit !== c.suit || rankValue(o) < rankValue(c)));
}

const SUIT_NAMES = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' } as const;

/** Why a card can't be played right now, for the player's message. Null when it can. */
export function whyIllegal(s: HeartsState, seat: Seat, card: Card): string | null {
  if (legalPlays(s, seat).some((c) => sameCard(c, card))) return null;
  if (s.phase !== 'playing' || s.turn !== seat) return 'Wait for your turn.';
  if (s.trickNo === 0 && s.trick.length === 0) return 'The 2♣ must lead the first trick.';
  if (s.trick.length === 0) return "Hearts can't be led until they've been broken.";
  const led = s.trick[0]!.card.suit;
  if (card.suit !== led && s.hands[seat]!.some((c) => c.suit === led)) return `You must follow suit: play ${SUIT_NAMES[led]}.`;
  return `You have no ${SUIT_NAMES[led]}, but hearts and the Q♠ can't be played on the first trick.`;
}

export function trickWinner(trick: Play[]): Seat {
  const led = trick[0]!.card.suit;
  return trick.filter((p) => p.card.suit === led).reduce((best, p) => (rankValue(p.card) > rankValue(best.card) ? p : best)).seat;
}

export function playCard(s: HeartsState, seat: Seat, card: Card): HeartsState {
  if (!legalPlays(s, seat).some((c) => sameCard(c, card))) return s;
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((c) => !sameCard(c, card)) : h));
  const trick = [...s.trick, { seat, card }];
  const heartsBroken = s.heartsBroken || card.suit === 'H';
  if (trick.length < 4) return { ...s, hands, trick, heartsBroken, turn: nextSeat(seat) };
  return { ...s, hands, trick, heartsBroken, phase: 'trickDone', trickWinner: trickWinner(trick) };
}

/** Gives the finished trick to its winner; after the 13th, scores the hand. */
export function collectTrick(s: HeartsState): HeartsState {
  if (s.phase !== 'trickDone' || s.trickWinner === null) return s;
  const w = s.trickWinner;
  const taken = s.taken.map((t, i) => (i === w ? [...t, ...s.trick.map((p) => p.card)] : t));
  const next: HeartsState = { ...s, taken, trick: [], lastTrick: s.trick, leader: w, turn: w, trickNo: s.trickNo + 1, phase: 'playing', trickWinner: null };
  return next.trickNo === 13 ? scoreHand(next) : next;
}

/** Points each seat takes this hand, with shooting the moon applied. */
export function handPoints(taken: Card[][]): { points: number[]; moon: Seat | null } {
  const raw = taken.map((t) => t.reduce((n, c) => n + points(c), 0));
  const moon = SEATS.find((seat) => raw[seat] === 26) ?? null;
  return { points: moon === null ? raw : raw.map((_, i) => (i === moon ? 0 : 26)), moon };
}

function scoreHand(s: HeartsState): HeartsState {
  const { points: pts } = handPoints(s.taken);
  const scores = s.scores.map((v, i) => v + pts[i]!);
  return { ...s, scores, history: [...s.history, pts], phase: scores.some((v) => v >= GAME_OVER_AT) ? 'gameOver' : 'handOver' };
}

export function nextHand(s: HeartsState): HeartsState {
  if (s.phase !== 'handOver') return s;
  return dealHand({ seed: s.seed, handNo: s.handNo + 1, scores: s.scores, history: s.history });
}

/** Seats with the lowest score (more than one on a tie). */
export const winners = (s: HeartsState): Seat[] => SEATS.filter((seat) => s.scores[seat] === Math.min(...s.scores));

export const cardKey = (c: Card) => faceCode(c);
