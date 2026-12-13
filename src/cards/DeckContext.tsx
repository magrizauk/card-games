import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BUILT_IN_DECKS, type DeckPack, faceUrl, hasBacks, hasFaces, loadBuiltIn } from './deckPack';
import { deleteUserPack, importFolder, importZip, type ImportResult, loadUserPacks } from './deckStore';
import type { CardFace } from './types';

export type DeckChoice = { faces: string; backDeck: string; back: string };
const DEFAULT_CHOICE: DeckChoice = { faces: 'vector', backDeck: 'modern', back: 'ocean' };
const KEY = 'card-games.deck';
/** Bumped when the default fronts change, so a saved choice of the old default moves to the new one once. */
const DEFAULTS_VERSION = 2;

type DeckApi = {
  ready: boolean;
  packs: DeckPack[];
  choice: DeckChoice;
  setChoice(c: Partial<DeckChoice>): void;
  /** Height / width of the chosen face deck. */
  ratio: number;
  faceSrc(card: CardFace): string;
  backSrc: string;
  importZip(f: File): Promise<ImportResult>;
  importFolder(f: FileList): Promise<ImportResult>;
  remove(id: string): Promise<void>;
};

const Ctx = createContext<DeckApi | null>(null);

function readChoice(): DeckChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<DeckChoice> & { v?: number };
    // Version 2 made Vector Cards the default fronts; move anyone still on the old default (Classic).
    if ((saved.v ?? 1) < 2 && saved.faces === 'classic') saved.faces = DEFAULT_CHOICE.faces;
    delete saved.v;
    return { ...DEFAULT_CHOICE, ...saved };
  } catch {
    return DEFAULT_CHOICE;
  }
}

export function DeckProvider({ children }: { children: ReactNode }) {
  const [packs, setPacks] = useState<DeckPack[]>([]);
  const [ready, setReady] = useState(false);
  const [choice, setChoiceState] = useState<DeckChoice>(readChoice);

  const reload = useCallback(async () => {
    const builtIn = await Promise.all(BUILT_IN_DECKS.map(loadBuiltIn));
    let user: DeckPack[] = [];
    try {
      user = await loadUserPacks();
    } catch {
      /* IndexedDB unavailable: built-in decks only */
    }
    setPacks([...builtIn, ...user]);
    setReady(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const setChoice = useCallback((c: Partial<DeckChoice>) => {
    setChoiceState((prev) => {
      const next = { ...prev, ...c };
      localStorage.setItem(KEY, JSON.stringify({ ...next, v: DEFAULTS_VERSION }));
      return next;
    });
  }, []);

  const api = useMemo<DeckApi>(() => {
    const byId = (id: string) => packs.find((p) => p.manifest.id === id);
    const facePack = (byId(choice.faces) && hasFaces(byId(choice.faces)!.manifest) ? byId(choice.faces) : undefined) ?? packs.find((p) => hasFaces(p.manifest));
    const backPack = (byId(choice.backDeck) && hasBacks(byId(choice.backDeck)!.manifest) ? byId(choice.backDeck) : undefined) ?? packs.find((p) => hasBacks(p.manifest));
    const back = backPack?.manifest.backs?.find((b) => b.id === choice.back) ?? backPack?.manifest.backs?.[0];
    const reserved = new Set<string>(BUILT_IN_DECKS);
    const after = async (r: ImportResult) => {
      if (r.ok) await reload();
      return r;
    };
    return {
      ready,
      packs,
      choice,
      setChoice,
      ratio: facePack ? facePack.manifest.height / facePack.manifest.width : 1.447,
      faceSrc: (card) => (facePack && faceUrl(facePack, card)) || '',
      backSrc: backPack && back ? backPack.url(back.file) : '',
      importZip: async (f) => after(await importZip(f, reserved)),
      importFolder: async (f) => after(await importFolder(f, reserved)),
      remove: async (id) => {
        await deleteUserPack(id);
        await reload();
      },
    };
  }, [packs, choice, ready, setChoice, reload]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useDeck(): DeckApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDeck outside DeckProvider');
  return v;
}
