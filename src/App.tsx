import { AboutScreen } from './shell/AboutScreen';
import { useState } from 'react';
import { DeckProvider, useDeck } from './cards/DeckContext';
import type { GameId } from './games/registry';
import { HeartsScreen } from './games/hearts/HeartsScreen';
import { WhistScreen } from './games/whist/WhistScreen';
import { SolitaireScreen } from './games/solitaire/SolitaireScreen';
import { DecksScreen } from './shell/DecksScreen';
import { Launcher } from './shell/Launcher';
import { OptionsScreen } from './shell/OptionsScreen';
import { StatsScreen } from './shell/StatsScreen';
import { SettingsProvider } from './settings/Settings';

type Screen = { name: 'home' } | { name: 'game'; id: GameId } | { name: 'decks' } | { name: 'options' } | { name: 'stats' } | { name: 'about' };

function Screens() {
  const deck = useDeck();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const home = () => setScreen({ name: 'home' });
  if (!deck.ready) return null;
  if (screen.name === 'decks') return <DecksScreen onExit={home} />;
  if (screen.name === 'options') return <OptionsScreen onExit={home} />;
  if (screen.name === 'stats') return <StatsScreen onExit={home} />;
  if (screen.name === 'about') return <AboutScreen onExit={home} />;
  if (screen.name === 'game' && screen.id === 'hearts') return <HeartsScreen onExit={home} />;
  if (screen.name === 'game' && screen.id === 'whist') return <WhistScreen onExit={home} />;
  if (screen.name === 'game' && screen.id !== 'hearts' && screen.id !== 'whist') return <SolitaireScreen key={screen.id} variant={screen.id} onExit={home} />;
  return <Launcher onOpen={(id) => setScreen({ name: 'game', id })} onDecks={() => setScreen({ name: 'decks' })} onOptions={() => setScreen({ name: 'options' })} onStats={() => setScreen({ name: 'stats' })} onAbout={() => setScreen({ name: 'about' })} />;
}

export default function App() {
  return (
    <SettingsProvider>
      <DeckProvider>
        <Screens />
      </DeckProvider>
    </SettingsProvider>
  );
}
