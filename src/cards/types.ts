/** Shared card vocabulary used by every game and by deck packs. */
export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export type CardFace = { suit: Suit; rank: Rank };

export const ALL_SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];
export const ALL_RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** "AS", "10H", "QD": the key a deck pack uses for each face. */
export const faceCode = (c: CardFace): string => c.rank + c.suit;

export const SUIT_NAMES: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
export const RANK_NAMES: Record<Rank, string> = {
  A: 'Ace', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five', '6': 'Six', '7': 'Seven',
  '8': 'Eight', '9': 'Nine', '10': 'Ten', J: 'Jack', Q: 'Queen', K: 'King',
};
export const cardName = (c: CardFace): string => `${RANK_NAMES[c.rank]} of ${SUIT_NAMES[c.suit]}`;
