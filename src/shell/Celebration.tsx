import { useEffect, useRef } from 'react';
import { ALL_RANKS, type CardFace, cardName, type Suit } from '../cards/types';
import { useDeck } from '../cards/DeckContext';

/**
 * Win animations, drawn on a canvas over the table.
 * - cascade (Solitaire): the cards leap off the foundations one by one and bounce away, leaving trails.
 * - spiral (FreeCell): the cards fly out of the foundations into a turning wheel, then drift away.
 * - fireworks (Spider): rockets burst into showers of suit symbols.
 * - hearts (Hearts): hearts and a few cards flutter down the screen.
 * A click, or any key, ends it early; onDone runs once either way.
 */
export type CelebrationKind = 'cascade' | 'spiral' | 'fireworks' | 'hearts';

type Props = { kind: CelebrationKind; onDone(): void; speed?: number; suits?: readonly Suit[] };

const SUIT_COLOURS: Record<Suit, string> = { S: '#1b1b1b', C: '#1b1b1b', H: '#e0352b', D: '#e0352b' };
const GLYPH: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const DOWN: readonly CardFace['rank'][] = [...ALL_RANKS].reverse();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Where each foundation's King sits on screen (falls back to the top right). */
function foundationRects(suits: readonly Suit[], w: number): DOMRect[] {
  return suits.map((suit, i) => {
    const el = document.querySelector(`.felt [aria-label="${cardName({ suit, rank: 'K' })}"]`);
    return el ? el.getBoundingClientRect() : new DOMRect(w - (suits.length - i) * 130 - 20, 90, 110, 160);
  });
}

