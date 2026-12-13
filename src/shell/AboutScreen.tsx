import type { ReactNode } from 'react';
import pkg from '../../package.json';
import { TopBar } from './TopBar';
import screen from './Screen.module.css';
import opt from './OptionsScreen.module.css';
import styles from './AboutScreen.module.css';

const REPO = 'https://github.com/magrizauk/card-games';

/** Opens a web page in the user's browser (the desktop app), or a new tab (the dev browser). */
async function openLink(url: string) {
  try {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

function Link({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        void openLink(href);
      }}
    >
      {children}
    </a>
  );
}

const CREDITS: { what: string; who: ReactNode; licence: string; file: string }[] = [
  {
    what: 'Card faces (Vector Cards)',
    who: (
      <>
        <Link href="https://totalnonsense.com/open-source-vector-playing-cards/">Vector Playing Cards 3.2</Link>, Copyright 2011, 2021
        – Chris Aguilar – conjurenation@gmail.com. Licensed under: LGPL 3.0 –{' '}
        <Link href="https://www.gnu.org/licenses/lgpl-3.0.html">https://www.gnu.org/licenses/lgpl-3.0.html</Link>. Jester Joker by John
        Merrill, coloured by Chris Aguilar.
      </>
    ),
    licence: 'GNU LGPL 3.0',
    file: 'LICENSES/Vector-Playing-Cards-LGPL-3.0.txt',
  },
  {
    what: 'Classic card faces',
    who: <><Link href="https://github.com/htdebeer/SVG-cards">SVG-cards</Link> by David Bellot and Huub de Beer</>,
    licence: 'GNU LGPL 2.1',
    file: 'LICENSES/SVG-cards-LGPL-2.1.txt',
  },
  {
    what: 'Solitaire rules engine (FreeCell, Spider, Solitaire)',
    who: <>Adapted from <Link href="https://github.com/ZoliQua/Solitaire-Game">Solitaire-Game</Link> by Zoltán Dul</>,
    licence: 'MIT',
    file: 'LICENSES/Solitaire-Game-MIT.txt',
  },
  {
    what: 'Card sounds',
    who: <><Link href="https://kenney.nl/assets/casino-audio">Casino Audio</Link> by Kenney</>,
    licence: 'CC0 (public domain)',
    file: 'public/sounds/LICENSE-Kenney-Casino-Audio.txt',
  },
  {
    what: 'App framework',
    who: <><Link href="https://tauri.app">Tauri</Link> and <Link href="https://react.dev">React</Link></>,
    licence: 'MIT / Apache 2.0',
    file: '',
  },
];

export function AboutScreen({ onExit }: { onExit(): void }) {
  return (
    <div className={screen.screen}>
      <TopBar title="About" onBack={onExit} />
      <div className={opt.body}>
        <section className={`${opt.card} ${styles.hero}`}>
          <img className={styles.icon} src="/app-icon.svg" alt="" />
          <div>
            <h2 className={styles.name}>Card Games</h2>
            <p className={styles.version}>Version {pkg.version}</p>
            <p className={styles.blurb}>FreeCell, Spider, Solitaire and Hearts, played the way the classic Windows games did.</p>
          </div>
        </section>

        <section className={opt.card}>
          <h2>Licence</h2>
          <p className={styles.text}>
            Card Games is free software: you can share it and change it under the terms of the{' '}
            <Link href="https://www.gnu.org/licenses/gpl-3.0.html">GNU General Public License</Link>, version 3 or later. It comes with no
            warranty. The source code is on <Link href={REPO}>GitHub</Link>.
          </p>
        </section>

        <section className={opt.card}>
          <h2>Made with</h2>
          {CREDITS.map((c) => (
            <div key={c.what} className={opt.row}>
              <div>
                <div className={opt.label}>{c.what}</div>
                <div className={opt.help}>{c.who}</div>
              </div>
              <div className={styles.licence}>
                {c.file ? <Link href={`${REPO}/blob/main/${c.file}`}>{c.licence}</Link> : c.licence}
              </div>
            </div>
          ))}
          <p className={`${opt.help} ${styles.note}`}>
            You may replace the card faces with your own deck pack (see Card decks), as the LGPL allows.
          </p>
        </section>
      </div>
    </div>
  );
}
