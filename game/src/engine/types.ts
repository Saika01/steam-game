/** Насколько игрушка оттаяла: 0 — стесняется, 1 — оттаивает, 2 — доверяет. Вниз не идёт никогда. */
export type Mood = 0 | 1 | 2;

export type ToyId = 'fufu' | 'colonel' | 'tuk' | 'oneear' | 'bul' | 'gear';

/** Карты колоды. Улики — не карты колоды, они лежат отдельно. */
export type CardId = 'squint' | 'lens' | 'gotcha' | 'tea' | 'joke' | 'blanket' | 'cookie' | 'compliment' | 'whistle' | 'carrot';

export const GIRL_CARDS: readonly CardId[] = ['squint', 'lens', 'gotcha'];
/** Карты, которым нужна выбранная тема. */
export const TOPIC_CARDS: readonly CardId[] = ['squint', 'lens'];
export const MOM_CARDS: readonly CardId[] = ['tea', 'joke', 'blanket', 'cookie', 'compliment', 'whistle', 'carrot'];

export interface Fact {
  id: string;
  text: string;
}

export interface Topic {
  id: string;
  title: string;
  simple: Fact;
  deep: Fact;
  /** В этой теме лежит постоянный секрет игрушки. */
  secret?: boolean;
  /** Любимая тема: вопрос о ней помогает игрушке оттаять. */
  favorite?: boolean;
  /** Как игрушка уходит от ответа, пока не готова рассказать. */
  dodge?: string;
  /** Место в вагоне, куда стоит заглянуть после разговора на эту тему. */
  lead?: string;
  /** Для темы с секретом: улики, которые не сходятся с простым фактом. Ими игрушку ловят на слове. */
  caughtBy?: string[];
}

/** То, о чём игрушка пробалтывается за чаем: куда заглянуть или что любит сосед. */
export interface Hint {
  text: string;
  /** Открывает место для осмотра. */
  spot?: string;
  /** Закрепляет на карте нрав другой игрушки. */
  mark?: { toy: ToyId; card: CardId; kind: 'love' | 'hate' };
}

export interface ToyInCase {
  toy: ToyId;
  topics: Topic[];
  /** О чём игрушка пробалтывается, по порядку. */
  hints: Hint[];
}

export interface Clue {
  id: string;
  title: string;
  text: string;
  /** К каким темам каких игрушек улика «к месту». */
  fits: { toy: ToyId; topic: string }[];
}

export interface Spot {
  id: string;
  title: string;
  /** Место видно с самого начала. Остальные открываются из разговоров. */
  open?: boolean;
  clueId?: string;
  /** Что видно, если улики тут нет. */
  emptyText?: string;
}

export interface Variant {
  id: 'A' | 'B';
  culprit: ToyId;
  /** Факты, которые годятся как мотив в выводе. */
  motiveFacts: string[];
  /** Улики, которые годятся как доказательство в выводе. */
  proofClues: string[];
  /** Две главные улики: их выдаёт кнопка «Пропустить» в осмотре. */
  keyClues: [string, string];
  /** Что случилось на самом деле — для итогов дела. */
  truth: string;
  spots: Spot[];
  clues: Clue[];
  toys: ToyInCase[];
}

export interface CaseDef {
  id: string;
  title: string;
  region: string;
  intro: string;
  victim: ToyId;
  /** Отзвук настоящего мира. */
  echo: string;
  startDeck: CardId[];
  variants: Variant[];
}

/**
 * Нрав игрушки: постоянная реакция на карты.
 * Любимая карта действует вдвойне, нелюбимая просто не срабатывает — никто не обижается.
 */
export interface Temper {
  love: Partial<Record<CardId, string>>;
  hate: Partial<Record<CardId, string>>;
}

export interface TalkState {
  toy: ToyId;
  mood: Mood;
  /** Сколько фактов открыто в теме: 0, 1 (простой) или 2 (оба). */
  revealed: Record<string, number>;
  /** Что показала Лупа: есть ли в теме секрет. */
  lensed: Record<string, boolean>;
  /** Темы, где игрушка ушла от ответа: значит, ей нужно оттаять ещё. */
  dodged: string[];
  /** Темы, которые оказались любимыми. */
  fav: string[];
  /** Мамины карты, уже сыгранные за этот подход: второй раз за подход не действуют. */
  used: CardId[];
  /** Сколько ходов осталось в этом подходе. */
  left: number;
  /** За этот подход игрушка уже оттаяла на ступень: больше за одну беседу не выйдет. */
  warmed: boolean;
  /** Сколько раз игрушка уже проболталась. */
  hints: number;
  /** Игрушку поймали на слове: секрет она расскажет, как только начнёт доверять. */
  caught: boolean;
}

export type TalkEvent =
  | { type: 'fact'; fact: Fact; secret: boolean }
  | { type: 'mood'; from: Mood; to: Mood }
  | { type: 'lens'; topic: string; hasSecret: boolean }
  | { type: 'fav'; topic: string }
  | { type: 'dodge'; topic: string; text: string; need: Mood; catchOnly?: boolean }
  | { type: 'caught'; topic: string; trusts: boolean }
  | { type: 'bonus'; text: string }
  | { type: 'hint'; hint: Hint }
  | { type: 'lead'; spot: string }
  | { type: 'miss' }
  | { type: 'noeffect'; reason: string }
  | { type: 'learn'; card: CardId; kind: 'love' | 'hate'; note: string };

export type Play =
  | { kind: 'card'; card: CardId; topic?: string }
  | { kind: 'clue'; clue: string; topic: string }
  /** «А вот и нет!»: слова игрушки и улика, которая с ними не сходится. */
  | { kind: 'catch'; fact: string; clue: string };
