import { useEffect, useState } from 'react';
import { getHeartsStats, getSolitaireStats, getWhistStats, resetStats } from '../settings/stats';
import screen from './Screen.module.css';
import styles from './StatsPanel.module.css';

export type StatsGame = 'freecell' | 'spider' | 'klondike' | 'hearts' | 'whist';

const GAMES: { id: StatsGame; name: string; modes?: { id: string; name: string }[] }[] = [
  { id: 'freecell', name: 'FreeCell', modes: [{ id: 'freecell', name: 'FreeCell' }] },
  { id: 'spider', name: 'Spider', modes: [{ id: 'spider1', name: '1 suit' }, { id: 'spider2', name: '2 suits' }, { id: 'spider4', name: '4 suits' }] },
  { id: 'klondike', name: 'Solitaire', modes: [{ id: 'klondike1', name: 'Draw 1' }, { id: 'klondike3', name: 'Draw 3' }] },
  { id: 'hearts', name: 'Hearts' },
  { id: 'whist', name: 'Nomination Whist' },
];

const pct = (won: number, played: number) => (played ? `${Math.round((won / played) * 100)}%` : '–');
const time = (ms: number | null) => {
  if (ms === null) return '–';
  const s = Math.round(ms / 1000);
  return s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const streak = (n: number) => (n > 0 ? `${n} won` : n < 0 ? `${-n} lost` : '–');

/** Statistics for one game at a time, with tabs to switch game and, where it has them, mode. */
export function StatsPanel({ initial = 'freecell', fixed = false }: { initial?: StatsGame; fixed?: boolean }) {
  const [game, setGame] = useState<StatsGame>(initial);
  const info = GAMES.find((g) => g.id === game)!;
  const [mode, setMode] = useState<string>(() => info.modes?.[0]?.id ?? '');
  const [confirm, setConfirm] = useState(false);
  const [, refresh] = useState(0);

  useEffect(() => {
    const on = () => refresh((n) => n + 1);
    window.addEventListener('card-games-stats', on);
    return () => window.removeEventListener('card-games-stats', on);
  }, []);
  useEffect(() => {
    setMode(GAMES.find((g) => g.id === game)!.modes?.[0]?.id ?? '');
    setConfirm(false);
  }, [game]);

  let tiles: [string, string][];
  if (game === 'hearts') {
    const h = getHeartsStats();
    tiles = [
      ['Games played', String(h.played)],
      ['Games won', String(h.won)],
      ['Win rate', pct(h.won, h.played)],
      ['Current streak', streak(h.streak)],
      ['Longest winning streak', String(h.bestStreak)],
      ['Best final score', h.bestScore === null ? '–' : String(h.bestScore)],
      ['Average points a hand', h.hands ? (h.points / h.hands).toFixed(1) : '–'],
      ['Moons shot', String(h.moons)],
    ];
  } else if (game === 'whist') {
    const w = getWhistStats();
    tiles = [
      ['Games played', String(w.played)],
      ['Games won', String(w.won)],
      ['Win rate', pct(w.won, w.played)],
      ['Current streak', streak(w.streak)],
      ['Longest winning streak', String(w.bestStreak)],
      ['Best final score', w.bestScore === null ? '–' : String(w.bestScore)],
      ['Bids made', pct(w.bidsMade, w.hands)],
      ['Misères made', String(w.miseres)],
    ];
  } else {
    const s = getSolitaireStats(mode);
    tiles = [
      ['Games played', String(s.played)],
      ['Games won', String(s.won)],
      ['Win rate', pct(s.won, s.played)],
      ['Current streak', streak(s.streak)],
      ['Longest winning streak', String(s.bestStreak)],
      ['Fastest win', time(s.fastestMs)],
      ['Average win time', s.won ? time(s.totalWinMs / s.won) : '–'],
      ['Fewest moves', s.fewestMoves === null ? '–' : String(s.fewestMoves)],
    ];
  }

  return (
    <div className={styles.panel}>
      {!fixed && (
        <div className={styles.tabs} role="tablist">
          {GAMES.map((g) => (
            <button key={g.id} role="tab" aria-selected={g.id === game} className={g.id === game ? styles.on : ''} onClick={() => setGame(g.id)}>
              {g.name}
            </button>
          ))}
        </div>
      )}
      {info.modes && info.modes.length > 1 && (
        <div className={styles.modes}>
          {info.modes.map((m) => (
            <button key={m.id} className={m.id === mode ? styles.on : ''} onClick={() => setMode(m.id)}>
              {m.name}
            </button>
          ))}
        </div>
      )}
      <div className={styles.grid}>
        {tiles.map(([label, v]) => (
          <div key={label} className={styles.tile}>
            <div className={styles.value}>{v}</div>
            <div className={styles.label}>{label}</div>
          </div>
        ))}
      </div>
      <div className={styles.footer}>
        {confirm ? (
          <>
            <span>Reset {info.name}{info.modes && info.modes.length > 1 ? ` (${info.modes.find((m) => m.id === mode)?.name})` : ''} statistics?</span>
            <button className={screen.button} onClick={() => setConfirm(false)}>Cancel</button>
            <button className={`${screen.button} ${screen.primary}`} onClick={() => { resetStats(game === 'hearts' || game === 'whist' ? game : [mode]); setConfirm(false); }}>Reset</button>
          </>
        ) : (
          <button className={screen.button} onClick={() => setConfirm(true)}>Reset statistics</button>
        )}
      </div>
    </div>
  );
}
