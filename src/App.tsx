import { useState } from 'react';
import { DeckProvider, useDeck } from './cards/DeckContext';
import type { GameId } from './games/registry';
import { SolitaireScreen } from './games/solitaire/SolitaireScreen';
import { DecksScreen } from './shell/DecksScreen';
import { Launcher } from './shell/Launcher';

type Screen = { name: 'home' } | { name: 'game'; id: GameId } | { name: 'decks' };

function Screens() {
  const deck = useDeck();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const home = () => setScreen({ name: 'home' });
  if (!deck.ready) return null;
  if (screen.name === 'decks') return <DecksScreen onExit={home} />;
  if (screen.name === 'game' && screen.id !== 'hearts') return <SolitaireScreen key={screen.id} variant={screen.id} onExit={home} />;
  return <Launcher onOpen={(id) => setScreen({ name: 'game', id })} onDecks={() => setScreen({ name: 'decks' })} />;
}

export default function App() {
  return (
    <DeckProvider>
      <Screens />
    </DeckProvider>
  );
}
