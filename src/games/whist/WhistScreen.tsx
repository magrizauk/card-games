import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDeck } from '../../cards/DeckContext';
import { cardName, SUIT_NAMES, type Suit } from '../../cards/types';
import { ANIMATION_SCALE, useSettings } from '../../settings/Settings';
import { recordWhistGame, recordWhistHand } from '../../settings/stats';
import { Celebration } from '../../shell/Celebration';
import { HowToPlay } from '../../shell/HowToPlay';
import screen from '../../shell/Screen.module.css';
import { StatsPanel } from '../../shell/StatsPanel';
import { TopBar } from '../../shell/TopBar';
import { playSound } from '../../sound/sound';
import { chooseBid, choosePlay } from './logic/ai';
import {
  type Card, cardKey, collectTrick, deal, DEFAULT_OPTIONS, finishReveal, legalBids, makeBid, newGame, nextRound, playCard, round, type Round,
  totalBid, tricksInRound, type Variant, whyIllegal, type WhistOptions, type WhistState, winners,
} from './logic/whist';
import { whistLayout } from './layout';
import styles from './Whist.module.css';

export const PLAYER_NAMES = ['You', 'Ada', 'Ben', 'Cleo', 'Dev', 'Eve', 'Finn'] as const;
const SAVE = 'card-games.save.whist';
const OPTIONS = 'card-games.whist.options';
const GLYPH: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const VARIANT_NAME: Record<Variant, string> = { knock: 'Knock-knock', misere: 'Misère' };

function loadGame(): WhistState | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE) ?? 'null') as WhistState | null;
    if (raw && Array.isArray(raw.hands) && raw.opts && raw.phase !== 'gameOver') return raw;
  } catch {
    /* start fresh */
  }
  return null;
}

function loadOptions(): WhistOptions {
  try {
    const raw = JSON.parse(localStorage.getItem(OPTIONS) ?? 'null') as Partial<WhistOptions> | null;
    if (raw?.variant) {
      // Options saved before the misère rebalance: move off the old over-generous default.
      if (!raw.misere || (raw.misere as string) === 'flat' || ((raw.misere as string) === 'perCard' && !(raw as { v?: number }).v)) raw.misere = 'rising';
      return { ...DEFAULT_OPTIONS[raw.variant], ...raw };
    }
  } catch {
    /* defaults */
  }
  return DEFAULT_OPTIONS.knock;
}

export const roundName = (r: Round) => `${r.cards} card${r.cards > 1 ? 's' : ''}${r.kind === 'noTrumps' ? ', no trumps' : r.kind === 'blind' ? ', blind' : ''}`;

