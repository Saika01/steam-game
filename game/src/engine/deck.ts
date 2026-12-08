import type { CardId } from './types';
import { type Rng, shuffle } from './rng';

export const HAND_SIZE = 4;

export interface DeckState {
  draw: CardId[];
  hand: CardId[];
  discard: CardId[];
}

function refill(deck: DeckState, rng: Rng): void {
  while (deck.hand.length < HAND_SIZE) {
    if (deck.draw.length === 0) {
      if (deck.discard.length === 0) return;
      deck.draw = shuffle(deck.discard, rng);
      deck.discard = [];
    }
    deck.hand.push(deck.draw.pop()!);
  }
}

export function newDeck(cards: readonly CardId[], rng: Rng): DeckState {
  const deck: DeckState = { draw: shuffle(cards, rng), hand: [], discard: [] };
  refill(deck, rng);
  return deck;
}

/** Сыгранная карта уходит в сброс, на её место приходит новая. */
export function discardFromHand(prev: DeckState, index: number, rng: Rng): DeckState {
  const deck: DeckState = { draw: [...prev.draw], hand: [...prev.hand], discard: [...prev.discard] };
  const [card] = deck.hand.splice(index, 1);
  if (card) deck.discard.push(card);
  refill(deck, rng);
  return deck;
}
