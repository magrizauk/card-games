import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDeck } from '../../cards/DeckContext';
import { cardName } from '../../cards/types';
import { ANIMATION_SCALE, useSettings } from '../../settings/Settings';
import { TopBar } from '../../shell/TopBar';
import { playSound } from '../../sound/sound';
import { Celebration } from '../../shell/Celebration';
import { HowToPlay } from '../../shell/HowToPlay';
import screen from '../../shell/Screen.module.css';
import { choosePassCards, choosePlay } from './logic/ai';
import {
  type Card, choosePass, collectTrick, completePass, canClaimRest, handPoints, type HeartsState, legalPlays, newGame, nextHand,
  passTarget, playCard, sameCard, type Seat, SEATS, value, whyIllegal, winners, cardKey,
} from './logic/hearts';
import { heartsLayout } from './layout';
import { recordHeartsGame, recordHeartsHand } from '../../settings/stats';
import { StatsPanel } from '../../shell/StatsPanel';
import styles from './Hearts.module.css';

export const PLAYER_NAMES = ['You', 'Ada', 'Ben', 'Cleo'] as const;
const SAVE = 'card-games.save.hearts';
const DIR_TEXT = { left: 'to the left', right: 'to the right', across: 'across', hold: '' } as const;

function load(): HeartsState {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as HeartsState | null;
    if (raw && Array.isArray(raw.hands) && raw.hands.length === 4 && raw.phase !== 'gameOver') return raw;
  } catch {
    /* start fresh */
  }
  return newGame(1 + Math.floor(Math.random() * 1e6));
}

