import { StatsPanel } from './StatsPanel';
import { TopBar } from './TopBar';
import screen from './Screen.module.css';

export function StatsScreen({ onExit }: { onExit(): void }) {
  return (
    <div className={screen.screen}>
      <TopBar title="Statistics" onBack={onExit} />
      <div style={{ flex: 1, overflow: 'auto', padding: '24px 40px', maxWidth: 900 }}>
        <StatsPanel />
      </div>
    </div>
  );
}
