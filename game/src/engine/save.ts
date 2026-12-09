import type { CardId, ToyId } from './types';

/** То, что игрок уже понял про игрушек и игру. Сохраняется между делами. */
export interface Knowledge {
  /** Закреплённые на картах отметки: как игрушка реагирует на карту. */
  marks: Partial<Record<ToyId, Partial<Record<CardId, { kind: 'love' | 'hate'; note: string }>>>>;
  /** Какие механики уже пройдены один раз: после этого их можно пропускать. */
  done: { intro: boolean; inspect: boolean; talk: boolean };
  /** Шаг обучения действиями; TUTOR_DONE — пройдено или пропущено. */
  tutor: number;
  gifts: CardId[];
  solvedVariants: string[];
}

const KEY = 'chai-i-alibi:v1';
export const TUTOR_DONE = 99;

export function emptyKnowledge(): Knowledge {
  return { marks: {}, done: { intro: false, inspect: false, talk: false }, tutor: 0, gifts: [], solvedVariants: [] };
}

export function loadKnowledge(): Knowledge {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyKnowledge();
    const saved = JSON.parse(raw) as Partial<Knowledge>;
    const empty = emptyKnowledge();
    return { ...empty, ...saved, done: { ...empty.done, ...saved.done } };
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
