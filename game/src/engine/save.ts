import type { CardId, ToyId } from './types';

/** То, что игрок уже понял про игрушек и игру. Сохраняется между делами. */
export interface Knowledge {
  /** Закреплённые на картах отметки: как игрушка реагирует на карту. */
  marks: Partial<Record<ToyId, Partial<Record<CardId, { kind: 'love' | 'hate'; note: string }>>>>;
  /** Какие механики уже пройдены один раз: после этого их можно пропускать. */
  done: { inspect: boolean; talk: boolean };
  gifts: CardId[];
  solvedVariants: string[];
}

const KEY = 'chai-i-alibi:v1';

export function emptyKnowledge(): Knowledge {
  return { marks: {}, done: { inspect: false, talk: false }, gifts: [], solvedVariants: [] };
}

export function loadKnowledge(): Knowledge {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyKnowledge();
    return { ...emptyKnowledge(), ...(JSON.parse(raw) as Partial<Knowledge>) };
  } catch {
    return emptyKnowledge();
  }
}

export function saveKnowledge(k: Knowledge): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(k));
  } catch {
    // Хранилище может быть недоступно: игра работает и без сохранения.
  }
}

export function withMark(
  k: Knowledge,
  toy: ToyId,
  card: CardId,
  kind: 'love' | 'hate',
  note: string,
): Knowledge {
  return { ...k, marks: { ...k.marks, [toy]: { ...k.marks[toy], [card]: { kind, note } } } };
}
