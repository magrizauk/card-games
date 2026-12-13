/**
 * Game statistics, kept in localStorage.
 * Solitaire games are counted per mode (e.g. Spider 2 suits), as the classic games did:
 * a game counts once its first move is made; starting another before winning counts as a loss.
 */
export type SolitaireStats = {
  played: number;
  won: number;
  streak: number; // current run: positive = wins in a row, negative = losses in a row
  bestStreak: number;
  worstStreak: number;
  fastestMs: number | null;
  fewestMoves: number | null;
  totalWinMs: number;
};

export type HeartsStats = {
  played: number;
  won: number;
  streak: number;
  bestStreak: number;
  worstStreak: number;
  hands: number;
  points: number; // your points over all hands
  moons: number; // times you shot the moon
  bestScore: number | null; // lowest final score
};

export type WhistStats = {
  played: number;
  won: number;
  streak: number;
  bestStreak: number;
  worstStreak: number;
  hands: number;
  bidsMade: number; // hands where you took exactly what you bid
  miseres: number; // misère bids made
  bestScore: number | null; // highest final score
};

type All = { solitaire: Record<string, SolitaireStats>; hearts: HeartsStats; whist: WhistStats };

const KEY = 'card-games.stats';
const EMPTY_SOLITAIRE: SolitaireStats = { played: 0, won: 0, streak: 0, bestStreak: 0, worstStreak: 0, fastestMs: null, fewestMoves: null, totalWinMs: 0 };
const EMPTY_HEARTS: HeartsStats = { played: 0, won: 0, streak: 0, bestStreak: 0, worstStreak: 0, hands: 0, points: 0, moons: 0, bestScore: null };
const EMPTY_WHIST: WhistStats = { played: 0, won: 0, streak: 0, bestStreak: 0, worstStreak: 0, hands: 0, bidsMade: 0, miseres: 0, bestScore: null };

function read(): All {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<All>;
    return { solitaire: raw.solitaire ?? {}, hearts: { ...EMPTY_HEARTS, ...raw.hearts }, whist: { ...EMPTY_WHIST, ...raw.whist } };
  } catch {
    return { solitaire: {}, hearts: EMPTY_HEARTS, whist: EMPTY_WHIST };
  }
}
const write = (a: All) => {
  localStorage.setItem(KEY, JSON.stringify(a));
  window.dispatchEvent(new Event('card-games-stats'));
};

const nextStreak = (streak: number, won: boolean) => (won ? Math.max(streak, 0) + 1 : Math.min(streak, 0) - 1);

export const getSolitaireStats = (mode: string): SolitaireStats => ({ ...EMPTY_SOLITAIRE, ...read().solitaire[mode] });
export const getHeartsStats = (): HeartsStats => read().hearts;
export const getWhistStats = (): WhistStats => read().whist;

export function recordWhistHand(made: boolean, misere: boolean) {
  const all = read();
  const w = all.whist;
  all.whist = { ...w, hands: w.hands + 1, bidsMade: w.bidsMade + (made ? 1 : 0), miseres: w.miseres + (made && misere ? 1 : 0) };
  write(all);
}

export function recordWhistGame(won: boolean, finalScore: number | null) {
  const all = read();
  const w = { ...all.whist };
  w.played++;
  if (won) w.won++;
  w.streak = nextStreak(w.streak, won);
  w.bestStreak = Math.max(w.bestStreak, w.streak);
  w.worstStreak = Math.min(w.worstStreak, w.streak);
  if (finalScore !== null) w.bestScore = w.bestScore === null ? finalScore : Math.max(w.bestScore, finalScore);
  all.whist = w;
  write(all);
}

export function recordSolitaire(mode: string, result: { won: boolean; ms?: number; moves?: number }) {
  const all = read();
  const s = { ...EMPTY_SOLITAIRE, ...all.solitaire[mode] };
  s.played++;
  s.streak = nextStreak(s.streak, result.won);
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  s.worstStreak = Math.min(s.worstStreak, s.streak);
  if (result.won) {
    s.won++;
    if (result.ms !== undefined) {
      s.fastestMs = s.fastestMs === null ? result.ms : Math.min(s.fastestMs, result.ms);
      s.totalWinMs += result.ms;
    }
    if (result.moves !== undefined) s.fewestMoves = s.fewestMoves === null ? result.moves : Math.min(s.fewestMoves, result.moves);
  }
  all.solitaire[mode] = s;
  write(all);
}

export function recordHeartsHand(points: number, moon: boolean) {
  const all = read();
  all.hearts = { ...all.hearts, hands: all.hearts.hands + 1, points: all.hearts.points + points, moons: all.hearts.moons + (moon ? 1 : 0) };
  write(all);
}

export function recordHeartsGame(won: boolean, finalScore: number | null) {
  const all = read();
  const h = { ...all.hearts };
  h.played++;
  if (won) h.won++;
  h.streak = nextStreak(h.streak, won);
  h.bestStreak = Math.max(h.bestStreak, h.streak);
  h.worstStreak = Math.min(h.worstStreak, h.streak);
  if (finalScore !== null) h.bestScore = h.bestScore === null ? finalScore : Math.min(h.bestScore, finalScore);
  all.hearts = h;
  write(all);
}

export function resetStats(which: 'hearts' | 'whist' | string[]) {
  const all = read();
  if (which === 'hearts') all.hearts = EMPTY_HEARTS;
  else if (which === 'whist') all.whist = EMPTY_WHIST;
  else for (const m of which) delete all.solitaire[m];
  write(all);
}
