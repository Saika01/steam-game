import type { CardId, Clue, Mood, Play, TalkEvent, TalkState, Temper, ToyId, ToyInCase } from './types';
import { GIRL_CARDS } from './types';

export const MOOD_NAMES = ['дуется', 'стесняется', 'болтает'] as const;

/** Обычное действие маминых карт и Лупы на настроение. */
const BASE_MOOD: Record<CardId, number> = { squint: 0, lens: 0, tea: 1, joke: 1, blanket: 0, cookie: 2 };

export function newTalk(toy: ToyId): TalkState {
  return { toy, mood: 1, revealed: {}, lensed: {}, sore: [], last: null, blanket: false, gossipGiven: false };
}

function clampMood(n: number): Mood {
  return Math.max(0, Math.min(2, n)) as Mood;
}

function isGirlPlay(play: Play): boolean {
  return play.kind === 'clue' || GIRL_CARDS.includes(play.card);
}

/**
 * Сколько ступеней настроения стоит Прищур в этой теме прямо сейчас.
 * Пока игрушка болтает, обычный вопрос ничего не стоит; больная тема стоит две ступени;
 * второй Прищур подряд — на ступень дороже.
 */
/**
 * Цена Прищура, какой её видит игрок: без того, что он ещё не узнал.
 * Больная тема учитывается, только если её уже задели или нашли Лупой;
 * нрав игрушки — только если он уже закреплён на карте.
 */
export function visibleSquintCost(talk: TalkState, temper: Temper, topicId: string, knowsTemper: boolean): number {
  if (talk.blanket) return 0;
  let cost = talk.mood === 2 ? 0 : 1;
  if (talk.sore.includes(topicId) || talk.lensed[topicId]) cost = 2;
  if (talk.last === 'squint') cost += 1;
  if (knowsTemper && temper.squintMin) cost = Math.max(cost, temper.squintMin);
  return cost;
}

export function squintCost(talk: TalkState, toyCase: ToyInCase, temper: Temper, topicId: string): number {
  if (talk.blanket) return 0;
  const topic = toyCase.topics.find((t) => t.id === topicId);
  let cost = talk.mood === 2 ? 0 : 1;
  if (topic?.secret) cost = 2;
  if (talk.last === 'squint') cost += 1;
  if (temper.squintMin) cost = Math.max(cost, temper.squintMin);
  return cost;
}

/** Почему ход сейчас нельзя сделать; null — можно. */
export function whyNot(talk: TalkState, toyCase: ToyInCase, play: Play): string | null {
  if (isGirlPlay(play) && talk.mood === 0) return 'Дуется и не слушает. Сначала её нужно развеселить.';
  if (play.kind === 'card' && !GIRL_CARDS.includes(play.card)) return null;
  if (!play.topic) return 'Сначала выберите тему.';
  const topic = toyCase.topics.find((t) => t.id === play.topic);
  if (!topic) return 'Такой темы нет.';
  const shown = talk.revealed[topic.id] ?? 0;
  if (play.kind === 'card' && play.card === 'lens') {
    return topic.id in talk.lensed ? 'Эту тему уже разглядели.' : null;
  }
  if (shown >= 2) return 'В этой теме уже всё рассказано.';
  if (play.kind === 'card' && play.card === 'squint' && shown === 1 && talk.mood < 2) {
    return 'Дальше расскажет, только когда разболтается.';
  }
  return null;
}

export interface PlayResult {
  talk: TalkState;
  events: TalkEvent[];
}

