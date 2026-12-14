import { ALL_RANKS, ALL_SUITS, type CardFace, faceCode } from './types';

/**
 * A deck pack is a folder (or .zip) of SVG files, with an optional `deck.json` manifest.
 * Without one, the manifest is worked out from the file names (see inferManifest).
 * A pack may provide faces, backs or both, so fronts and backs can be mixed freely.
 * See docs/deck-packs.md for the format.
 */
export type DeckManifest = {
  format: 1;
  id: string;
  name: string;
  author?: string;
  licence?: string;
  source?: string;
  /** Natural card size; only the ratio matters. */
  width: number;
  height: number;
  /** Either a path template using {code} (e.g. "faces/{code}.svg") or an explicit map of code → path. */
  faces?: string | Record<string, string>;
  jokers?: { red?: string; black?: string };
  backs?: { id: string; name: string; file: string }[];
};

/** A loaded pack: its manifest plus a way to turn a file path into a URL the page can show. */
export type DeckPack = {
  manifest: DeckManifest;
  builtIn: boolean;
  url(path: string): string;
};

export const FACE_CODES: readonly string[] = ALL_SUITS.flatMap((s) => ALL_RANKS.map((r) => faceCode({ suit: s, rank: r })));

export function facePath(m: DeckManifest, code: string): string | undefined {
  if (!m.faces) return undefined;
  if (typeof m.faces === 'string') return m.faces.replaceAll('{code}', code);
  return m.faces[code];
}

export const faceUrl = (pack: DeckPack, card: CardFace): string | undefined => {
  const p = facePath(pack.manifest, faceCode(card));
  return p === undefined ? undefined : pack.url(p);
};

export const hasFaces = (m: DeckManifest): boolean => m.faces !== undefined;
export const hasBacks = (m: DeckManifest): boolean => (m.backs?.length ?? 0) > 0;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isSafePath = (p: string): boolean => !p.startsWith('/') && !p.includes('..') && !p.includes(':') && p.toLowerCase().endsWith('.svg');

/**
 * Checks a manifest against the files in the pack. Returns a list of problems; empty means valid.
 * `files` is the set of paths in the pack (forward slashes, relative to deck.json).
 */
export function validateManifest(raw: unknown, files: ReadonlySet<string>): { manifest?: DeckManifest; problems: string[] } {
  const problems: string[] = [];
  if (!isObj(raw)) return { problems: ['deck.json is not a JSON object.'] };
  if (raw.format !== 1) problems.push('"format" must be 1.');
  if (!isStr(raw.id) || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(raw.id)) problems.push('"id" must be lower-case letters, digits and dashes.');
  if (!isStr(raw.name)) problems.push('"name" is required.');
  if (typeof raw.width !== 'number' || typeof raw.height !== 'number' || raw.width <= 0 || raw.height <= 0) {
    problems.push('"width" and "height" must be positive numbers.');
  }
  const need = (path: unknown, what: string) => {
    if (!isStr(path) || !isSafePath(path)) problems.push(`${what}: "${String(path)}" must be a relative path to an .svg file.`);
    else if (!files.has(path)) problems.push(`${what}: file "${path}" is missing.`);
  };
  if (raw.faces === undefined && raw.backs === undefined) problems.push('The pack needs "faces", "backs" or both.');
  if (raw.faces !== undefined) {
    if (!isStr(raw.faces) && !isObj(raw.faces)) problems.push('"faces" must be a path template or a map.');
    else for (const code of FACE_CODES) need(facePath(raw as DeckManifest, code), `Face ${code}`);
  }
  if (raw.jokers !== undefined) {
    if (!isObj(raw.jokers)) problems.push('"jokers" must be an object.');
    else for (const k of ['red', 'black'] as const) if (raw.jokers[k] !== undefined) need(raw.jokers[k], `Joker ${k}`);
  }
  if (raw.backs !== undefined) {
    if (!Array.isArray(raw.backs) || raw.backs.length === 0) problems.push('"backs" must be a non-empty list.');
    else
      raw.backs.forEach((b, i) => {
        if (!isObj(b) || !isStr(b.id) || !isStr(b.name)) problems.push(`Back ${i + 1} needs "id" and "name".`);
        else need(b.file, `Back "${b.name}"`);
      });
  }
  return problems.length ? { problems } : { manifest: raw as DeckManifest, problems };
}

const SUIT_WORDS: Record<string, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const RANK_WORDS: Record<string, string> = { A: 'ace', J: 'jack', Q: 'queen', K: 'king' };

/** "7H" → "7 of hearts", "QS" → "queen of spades". */
export const cardName = (code: string): string => {
  const r = code.slice(0, -1);
  return `${RANK_WORDS[r] ?? r} of ${SUIT_WORDS[code.slice(-1)]}`;
};

/** The card code a file name stands for, e.g. "as" → "AS", "TH" → "10H"; undefined if it is not a card name. */
export function cardCodeFromFileName(base: string): string | undefined {
  const m = /^(a|[2-9]|10|t|j|q|k)\s*([shdc])$/i.exec(base.trim());
  if (!m) return undefined;
  const r = m[1].toUpperCase();
  return (r === 'T' ? '10' : r) + m[2].toUpperCase();
}

