import { describe, expect, it } from 'vitest';
import { autoplayHand, choosePassCards, choosePlay } from './ai';
import {
  type Card, choosePass, collectTrick, completePass, handPoints, type HeartsState, legalPlays, newGame, nextHand,
  passTarget, playCard, points, type Seat, SEATS, sortHand, whyIllegal, canClaimRest,
} from './hearts';

const c = (code: string): Card => ({ rank: code.slice(0, -1) as Card['rank'], suit: code.slice(-1) as Card['suit'] });

function passAll(s: HeartsState): HeartsState {
  let x = s;
  for (const seat of SEATS) if (x.passing[seat]!.length === 0) x = choosePass(x, seat, choosePassCards(x.hands[seat]!));
  return completePass(x);
}

describe('Hearts rules', () => {
  it('deals 13 cards each and passes left first', () => {
    const s = newGame(1);
    expect(s.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(s.passDir).toBe('left');
    expect(s.phase).toBe('passing');
  });

  it('passes three cards to the right seat', () => {
    const s = newGame(2);
    const mine = s.hands[0]!.slice(0, 3);
    const after = passAll(choosePass(s, 0, mine));
    expect(after.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    for (const card of mine) expect(after.hands[passTarget(0, 'left')]!).toContainEqual(card);
    expect(after.received).toHaveLength(3);
    expect(after.phase).toBe('playing');
  });

  it('starts with the two of clubs and blocks points on the first trick', () => {
    const s = passAll(newGame(3));
    expect(legalPlays(s, s.leader)).toEqual([c('2C')]);
    const t = playCard(s, s.leader, c('2C'));
    const seat = t.turn;
    const hasClubs = t.hands[seat]!.some((x) => x.suit === 'C');
    if (!hasClubs) expect(legalPlays(t, seat).every((x) => points(x) === 0) || t.hands[seat]!.every((x) => points(x) > 0)).toBe(true);
  });

  it('does not let hearts be led before they are broken', () => {
    const base = passAll(newGame(4));
    const s: HeartsState = { ...base, trickNo: 3, trick: [], turn: 0, leader: 0, hands: [[c('2H'), c('5D')], ...base.hands.slice(1)] };
    expect(legalPlays(s, 0)).toEqual([c('5D')]);
    expect(legalPlays({ ...s, heartsBroken: true }, 0)).toHaveLength(2);
    expect(legalPlays({ ...s, hands: [[c('2H')], ...s.hands.slice(1)] }, 0)).toEqual([c('2H')]);
  });

  it('gives the trick to the highest card of the led suit', () => {
    const base = passAll(newGame(5));
    let s: HeartsState = { ...base, trickNo: 2, leader: 1, turn: 1, hands: [[c('AH')], [c('5C')], [c('KC')], [c('3C')]] };
    for (const seat of [1, 2, 3, 0] as Seat[]) s = playCard(s, seat, s.hands[seat]![0]!);
    expect(s.trickWinner).toBe(2);
    s = collectTrick(s);
    expect(s.taken[2]).toHaveLength(4);
    expect(s.heartsBroken).toBe(true);
  });

  it('treats aces as high', () => {
    const base = passAll(newGame(5));
    let s: HeartsState = { ...base, trickNo: 2, leader: 1, turn: 1, hands: [[c('2H')], [c('5C')], [c('KC')], [c('AC')]] };
    for (const seat of [1, 2, 3, 0] as Seat[]) s = playCard(s, seat, s.hands[seat]![0]!);
    expect(s.trickWinner).toBe(3);
    expect(sortHand([c('JD'), c('AD'), c('4D')]).map((x) => x.rank)).toEqual(['4', 'J', 'A']);
  });

  it('explains why a card cannot be played', () => {
    const base = passAll(newGame(5));
    const s: HeartsState = { ...base, phase: 'playing', trickNo: 2, leader: 1, turn: 0, heartsBroken: false, trick: [{ seat: 1, card: c('5C') }], hands: [[c('2D'), c('9C')], [], [], []] };
    expect(whyIllegal(s, 0, c('9C'))).toBeNull();
    expect(whyIllegal(s, 0, c('2D'))).toMatch(/follow suit: play clubs/);
    const lead: HeartsState = { ...s, trick: [], leader: 0, hands: [[c('2H'), c('9C')], [], [], []] };
    expect(whyIllegal(lead, 0, c('2H'))).toMatch(/broken/);
    const first: HeartsState = { ...s, trickNo: 0, hands: [[c('AH'), c('4S')], [], [], []] };
    expect(whyIllegal(first, 0, c('AH'))).toMatch(/no clubs, but hearts .* first trick/);
    expect(whyIllegal(first, 0, c('4S'))).toBeNull();
  });

  it('lets you claim the rest only when every remaining trick is certainly yours', () => {
    const base = passAll(newGame(5));
    const s: HeartsState = { ...base, phase: 'playing', trickNo: 10, leader: 0, turn: 0, trick: [], heartsBroken: true,
      hands: [[c('AH'), c('KH'), c('7H')], [c('2H'), c('3C'), c('4D')], [c('5H'), c('6S'), c('2D')], [c('6H'), c('3S'), c('5D')]] };
    expect(canClaimRest(s, 0)).toBe(true);
    expect(canClaimRest({ ...s, hands: [s.hands[0]!, [c('8H'), c('3C'), c('4D')], s.hands[2]!, s.hands[3]!] }, 0)).toBe(false);
    expect(canClaimRest({ ...s, turn: 1 }, 0)).toBe(false);
  });

  it('scores shooting the moon as 26 to everyone else', () => {
    const all: Card[] = [...'23456789'.split('').map((r) => c(r + 'H')), c('10H'), c('JH'), c('QH'), c('KH'), c('AH'), c('QS')];
    expect(handPoints([all, [], [], []]).points).toEqual([0, 26, 26, 26]);
    expect(handPoints([[c('QS')], [c('2H')], [], []]).points).toEqual([13, 1, 0, 0]);
  });
});

describe('Hearts computer players', () => {
  it('play whole games legally to the end', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let s = newGame(seed);
      for (let hand = 0; hand < 40 && s.phase !== 'gameOver'; hand++) {
        if (s.phase === 'passing') s = passAll(s);
        s = autoplayHand(s, (x, seat, card) => {
          const legal = legalPlays(x, seat);
          expect(legal).toContainEqual(card);
          return playCard(x, seat, card);
        }, collectTrick);
        expect(s.phase === 'handOver' || s.phase === 'gameOver').toBe(true);
        const total = s.history[s.history.length - 1]!.reduce((a, b) => a + b, 0);
        expect(total === 26 || total === 78).toBe(true);
        if (s.phase === 'handOver') s = nextHand(s);
      }
      expect(s.phase).toBe('gameOver');
      expect(Math.max(...s.scores)).toBeGreaterThanOrEqual(100);
    }
  });

  it('pass the queen of spades when it is unprotected', () => {
    const hand = [c('QS'), c('3S'), c('2C'), c('3C'), c('4C'), c('5C'), c('6D'), c('7D'), c('8D'), c('9D'), c('2H'), c('3H'), c('4H')];
    expect(choosePassCards(hand)).toContainEqual(c('QS'));
  });

  it('dump the queen of spades when void in the led suit', () => {
    const base = passAll(newGame(6));
    const s: HeartsState = { ...base, trickNo: 4, leader: 1, turn: 0, trick: [{ seat: 1, card: c('5D') }, { seat: 2, card: c('9D') }, { seat: 3, card: c('2D') }], hands: [[c('QS'), c('2C'), c('AH')], ...base.hands.slice(1)] };
    expect(choosePlay(s, 0)).toEqual(c('QS'));
  });
});
