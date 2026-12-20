import { describe, expect, it } from 'vitest';
import { chooseBid, choosePlay } from './ai';
import {
  collectTrick, deal, DEFAULT_OPTIONS, finishReveal, legalBids, makeBid, newGame, nextRound, playCard, roundPlan, scoreBid, winningPlay, type WhistState,
} from './whist';

describe('round plan', () => {
  it('Knock-knock goes 1 to 7, no trumps, blind, then 6 to 1', () => {
    const plan = roundPlan(DEFAULT_OPTIONS.knock);
    expect(plan.map((r) => r.cards)).toEqual([1, 2, 3, 4, 5, 6, 7, 7, 7, 6, 5, 4, 3, 2, 1]);
    expect(plan[7]!.kind).toBe('noTrumps');
    expect(plan[8]!.kind).toBe('blind');
  });
  it('Misère goes up to 7 and back', () => {
    expect(roundPlan(DEFAULT_OPTIONS.misere).map((r) => r.cards)).toEqual([1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1]);
  });
});

describe('scoring', () => {
  const o = DEFAULT_OPTIONS.misere;
  it('5 a trick when the bid is made, minus 5 a trick over or under', () => {
    expect(scoreBid(o, { cards: 5, kind: 'normal' }, 2, 2)).toBe(10);
    expect(scoreBid(o, { cards: 5, kind: 'normal' }, 2, 4)).toBe(-10);
    expect(scoreBid(o, { cards: 5, kind: 'normal' }, 3, 1)).toBe(-10);
  });
  it('misère is worth a little more in big hands', () => {
    expect(scoreBid(o, { cards: 1, kind: 'normal' }, 0, 0)).toBe(5);
    expect(scoreBid(o, { cards: 4, kind: 'normal' }, 0, 0)).toBe(5);
    expect(scoreBid(o, { cards: 5, kind: 'normal' }, 0, 0)).toBe(10);
    expect(scoreBid(o, { cards: 7, kind: 'normal' }, 0, 0)).toBe(10);
    expect(scoreBid({ ...o, misere: 'perCard' }, { cards: 7, kind: 'normal' }, 0, 0)).toBe(35);
  });
});

describe('tricks', () => {
  it('the highest trump wins, else the highest of the suit led', () => {
    const t = [
      { seat: 0, card: { rank: '9', suit: 'H' } },
      { seat: 1, card: { rank: 'A', suit: 'S' } },
      { seat: 2, card: { rank: 'K', suit: 'H' } },
    ] as const;
    expect(winningPlay([...t], 'D').seat).toBe(2);
    expect(winningPlay([...t, { seat: 3, card: { rank: '2', suit: 'D' } }], 'D').seat).toBe(3);
    expect(winningPlay([...t], null).seat).toBe(2);
  });
});

describe('hook rule', () => {
  it('stops the dealer making the bids add up', () => {
    let s = deal(newGame(5, { ...DEFAULT_OPTIONS.misere, hook: true, players: 3 }));
    s = nextRound(playOut(s));
    s = deal(s); // 2 cards
    const order = [1, 2, 0].map((i) => (s.dealer + i) % 3);
    s = makeBid(s, order[0]!, 1);
    s = makeBid(s, order[1]!, 0);
    expect(legalBids(s, s.dealer)).toEqual([0, 2]);
  });
});

function playOut(s0: WhistState): WhistState {
  let s = s0;
  for (let guard = 0; guard < 500 && s.phase !== 'roundOver' && s.phase !== 'gameOver'; guard++) {
    if (s.phase === 'cut') s = deal(s);
    else if (s.phase === 'bidding') {
      const seat = s.opts.bidding === 'inTurn' ? s.bidTurn : s.bids.findIndex((b) => b === null);
      s = makeBid(s, seat, chooseBid(s, seat, 20));
    } else if (s.phase === 'reveal') s = finishReveal(s);
    else if (s.phase === 'playing') s = playCard(s, s.turn, choosePlay(s, s.turn));
    else if (s.phase === 'trickDone') s = collectTrick(s);
  }
  return s;
}

describe('a whole game', () => {
  for (const v of ['knock', 'misere'] as const) {
    it(`${v}: computer players finish all rounds and the scores add up`, () => {
      let s = newGame(42, DEFAULT_OPTIONS[v]);
      while (s.phase !== 'gameOver') {
        s = playOut(s);
        const last = s.history[s.history.length - 1]!;
        expect(last.won.reduce((a, b) => a + b, 0)).toBe(s.rounds[s.roundNo]!.cards);
        if (s.phase === 'roundOver') s = nextRound(s);
      }
      expect(s.history).toHaveLength(s.rounds.length);
      const sum = s.history.reduce((t, h) => t.map((v2, i) => v2 + h.points[i]!), Array(7).fill(0));
      expect(s.scores).toEqual(sum);
    });
  }
});
