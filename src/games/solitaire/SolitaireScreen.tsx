import { useCallback, useEffect, useRef, useState } from 'react';
import { ANIMATION_SCALE, useSettings } from '../../settings/Settings';
import { BASE_MOVE_MS, FLIP_TRAVEL } from './SolitaireTable';
import { autoComplete, settleGame, fromSaved, findHint, type Game, isOver, isSavedGame, type ModeId, newGame, randomSeed, seedOf, toSaved, undoGame } from './logic/game';
import { canAutoComplete, isWon } from './logic/moves';
import { History } from './logic/history';
import type { Loc, Variant } from './logic/types';
import { withIds } from './layout';
import { SolitaireTable } from './SolitaireTable';
import { TopBar } from '../../shell/TopBar';
import { playSound } from '../../sound/sound';
import { Celebration, type CelebrationKind } from '../../shell/Celebration';
import { HowToPlay } from '../../shell/HowToPlay';
import { recordSolitaire } from '../../settings/stats';
import { StatsPanel } from '../../shell/StatsPanel';
import styles from '../../shell/Screen.module.css';

const CELEBRATION: Record<Variant, CelebrationKind> = { klondike: 'cascade', freecell: 'spiral', spider: 'fireworks' };
const SAVE = (v: Variant) => `card-games.save.${v}`;
const MODE = (v: Variant) => `card-games.mode.${v}`;

const OPTIONS: Record<Variant, { label: string; modes: { id: ModeId; name: string }[] }> = {
  freecell: { label: '', modes: [{ id: 'freecell', name: 'FreeCell' }] },
  spider: {
    label: 'Suits',
    modes: [
      { id: 'spider1', name: '1 suit' },
      { id: 'spider2', name: '2 suits' },
      { id: 'spider4', name: '4 suits' },
    ],
  },
  klondike: {
    label: 'Draw',
    modes: [
      { id: 'klondike1', name: 'Draw 1' },
      { id: 'klondike3', name: 'Draw 3' },
    ],
  },
};

const TITLES: Record<Variant, string> = { freecell: 'FreeCell', spider: 'Spider', klondike: 'Solitaire' };

function fresh(mode: ModeId, seed = randomSeed(mode)): Game {
  const g = newGame(mode, seed);
  return { ...g, state: withIds(g.state) };
}

/** For statistics: when the first move was made, and whether the result is already recorded. */
type Meta = { startedAt: number | null; recorded: boolean };
const freshMeta = (): Meta => ({ startedAt: null, recorded: false });

function load(variant: Variant): { game: Game; meta: Meta } {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE(variant)) ?? 'null') as (Record<string, unknown> & { meta?: Meta }) | null;
    if (isSavedGame(raw)) {
      const g = fromSaved(raw);
      if (!isOver(g)) return { game: g, meta: (raw as { meta?: Meta }).meta ?? { startedAt: g.moves > 0 ? Date.now() : null, recorded: false } };
    }
  } catch {
    /* ignore a damaged save */
  }
  const saved = localStorage.getItem(MODE(variant)) as ModeId | null;
  const mode = OPTIONS[variant].modes.find((m) => m.id === saved)?.id ?? OPTIONS[variant].modes[0]!.id;
  return { game: fresh(mode), meta: freshMeta() };
}

