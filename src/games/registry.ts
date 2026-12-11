import type { CardFace } from '../cards/types';

/** Every game the launcher shows. Add new games here. */
export type GameId = 'freecell' | 'spider' | 'hearts' | 'klondike';
export type GameInfo = { id: GameId; name: string; blurb: string; ready: boolean; preview: CardFace[] };

export const GAMES: GameInfo[] = [
  { id: 'freecell', name: 'FreeCell', blurb: 'Almost every deal can be won. Use the four free cells to rebuild each suit.', ready: true, preview: [{ rank: 'K', suit: 'H' }, { rank: 'Q', suit: 'S' }, { rank: 'J', suit: 'D' }] },
  { id: 'spider', name: 'Spider', blurb: 'Build runs from King to Ace with two decks. Choose 1, 2 or 4 suits.', ready: true, preview: [{ rank: 'K', suit: 'S' }, { rank: 'Q', suit: 'S' }, { rank: 'J', suit: 'S' }] },
  { id: 'hearts', name: 'Hearts', blurb: 'Avoid hearts and the Queen of Spades, or shoot the moon. Three computer players.', ready: false, preview: [{ rank: 'Q', suit: 'S' }, { rank: 'A', suit: 'H' }, { rank: '2', suit: 'C' }] },
  { id: 'klondike', name: 'Solitaire', blurb: 'The classic. Draw one or three cards from the stock.', ready: true, preview: [{ rank: 'A', suit: 'S' }, { rank: 'K', suit: 'D' }, { rank: '7', suit: 'C' }] },
];