/** Сыграть карту или улику. Состояние не меняется на месте — возвращается новое. */
export function playTalk(
  prev: TalkState,
  toyCase: ToyInCase,
  temper: Temper,
  clues: readonly Clue[],
  play: Play,
): PlayResult {
  const reason = whyNot(prev, toyCase, play);
  if (reason) return { talk: prev, events: [{ type: 'noeffect', reason }] };

  const talk: TalkState = { ...prev, revealed: { ...prev.revealed }, lensed: { ...prev.lensed }, sore: [...prev.sore] };
  const events: TalkEvent[] = [];

  const setMood = (to: number) => {
    const from = talk.mood;
    const next = clampMood(to);
    if (next === from) return;
    talk.mood = next;
    events.push({ type: 'mood', from, to: next });
    if (next === 0) events.push({ type: 'sulk' });
  };

  const learn = (card: CardId) => {
    if (temper.love[card]) events.push({ type: 'learn', card, kind: 'love', note: temper.love[card]! });
    if (temper.hate[card]) events.push({ type: 'learn', card, kind: 'hate', note: temper.hate[card]! });
  };

  const reveal = (topicId: string, upTo: number) => {
    const topic = toyCase.topics.find((t) => t.id === topicId)!;
    const shown = talk.revealed[topicId] ?? 0;
    if (shown < 1 && upTo >= 1) events.push({ type: 'fact', fact: topic.simple, secret: false });
    if (shown < 2 && upTo >= 2) events.push({ type: 'fact', fact: topic.deep, secret: !!topic.secret });
    talk.revealed[topicId] = Math.max(shown, upTo);
  };

  if (play.kind === 'clue') {
    const clue = clues.find((c) => c.id === play.clue);
    const fits = !!clue?.fits.some((f) => f.toy === talk.toy && f.topic === play.topic);
    if (fits) {
      reveal(play.topic, 2);
    } else {
      events.push({ type: 'miss' });
      if (!talk.blanket) setMood(talk.mood - 1);
    }
    talk.blanket = false;
    talk.last = 'clue';
    return { talk, events };
  }

  const card = play.card;
  switch (card) {
    case 'squint': {
      const topicId = play.topic!;
      const topic = toyCase.topics.find((t) => t.id === topicId)!;
      const cost = squintCost(talk, toyCase, temper, topicId);
      reveal(topicId, (talk.revealed[topicId] ?? 0) + 1);
      if (topic.secret && !talk.sore.includes(topicId)) {
        talk.sore.push(topicId);
        events.push({ type: 'sore', topic: topicId });
      }
      if (temper.squintMin) learn('squint');
      setMood(talk.mood - cost);
      talk.blanket = false;
      break;
    }
    case 'lens': {
      const topicId = play.topic!;
      const topic = toyCase.topics.find((t) => t.id === topicId)!;
      talk.lensed[topicId] = !!topic.secret;
      events.push({ type: 'lens', topic: topicId, hasSecret: !!topic.secret });
      learn('lens');
      if (!talk.blanket || (temper.mood.lens ?? 0) > 0) setMood(talk.mood + (temper.mood.lens ?? BASE_MOOD.lens));
      talk.blanket = false;
      break;
    }
    case 'tea': {
      if (talk.last === 'tea') {
        events.push({ type: 'noeffect', reason: 'Чашка и так полная.' });
        break;
      }
      const delta = temper.mood.tea ?? BASE_MOOD.tea;
      learn('tea');
      if (delta === 0) events.push({ type: 'noeffect', reason: temper.hate.tea ?? 'Не помогло.' });
      setMood(talk.mood + delta);
      break;
    }
    case 'joke': {
      learn('joke');
      setMood(talk.mood + (temper.mood.joke ?? BASE_MOOD.joke));
      if (talk.mood === 2 && !talk.gossipGiven) {
        talk.gossipGiven = true;
        events.push({ type: 'gossip', text: toyCase.gossip });
      }
      break;
    }
    case 'blanket': {
      learn('blanket');
      if (temper.blanketUseless) {
        events.push({ type: 'noeffect', reason: temper.hate.blanket ?? 'Не помогло.' });
        break;
      }
      talk.blanket = true;
      events.push({ type: 'blanket' });
      setMood(talk.mood + (temper.mood.blanket ?? BASE_MOOD.blanket));
      break;
    }
    case 'cookie': {
      learn('cookie');
      setMood(temper.cookieMax ? 2 : talk.mood + (temper.mood.cookie ?? BASE_MOOD.cookie));
      break;
    }
  }
  talk.last = card;
  return { talk, events };
}

/** Мама всегда может развеселить надувшуюся игрушку: застрять нельзя. */
export function momHelps(prev: TalkState): PlayResult {
  if (prev.mood !== 0) return { talk: prev, events: [] };
  return { talk: { ...prev, mood: 1, last: null }, events: [{ type: 'mood', from: 0, to: 1 }] };
}