export function SolitaireScreen({ variant, onExit }: { variant: Variant; onExit(): void }) {
  const [initial] = useState(() => load(variant));
  const [game, setGame] = useState<Game>(initial.game);
  const meta = useRef<Meta>(initial.meta);
  const [hint, setHint] = useState<{ from: Loc; count: number; to?: Loc } | null>(null);
  const [askDeal, setAskDeal] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const won = isWon(game.state);
  // The win message waits until the last card has landed (a click skips the animation).
  const animMs = useRef(0);
  const [animTick, setAnimTick] = useState(0);
  const onAnimating = useCallback((ms: number) => {
    animMs.current = ms;
    setAnimTick((t) => t + 1);
  }, []);
  const [showWin, setShowWin] = useState(false);
  const winShown = useRef(false);
  const [celebrating, setCelebrating] = useState(false);
  useEffect(() => {
    if (!won) {
      winShown.current = false;
      setCelebrating(false);
      return setShowWin(false);
    }
    const t = window.setTimeout(() => {
      if (winShown.current) return;
      winShown.current = true;
      playSound('win');
      // The celebration first (unless animations are off), then the message.
      if (settings.animation === 'off') setShowWin(true);
      else setCelebrating(true);
    }, animMs.current + 250);
    return () => window.clearTimeout(t);
  }, [won, animTick]);
  // Checked just after each move (off the animation's first frame): can any move still make progress?
  const [stuck, setStuck] = useState(false);
  const worker = useRef<Worker | null>(null);
  const asked = useRef(0);
  useEffect(() => {
    const w = new Worker(new URL('./logic/stuck.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ id: number; stuck: boolean }>) => {
      if (e.data.id !== asked.current) return;
      setStuck(e.data.stuck);
      if (e.data.stuck) playSound('stuck');
    };
    worker.current = w;
    return () => w.terminate();
  }, []);
  useEffect(() => {
    setStuck(false);
    // Ask once the cards have settled; a newer position makes the older answer irrelevant.
    const t = window.setTimeout(() => worker.current?.postMessage({ id: ++asked.current, state: game.state }), 600);
    return () => window.clearTimeout(t);
  }, [game.state]);

  useEffect(() => {
    // Statistics: the clock starts with the first move; a win is recorded once.
    if (game.moves > 0 && meta.current.startedAt === null) meta.current = { startedAt: Date.now(), recorded: false };
    if (won && !meta.current.recorded) {
      meta.current = { ...meta.current, recorded: true };
      recordSolitaire(game.mode, { won: true, ms: Date.now() - (meta.current.startedAt ?? Date.now()), moves: game.moves });
    }
    if (won) localStorage.removeItem(SAVE(variant));
    else localStorage.setItem(SAVE(variant), JSON.stringify({ ...toSaved(game), meta: meta.current }));
  }, [game, won, variant]);

  const { settings } = useSettings();
  const timers = useRef<number[]>([]);
  // While a move plays out card by card: how to jump straight to its end (a click does that).
  const finishNow = useRef<(() => void) | null>(null);
  const clearTimers = () => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
    finishNow.current = null;
  };
  const play = useCallback(
    (g: Game, settle = false, frames: readonly Game['state'][] = []) => {
      clearTimers();
      setHint(null);
      const scale = ANIMATION_SCALE[settings.animation];
      const later = (ms: number, f: () => void) => timers.current.push(window.setTimeout(f, ms));
      // Cards that go home by themselves follow once the player's card has landed.
      const settled = settle ? settleGame(g) : g;
      const afterLanding = () => {
        if (settled !== g) later(BASE_MOVE_MS * FLIP_TRAVEL * scale + 40, () => setGame((cur) => (cur === g ? settled : cur)));
      };
      if (frames.length < 2 || scale === 0) {
        setGame(g);
        afterLanding();
        return;
      }
      // One card at a time, as in the classic game; each step starts before the last has quite landed.
      const step = BASE_MOVE_MS * 0.55 * scale;
      const shown = frames.slice(0, -1).map((state) => ({ ...g, state }));
      shown.forEach((frame, i) => later(i * step, () => setGame(frame)));
      later(shown.length * step, () => {
        finishNow.current = null;
        setGame(g);
        afterLanding();
      });
      finishNow.current = () => {
        clearTimers();
        setGame(g);
        if (settled !== g) setGame(settled);
      };
    },
    [settings.animation],
  );
  useEffect(() => clearTimers, []);

  const start = (mode: ModeId, seed?: number) => {
    // Leaving a game that was started but not won counts as a loss, as in the classic games.
    if (meta.current.startedAt !== null && !meta.current.recorded) recordSolitaire(game.mode, { won: false });
    meta.current = freshMeta();
    localStorage.setItem(MODE(variant), mode);
    play(fresh(mode, seed));
  };

  const undo = () => play(undoGame(game));
  const showHint = () => {
    const m = findHint(game.state);
    if (!m) return setHint(null);
    if (m.kind === 'stock') return setHint({ from: { pile: 'waste', index: -1 }, count: 1 });
    setHint({ from: m.from, count: m.count, to: m.to });
    window.setTimeout(() => setHint(null), 2500);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        play(undoGame(game));
      } else if (e.key === 'F1') {
        e.preventDefault();
        setShowHelp((v) => !v);
      } else if (showHelp) {
        if (e.key === 'Escape') setShowHelp(false);
        return;
      } else if (e.key === 'F2') {
        e.preventDefault();
        play(fresh(game.mode));
      } else if (e.key.toLowerCase() === 'h' && !e.ctrlKey) {
        showHint();
      } else if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const opts = OPTIONS[variant];
  const seed = seedOf(game.state);

  return (
    <div
      className={styles.screen}
      onPointerDownCapture={(e) => {
        if (!finishNow.current) return;
        e.stopPropagation();
        finishNow.current();
      }}
    >
      <TopBar title={TITLES[variant]} onBack={onExit}>
        {opts.modes.length > 1 && (
          <select className={styles.select} aria-label={opts.label} value={game.mode} onChange={(e) => start(e.target.value as ModeId)}>
            {opts.modes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <button className={styles.button} onClick={() => start(game.mode)} title="New game (F2)">
          New game
        </button>
        <button className={styles.button} onClick={() => start(game.mode, seed)} disabled={game.moves === 0} title="Play this same deal again from the start">
          Restart
        </button>
        {variant === 'freecell' && (
          <button className={styles.button} onClick={() => setAskDeal(true)} title="Choose a game number">
            Game #{seed}
          </button>
        )}
        <button className={styles.button} onClick={undo} disabled={!History.canUndo(game.history)} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button className={styles.button} onClick={showHint} title="Hint (H)">
          Hint
        </button>
        <button className={styles.button} onClick={() => setShowStats(true)}>
          Statistics
        </button>
        <button className={styles.button} onClick={() => setShowHelp(true)} title="How to play (F1)">
          How to play
        </button>
        {canAutoComplete(game.state) && !won && (
          <button className={`${styles.button} ${styles.primary}`} onClick={() => play(autoComplete(game))}>
            Finish
          </button>
        )}
        <span className={styles.stat}>Moves: {game.moves}</span>
      </TopBar>

      <SolitaireTable game={game} onPlay={play} hint={hint} onAnimating={onAnimating} />

      {won && celebrating && (
        <Celebration
          kind={CELEBRATION[variant]}
          speed={ANIMATION_SCALE[settings.animation]}
          suits={game.state.foundations.map((f) => f[f.length - 1]?.suit ?? 'S').slice(0, 4)}
          onDone={() => {
            setCelebrating(false);
            setShowWin(true);
          }}
        />
      )}

      {won && showWin && (
        <div className={styles.overlay}>
          <div className={styles.dialog}>
            <h2>You won!</h2>
            <p>
              {TITLES[variant]} in {game.moves} moves{game.undos ? `, ${game.undos} undos` : ''}.
            </p>
            <div className={styles.row}>
              <button className={`${styles.button} ${styles.primary}`} onClick={() => start(game.mode)}>
                Play again
              </button>
              <button className={styles.button} onClick={onExit}>
                Back to games
              </button>
            </div>
          </div>
        </div>
      )}

      {stuck && !won && (
        // A bar, not a dialog: the player can still make any legal move.
        <div className={styles.banner} role="status">
          <div>
            <strong>No more useful moves.</strong> Nothing left can get a card home{variant === 'freecell' ? '' : ' or turn one over'}.
          </div>
          <div className={styles.row}>
              <button className={styles.button} onClick={undo} disabled={!History.canUndo(game.history)}>
                Undo
              </button>
              <button className={styles.button} onClick={() => start(game.mode, seed)}>
                Restart this deal
              </button>
              <button className={`${styles.button} ${styles.primary}`} onClick={() => start(game.mode)}>
                New game
              </button>
              <button className={styles.close} onClick={() => setStuck(false)} aria-label="Dismiss" title="Dismiss">
                ×
              </button>
          </div>
        </div>
      )}

      {showHelp && <HowToPlay game={variant} onClose={() => setShowHelp(false)} />}

      {showStats && (
        <div className={styles.overlay} onPointerDown={(e) => e.target === e.currentTarget && setShowStats(false)}>
          <div className={styles.dialog} style={{ maxWidth: 760, width: 760 }}>
            <h2>{TITLES[variant]} statistics</h2>
            <StatsPanel initial={variant} fixed />
            <div className={styles.row}>
              <button className={`${styles.button} ${styles.primary}`} onClick={() => setShowStats(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {askDeal && (
        <div className={styles.overlay} onPointerDown={(e) => e.target === e.currentTarget && setAskDeal(false)}>
          <form
            className={styles.dialog}
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(new FormData(e.currentTarget).get('deal'));
              if (Number.isInteger(n) && n >= 1 && n <= 1_000_000) start('freecell', n);
              setAskDeal(false);
            }}
          >
            <h2>Select game</h2>
            <p>Games 1 to 32000 match the classic Windows deals.</p>
            <input className={styles.input} name="deal" type="number" min={1} max={1000000} defaultValue={seed} autoFocus />
            <div className={styles.row}>
              <button className={`${styles.button} ${styles.primary}`} type="submit">
                Deal
              </button>
              <button className={styles.button} type="button" onClick={() => setAskDeal(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
