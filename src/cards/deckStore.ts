import { unzipSync } from 'fflate';
import { type DeckManifest, type DeckPack, inferManifest, slugify, svgSize, validateManifest } from './deckPack';

/**
 * User-made deck packs live in IndexedDB, so they work the same in the desktop app (WebView2)
 * and in a browser. SVGs are shown through <img>, which never runs scripts inside them.
 */
type StoredPack = { id: string; manifest: DeckManifest; files: Record<string, Blob> };

const DB = 'card-games';
const STORE = 'decks';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const urlCache = new Map<string, Map<string, string>>();

function toPack(p: StoredPack): DeckPack {
  let urls = urlCache.get(p.id);
  if (!urls) urlCache.set(p.id, (urls = new Map()));
  const cache = urls;
  return {
    manifest: p.manifest,
    builtIn: false,
    url(path) {
      let u = cache.get(path);
      if (!u) {
        const blob = p.files[path];
        u = blob ? URL.createObjectURL(blob) : '';
        cache.set(path, u);
      }
      return u;
    },
  };
}

export async function loadUserPacks(): Promise<DeckPack[]> {
  const all = await tx<StoredPack[]>('readonly', (s) => s.getAll());
  return all.map(toPack);
}

export async function deleteUserPack(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(id));
  const urls = urlCache.get(id);
  urls?.forEach((u) => u && URL.revokeObjectURL(u));
  urlCache.delete(id);
}

export type ImportResult = { ok: true; pack: DeckPack } | { ok: false; problems: string[] };

/** Builds a pack from path → bytes (zip) or path → File (folder), validates it and saves it. */
async function importFiles(entries: Map<string, Blob>, reserved: ReadonlySet<string>, name: string): Promise<ImportResult> {
  // Allow the pack to sit inside one top-level folder (common for zips).
  const manifestPath = [...entries.keys()].filter((p) => p === 'deck.json' || p.endsWith('/deck.json')).sort((a, b) => a.length - b.length)[0];
  if (!manifestPath) return importByFileNames(entries, reserved, name);
  const prefix = manifestPath.slice(0, -'deck.json'.length);
  const files: Record<string, Blob> = {};
  for (const [p, blob] of entries) {
    if (!p.startsWith(prefix) || p === manifestPath) continue;
    const rel = p.slice(prefix.length);
    if (rel.toLowerCase().endsWith('.svg')) files[rel] = new Blob([blob], { type: 'image/svg+xml' });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(await entries.get(manifestPath)!.text());
  } catch {
    return { ok: false, problems: ['deck.json is not valid JSON.'] };
  }
  const { manifest, problems } = validateManifest(raw, new Set(Object.keys(files)));
  if (!manifest) return { ok: false, problems };
  if (reserved.has(manifest.id)) return { ok: false, problems: [`"${manifest.id}" is the id of a built-in deck. Pick another id.`] };
  return save(manifest, files);
}

async function save(manifest: DeckManifest, files: Record<string, Blob>): Promise<ImportResult> {
  const stored: StoredPack = { id: manifest.id, manifest, files };
  await deleteUserPack(manifest.id); // replace an older version of the same pack
  await tx('readwrite', (s) => s.put(stored));
  return { ok: true, pack: toPack(stored) };
}

/** A pack with no deck.json: fronts and backs are found by their file names, and the folder's name names the deck. */
async function importByFileNames(entries: Map<string, Blob>, reserved: ReadonlySet<string>, name: string): Promise<ImportResult> {
  // Skip the hidden extras that Macs and some zip tools add.
  const paths = [...entries.keys()].filter((p) => !p.includes('__MACOSX/') && !/(^|\/)\./.test(p));
  const top = commonFolder(paths);
  const deckName = (top ?? name).replace(/[-_]+/g, ' ').trim() || 'My deck';
  const firstSvg = paths.filter((p) => p.toLowerCase().endsWith('.svg')).sort()[0];
  const size = firstSvg ? svgSize(await entries.get(firstSvg)!.text()) : { width: 63, height: 88 };
  const { manifest, problems } = inferManifest(paths, deckName, size);
  if (!manifest) return { ok: false, problems };
  // Never take a built-in deck's id: add a number instead.
  for (let n = 2; reserved.has(manifest.id); n++) manifest.id = `${slugify(deckName) || 'my-deck'}-${n}`;
  const files: Record<string, Blob> = {};
  for (const p of paths) if (p.toLowerCase().endsWith('.svg')) files[p] = new Blob([entries.get(p)!], { type: 'image/svg+xml' });
  return save(manifest, files);
}

/** The one folder every path sits in, if there is one. */
function commonFolder(paths: readonly string[]): string | undefined {
  const first = paths[0]?.split('/')[0];
  return first && paths.every((p) => p.startsWith(`${first}/`)) ? first : undefined;
}

export async function importZip(file: File, reserved: ReadonlySet<string>): Promise<ImportResult> {
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return { ok: false, problems: ['That file is not a readable .zip.'] };
  }
  const entries = new Map<string, Blob>();
  for (const [p, bytes] of Object.entries(unzipped)) if (!p.endsWith('/')) entries.set(p, new Blob([bytes as BlobPart]));
  return importFiles(entries, reserved, file.name.replace(/\.zip$/i, ''));
}

/** Files from <input type="file" webkitdirectory>, which carry webkitRelativePath. */
export async function importFolder(list: FileList, reserved: ReadonlySet<string>): Promise<ImportResult> {
  const entries = new Map<string, Blob>();
  for (const f of Array.from(list)) entries.set(f.webkitRelativePath || f.name, f);
  return importFiles(entries, reserved, 'My deck');
}
