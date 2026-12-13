import type { ReactNode } from 'react';
import { hasFaces } from '../cards/deckPack';
import { useDeck } from '../cards/DeckContext';
import { type Settings, useSettings } from '../settings/Settings';
import { TopBar } from './TopBar';
import screen from './Screen.module.css';
import styles from './OptionsScreen.module.css';

function Choice<K extends keyof Settings>({ k, options }: { k: K; options: { value: Settings[K]; label: string }[] }) {
  const { settings, update } = useSettings();
  return (
    <div className={styles.segmented} role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={settings[k] === o.value}
          className={settings[k] === o.value ? styles.on : ''}
          onClick={() => update({ [k]: o.value } as Partial<Settings>)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div>
        <div className={styles.label}>{title}</div>
        {help && <div className={styles.help}>{help}</div>}
      </div>
      <div className={styles.control}>{children}</div>
    </div>
  );
}

const TABLES: { value: Settings['table']; label: string; color: string }[] = [
  { value: 'green', label: 'Green', color: '#1e7a4f' },
  { value: 'blue', label: 'Blue', color: '#1d5f9e' },
  { value: 'red', label: 'Red', color: '#8c2a2a' },
  { value: 'charcoal', label: 'Charcoal', color: '#3d434b' },
];

export function OptionsScreen({ onExit }: { onExit(): void }) {
  const { settings, update, reset } = useSettings();
  const deck = useDeck();
  const facePacks = deck.packs.filter((p) => hasFaces(p.manifest));
  const currentFaces = facePacks.some((p) => p.manifest.id === deck.choice.faces) ? deck.choice.faces : facePacks[0]?.manifest.id;
  return (
    <div className={screen.screen}>
      <TopBar title="Options" onBack={onExit}>
        <button className={screen.button} style={{ marginLeft: 'auto' }} onClick={reset}>
          Reset to defaults
        </button>
      </TopBar>
      <div className={styles.body}>
        <section className={styles.card}>
          <h2>Playing</h2>
          <Row title="Clicking a card" help="Select it and click where it should go, or move it straight to the best place.">
            <Choice k="clickToMove" options={[{ value: 'select', label: 'Select, then click' }, { value: 'auto', label: 'Move automatically' }]} />
          </Row>
          <Row title="Double-clicking a card" help="Windows style: in FreeCell the card goes to a free cell; in Spider and Solitaire it goes to the best place. In FreeCell and Solitaire, right-clicking the last card of a pile does the same.">
            <Choice k="doubleClick" options={[{ value: 'off', label: 'Off' }, { value: 'best', label: 'Best place' }, { value: 'classic', label: 'Windows style' }]} />
          </Row>
        </section>

        <section className={styles.card}>
          <h2>Animation and sound</h2>
          <Row title="Animation speed">
            <Choice k="animation" options={[{ value: 'off', label: 'Off' }, { value: 'fast', label: 'Fast' }, { value: 'normal', label: 'Normal' }, { value: 'slow', label: 'Slow' }]} />
          </Row>
          <Row title="Sound effects" help="Sounds are coming in a later update; your choice is saved now.">
            <Toggle on={settings.sound} set={(v) => update({ sound: v })} />
          </Row>
          <Row title="Volume">
            <input className={styles.slider} type="range" min={0} max={100} value={settings.volume} disabled={!settings.sound} onChange={(e) => update({ volume: Number(e.target.value) })} />
          </Row>
        </section>

        <section className={styles.card}>
          <h2>Appearance</h2>
          <Row title="Card fronts" help="Vector Playing Cards by Chris Aguilar. Backs, and decks you import, are in Card decks.">
            <div className={styles.segmented} role="radiogroup">
              {facePacks.map((p) => (
                <button
                  key={p.manifest.id}
                  role="radio"
                  aria-checked={currentFaces === p.manifest.id}
                  className={currentFaces === p.manifest.id ? styles.on : ''}
                  onClick={() => deck.setChoice({ faces: p.manifest.id })}
                >
                  {p.manifest.name}
                </button>
              ))}
            </div>
          </Row>
          <Row title="Theme" help="System follows your Windows light or dark mode.">
            <Choice k="theme" options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          </Row>
          <Row title="Table colour">
            <div className={styles.swatches}>
              {TABLES.map((t) => (
                <button key={t.value} title={t.label} aria-label={t.label} aria-pressed={settings.table === t.value} className={`${styles.swatch} ${settings.table === t.value ? styles.on : ''}`} style={{ background: t.color }} onClick={() => update({ table: t.value })} />
              ))}
            </div>
          </Row>
        </section>
      </div>
    </div>
  );
}

function Toggle({ on, set }: { on: boolean; set(v: boolean): void }) {
  return (
    <button role="switch" aria-checked={on} className={`${styles.toggle} ${on ? styles.on : ''}`} onClick={() => set(!on)}>
      <span />
    </button>
  );
}