export function HeartsScreen({ onExit }: { onExit(): void }) {
  const deck = useDeck();
  const { settings } = useSettings();
  const speed = ANIMATION_SCALE[settings.animation];
  const moveMs = 320 * speed;
  const [s, setS] = useState<HeartsState>(load);
  const [picked, setPicked] = useState<Card[]>([]);
  const [showScores, setShowScores] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [refused, setRefused] = useState<{ key: string; why: string; n: number } | null>(null);
  const refusedTimer = useRef<number | undefined>(undefined);
  useEffect(() => setRefused(null), [s]);
  useEffect(() => () => window.clearTimeout(refusedTimer.current), []);
  // The end-of-hand sheet waits for the last trick to reach its winner.
  const [sheetReady, setSheetReady] = useState(false);
  useEffect(() => {
    if (s.phase !== 'handOver' && s.phase !== 'gameOver') return setSheetReady(false);
    const t = window.setTimeout(() => setSheetReady(true), 320 * ANIMATION_SCALE[settings.animation] + 350);
    return () => window.clearTimeout(t);
  }, [s.phase, settings.animation]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => localStorage.setItem(SAVE, JSON.stringify(s)), [s]);

  // Statistics: each finished hand, and each finished game (once).
  const recorded = useRef(`${s.seed}:${s.history.length}`);
  useEffect(() => {
    const key = `${s.seed}:${s.history.length}`;
    if ((s.phase !== 'handOver' && s.phase !== 'gameOver') || recorded.current === key) return;
    recorded.current = key;
    recordHeartsHand(s.history[s.history.length - 1]![0]!, handPoints(s.taken).moon === 0);
    if (s.phase === 'gameOver') recordHeartsGame(winners(s).includes(0), s.scores[0]!);
  }, [s]);

  // ── Sounds, from what changed since the last position ──
  const before = useRef(s);
  useEffect(() => {
    const was = before.current;
    before.current = s;
    if (was === s) return;
    if (was.seed !== s.seed || was.handNo !== s.handNo) return playSound('shuffle');
    if (was.phase === 'passing' && s.phase === 'playing') return playSound('deal');
    if (s.trick.length > was.trick.length) {
      const last = s.trick[s.trick.length - 1]!.card;
      playSound('place', moveMs * 0.7);
      if (last.rank === 'Q' && last.suit === 'S') playSound('queen', moveMs + 80);
    } else if (was.phase === 'trickDone' && s.phase !== 'trickDone') playSound('trick', moveMs * 0.3);
  }, [s, moveMs]);
  useEffect(() => {
    if (!sheetReady) return;
    if (s.phase === 'gameOver' && winners(s).includes(0)) {
      playSound('win');
      if (settings.animation !== 'off') setCelebrate(true);
    }
    else if (handPoints(s.taken).moon !== null) playSound('moon');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetReady]);

  // ── The computer players and the table's own pace ──
  useEffect(() => {
    if (s.phase === 'passing') {
      // The computer players choose their cards straight away.
      if (SEATS.slice(1).some((seat) => s.passing[seat]!.length === 0)) {
        let x = s;
        for (const seat of [1, 2, 3] as Seat[]) x = choosePass(x, seat, choosePassCards(x.hands[seat]!));
        setS(x);
      }
      return;
    }
    if (s.phase === 'playing' && s.turn !== 0) {
      const t = window.setTimeout(() => setS((x) => (x === s ? playCard(s, s.turn, choosePlay(s, s.turn)) : x)), Math.max(claiming ? 120 : 250, 600 * speed * (claiming ? 0.4 : 1)));
      return () => window.clearTimeout(t);
    }
    if (s.phase === 'trickDone') {
      const t = window.setTimeout(() => setS((x) => (x === s ? collectTrick(s) : x)), Math.max(claiming ? 250 : 500, 1000 * speed * (claiming ? 0.45 : 1)));
      return () => window.clearTimeout(t);
    }
  }, [s, speed, claiming]);

  const myTurn = s.phase === 'playing' && s.turn === 0;
  // Claiming the rest: every remaining trick is certainly yours, so the game plays your cards for you.
  const canClaim = useMemo(() => canClaimRest(s, 0), [s]);
  useEffect(() => {
    if (s.phase !== 'playing' && s.phase !== 'trickDone') setClaiming(false);
  }, [s.phase]);
  useEffect(() => {
    if (!claiming || !myTurn) return;
    const t = window.setTimeout(() => {
      const options = legalPlays(s, 0);
      const best = options.reduce((a, b) => (value(b) > value(a) ? b : a));
      setS((x) => (x === s ? playCard(s, 0, best) : x));
    }, Math.max(120, 240 * speed));
    return () => window.clearTimeout(t);
  }, [claiming, myTurn, s, speed]);
  const claim = () => {
    if (canClaim) setClaiming(true);
  };
  const passing = s.phase === 'passing';
  const raised = passing ? picked : s.trickNo === 0 && s.trick.length === 0 ? s.received : [];
  const L = useMemo(() => heartsLayout(s, size.w, size.h, deck.ratio, raised), [s, size, deck.ratio, raised]);

  // Flip cards that turn face up (a computer player's card leaving its hand).
  const prev = useRef<Map<string, boolean>>(new Map());
  const flips = useMemo(() => {
    const f = new Set<string>();
    for (const c of L.cards) if (prev.current.get(c.key) === false && c.faceUp) f.add(c.key);
    return f;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L]);
  useEffect(() => {
    prev.current = new Map(L.cards.map((c) => [c.key, c.faceUp]));
  }, [L]);

  const clickCard = (card: Card, where: string, seat: Seat) => {
    if (where !== 'hand' || seat !== 0) return;
    if (passing) {
      playSound('pick');
      setPicked((p) => (p.some((x) => sameCard(x, card)) ? p.filter((x) => !sameCard(x, card)) : p.length < 3 ? [...p, card] : p));
      return;
    }
    if (!myTurn) return;
    const why = whyIllegal(s, 0, card);
    if (!why) return setS(playCard(s, 0, card));
    // Not allowed: the card shakes and the reason shows for a moment.
    playSound('invalid');
    window.clearTimeout(refusedTimer.current);
    setRefused({ key: cardKey(card), why, n: (refused?.n ?? 0) + 1 });
    refusedTimer.current = window.setTimeout(() => setRefused(null), 2200);
  };

  const pass = () => {
    if (picked.length !== 3) return;
    setS(completePass(choosePass(s, 0, picked)));
    setPicked([]);
  };

  const newHeartsGame = () => {
    // Abandoning a game in progress counts as a loss.
    if (s.phase !== 'gameOver' && (s.history.length > 0 || s.trickNo > 0)) recordHeartsGame(false, null);
    setPicked([]);
    setS(newGame(1 + Math.floor(Math.random() * 1e6)));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setShowHelp((v) => !v);
        return;
      }
      if (showHelp) {
        if (e.key === 'Escape') setShowHelp(false);
        return;
      }
      if (e.key === 'Escape') onExit();
      if (e.key === 'F2') newHeartsGame();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const status = (() => {
    if (passing) return `Choose three cards to pass to ${PLAYER_NAMES[passTarget(0, s.passDir)]} (${DIR_TEXT[s.passDir]}).`;
    if (s.phase === 'trickDone') return s.trickWinner === 0 ? 'You take the trick.' : `${PLAYER_NAMES[s.trickWinner!]} takes the trick.`;
    if (myTurn) {
      if (s.trickNo === 0 && s.trick.length === 0) return 'You have the 2♣. Play it to start.';
      if (claiming) return 'Playing out your winning cards…';
      if (canClaim) return 'Your lead. Every trick left is yours: right-click to play them out.';
      return s.trick.length === 0 ? 'Your lead.' : 'Your turn.';
    }
    if (s.phase === 'playing') return `${PLAYER_NAMES[s.turn]} is thinking…`;
    return '';
  })();

  const handPts = handPoints(s.taken).points;
  const radius = L.cw * 0.07;

  return (
    <div className={screen.screen}>
      <TopBar title="Hearts" onBack={onExit}>
        <button className={screen.button} onClick={newHeartsGame} title="New game (F2)">
          New game
        </button>
        <button className={screen.button} onClick={() => setShowScores(true)}>
          Scores
        </button>
        <button className={screen.button} onClick={() => setShowStats(true)}>
          Statistics
        </button>
        <button className={screen.button} onClick={() => setShowHelp(true)} title="How to play (F1)">
          How to play
        </button>
        <span className={screen.stat}>
          Hand {s.handNo} · {s.passDir === 'hold' ? 'no passing' : `pass ${s.passDir}`}
        </span>
      </TopBar>

      <div ref={box} className={`${styles.table} felt`} onContextMenu={(e) => {
          e.preventDefault();
          claim();
        }} style={{ '--move-ms': `${moveMs}ms` } as React.CSSProperties}>
        {L.labels.map((a, seat) => (
          <div
            key={seat}
            className={`${styles.label} ${s.phase === 'playing' && s.turn === seat ? styles.active : ''}`}
            style={{ left: a.x, top: a.y, translate: a.translate }}
          >
            <strong>{PLAYER_NAMES[seat]}</strong>
            <span>{s.scores[seat]}</span>
            {handPts[seat]! > 0 && <em>+{handPts[seat]}</em>}
          </div>
        ))}

        {L.cards.map((p) => {
          const mine = p.where === 'hand' && p.seat === 0;
          const shaking = mine && refused?.key === cardKey(p.card);
          const isNew = mine && s.received.some((r) => sameCard(r, p.card)) && s.trickNo === 0 && s.trick.length === 0;
          const cls = [styles.card, mine && (passing || myTurn) ? styles.clickable : '', shaking ? (refused!.n % 2 ? styles.shakeA : styles.shakeB) : '', p.gone ? styles.gone : '', flips.has(p.key) ? styles.flip : '', isNew ? styles.fresh : '']
            .filter(Boolean)
            .join(' ');
          return (
            <div
              key={p.key}
              className={cls}
              style={{ left: p.x, top: p.y, width: L.cw, height: L.ch, zIndex: p.z, borderRadius: radius }}
              onClick={() => clickCard(p.card, p.where, p.seat)}
              aria-label={p.faceUp ? cardName(p.card) : 'Face-down card'}
            >
              <img src={p.faceUp ? deck.faceSrc(p.card) : deck.backSrc} alt="" draggable={false} />
              {flips.has(p.key) && <img className={styles.backside} src={deck.backSrc} alt="" draggable={false} />}
            </div>
          );
        })}

        <div className={styles.status} style={{ top: L.statusY }}>
          {refused ? <span className={styles.refused}>{refused.why}</span> : status}
          {canClaim && !claiming && (
            <button className={screen.button} onClick={claim}>
              Play them out
            </button>
          )}
          {passing && (
            <button className={`${screen.button} ${screen.primary}`} disabled={picked.length !== 3} onClick={pass}>
              Pass {s.passDir === 'across' ? 'across' : s.passDir}
            </button>
          )}
        </div>
      </div>

      {celebrate && <Celebration kind="hearts" speed={speed} onDone={() => setCelebrate(false)} />}

      {showHelp && <HowToPlay game="hearts" onClose={() => setShowHelp(false)} />}

      {showStats && (
        <div className={screen.overlay} onPointerDown={(e) => e.target === e.currentTarget && setShowStats(false)}>
          <div className={screen.dialog} style={{ maxWidth: 760, width: 760 }}>
            <h2>Hearts statistics</h2>
            <StatsPanel initial="hearts" fixed />
            <div className={screen.row}>
              <button className={`${screen.button} ${screen.primary}`} onClick={() => setShowStats(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {(((s.phase === 'handOver' || s.phase === 'gameOver') && sheetReady) || showScores) && (
        <ScoreSheet s={s} onClose={showScores && s.phase !== 'handOver' && s.phase !== 'gameOver' ? () => setShowScores(false) : undefined} onNext={() => { setShowScores(false); setS(nextHand(s)); }} onNewGame={() => { setShowScores(false); newHeartsGame(); }} onExit={onExit} />
      )}
    </div>
  );
}

function ScoreSheet({ s, onClose, onNext, onNewGame, onExit }: { s: HeartsState; onClose?(): void; onNext(): void; onNewGame(): void; onExit(): void }) {
  const over = s.phase === 'gameOver';
  const last = s.history[s.history.length - 1];
  const moon = s.phase === 'handOver' || over ? handPoints(s.taken).moon : null;
  const win = winners(s);
  return (
    <div className={screen.overlay} onPointerDown={(e) => onClose && e.target === e.currentTarget && onClose()}>
      <div className={screen.dialog} style={{ maxWidth: 520 }}>
        <h2>{over ? (win.includes(0) ? 'You win!' : `${win.map((w) => PLAYER_NAMES[w]).join(' and ')} ${win.length > 1 ? 'win' : 'wins'}`) : onClose ? 'Scores' : `End of hand ${s.handNo}`}</h2>
        {moon !== null && last && !onClose && <p>{moon === 0 ? 'You shot the moon! Everyone else takes 26.' : `${PLAYER_NAMES[moon]} shot the moon! Everyone else takes 26.`}</p>}
        <table className={styles.scores}>
          <thead>
            <tr>
              <th>Hand</th>
              {PLAYER_NAMES.map((n) => (
                <th key={n}>{n}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.history.map((h, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                {h.map((v, j) => (
                  <td key={j}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              {s.scores.map((v, j) => (
                <td key={j} className={win.includes(j as Seat) && s.history.length ? styles.best : ''}>
                  {v}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
        <div className={screen.row}>
          {onClose && (
            <button className={screen.button} onClick={onClose}>
              Close
            </button>
          )}
          {!onClose && !over && (
            <button className={`${screen.button} ${screen.primary}`} onClick={onNext} autoFocus>
              Next hand
            </button>
          )}
          {over && (
            <>
              <button className={screen.button} onClick={onExit}>
                Back to games
              </button>
              <button className={`${screen.button} ${screen.primary}`} onClick={onNewGame} autoFocus>
                New game
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