export function Celebration({ kind, onDone, speed = 1, suits = ['S', 'H', 'D', 'C'] }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const deck = useDeck();
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const cv = canvas.current!;
    const ctx = cv.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.scale(dpr, dpr);
    let raf = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      done.current();
    };
    const end = () => finish();
    window.addEventListener('pointerdown', end, { capture: true });
    window.addEventListener('keydown', end, { capture: true });
    const pace = Math.max(0.4, speed); // a slower setting plays it slower, "fast" quicker
    const step = 1 / pace;
    let cancelled = false;

    const run = async () => {
      const rects = foundationRects(suits, W);
      const cw = rects[0]?.width ?? 110;
      const ch = rects[0]?.height ?? cw * deck.ratio;
      const faces = new Map<string, HTMLImageElement | null>();
      if (kind === 'cascade' || kind === 'spiral' || kind === 'hearts') {
        const wanted = kind === 'hearts' ? (['A', 'K', 'Q', 'J'] as const).flatMap((r) => (['H', 'S'] as Suit[]).map((s) => ({ suit: s, rank: r }))) : suits.flatMap((suit) => DOWN.map((rank) => ({ suit, rank })));
        await Promise.all(wanted.map(async (c) => faces.set(c.rank + c.suit, await loadImage(deck.faceSrc(c)))));
      }
      if (cancelled) return;
      const drawCard = (img: HTMLImageElement | null | undefined, x: number, y: number, w: number, h: number, c?: CardFace) => {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, w * 0.06);
        ctx.fill();
        ctx.stroke();
        if (img) ctx.drawImage(img, x, y, w, h);
        else if (c) {
          ctx.fillStyle = SUIT_COLOURS[c.suit];
          ctx.font = `${w * 0.5}px serif`;
          ctx.textAlign = 'center';
          ctx.fillText(GLYPH[c.suit], x + w / 2, y + h * 0.62);
        }
      };

      if (kind === 'cascade') {
        // One card at a time from each pile in turn, King first; trails stay on screen.
        const queue = DOWN.flatMap((rank) => suits.map((suit, i) => ({ c: { suit, rank }, r: rects[i]! })));
        // A new card sets off every ~0.3 s; each bounces along until it leaves the screen.
        type Flyer = { c: CardFace; x: number; y: number; vx: number; vy: number };
        const flying: Flyer[] = [];
        const floor = H;
        let lastLaunch = -Infinity;
        const tick = (now: number) => {
          if (queue.length && now - lastLaunch > 300 * step) {
            lastLaunch = now;
            const next = queue.shift()!;
            const dir = Math.random() < 0.5 ? -1 : 1;
            flying.push({ c: next.c, x: next.r.x, y: next.r.y, vx: dir * (4 + Math.random() * 6), vy: -Math.random() * 10 });
          }
          for (let i = flying.length - 1; i >= 0; i--) {
            const f = flying[i]!;
            for (let k = 0; k < 3; k++) {
              f.vy += 0.6 * step * step;
              f.x += f.vx * step;
              f.y += f.vy * step;
              if (f.y + ch > floor) {
                f.y = floor - ch;
                f.vy = -f.vy * 0.8;
              }
              drawCard(faces.get(f.c.rank + f.c.suit), f.x, f.y, cw, ch, f.c);
            }
            if (f.x < -cw || f.x > W) flying.splice(i, 1);
          }
          if (!queue.length && !flying.length) return finish();
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return;
      }

      if (kind === 'spiral') {
        // Every card flies from its foundation to a place on a turning wheel, then the wheel opens out.
        const all = suits.flatMap((suit, i) => DOWN.map((rank, j) => ({ c: { suit, rank }, r: rects[i]!, j })));
        const n = all.length;
        const cx = W / 2;
        const cy = H / 2 + 20;
        const R = Math.min(W, H) * 0.3;
        const t0 = performance.now();
        const total = 7000 * step;
        const tick = (now: number) => {
          const t = (now - t0) / total;
          if (t >= 1) return finish();
          ctx.clearRect(0, 0, W, H);
          all.forEach((p, k) => {
            const delay = (k / n) * 0.35;
            const local = Math.min(1, Math.max(0, (t - delay) / 0.25));
            const e = 1 - (1 - local) ** 3;
            const spin = t * Math.PI * 2.2;
            const a = (k / n) * Math.PI * 2 + spin;
            const open = t > 0.7 ? ((t - 0.7) / 0.3) ** 2 * Math.max(W, H) : 0;
            const tx = cx + Math.cos(a) * (R + open);
            const ty = cy + Math.sin(a) * (R + open);
            const x = p.r.x + cw / 2 + (tx - p.r.x - cw / 2) * e;
            const y = p.r.y + ch / 2 + (ty - p.r.y - ch / 2) * e;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(e * (a + Math.PI / 2));
            const s = 0.55 + 0.45 * (1 - e * 0.3);
            drawCard(faces.get(p.c.rank + p.c.suit), (-cw * s) / 2, (-ch * s) / 2, cw * s, ch * s, p.c);
            ctx.restore();
          });
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return;
      }

      if (kind === 'fireworks') {
        type Spark = { x: number; y: number; vx: number; vy: number; life: number; suit: Suit; size: number };
        type Rocket = { x: number; y: number; vy: number; burstAt: number; suit: Suit };
        const sparks: Spark[] = [];
        const rockets: Rocket[] = [];
        const allSuits: Suit[] = ['S', 'H', 'D', 'C'];
        const bright: Record<Suit, string> = { S: '#9fd3ff', C: '#b4f0a0', H: '#ff6b6b', D: '#ffc928' };
        let launched = 0;
        let last = 0;
        const t0 = performance.now();
        const tick = (now: number) => {
          const t = now - t0;
          if (launched < 12 && t - last > 420 * step) {
            last = t;
            launched++;
            rockets.push({ x: W * (0.15 + Math.random() * 0.7), y: H, vy: -(11 + Math.random() * 4), burstAt: H * (0.18 + Math.random() * 0.3), suit: allSuits[launched % 4]! });
          }
          ctx.globalCompositeOperation = 'destination-out';
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(0, 0, W, H);
          ctx.globalCompositeOperation = 'source-over';
          for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i]!;
            r.y += r.vy * step;
            r.vy += 0.12 * step;
            ctx.fillStyle = '#fff6d0';
            ctx.beginPath();
            ctx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
            ctx.fill();
            if (r.y <= r.burstAt || r.vy >= 0) {
              rockets.splice(i, 1);
              for (let k = 0; k < 34; k++) {
                const a = (k / 34) * Math.PI * 2;
                const v = 3 + Math.random() * 3.5;
                sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, suit: r.suit, size: 14 + Math.random() * 10 });
              }
            }
          }
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let i = sparks.length - 1; i >= 0; i--) {
            const p = sparks[i]!;
            p.x += p.vx * step;
            p.y += p.vy * step;
            p.vy += 0.07 * step;
            p.vx *= 0.985;
            p.life -= 0.011 * step;
            if (p.life <= 0) {
              sparks.splice(i, 1);
              continue;
            }
            ctx.globalAlpha = Math.min(1, p.life * 1.4);
            ctx.fillStyle = bright[p.suit];
            ctx.font = `${p.size}px serif`;
            ctx.fillText(GLYPH[p.suit], p.x, p.y);
          }
          ctx.globalAlpha = 1;
          if (launched >= 12 && rockets.length === 0 && sparks.length === 0) return finish();
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return;
      }

      // Hearts: a gentle fall of hearts, with the court cards of hearts and the Q♠ fluttering among them.
      type Flake = { x: number; y: number; vy: number; sway: number; phase: number; spin: number; rot: number; size: number; card?: string; colour: string };
      const flakes: Flake[] = [];
      const colours = ['#e0352b', '#ff6b6b', '#ff9aa2', '#c2185b', '#ffffff'];
      const cards = [...faces.keys()];
      const t0 = performance.now();
      const total = 6500 * step;
      const tick = (now: number) => {
        const t = now - t0;
        if (t < total - 2500 * step) {
          for (let k = 0; k < 3; k++) {
            const isCard = Math.random() < 0.06;
            flakes.push({
              x: Math.random() * W, y: -60, vy: 1.4 + Math.random() * 2.2, sway: 20 + Math.random() * 40, phase: Math.random() * 6.3,
              spin: (Math.random() - 0.5) * 0.06, rot: Math.random() * 6.3, size: 14 + Math.random() * 18,
              card: isCard ? cards[Math.floor(Math.random() * cards.length)] : undefined, colour: colours[Math.floor(Math.random() * colours.length)]!,
            });
          }
        }
        ctx.clearRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = flakes.length - 1; i >= 0; i--) {
          const f = flakes[i]!;
          f.y += f.vy * step;
          f.rot += f.spin * step;
          if (f.y > H + 80) {
            flakes.splice(i, 1);
            continue;
          }
          const x = f.x + Math.sin(f.phase + f.y / 60) * f.sway;
          ctx.save();
          ctx.translate(x, f.y);
          ctx.rotate(f.rot);
          if (f.card) {
            const w = 56;
            drawCard(faces.get(f.card), -w / 2, (-w * deck.ratio) / 2, w, w * deck.ratio);
          } else {
            ctx.fillStyle = f.colour;
            ctx.font = `${f.size}px serif`;
            ctx.fillText('♥', 0, 0);
          }
          ctx.restore();
        }
        if (t >= total && flakes.length === 0) return finish();
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    void run();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', end, { capture: true });
      window.removeEventListener('keydown', end, { capture: true });
    };
    // Starts once per win.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={canvas} style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 4000, pointerEvents: 'none' }} aria-hidden="true" />;
}