export function WhistScreen({ onExit }: { onExit(): void }) {
  const deck = useDeck();
  const { settings } = useSettings();
  const speed = ANIMATION_SCALE[settings.animation];
  const moveMs = 320 * speed;
  const [s, setS] = useState<WhistState | null>(loadGame);
  const [choosing, setChoosing] = useState(() => s === null);
  const [showScores, setShowScores] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [knocks, setKnocks] = useState(0);
  const [refused, setRefused] = useState<{ key: string; why: string; n: number } | null>(null);
  const refusedTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(refusedTimer.current), []);
  useEffect(() => setRefused(null), [s]);

  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (s) localStorage.setItem(SAVE, JSON.stringify(s));
  }, [s]);

  // The end-of-hand sheet waits for the last trick to reach its winner.
  const [sheetReady, setSheetReady] = useState(false);
  useEffect(() => {
    if (s?.phase !== 'roundOver' && s?.phase !== 'gameOver') return setSheetReady(false);
    const t = window.setTimeout(() => setSheetReady(true), moveMs + 450);
    return () => window.clearTimeout(t);
  }, [s?.phase, moveMs]);

  // Statistics: each finished hand, and each finished game (once).
  const recorded = useRef(s ? `${s.seed}:${s.history.length}` : '');
  useEffect(() => {
    if (!s) return;
    const key = `${s.seed}:${s.history.length}`;
    if ((s.phase !== 'roundOver' && s.phase !== 'gameOver') || recorded.current === key) return;
    recorded.current = key;
    const last = s.history[s.history.length - 1]!;
    recordWhistHand(last.bids[0] === last.won[0], last.bids[0] === 0);
    if (s.phase === 'gameOver') recordWhistGame(winners(s).includes(0), s.scores[0]!);
  }, [s]);

  // ── Sounds ──
  const before = useRef(s);
  useEffect(() => {
    const was = before.current;
    before.current = s;
    if (!s || was === s) return;
    if (!was || was.seed !== s.seed || was.roundNo !== s.roundNo) return playSound('shuffle');
    if (s.hands[0]!.length > was.hands[0]!.length) return playSound('deal');
    if (s.trick.length > was.trick.length) playSound('place', moveMs * 0.7);
    else if (was.phase === 'trickDone' && s.phase !== 'trickDone') playSound('trick', moveMs * 0.3);
  }, [s, moveMs]);
  useEffect(() => {
    if (!sheetReady || !s) return;
    if (s.phase === 'gameOver' && winners(s).includes(0)) {
      playSound('win');
      if (settings.animation !== 'off') setCelebrate(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetReady]);

  // How long the deal takes to land, so nobody plays before the cards arrive.
  const dealMs = s ? Math.max(200, (tricksInRound(s) * s.opts.players * 45 + 320) * speed) : 0;

  // ── The computer players and the table's own pace ──
  useEffect(() => {
    if (!s || choosing) return;
    const later = (ms: number, f: (x: WhistState) => WhistState) => {
      const t = window.setTimeout(() => setS((x) => (x === s ? f(s) : x)), ms);
      return () => window.clearTimeout(t);
    };
    if (s.phase === 'cut') return later(Math.max(500, 1300 * speed), deal);
    if (s.phase === 'bidding') {
      const blind = round(s).kind === 'blind';
      const wait = blind ? 0 : dealMs;
      if (s.opts.bidding === 'simultaneous') {
        // The computer players decide at once (their bids stay hidden until the knock).
        if (s.bids.some((b, i) => i > 0 && b === null)) {
          return later(Math.max(150, wait), (x) => {
            let y = x;
            for (let i = 1; i < x.opts.players; i++) if (y.bids[i] === null) y = makeBid(y, i, chooseBid(y, i));
            return y;
          });
        }
        return;
      }
      if (s.bidTurn !== 0) return later(Math.max(250, wait * (s.bids.every((b) => b === null) ? 1 : 0) + 650 * speed), (x) => makeBid(x, x.bidTurn, chooseBid(x, x.bidTurn)));
      return;
    }
    if (s.phase === 'reveal') return later(Math.max(900, 2600 * speed) + (round(s).kind === 'blind' ? dealMs : 0), finishReveal);
    if (s.phase === 'playing' && s.turn !== 0) {
      const fresh = s.trickNo === 0 && s.trick.length === 0 && round(s).kind === 'blind' && s.opts.bidding === 'inTurn';
      return later(Math.max(250, 650 * speed) + (fresh ? dealMs : 0), (x) => playCard(x, x.turn, choosePlay(x, x.turn)));
    }
    if (s.phase === 'trickDone') return later(Math.max(500, 1100 * speed), collectTrick);
  }, [s, speed, choosing, dealMs]);

  // Knock, knock, knock: then the bids are shown.
  useEffect(() => {
    if (s?.phase !== 'reveal') return setKnocks(0);
    const gap = Math.max(220, 420 * speed);
    const ts = [1, 2, 3].map((k) =>
      window.setTimeout(() => {
        setKnocks(k);
        playSound('knock');
      }, gap * k),
    );
    const show = window.setTimeout(() => setKnocks(4), gap * 4);
    return () => [...ts, show].forEach((t) => window.clearTimeout(t));
  }, [s?.phase, s?.roundNo, speed]);

  const blindBidding = !!s && round(s).kind === 'blind' && s.phase === 'bidding';
  const L = useMemo(() => (s ? whistLayout(s, size.w, size.h, deck.ratio, true) : null), [s, size, deck.ratio]);

  // Flip cards that turn face up (a computer player's card leaving its hand).
  const prev = useRef<Map<string, boolean>>(new Map());
  const flips = useMemo(() => {
    const f = new Set<string>();
    if (L) for (const c of L.cards) if (prev.current.get(c.key) === false && c.faceUp && c.where === 'trick') f.add(c.key);
    return f;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L]);
  useEffect(() => {
    if (L) prev.current = new Map(L.cards.map((c) => [c.key, c.faceUp]));
  }, [L]);

  const startGame = (o: WhistOptions) => {
    if (s && s.phase !== 'gameOver' && (s.history.length > 0 || s.trickNo > 0)) recordWhistGame(false, null);
    localStorage.setItem(OPTIONS, JSON.stringify({ ...o, v: 2 }));
    setChoosing(false);
    setShowScores(false);
    setS(newGame(1 + Math.floor(Math.random() * 1e6), o));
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
      if (e.key === 'Escape') {
        if (choosing && s) setChoosing(false);
        else onExit();
      }
      if (e.key === 'F2') {
        e.preventDefault();
        setChoosing(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const myTurn = s?.phase === 'playing' && s.turn === 0;
  const myBid = !!s && s.phase === 'bidding' && s.bids[0] === null && (s.opts.bidding === 'simultaneous' || s.bidTurn === 0);

  const clickCard = (card: Card, where: string, seat: number) => {
    if (!s || where !== 'hand' || seat !== 0 || !myTurn) return;
    const why = whyIllegal(s, 0, card);
    if (!why) return setS(playCard(s, 0, card));
    playSound('invalid');
    window.clearTimeout(refusedTimer.current);
    setRefused({ key: cardKey(card), why, n: (refused?.n ?? 0) + 1 });
    refusedTimer.current = window.setTimeout(() => setRefused(null), 2200);
  };

  const status = (() => {
    if (!s) return '';
    const r = round(s);
    if (s.phase === 'cut') return `${s.dealer === 0 ? 'You cut' : `${PLAYER_NAMES[s.dealer]} cuts`} for trumps${r.kind === 'noTrumps' ? ': no trumps this hand.' : '…'}`;
    if (s.phase === 'bidding') {
      if (myBid) return blindBidding ? 'Blind hand: bid before the cards are dealt.' : 'How many tricks will you take?';
      if (s.opts.bidding === 'simultaneous') return 'Waiting for everyone to bid…';
      return `${PLAYER_NAMES[s.bidTurn]} is bidding…`;
    }
    if (s.phase === 'reveal') return knocks < 4 ? ['', 'Knock…', 'Knock… knock…', 'Knock… knock… knock!'][knocks] : spareText(s);
    if (s.phase === 'trickDone') return s.trickWinner === 0 ? 'You take the trick.' : `${PLAYER_NAMES[s.trickWinner!]} takes the trick.`;
    if (myTurn) {
      const need = s.bids[0]! - s.won[0]!;
      const aim = need > 0 ? `You need ${need} more.` : need === 0 ? (s.bids[0] === 0 ? 'Misère: take nothing.' : 'You have your tricks: take no more.') : `You are ${-need} over.`;
      return `${s.trick.length === 0 ? 'Your lead.' : 'Your turn.'} ${aim}`;
    }
    if (s.phase === 'playing') return `${PLAYER_NAMES[s.turn]} is thinking…`;
    return '';
  })();

  const showBid = (seat: number) => {
    if (!s) return null;
    const b = s.bids[seat];
    if (s.phase === 'cut') return null;
    if (s.opts.bidding === 'simultaneous' && (s.phase === 'bidding' || (s.phase === 'reveal' && knocks < 4))) {
      if (seat === 0 && b !== null) return { text: `bid ${b}`, hidden: false };
      return b === null ? null : { text: '✊', hidden: true };
    }
    if (b === null) return null;
    const playing = s.phase === 'playing' || s.phase === 'trickDone' || s.phase === 'roundOver' || s.phase === 'gameOver';
    return { text: playing ? `${s.won[seat]} of ${b}` : `bid ${b}`, hidden: false };
  };

  const radius = (L?.cw ?? 80) * 0.07;
  const r = s ? round(s) : null;

  return (
    <div className={screen.screen}>
      <TopBar title="Nomination Whist" onBack={onExit}>
        <button className={screen.button} onClick={() => setChoosing(true)} title="New game (F2)">New game</button>
        <button className={screen.button} onClick={() => setShowScores(true)} disabled={!s}>Scores</button>
        <button className={screen.button} onClick={() => setShowStats(true)}>Statistics</button>
        <button className={screen.button} onClick={() => setShowHelp(true)} title="How to play (F1)">How to play</button>
        {s && r && (
          <span className={screen.stat}>
            {VARIANT_NAME[s.opts.variant]} · Hand {s.roundNo + 1} of {s.rounds.length} · {roundName(r)}
          </span>
        )}
      </TopBar>

      <div ref={box} className={`${styles.table} felt`} style={{ '--move-ms': `${moveMs}ms` } as React.CSSProperties}>
        {s && L && r && (
          <>
            <div className={styles.info}>
              {s.cutCard && <img src={deck.faceSrc(s.cutCard)} alt={`Cut: ${cardName(s.cutCard)}`} style={{ width: L.cw * 0.55, borderRadius: radius * 0.6 }} className={s.phase === 'cut' ? styles.cutIn : ''} />}
              <div>
                <div className={styles.trumps}>
                  {s.trump ? (
                    <>
                      Trumps <b className={s.trump === 'H' || s.trump === 'D' ? styles.red : ''}>{GLYPH[s.trump]} {SUIT_NAMES[s.trump]}</b>
                    </>
                  ) : (
                    <b>No trumps</b>
                  )}
                </div>
                <div>{roundName(r).replace(/^./, (c) => c.toUpperCase())}</div>
                {(s.phase === 'playing' || s.phase === 'trickDone' || (s.phase === 'reveal' && knocks === 4) || (s.opts.bidding === 'inTurn' && s.phase === 'bidding')) && (
                  <div>
                    Bids {totalBid(s)} for {r.cards} trick{r.cards > 1 ? 's' : ''}
                  </div>
                )}
              </div>
            </div>

            {L.labels.map((a, seat) => {
              const bid = showBid(seat);
              const turn = (s.phase === 'playing' && s.turn === seat) || (s.phase === 'bidding' && s.opts.bidding === 'inTurn' && s.bidTurn === seat);
              const made = (s.phase === 'roundOver' || s.phase === 'gameOver') && s.bids[seat] === s.won[seat];
              return (
                <div key={seat} className={`${styles.label} ${turn ? styles.active : ''}`} style={{ left: a.x, top: a.y, translate: a.translate }}>
                  {s.dealer === seat && <i className={styles.dealer} title="Dealer">D</i>}
                  <strong>{PLAYER_NAMES[seat]}</strong>
                  <span>{s.scores[seat]}</span>
                  {bid && (
                    <em key={`${s.roundNo}:${knocks === 4}`} className={`${bid.hidden ? styles.fist : styles.bid} ${made ? styles.made : ''} ${s.phase === 'reveal' && knocks === 4 ? styles.pop : ''}`}>
                      {bid.text}
                    </em>
                  )}
                </div>
              );
            })}

            {L.cards.map((p) => {
              const mine = p.where === 'hand' && p.seat === 0;
              const shaking = mine && refused?.key === cardKey(p.card);
              const cls = [styles.card, mine && myTurn ? styles.clickable : '', shaking ? (refused!.n % 2 ? styles.shakeA : styles.shakeB) : '', p.gone ? styles.gone : '', flips.has(p.key) ? styles.flip : '']
                .filter(Boolean)
                .join(' ');
              const delay = p.dealOrder !== null && speed > 0 ? `${p.dealOrder * 45 * speed}ms` : undefined;
              return (
                <div
                  key={p.key}
                  className={cls}
                  style={{ left: p.x, top: p.y, width: p.w, height: p.h, zIndex: p.z, borderRadius: radius * (p.w / L.cw), transitionDelay: delay }}
                  onClick={() => clickCard(p.card, p.where, p.seat)}
                  aria-label={p.faceUp && !p.gone ? cardName(p.card) : 'Face-down card'}
                >
                  <img src={p.faceUp ? deck.faceSrc(p.card) : deck.backSrc} alt="" draggable={false} />
                  {flips.has(p.key) && <img className={styles.backside} src={deck.backSrc} alt="" draggable={false} />}
                </div>
              );
            })}

            <div className={styles.status} style={{ top: L.statusY }}>
              {refused ? <span className={styles.refused}>{refused.why}</span> : status}
            </div>
            {myBid && (
              <div className={styles.bids} style={{ top: L.statusY + 36 }}>
                {Array.from({ length: r.cards + 1 }, (_, b) => {
                  const ok = legalBids(s, 0).includes(b);
                  return (
                    <button
                      key={b}
                      className={`${screen.button} ${b === 0 ? styles.zero : ''}`}
                      disabled={!ok}
                      title={ok ? undefined : `As dealer you can't make the bids add up to ${r.cards}.`}
                      onClick={() => {
                        playSound('pick');
                        setS(makeBid(s, 0, b));
                      }}
                    >
                      {b === 0 ? 'Misère (0)' : b}
                    </button>
                  );
                })}
                {s.opts.bidding === 'inTurn' && s.bids.some((b) => b !== null) && (
                  <span className={styles.sofar}>
                    Bid so far: {totalBid(s)} of {r.cards}
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {celebrate && <Celebration kind="fireworks" speed={speed} onDone={() => setCelebrate(false)} />}
      {showHelp && <HowToPlay game="whist" onClose={() => setShowHelp(false)} />}

      {showStats && (
        <div className={screen.overlay} onPointerDown={(e) => e.target === e.currentTarget && setShowStats(false)}>
          <div className={screen.dialog} style={{ maxWidth: 760, width: 760 }}>
            <h2>Nomination Whist statistics</h2>
            <StatsPanel initial="whist" fixed />
            <div className={screen.row}>
              <button className={`${screen.button} ${screen.primary}`} onClick={() => setShowStats(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {choosing && <NewGameDialog initial={s?.opts ?? loadOptions()} onStart={startGame} onCancel={s ? () => setChoosing(false) : onExit} />}

      {s && !choosing && (((s.phase === 'roundOver' || s.phase === 'gameOver') && sheetReady) || showScores) && (
        <ScoreSheet
          s={s}
          onClose={showScores && s.phase !== 'roundOver' && s.phase !== 'gameOver' ? () => setShowScores(false) : undefined}
          onNext={() => {
            setShowScores(false);
            setS(nextRound(s));
          }}
          onNewGame={() => setChoosing(true)}
          onExit={onExit}
        />
      )}
    </div>
  );
}

function spareText(s: WhistState): string {
  const d = totalBid(s) - tricksInRound(s);
  if (d > 0) return `Bids total ${totalBid(s)}: fighting for tricks (${d} over).`;
  if (d < 0) return `Bids total ${totalBid(s)}: ${-d} trick${d < -1 ? 's' : ''} to spare.`;
  return `Bids total ${totalBid(s)}: exactly right!`;
}

function NewGameDialog({ initial, onStart, onCancel }: { initial: WhistOptions; onStart(o: WhistOptions): void; onCancel(): void }) {
  const [o, setO] = useState<WhistOptions>(initial);
  const set = <K extends keyof WhistOptions>(k: K, v: WhistOptions[K]) => setO((x) => ({ ...x, [k]: v }));
  const pickVariant = (v: Variant) => setO((x) => ({ ...DEFAULT_OPTIONS[v], players: x.players, maxCards: x.maxCards }));
  const num = (k: 'players' | 'maxCards' | 'perTrick' | 'penalty' | 'madeBonus', values: number[], suffix = '') => (
    <select className={screen.select} value={o[k]} onChange={(e) => set(k, Number(e.target.value))}>
      {values.map((v) => (
        <option key={v} value={v}>
          {v}
          {suffix}
        </option>
      ))}
    </select>
  );
  return (
    <div className={screen.overlay} onPointerDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className={screen.dialog} style={{ maxWidth: 560 }}>
        <h2>New game</h2>
        <div className={styles.variants}>
          {(['knock', 'misere'] as Variant[]).map((v) => (
            <button key={v} className={`${styles.variant} ${o.variant === v ? styles.on : ''}`} onClick={() => pickVariant(v)}>
              <b>{VARIANT_NAME[v]}</b>
              <span>{v === 'knock' ? 'Knock three times and everyone shows their bid at once. Three 7-card hands at the top: normal, no trumps, then blind.' : 'Bids go round the table in turn. Bid nothing (misère) and take nothing for a bonus that grows with the hand.'}</span>
            </button>
          ))}
        </div>
        <div className={styles.form}>
          <label>Players</label>
          {num('players', [3, 4, 5, 6, 7], ' (you and ' + (o.players - 1) + ' computer)')}
          <label>Most cards in a hand</label>
          {num('maxCards', [5, 6, 7, 8, 9, 10].filter((v) => v * o.players <= 51))}
          <label>Bidding</label>
          <select className={screen.select} value={o.bidding} onChange={(e) => set('bidding', e.target.value as WhistOptions['bidding'])}>
            <option value="simultaneous">All at once (knock-knock)</option>
            <option value="inTurn">In turn, left of the dealer first</option>
          </select>
          <label>Extra top hands</label>
          <select className={screen.select} value={o.specials ? 'y' : 'n'} onChange={(e) => set('specials', e.target.value === 'y')}>
            <option value="y">No trumps, then blind</option>
            <option value="n">None</option>
          </select>
          <label>Points a trick bid and made</label>
          {num('perTrick', [1, 2, 5, 10])}
          <label>Bonus for making a bid</label>
          {num('madeBonus', [0, 5, 10])}
          <label>Lost per trick over or under</label>
          {num('penalty', [1, 2, 5, 10])}
          <label>Misère made</label>
          <select className={screen.select} value={o.misere} onChange={(e) => set('misere', e.target.value as WhistOptions['misere'])}>
            <option value="rising">{o.perTrick} up to 4 cards, {o.perTrick * 2} for 5 or more</option>
            <option value="one">Always {o.perTrick}, like one trick</option>
            <option value="perCard">{o.perTrick} × cards in the hand (generous)</option>
          </select>
          <label>Dealer can't make it add up</label>
          <select className={screen.select} value={o.hook ? 'y' : 'n'} onChange={(e) => set('hook', e.target.value === 'y')} disabled={o.bidding !== 'inTurn'}>
            <option value="n">Off</option>
            <option value="y">On (somebody must miss)</option>
          </select>
          <label>Blind bids score double</label>
          <select className={screen.select} value={o.blindDouble ? 'y' : 'n'} onChange={(e) => set('blindDouble', e.target.value === 'y')} disabled={!o.specials}>
            <option value="n">No</option>
            <option value="y">Yes</option>
          </select>
        </div>
        <div className={screen.row}>
          <button className={screen.button} onClick={() => setO(DEFAULT_OPTIONS[o.variant])}>Defaults</button>
          <span style={{ flex: 1 }} />
          <button className={screen.button} onClick={onCancel}>Cancel</button>
          <button className={`${screen.button} ${screen.primary}`} onClick={() => onStart({ ...o, maxCards: Math.min(o.maxCards, Math.floor(51 / o.players)) })} autoFocus>
            Deal
          </button>
        </div>
      </div>
    </div>
  );
}

function ScoreSheet({ s, onClose, onNext, onNewGame, onExit }: { s: WhistState; onClose?(): void; onNext(): void; onNewGame(): void; onExit(): void }) {
  const over = s.phase === 'gameOver';
  const win = winners(s);
  const n = s.opts.players;
  const names = PLAYER_NAMES.slice(0, n);
  const last = s.history[s.history.length - 1];
  return (
    <div className={screen.overlay} onPointerDown={(e) => onClose && e.target === e.currentTarget && onClose()}>
      <div className={screen.dialog} style={{ maxWidth: 140 + n * 92, width: '92vw' }}>
        <h2>
          {over ? (win.includes(0) ? 'You win!' : `${win.map((w) => PLAYER_NAMES[w]).join(' and ')} ${win.length > 1 ? 'win' : 'wins'}`) : onClose ? 'Scores' : `End of hand ${s.roundNo + 1}`}
        </h2>
        {!onClose && last && <p>{last.bids[0] === last.won[0] ? (last.bids[0] === 0 ? `Misère made! +${last.points[0]}` : `You made your bid of ${last.bids[0]}. +${last.points[0]}`) : `You bid ${last.bids[0]} and took ${last.won[0]}. ${last.points[0]}`}</p>}
        <table className={styles.scores}>
          <thead>
            <tr>
              <th>Hand</th>
              {names.map((nm) => (
                <th key={nm}>{nm}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.history.map((h, i) => (
              <tr key={i}>
                <td>{roundName(s.rounds[i]!)}</td>
                {h.points.map((v, j) => (
                  <td key={j} title={`Bid ${h.bids[j]}, took ${h.won[j]}`}>
                    <small className={h.bids[j] === h.won[j] ? styles.madeSmall : styles.missedSmall}>
                      {h.won[j]}/{h.bids[j]}
                    </small>{' '}
                    {v > 0 ? `+${v}` : v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              {s.scores.map((v, j) => (
                <td key={j} className={win.includes(j) && s.history.length ? styles.best : ''}>
                  {v}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
        <p className={styles.legend}>Each hand shows tricks taken / bid, then the points.</p>
        <div className={screen.row}>
          {onClose && <button className={screen.button} onClick={onClose}>Close</button>}
          {!onClose && !over && (
            <button className={`${screen.button} ${screen.primary}`} onClick={onNext} autoFocus>
              Next hand ({roundName(s.rounds[s.roundNo + 1]!)})
            </button>
          )}
          {over && (
            <>
              <button className={screen.button} onClick={onExit}>Back to games</button>
              <button className={`${screen.button} ${screen.primary}`} onClick={onNewGame} autoFocus>New game</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
