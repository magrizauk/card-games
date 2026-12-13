import type { Suit } from '../../../cards/types';
import {
  ACE_HIGH, type Card, fullDeck, legalBids, mulberry32, type Play, round, sameCard, scoreBid, type Seat, shuffled, winningPlay, type WhistState,
} from './whist';

/**
 * Computer players.
 * Bidding: the hand is played out many times against random hands for everyone else, and the
 * bid with the best average score is chosen (so misère is bid when nothing is likely to win).
 * Playing: a player still short of their bid tries to win the trick as cheaply as it can; a
 * player who has enough (or bid misère) ducks under the winning card, or sheds its biggest card.
 */

type Need = 'win' | 'duck';

/** Picks a card for a player who wants to win (or avoid) this trick. */
export function pickCard(hand: Card[], legal: Card[], trick: Play[], trump: Suit | null, need: Need, lastToPlay: boolean): Card {
  const byLow = [...legal].sort((a, b) => strength(a, trump) - strength(b, trump));
  const lowest = byLow[0]!;
  const highest = byLow[byLow.length - 1]!;
  if (trick.length === 0) {
    if (need === 'duck') return lowest;
    // Lead the strongest card outside trumps if it is an ace, else the strongest card of all.
    const sideAce = legal.find((c) => c.rank === 'A' && c.suit !== trump);
    return sideAce ?? highest;
  }
  const beats = (c: Card) => winningPlay([...trick, { seat: -1, card: c }], trump).seat === -1;
  const winners = byLow.filter(beats);
  if (need === 'win') {
    if (!winners.length) return lowest;
    // Last to play: the cheapest winner is enough. Otherwise play high to hold the trick.
    return lastToPlay ? winners[0]! : winners[winners.length - 1]!;
  }
  const losers = byLow.filter((c) => !beats(c));
  if (losers.length) return losers[losers.length - 1]!;
  // Forced to win: win with the biggest card, so it can't cost a trick later.
  void hand;
  return highest;
}

const strength = (c: Card, trump: Suit | null) => ACE_HIGH(c) + (c.suit === trump ? 20 : 0);

function legalFor(hand: Card[], trick: Play[]): Card[] {
  if (!trick.length) return hand;
  const f = hand.filter((c) => c.suit === trick[0]!.card.suit);
  return f.length ? f : hand;
}

/** Plays a hand out with everyone trying to take tricks (and `seat` trying for `target`). Returns tricks taken by `seat`. */
function playout(hands: Card[][], leader: Seat, trump: Suit | null, seat: Seat, target: number, targets: number[]): number {
  const h = hands.map((x) => [...x]);
  const n = h.length;
  let lead = leader;
  const got = Array(n).fill(0);
  const tricks = h[0]!.length;
  for (let t = 0; t < tricks; t++) {
    const trick: Play[] = [];
    for (let i = 0; i < n; i++) {
      const p = (lead + i) % n;
      const need: Need = got[p] >= (p === seat ? target : targets[p]!) ? 'duck' : 'win';
      const legal = legalFor(h[p]!, trick);
      const card = pickCard(h[p]!, legal, trick, trump, need, i === n - 1);
      h[p] = h[p]!.filter((c) => !sameCard(c, card));
      trick.push({ seat: p, card });
    }
    lead = winningPlay(trick, trump).seat;
    got[lead]++;
  }
  return got[seat];
}

/** Chooses a bid by simulation. Blind bids are made without looking at the hand. */
export function chooseBid(s: WhistState, seat: Seat, samples = 160): number {
  const r = round(s);
  const legal = legalBids(s, seat);
  const blind = r.kind === 'blind';
  const mine = blind ? [] : s.hands[seat]!;
  const unseen = fullDeck().filter((c) => !mine.some((m) => sameCard(m, c)));
  const rng = mulberry32((s.seed * 31 + s.roundNo * 7 + seat) >>> 0);
  const n = s.opts.players;
  const leader = (s.dealer + 1) % n;
  const score = new Map<number, number>(legal.map((b) => [b, 0]));
  for (let i = 0; i < samples; i++) {
    const pool = shuffled(unseen, rng);
    let k = 0;
    const hands: Card[][] = [];
    for (let p = 0; p < n; p++) {
      if (p === seat && !blind) hands.push(mine);
      else hands.push(pool.slice(k, (k += r.cards)));
    }
    // The others bid too: those who have bid aim for their bid, the rest for a likely guess.
    const targets = hands.map((_, p) => s.bids[p] ?? Math.round(((2 * r.cards) / n) * rng()));
    for (const b of legal) {
      const took = playout(hands, leader, s.trump, seat, b, targets);
      score.set(b, score.get(b)! + scoreBid(s.opts, r, b, took));
    }
  }
  return [...score.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** Chooses a card to play. */
export function choosePlay(s: WhistState, seat: Seat): Card {
  const hand = s.hands[seat]!;
  const legal = legalFor(hand, s.trick);
  const need: Need = s.won[seat]! < (s.bids[seat] ?? 0) ? 'win' : 'duck';
  return pickCard(hand, legal, s.trick, s.trump, need, s.trick.length === s.opts.players - 1);
}
