import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDeck } from '../../cards/DeckContext';
import { ANIMATION_SCALE, useSettings } from '../../settings/Settings';
import { cardName } from '../../cards/types';
import { bestMoveFrom, type Game, movableCount, moveFrames, playMove, sameLoc } from './logic/game';
import type { Loc, Move } from './logic/types';
import { cancelSounds, playSound, type SoundName } from '../../sound/sound';
import { layout, type Layout, type Placed, type Slot } from './layout';

/** Normal-speed timings; Options scales them (see ANIMATION_SCALE). */
export const BASE_MOVE_MS = 280;
/** A card that turns over on its way (draw, deal) travels this much slower, so the flip is seen in flight. */
export const FLIP_TRAVEL = 1.6;
const BASE_DEAL_STAGGER = 70;
import styles from './SolitaireTable.module.css';

type Drag = { from: Loc; index: number; count: number; px: number; py: number; dx: number; dy: number; moved: boolean };

type Props = {
  /** Told how long the animations just started will run (0 once skipped). */
  onAnimating?(ms: number): void;
  game: Game;
  /** `settle`: the move leaves its automatic follow-up moves (cards going home) to be played next. */
  /** frames: positions to show on the way (FreeCell moves played one card at a time). */
  onPlay(next: Game, settle?: boolean, frames?: readonly Game['state'][]): void;
  /** Cards to flash as a hint (their pile and index range). */
  hint: { from: Loc; count: number; to?: Loc } | null;
};

const isStock = (loc: Loc) => loc.pile === 'waste' && loc.index === -1;

