import type { ReactNode } from 'react';
import styles from './Screen.module.css';

export function TopBar({ title, onBack, children }: { title: string; onBack?(): void; children?: ReactNode }) {
  return (
    <header className={styles.topbar}>
      {onBack && (
        <button className={styles.back} onClick={onBack} aria-label="Back to games" title="Back to games (Esc)">
          ←
        </button>
      )}
      <h1 className={styles.title}>{title}</h1>
      <div className={styles.actions}>{children}</div>
    </header>
  );
}
