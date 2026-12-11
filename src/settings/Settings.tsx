import { configureSound, preloadSounds } from '../sound/sound';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/** Everything on the Options screen. Saved in localStorage; add new options with a default here. */
export type Settings = {
  animation: 'off' | 'fast' | 'normal' | 'slow';
  sound: boolean;
  volume: number; // 0–100
  theme: 'system' | 'light' | 'dark';
  table: 'green' | 'blue' | 'red' | 'charcoal';
  clickToMove: 'select' | 'auto';
  /** classic: FreeCell sends the card to a free cell, the other games to the best place. */
  doubleClick: 'off' | 'best' | 'classic';
};

export const DEFAULT_SETTINGS: Settings = {
  animation: 'normal',
  sound: true,
  volume: 70,
  theme: 'system',
  table: 'green',
  clickToMove: 'select',
  doubleClick: 'classic',
};

/** How much longer (or shorter) animations take than the normal speed. 0 turns them off. */
export const ANIMATION_SCALE: Record<Settings['animation'], number> = { off: 0, fast: 0.6, normal: 1, slow: 1.6 };

const KEY = 'card-games.settings';

function read(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings> & { doubleClickToCell?: boolean };
    if (raw.doubleClick === undefined && raw.doubleClickToCell === false) raw.doubleClick = 'best';
    delete raw.doubleClickToCell;
    return { ...DEFAULT_SETTINGS, ...raw };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

type Api = { settings: Settings; update(s: Partial<Settings>): void; reset(): void };
const Ctx = createContext<Api | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, set] = useState<Settings>(read);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(settings));
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.dataset.table = settings.table;
  }, [settings]);

  useEffect(() => configureSound(settings.sound, settings.volume), [settings.sound, settings.volume]);
  // Browsers only allow sound after the first click or key press.
  useEffect(() => {
    const unlock = () => void preloadSounds();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const update = useCallback((s: Partial<Settings>) => set((prev) => ({ ...prev, ...s })), []);
  const reset = useCallback(() => set(DEFAULT_SETTINGS), []);
  const api = useMemo(() => ({ settings, update, reset }), [settings, update, reset]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useSettings(): Api {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSettings outside SettingsProvider');
  return v;
}
