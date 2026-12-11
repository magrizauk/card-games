import { type Card, type HeartsState, isQueenOfSpades, legalPlays, points, type Seat, value } from './hearts';

/**
 * Computer players: a rule-based strategy close to how a careful human plays.
 * It only uses what a player at the table could know: its own hand and the cards already played.
 */

const isHighSpade = (c: Card) => c.suit === 'S' && value(c) >= 13; // K♠ or A♠

/** Three cards to pass: the queen of spades (unless well protected), its big brothers, high hearts, and cards that empty a short suit. */
export function choosePassCards(hand: Card[]): Card[] {
  const count = (suit: string) => hand.filter((c) => c.suit === suit).length;
  const lowSpades = hand.filter((c) => c.suit === 'S' && value(c) < 12).length;
  const holdsQueen = hand.some(isQueenOfSpades);
  const danger = (c: Card): number => {
    if (isQueenOfSpades(c)) return lowSpades >= 4 ? 20 : 100;
    if (isHighSpade(c)) return holdsQueen && lowSpades >= 4 ? 10 : lowSpades >= 4 ? 30 : 80;
    if (c.suit === 'H') return 40 + value(c) * 3;
    if (c.suit === 'S') return value(c); // low spades protect against the queen: keep them
    return value(c) * 2 + (count(c.suit) <= 3 ? 25 : 0);
  };
  return [...hand].sort((a, b) => danger(b) - danger(a)).slice(0, 3);
}

/** Every card seen so far this hand (taken in tricks or on the table). */
function seen(s: HeartsState): Card[] {
  return [...s.taken.flat(), ...s.trick.map((p) => p.card)];
}

const highest = (cards: Card[]) => cards.reduce((a, b) => (value(b) > value(a) ? b : a));
const lowest = (cards: Card[]) => cards.reduce((a, b) => (value(b) < value(a) ? b : a));

export function choosePlay(s: HeartsState, seat: Seat): Card {
  const legal = legalPlays(s, seat);
  if (legal.length === 1) return legal[0]!;
  const hand = s.hands[seat]!;
  const queenOut = !seen(s).some(isQueenOfSpades) && !hand.some(isQueenOfSpades);

  // ── Leading ──
  if (s.trick.length === 0) {
    const holdsQueen = hand.some(isQueenOfSpades);
    const safe = legal.filter((c) => !isQueenOfSpades(c) && !(isHighSpade(c) && queenOut));
    // Without the queen, low spades flush it out of someone else's hand.
    const lowSpades = safe.filter((c) => c.suit === 'S' && value(c) < 12);
    if (!holdsQueen && queenOut && lowSpades.length) return highest(lowSpades);
    const pool = safe.length ? safe : legal;
    const suitLen = (c: Card) => hand.filter((h) => h.suit === c.suit).length;
    // Lowest card; on a tie, from the shorter suit (heading for a void).
    return pool.reduce((a, b) => (value(b) < value(a) || (value(b) === value(a) && suitLen(b) < suitLen(a)) ? b : a));
  }

  const led = s.trick[0]!.card.suit;
  const following = legal.every((c) => c.suit === led);
  const winning = s.trick.filter((p) => p.card.suit === led).reduce((a, b) => (value(b.card) > value(a.card) ? b : a)).card;
  const trickPoints = s.trick.reduce((n, p) => n + points(p.card), 0);
  const last = s.trick.length === 3;

  // ── Following suit ──
  if (following) {
    const under = legal.filter((c) => value(c) < value(winning));
    // Someone else will take this spade trick: give them the queen.
    const queen = under.find(isQueenOfSpades);
    if (queen) return queen;
    if (last && trickPoints === 0) {
      // A free trick: win it with the highest card we can spare (never the queen).
      const noQueen = legal.filter((c) => !isQueenOfSpades(c));
      return highest(noQueen.length ? noQueen : legal);
    }
    if (under.length) return highest(under); // duck as high as possible
    // Forced to win: if we must take it anyway, shed the highest card, but keep the queen if we can.
    const noQueen = legal.filter((c) => !isQueenOfSpades(c));
    const pool = noQueen.length ? noQueen : legal;
    return last ? highest(pool) : lowest(pool);
  }

  // ── Void in the led suit: discard ──
  const queen = legal.find(isQueenOfSpades);
  if (queen) return queen;
  if (queenOut) {
    const big = legal.filter(isHighSpade);
    if (big.length) return highest(big);
  }
  const hearts = legal.filter((c) => c.suit === 'H');
  if (hearts.length) return highest(hearts);
  // Otherwise the highest card from our shortest suit.
  const len = (c: Card) => hand.filter((h) => h.suit === c.suit).length;
  return legal.reduce((a, b) => (len(b) < len(a) || (len(b) === len(a) && value(b) > value(a)) ? b : a));
}

/** Plays out a whole hand with four computer players (used by tests). */
export function autoplayHand(s: HeartsState, play: (s: HeartsState, seat: Seat, c: Card) => HeartsState, collect: (s: HeartsState) => HeartsState): HeartsState {
  let x = s;
  for (let guard = 0; guard < 200 && (x.phase === 'playing' || x.phase === 'trickDone'); guard++) {
    x = x.phase === 'trickDone' ? collect(x) : play(x, x.turn, choosePlay(x, x.turn));
  }
  return x;
}

