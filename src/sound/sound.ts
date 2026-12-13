/**
 * Card sounds. Each sound name maps to one or more recordings (a random one plays each time,
 * so repeated moves don't sound mechanical). The mapping lives in public/sounds/sounds.json,
 * so recordings can be swapped without touching code. A name with no recordings is silent.
 */
export type SoundName =
  | 'pick' // a card is picked up
  | 'place' // a card lands on a pile
  | 'draw' // a card turns over from the stock
  | 'flip' // a face-down card is revealed
  | 'deal' // one card of a deal
  | 'shuffle' // a new game
  | 'home' // a card goes to a foundation
  | 'reset' // the waste goes back to the stock
  | 'invalid' // a move that isn't allowed
  | 'stuck' // no more moves
  | 'win' // the game is won
  | 'trick' // Hearts: a trick is gathered
  | 'queen' // Hearts: the Q♠ is played
  | 'moon' // Hearts: someone shoots the moon
  | 'knock'; // Nomination Whist: a knock on the table before the bids are shown

type Manifest = Partial<Record<SoundName, string[]>> & { gain?: Partial<Record<SoundName, number>> };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let volume = 0.7;
let manifest: Manifest | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
const lastPlayed = new Map<SoundName, number>();
const timers = new Set<number>();

const BASE = `${import.meta.env.BASE_URL}sounds/`;

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function load(file: string): Promise<AudioBuffer | null> {
  let p = buffers.get(file);
  if (!p) {
    p = fetch(BASE + file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((data) => audio()!.decodeAudioData(data))
      .catch(() => null);
    buffers.set(file, p);
  }
  return p;
}

async function getManifest(): Promise<Manifest> {
  if (!manifest) {
    manifest = await fetch(`${BASE}sounds.json`)
      .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : {}))
      .catch(() => ({}));
  }
  return manifest;
}

/** Called by the settings provider whenever the sound options change. */
export function configureSound(on: boolean, vol0to100: number) {
  enabled = on;
  volume = Math.max(0, Math.min(1, vol0to100 / 100));
  if (master) master.gain.value = volume;
  if (!on) cancelSounds();
}

/** Fetch and decode every recording ahead of time, so the first play isn't late. */
export async function preloadSounds() {
  if (!audio()) return;
  const m = await getManifest();
  for (const [k, files] of Object.entries(m)) if (k !== 'gain') for (const f of files as string[]) void load(f);
}

/** Play a sound now, or after `delayMs`. The same sound is not repeated within 40 ms. */
export function playSound(name: SoundName, delayMs = 0) {
  if (!enabled || volume === 0) return;
  if (delayMs > 0) {
    const t = window.setTimeout(() => {
      timers.delete(t);
      playSound(name);
    }, delayMs);
    timers.add(t);
    return;
  }
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? 0) < 40) return;
  lastPlayed.set(name, now);
  void (async () => {
    const ac = audio();
    if (!ac || !master) return;
    const m = await getManifest();
    const files = m[name];
    if (!files?.length) return;
    const buf = await load(files[Math.floor(Math.random() * files.length)]!);
    if (!buf || !enabled) return;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.96 + Math.random() * 0.08; // a little natural variation
    const g = ac.createGain();
    g.gain.value = m.gain?.[name] ?? 1;
    src.connect(g).connect(master);
    src.start();
  })();
}

/** Drop sounds still waiting to play (a skipped animation, a new game). */
export function cancelSounds() {
  for (const t of timers) window.clearTimeout(t);
  timers.clear();
}