export function SolitaireTable({ game, onPlay, hint, onAnimating }: Props) {
  const deck = useDeck();
  const { settings } = useSettings();
  const speed = ANIMATION_SCALE[settings.animation];
  const MOVE_MS = BASE_MOVE_MS * speed;
  const DEAL_STAGGER = BASE_DEAL_STAGGER * speed;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 900, h: 600 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [shake, setShake] = useState<string | null>(null);
  /** Right mouse button held on a card: it lifts to the front and the cards covering it fade. */
  const [peek, setPeek] = useState<{ loc: Loc; index: number } | null>(null);
  /** Cards picked up by a click, waiting for a second click on where they should go. */
  const [selected, setSelected] = useState<{ from: Loc; index: number; count: number } | null>(null);

  // A new position (move, undo, new game) clears the selection.
  useEffect(() => setSelected(null), [game]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const L = useMemo(() => layout(game.state, size.w, size.h, deck.ratio), [game.state, size, deck.ratio]);

  // ── Animation: compare with the previous position to stagger deals and flip cards over ──
  const prevL = useRef<Layout | null>(null);
  const busyUntil = useRef(0);
  const anim = useMemo(() => {
    const before = new Map((prevL.current?.cards ?? []).map((c) => [c.key, c]));
    const delay = new Map<string, number>();
    const flip = new Set<string>();
    const moved = new Set<string>();
    let dealt = 0;
    let home = 0;
    let other = false;
    let drawn = 0;
    let reset = 0;
    let revealed = 0;
    let fresh = 0;
    const order = [...L.cards].sort((a, b) => a.index - b.index || a.loc.index - b.loc.index);
    for (const c of order) {
      const was = before.get(c.key);
      if (!was) {
        fresh++;
        continue;
      }
      if (was.card.rank !== c.card.rank || was.card.suit !== c.card.suit) fresh++; // a new deal
      if (!was.card.up && c.card.up) flip.add(c.key);
      if (sameLoc(was.loc, c.loc)) {
        if (!was.card.up && c.card.up) revealed++;
        continue;
      }
      moved.add(c.key);
      if (isStock(was.loc) && c.loc.pile === 'waste') drawn++;
      if (isStock(c.loc) && !isStock(was.loc)) reset++;
      if (isStock(was.loc) && c.loc.pile === 'tableau') delay.set(c.key, DEAL_STAGGER * dealt++);
      else if (c.loc.pile === 'foundation' && was.loc.pile !== 'foundation') delay.set(c.key, home++);
      else other = true;
    }
    // Cards going home one after another; after the player's own move when that went elsewhere.
    const step = (game.state.variant === 'spider' ? 35 : 110) * speed;
    for (const [k, v] of delay) if (!isStock(before.get(k)!.loc)) delay.set(k, (other ? MOVE_MS * 0.6 : 0) + v * step);
    // A deal cannot be repeated until its cards have landed (stops accidental double deals).
    if (dealt) busyUntil.current = performance.now() + DEAL_STAGGER * dealt + MOVE_MS * FLIP_TRAVEL;
    // How long until every card has landed.
    let total = moved.size || flip.size ? MOVE_MS * (flip.size ? FLIP_TRAVEL : 1) : 0;
    for (const v of delay.values()) total = Math.max(total, v + MOVE_MS * FLIP_TRAVEL);
    // The sounds that go with it: [sound, when in ms].
    const sounds: [SoundName, number][] = [];
    const homeKeys = [...delay.keys()].filter((k) => !isStock(before.get(k)!.loc));
    const plain = moved.size - dealt - drawn - reset - homeKeys.length;
    if (plain >= 20 || (prevL.current && fresh >= 20)) sounds.push(['shuffle', 0]); // a new game
    else {
      if (plain > 0) sounds.push(['place', MOVE_MS * 0.75]);
      if (drawn) sounds.push(['draw', 0]);
      if (reset) sounds.push(['reset', 0]);
      if (revealed) sounds.push(['flip', plain > 0 ? MOVE_MS * 0.8 : 0]);
      for (const k of delay.keys()) sounds.push([homeKeys.includes(k) ? 'home' : 'deal', delay.get(k)!]);
    }
    return { delay, flip, moved, total, sounds };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L]);
  useEffect(() => {
    prevL.current = L;
  }, [L]);

  // Once a card has turned over, drop its flip animation. Left on, it would hold the card's
  // `animation` until the next move and hide a hint glow on that card.
  const [flipsDone, setFlipsDone] = useState<typeof anim | null>(null);
  useEffect(() => {
    if (!anim.flip.size) return;
    const t = window.setTimeout(() => setFlipsDone(anim), anim.total + 100);
    return () => window.clearTimeout(t);
  }, [anim]);
  const flipping = (p: Placed) => flipsDone !== anim && anim.flip.has(p.key);

  // A click while cards are still moving skips straight to the end.
  const animUntil = useRef(0);
  const [instant, setInstant] = useState(false);
  useEffect(() => {
    setInstant(false);
    animUntil.current = performance.now() + anim.total;
    onAnimating?.(anim.total);
    for (const [name, at] of anim.sounds) playSound(name, at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim]);
  const skipAnimations = (e: React.PointerEvent) => {
    if (anim.total < 600 || performance.now() >= animUntil.current) return false;
    e.stopPropagation();
    animUntil.current = 0;
    cancelSounds();
    setInstant(true);
    onAnimating?.(0);
    return true;
  };

  const pileLen = (loc: Loc) => L.cards.filter((c) => sameLoc(c.loc, loc)).length;

  const tryMove = (m: Move): boolean => {
    const next = playMove(game, m, false);
    if (next === game) return false;
    // Taking a card back from a foundation must not send it straight home again.
    onPlay(next, !(m.kind === 'move' && m.from.pile === 'foundation'), moveFrames(game.state, m));
    return true;
  };

  /** Best drop target for the dragged cards: the slot overlapping the lead card the most. */
  const dropTarget = (d: Drag): Slot | null => {
    const lead = L.cards.find((c) => sameLoc(c.loc, d.from) && c.index === d.index);
    if (!lead) return null;
    const x = lead.x + d.dx;
    const y = lead.y + d.dy;
    let best: Slot | null = null;
    let bestArea = 0;
    for (const s of L.slots) {
      if (isStock(s.loc) || sameLoc(s.loc, d.from)) continue;
      // A column's drop area runs from its top to just below its last card.
      const last = L.cards.filter((c) => sameLoc(c.loc, s.loc)).pop();
      const h = s.loc.pile === 'tableau' ? Math.max(L.ch, (last ? last.y - s.y : 0) + L.ch * 1.2) : s.h;
      const ox = Math.min(x + L.cw, s.x + s.w) - Math.max(x, s.x);
      const oy = Math.min(y + L.ch, s.y + h) - Math.max(y, s.y);
      const area = ox > 0 && oy > 0 ? ox * oy : 0;
      if (area > bestArea) {
        bestArea = area;
        best = s;
      }
    }
    return best;
  };

  /**
   * Moves `count` cards from `from` to the pile `to`. Any foundation or free cell will do, and
   * onto a column it moves as many of the cards as fit there, like the classic games.
   */
  const moveTo = (from: Loc, count: number, to: Loc): boolean => {
    if (to.pile === 'foundation' && game.state.variant !== 'spider') {
      const fits = game.state.foundations.findIndex((_, i) => playMove(game, { kind: 'move', from, to: { pile: 'foundation', index: i }, count }) !== game);
      if (fits >= 0) to = { pile: 'foundation', index: fits };
    }
    if (to.pile === 'cell' && game.state.variant === 'freecell' && game.state.cells[to.index]) {
      const free = game.state.cells.findIndex((c) => c === null);
      if (free >= 0) to = { pile: 'cell', index: free };
    }
    // Exactly the cards picked up (from the card chosen down): never a smaller part of them.
    return tryMove({ kind: 'move', from, to, count });
  };

  /** Second click of a click-to-move: send the selected cards to this pile. */
  const clickTarget = (to: Loc) => {
    const sel = selected!;
    setSelected(null);
    if (sameLoc(sel.from, to)) return; // clicking the same pile again cancels
    if (!moveTo(sel.from, sel.count, to)) flash(`${sel.from.pile}${sel.from.index}`);
  };

  const onPointerDown = (e: React.PointerEvent, p: Placed) => {
    if (e.button === 2) {
      if (!p.card.up || isStock(p.loc)) return;
      // The last card of a pile is already in full view: in FreeCell and Solitaire a right-click plays it instead.
      if (game.state.variant !== 'spider' && p.index === pileLen(p.loc) - 1) quickMove(p);
      else setPeek({ loc: p.loc, index: p.index });
      return;
    }
    if (e.button !== 0) return;
    if (isStock(p.loc)) {
      setSelected(null);
      if (performance.now() < busyUntil.current) return;
      if (!tryMove({ kind: 'stock' })) flash('stock');
      return;
    }
    const len = pileLen(p.loc);
    const count = len - p.index;
    const movable = p.card.up && count <= movableCount(game.state, p.loc);
    if (!movable) {
      if (selected) clickTarget(p.loc);
      return;
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ from: p.loc, index: p.index, count, px: e.clientX, py: e.clientY, dx: 0, dy: 0, moved: false });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.px;
    const dy = e.clientY - drag.py;
    const moved = drag.moved || Math.hypot(dx, dy) > 5;
    if (moved && !drag.moved) playSound('pick');
    setDrag({ ...drag, dx, dy, moved });
  };

  const flash = (key: string) => {
    playSound('invalid');
    setShake(key);
    window.setTimeout(() => setShake(null), 350);
  };

  const onPointerUp = () => {
    setPeek(null);
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) {
      // Click to select, click the destination to move (as in the classic Windows games).
      if (selected) clickTarget(d.from);
      else if (settings.clickToMove === 'auto') {
        const m = bestMoveFrom(game.state, d.from, d.count);
        if (!m || !tryMove(m)) flash(`${d.from.pile}${d.from.index}`);
      } else setSelected({ from: d.from, index: d.index, count: d.count });
      return;
    }
    setSelected(null);
    // Remember where the cards were let go, so they slide on from there (to their new pile, or back).
    dropStarts.current = new Map(
      L.cards.filter((c) => sameLoc(c.loc, d.from) && c.index >= d.index).map((c) => [c.key, { x: c.x + d.dx, y: c.y + d.dy, z: 2000 + c.index }]),
    );
    const t = dropTarget(d);
    if (t) moveTo(d.from, d.count, t.loc);
  };

  // After a drop: put the cards where they were released, with no animation, then let them slide home.
  const cardEls = useRef(new Map<string, HTMLDivElement>());
  const dropStarts = useRef<Map<string, { x: number; y: number; z: number }> | null>(null);
  // Dropped cards stay above the others while they slide home. Kept in state (not set on the
  // element) so React always ends with each card's current stacking order.
  const [lifted, setLifted] = useState<ReadonlySet<string>>(new Set());
  const liftTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(liftTimer.current), []);
  useLayoutEffect(() => {
    const starts = dropStarts.current;
    if (!starts || drag) return;
    dropStarts.current = null;
    setLifted(new Set(starts.keys()));
    window.clearTimeout(liftTimer.current);
    liftTimer.current = window.setTimeout(() => setLifted(new Set()), MOVE_MS + 50);
    for (const [key, start] of starts) {
      const el = cardEls.current.get(key);
      const target = L.cards.find((c) => c.key === key);
      if (!el || !target) continue;
      el.style.transition = 'none';
      el.style.left = `${start.x}px`;
      el.style.top = `${start.y}px`;
      void el.offsetWidth; // apply the start position before animating
      el.style.transition = '';
      el.style.left = `${target.x}px`;
      el.style.top = `${target.y}px`;
    }
  });

  /** Double-click (Options): to the best place, or Windows style where FreeCell sends the card to a free cell. */
  const onDoubleClick = (p: Placed) => {
    if (settings.clickToMove === 'auto') return; // each click already moved it
    quickMove(p);
  };

  /** The double-click move (see Options). Also what a right-click on a pile's last card does in FreeCell and Solitaire. */
  const quickMove = (p: Placed) => {
    setSelected(null);
    const count = pileLen(p.loc) - p.index;
    if (!p.card.up || isStock(p.loc) || count > movableCount(game.state, p.loc)) return;
    if (settings.doubleClick === 'off') return;
    if (settings.doubleClick === 'classic' && game.state.variant === 'freecell' && p.loc.pile === 'tableau' && count === 1) {
      const free = game.state.cells.findIndex((c) => c === null);
      if (free >= 0 && tryMove({ kind: 'move', from: p.loc, to: { pile: 'cell', index: free }, count: 1 })) return;
    }
    const m = bestMoveFrom(game.state, p.loc, count);
    if (!m || !tryMove(m)) flash(`${p.loc.pile}${p.loc.index}`);
  };

  // Clicking an empty stock in Klondike turns the waste back over; an empty pile can be a destination.
  const onSlotDown = (s: Slot) => {
    if (isStock(s.loc)) {
      setSelected(null);
      tryMove({ kind: 'stock' });
    } else if (selected) clickTarget(s.loc);
  };

  useEffect(() => {
    if (!drag && !peek) return;
    const cancel = () => {
      setDrag(null);
      setPeek(null);
    };
    window.addEventListener('blur', cancel);
    return () => window.removeEventListener('blur', cancel);
  }, [drag, peek]);

  const inDrag = (p: Placed) => !!drag && sameLoc(p.loc, drag.from) && p.index >= drag.index;
  const peekState = (p: Placed): 'peek' | 'cover' | null =>
    !peek || !sameLoc(p.loc, peek.loc) || p.index < peek.index ? null : p.index === peek.index ? 'peek' : 'cover';
  const inSelected = (p: Placed) => !!selected && sameLoc(p.loc, selected.from) && p.index >= selected.index;
  const isHintTarget = (p: Placed) => !!hint?.to && hint.to.pile !== 'foundation' && sameLoc(p.loc, hint.to) && p.index === pileLen(p.loc) - 1;
  const inHint = (p: Placed) => !!hint && sameLoc(p.loc, hint.from) && p.index >= pileLen(p.loc) - hint.count;
  const radius = L.cw * 0.07;
  // Keep the cards in the same DOM order whatever pile they are in (stacking comes from z-index).
  // If React had to move a card's element, the browser would drop its slide animation.
  const renderOrder = useMemo(() => [...L.cards].sort((a, b) => (a.card.id ?? 0) - (b.card.id ?? 0) || a.z - b.z), [L]);

  return (
    <div ref={box} className={`${styles.table} felt ${instant ? styles.instant : ''}`}
      onPointerDownCapture={skipAnimations}
      style={{ '--move-ms': `${MOVE_MS}ms`, '--flip-ms': `${260 * speed}ms` } as React.CSSProperties} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setDrag(null)}
      onPointerLeave={() => setPeek(null)}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        // A click on the bare table cancels a selection.
        if (e.target === e.currentTarget) setSelected(null);
      }}
    >
      {L.slots.map((s) => (
        <div
          key={`${s.loc.pile}${s.loc.index}`}
          className={`${styles.slot} ${hint?.to && sameLoc(hint.to, s.loc) ? styles.hintSlot : ''}`}
          style={{ left: s.x, top: s.y, width: L.cw, height: L.ch, borderRadius: radius, fontSize: L.cw * 0.3 }}
          onPointerDown={() => onSlotDown(s)}
        >
          {s.label}
        </div>
      ))}
      {renderOrder.map((p) => {
        const dragging = inDrag(p);
        const cls = [styles.card, dragging ? styles.dragging : '', inHint(p) ? styles.hint : '', isHintTarget(p) ? styles.hintTarget : '', inSelected(p) ? styles.selected : '', flipping(p) ? styles.flip : '', peekState(p) === 'peek' ? styles.peek : '', peekState(p) === 'cover' ? styles.cover : '', shake === `${p.loc.pile}${p.loc.index}` || (shake === 'stock' && isStock(p.loc)) ? styles.shake : '']
          .filter(Boolean)
          .join(' ');
        return (
          <div
            key={p.key}
            ref={(el) => {
              if (el) cardEls.current.set(p.key, el);
              else cardEls.current.delete(p.key);
            }}
            className={cls}
            style={{
              left: p.x,
              transitionDelay: anim.delay.has(p.key) ? `${anim.delay.get(p.key)}ms` : undefined,
              // A card turning over while it travels (a draw or a deal) flips for the length of the trip.
              animationDelay: flipping(p) && anim.delay.has(p.key) ? `${anim.delay.get(p.key)}ms` : undefined,
              ...(flipping(p) && anim.moved.has(p.key)
                ? {
                    // Even pace for both, so the card turns over across the whole trip, not after landing.
                    // Listed per property (as in the stylesheet) so z-index still changes at once.
                    transitionDuration: `${MOVE_MS * FLIP_TRAVEL}ms, ${MOVE_MS * FLIP_TRAVEL}ms, 160ms, 180ms, 200ms, 0s`,
                    transitionTimingFunction: 'ease-in-out, ease-in-out, ease, ease, ease, linear',
                    animationDuration: `${MOVE_MS * FLIP_TRAVEL}ms`,
                    animationTimingFunction: 'linear',
                  }
                : {}),
              top: p.y,
              width: L.cw,
              height: L.ch,
              zIndex: dragging || lifted.has(p.key) ? 1000 + p.z : peekState(p) === 'peek' ? 3000 : p.z,
              borderRadius: radius,
              transform: dragging ? `translate(${drag!.dx}px, ${drag!.dy}px)` : undefined,
            }}
            onPointerDown={(e) => onPointerDown(e, p)}
            onDoubleClick={() => onDoubleClick(p)}
            aria-label={p.card.up ? cardName(p.card) : 'Face-down card'}
          >
            <img src={p.card.up ? deck.faceSrc(p.card) : deck.backSrc} alt="" draggable={false} />
            {flipping(p) && <img className={styles.backside} style={{ animationDelay: 'inherit', animationDuration: 'inherit' }} src={deck.backSrc} alt="" draggable={false} />}
          </div>
        );
      })}
    </div>
  );
}
