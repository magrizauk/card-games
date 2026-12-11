import type { ReactNode } from 'react';
import styles from './Screen.module.css';

/** The screen's name; with onBack it is also the way back to the games (one button: icon and name). */
export function TopBar({ title, onBack, children }: { title: string; onBack?(): void; children?: ReactNode }) {
  return (
    <header className={styles.topbar}>
      {onBack ? (
        <button className={styles.back} onClick={onBack} aria-label={`${title}: back to games`} title="Back to games (Esc)">
          <svg className={styles.backIcon} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <h1 className={styles.title}>{title}</h1>
        </button>
      ) : (
        <h1 className={styles.title}>{title}</h1>
      )}
      <div className={styles.actions}>{children}</div>
    </header>
  );
}
