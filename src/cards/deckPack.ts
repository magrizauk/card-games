import { ALL_RANKS, ALL_SUITS, type CardFace, faceCode } from './types';

/**
 * A deck pack is a folder (or .zip) with a `deck.json` manifest and SVG files.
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

/** Packs shipped with the app, served from /decks/<id>/. */
export const BUILT_IN_DECKS = ['vector', 'vector-bw', 'vector-grey', 'vector-inverted', 'vector-platinum', 'modern', 'vector-backs'] as const;

export async function loadBuiltIn(id: string): Promise<DeckPack> {
  const base = `${import.meta.env.BASE_URL}decks/${id}/`;
  const res = await fetch(`${base}deck.json`);
  const manifest = (await res.json()) as DeckManifest;
  return { manifest, builtIn: true, url: (p) => base + p };
}
