import { describe, expect, it } from 'vitest';
import { BUILT_IN_DECKS, validateManifest } from './deckPack';

// Every file under public/decks (only the names are used) and each pack's manifest.
const allFiles = Object.keys(import.meta.glob('/public/decks/**/*.svg'));
const manifests = import.meta.glob<unknown>('/public/decks/*/deck.json', { eager: true, import: 'default' });

describe('built-in deck packs', () => {
  for (const id of BUILT_IN_DECKS) {
    it(`${id} has a valid deck.json and every file it names`, () => {
      const prefix = `/public/decks/${id}/`;
      const files = new Set(allFiles.filter((f) => f.startsWith(prefix)).map((f) => f.slice(prefix.length)));
      const { manifest, problems } = validateManifest(manifests[`${prefix}deck.json`], files);
      expect(problems).toEqual([]);
      expect(manifest?.id).toBe(id);
    });
  }
});
