import { useDeck } from '../cards/DeckContext';
import { GAMES, type GameId } from '../games/registry';
import styles from './Launcher.module.css';

export function Launcher({ onOpen, onDecks, onOptions, onStats, onAbout }: { onOpen(id: GameId): void; onDecks(): void; onOptions(): void; onStats(): void; onAbout(): void }) {
  const deck = useDeck();
  return (
    <div className={styles.home}>
      <header className={styles.header}>
        <h1>Card Games</h1>
        <div className={styles.buttons}>
          <button className={styles.decks} onClick={onDecks}>
            <img src={deck.backSrc} alt="" /> Card decks
          </button>
          <button className={styles.decks} onClick={onStats}>
            <span className={styles.gear} aria-hidden>📊</span> Statistics
          </button>
          <button className={styles.decks} onClick={onOptions}>
            <span className={styles.gear} aria-hidden>⚙</span> Options
          </button>
          <button className={styles.decks} onClick={onAbout}>
            <span className={styles.gear} aria-hidden>ⓘ</span> About
          </button>
        </div>
      </header>
      <main className={styles.grid}>
        {GAMES.map((g) => (
          <button key={g.id} className={styles.tile} disabled={!g.ready} onClick={() => onOpen(g.id)}>
            <div className={`${styles.art} felt`}>
              {g.preview.map((c, i) => (
                <img key={i} src={deck.faceSrc(c)} alt="" style={{ rotate: `${(i - 1) * 12}deg`, translate: `${(i - 1) * 34}px ${Math.abs(i - 1) * 8}px` }} />
              ))}
            </div>
            <div className={styles.text}>
              <h2>
                {g.name}
                {!g.ready && <span className={styles.badge}>Coming soon</span>}
              </h2>
              <p>{g.blurb}</p>
            </div>
          </button>
        ))}
      </main>
    </div>
  );
}