/** Turns a folder or file name into a deck id: lower-case letters, digits and dashes. */
export const slugify = (name: string): string =>
  name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

const titleCase = (s: string): string => s.replace(/[-_]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Builds a manifest for a pack without a deck.json, from its file names alone:
 * fronts are named after their card (AS.svg, 10H.svg …) and backs start with "back" (back.svg, back-blue.svg)
 * or sit in a folder called "backs". `paths` are every file in the pack, SVG or not.
 */
export function inferManifest(
  paths: readonly string[],
  name: string,
  size: { width: number; height: number },
): { manifest?: DeckManifest; problems: string[] } {
  const svgs = paths.filter((p) => p.toLowerCase().endsWith('.svg') && isSafePath(p));
  const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.svg$/i, '');
  const faces: Record<string, string> = {};
  const backs: { id: string; name: string; file: string }[] = [];
  const problems: string[] = [];
  for (const p of [...svgs].sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }))) {
    const base = baseOf(p);
    const code = cardCodeFromFileName(base);
    if (code) {
      if (faces[code]) problems.push(`There are two pictures for the ${cardName(code)}: "${faces[code]}" and "${p}". Keep one.`);
      else faces[code] = p;
      continue;
    }
    const inBacksFolder = /(^|\/)backs?\/[^/]+$/i.test(p);
    if (/^backs?(\b|[-_\s\d]|$)/i.test(base) || inBacksFolder) {
      const label = titleCase(inBacksFolder && !/^backs?/i.test(base) ? base : base.replace(/^backs?[-_\s]*/i, '')) || 'Back';
      let id = slugify(label) || 'back';
      for (let n = 2; backs.some((b) => b.id === id); n++) id = `${slugify(label) || 'back'}-${n}`;
      backs.push({ id, name: label === 'Back' && backs.length ? `Back ${backs.length + 1}` : label, file: p });
    }
  }
  const found = Object.keys(faces).length;
  if (found > 0 && found < 52) {
    const missing = FACE_CODES.filter((c) => !faces[c]);
    const shown = missing.slice(0, 12).map((c) => `${c}.svg`).join(', ');
    problems.push(
      `Found ${found} of the 52 fronts. Missing: ${shown}${missing.length > 12 ? ` and ${missing.length - 12} more` : ''}.`,
    );
  }
  if (found === 0 && backs.length === 0) {
    const pictures = paths.filter((p) => /\.(png|jpe?g|gif|bmp|webp)$/i.test(p));
    if (svgs.length === 0 && pictures.length > 0) {
      problems.push(`The pictures are not SVG files (found "${baseOf(pictures[0]).slice(0, 40)}" and others). Save each card as .svg: most drawing programs offer it under Save as or Export.`);
    } else if (svgs.length === 0) {
      problems.push('There are no .svg pictures here. Each card must be its own .svg file.');
    } else {
      problems.push(
        `None of the ${svgs.length} .svg files has a name the app understands (for example "${baseOf(svgs[0])}.svg"). Name the fronts after their card, like AS.svg or 10H.svg, and the backs back.svg, back-blue.svg and so on.`,
      );
    }
  }
  if (problems.length) return { problems };
  const manifest: DeckManifest = { format: 1, id: slugify(name) || 'my-deck', name: name.trim() || 'My deck', ...size };
  if (found) manifest.faces = faces;
  if (backs.length) manifest.backs = backs;
  return validateManifest(manifest, new Set(svgs));
}

/** Reads a card's natural size from its SVG (viewBox, else width and height); a playing-card ratio if neither is there. */
export function svgSize(svg: string): { width: number; height: number } {
  const tag = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const vb = /viewBox\s*=\s*["']\s*([-\d.e]+)[\s,]+([-\d.e]+)[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(tag);
  if (vb && +vb[3] > 0 && +vb[4] > 0) return { width: +vb[3], height: +vb[4] };
  const w = parseFloat(/\swidth\s*=\s*["']([\d.]+)/i.exec(tag)?.[1] ?? '');
  const h = parseFloat(/\sheight\s*=\s*["']([\d.]+)/i.exec(tag)?.[1] ?? '');
  return w > 0 && h > 0 ? { width: w, height: h } : { width: 63, height: 88 };
}

/** Packs shipped with the app, served from /decks/<id>/. */
export const BUILT_IN_DECKS = ['vector', 'vector-bw', 'vector-grey', 'vector-inverted', 'vector-platinum', 'modern', 'vector-backs'] as const;

export async function loadBuiltIn(id: string): Promise<DeckPack> {
  const base = `${import.meta.env.BASE_URL}decks/${id}/`;
  const res = await fetch(`${base}deck.json`);
  const manifest = (await res.json()) as DeckManifest;
  return { manifest, builtIn: true, url: (p) => base + p };
}
