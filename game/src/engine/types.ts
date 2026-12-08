/** Настроение игрушки: 0 — дуется, 1 — стесняется, 2 — болтает. */
export type Mood = 0 | 1 | 2;

export type ToyId = 'fufu' | 'colonel' | 'tuk' | 'oneear' | 'bul' | 'gear';

/** Карты колоды. Улики — не карты колоды, они лежат отдельно. */
export type CardId = 'squint' | 'lens' | 'tea' | 'joke' | 'blanket' | 'cookie';

export const GIRL_CARDS: readonly CardId[] = ['squint', 'lens'];
export const MOM_CARDS: readonly CardId[] = ['tea', 'joke', 'blanket', 'cookie'];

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
}

export interface ToyInCase {
  toy: ToyId;
  topics: Topic[];
  /** Сплетня про другого пассажира: выдаётся после удачной шутки. */
  gossip: string;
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

/** Нрав игрушки: постоянная реакция на карты. */
export interface Temper {
  love: Partial<Record<CardId, string>>;
  hate: Partial<Record<CardId, string>>;
  /** На сколько карта меняет настроение вместо обычного значения. */
  mood: Partial<Record<CardId, number>>;
  /** Прищур всегда стоит не меньше этого. */
  squintMin?: number;
  /** Печенье сразу поднимает до «болтает». */
  cookieMax?: boolean;
  /** Плед не действует. */
  blanketUseless?: boolean;
}

export interface TalkState {
  toy: ToyId;
  mood: Mood;
  /** Сколько фактов открыто в теме: 0, 1 (простой) или 2 (оба). */
  revealed: Record<string, number>;
  /** Что показала Лупа: есть ли в теме секрет. */
  lensed: Record<string, boolean>;
  /** Темы, которые оказались больными. */
  sore: string[];
  last: CardId | 'clue' | null;
  blanket: boolean;
  gossipGiven: boolean;
}

export type TalkEvent =
  | { type: 'fact'; fact: Fact; secret: boolean }
  | { type: 'mood'; from: Mood; to: Mood }
  | { type: 'sulk' }
  | { type: 'lens'; topic: string; hasSecret: boolean }
  | { type: 'sore'; topic: string }
  | { type: 'gossip'; text: string }
  | { type: 'miss' }
  | { type: 'noeffect'; reason: string }
  | { type: 'blanket' }
  | { type: 'learn'; card: CardId; kind: 'love' | 'hate'; note: string };

export type Play =
  | { kind: 'card'; card: CardId; topic?: string }
  | { kind: 'clue'; clue: string; topic: string };
