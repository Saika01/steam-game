import type { CardId, Clue, Mood, Play, TalkEvent, TalkState, Temper, ToyId, ToyInCase, Topic } from './types';
import { TOPIC_CARDS } from './types';

/**
 * Правила разговора. Главное: никто не обижается.
 * Игрушка только оттаивает; неудачный ход просто ничего не даёт — со смешной репликой.
 * Интерес в том, что ходов за подход мало, а вариантов много, и в том, что секрет нужно разгадать:
 * сам его никто не расскажет — игрушку ловят на слове картой «А вот и нет!».
 */

export const MOOD_NAMES = ['стесняется', 'оттаивает', 'доверяет'] as const;

/** Сколько ходов в одном подходе к игрушке. */
export const VISIT_MOVES = 4;

const DEFAULT_DODGE = 'Ой… а давайте про что-нибудь другое?';

export function newTalk(toy: ToyId): TalkState {
  return {
    toy,
    mood: 0,
    revealed: {},
    lensed: {},
    dodged: [],
    fav: [],
    used: [],
    left: VISIT_MOVES,
    warmed: false,
    hints: 0,
    caught: false,
  };
}

/** Новый подход: ходы возвращаются, мамины карты снова действуют. Всё узнанное остаётся. */
export function newVisit(talk: TalkState): TalkState {
  return { ...talk, used: [], left: VISIT_MOVES, warmed: false };
}

/** Насколько игрушка должна оттаять, чтобы ответить на следующий вопрос темы. Секрет вопросом не открыть. */
export function needFor(topic: Topic, shown: number, temper: Temper): Mood {
  if (shown >= 1) return 1;
  // Кто не выносит Прищур, на вопросы начинает отвечать, только когда оттает.
  return temper.hate.squint && !topic.favorite ? 1 : 0;
}

/** Почему ход сейчас нельзя сделать; null — можно. Запрещённый ход не тратится. */
export function whyNot(talk: TalkState, toyCase: ToyInCase, play: Play): string | null {
  if (talk.left <= 0) return 'Наговорились. Загляните попозже.';
  if (play.kind === 'catch') {
    const secret = toyCase.topics.find((t) => t.secret);
    if (secret && (talk.revealed[secret.id] ?? 0) >= 2) return 'Секрет уже рассказан.';
    return null;
  }
  if (play.kind === 'card' && !TOPIC_CARDS.includes(play.card)) return null;
  if (!play.topic) return 'Сначала выберите тему.';
  const topic = toyCase.topics.find((t) => t.id === play.topic);
  if (!topic) return 'Такой темы нет.';
  if (play.kind === 'card' && play.card === 'lens') {
    return topic.id in talk.lensed ? 'Эту тему уже разглядели.' : null;
  }
  if ((talk.revealed[topic.id] ?? 0) >= 2) return 'В этой теме уже всё рассказано.';
  return null;
}

export interface PlayResult {
  talk: TalkState;
  events: TalkEvent[];
}

/** Сыграть карту или улику. Состояние не меняется на месте — возвращается новое. */
export function playTalk(prev: TalkState, toyCase: ToyInCase, temper: Temper, clues: readonly Clue[], play: Play): PlayResult {
  const reason = whyNot(prev, toyCase, play);
  if (reason) return { talk: prev, events: [{ type: 'noeffect', reason }] };

  const talk: TalkState = {
    ...prev,
    revealed: { ...prev.revealed },
    lensed: { ...prev.lensed },
    dodged: [...prev.dodged],
    fav: [...prev.fav],
    used: [...prev.used],
    left: prev.left - 1,
  };
  const events: TalkEvent[] = [];
  const secret = toyCase.topics.find((t) => t.secret);

  const reveal = (topic: Topic, upTo: number) => {
    const shown = talk.revealed[topic.id] ?? 0;
    if (shown < 1 && upTo >= 1) {
      events.push({ type: 'fact', fact: topic.simple, secret: false });
      if (topic.lead) events.push({ type: 'lead', spot: topic.lead });
    }
    if (shown < 2 && upTo >= 2) events.push({ type: 'fact', fact: topic.deep, secret: !!topic.secret });
    talk.revealed[topic.id] = Math.max(shown, upTo);
    if (talk.revealed[topic.id] >= 2) talk.dodged = talk.dodged.filter((id) => id !== topic.id);
  };

  /** Пойманная на слове игрушка рассказывает секрет, как только начинает доверять. */
  const confess = () => {
    if (secret && talk.caught && talk.mood === 2 && (talk.revealed[secret.id] ?? 0) < 2) reveal(secret, 2);
  };

  const warm = (by: number) => {
    const from = talk.mood;
    const to = Math.min(2, from + by) as Mood;
    if (to === from) return;
    talk.mood = to;
    talk.warmed = true;
    events.push({ type: 'mood', from, to });
    confess();
  };

  /** Игрушка пробалтывается: подсказывает место или нрав соседа. */
  const blab = (): boolean => {
    const hint = toyCase.hints[talk.hints];
    if (!hint) return false;
    talk.hints += 1;
    events.push({ type: 'hint', hint });
    return true;
  };

  const learn = (card: CardId) => {
    if (temper.love[card]) events.push({ type: 'learn', card, kind: 'love', note: temper.love[card]! });
    if (temper.hate[card]) events.push({ type: 'learn', card, kind: 'hate', note: temper.hate[card]! });
  };

  const dodge = (topic: Topic, need: Mood, catchOnly = false) => {
    if (!talk.dodged.includes(topic.id)) talk.dodged.push(topic.id);
    events.push({ type: 'dodge', topic: topic.id, text: topic.dodge ?? DEFAULT_DODGE, need, catchOnly });
  };

  if (play.kind === 'catch') {
    // «А вот и нет!»: слова игрушки и улика, которая с ними не сходится.
    const right = !!secret && play.fact === secret.simple.id && !!secret.caughtBy?.includes(play.clue);
    if (!right) {
      events.push({ type: 'noeffect', reason: 'Нет, тут всё сходится.' });
    } else {
      talk.caught = true;
      events.push({ type: 'caught', topic: secret.id, trusts: talk.mood === 2 });
      confess();
    }
    return { talk, events };
  }

  if (play.kind === 'clue') {
    const topic = toyCase.topics.find((t) => t.id === play.topic)!;
    const clue = clues.find((c) => c.id === play.clue);
    const fits = !!clue?.fits.some((f) => f.toy === talk.toy && f.topic === play.topic);
    if (topic.secret) {
      // Про секрет игрушка отнекивается: просто показать улику мало, нужно поймать на слове.
      reveal(topic, 1);
      dodge(topic, 2, true);
    } else if (!fits) {
      events.push({ type: 'miss' });
    } else {
      reveal(topic, 2);
    }
    return { talk, events };
  }

  const card = play.card;
  switch (card) {
    case 'squint': {
      const topic = toyCase.topics.find((t) => t.id === play.topic)!;
      const shown = talk.revealed[topic.id] ?? 0;
      if (topic.secret && shown >= 1) {
        dodge(topic, 2, true);
        break;
      }
      const need = needFor(topic, shown, temper);
      if (talk.mood < need) {
        if (shown === 0 && temper.hate.squint) learn('squint');
        dodge(topic, need);
        break;
      }
      reveal(topic, shown + 1);
      if (topic.favorite && !talk.fav.includes(topic.id)) {
        // О любимом игрушка говорит охотно — и оттаивает, если за эту беседу ещё не оттаивала.
        talk.fav.push(topic.id);
        events.push({ type: 'fav', topic: topic.id });
        if (!talk.warmed) warm(1);
      }
      break;
    }
    case 'lens': {
      const topic = toyCase.topics.find((t) => t.id === play.topic)!;
      learn('lens');
      if (temper.hate.lens) break;
      talk.lensed[topic.id] = !!topic.secret;
      events.push({ type: 'lens', topic: topic.id, hasSecret: !!topic.secret });
      if (temper.love.lens && !talk.warmed) warm(1);
      break;
    }
    case 'gotcha':
      // Карта играется вместе с репликой и уликой — как ход «catch».
      events.push({ type: 'noeffect', reason: 'Выберите слова и улику.' });
      talk.left = prev.left;
      break;
    case 'whistle':
      // Подарок Полковника: беседа продолжается.
      talk.left += 3;
      events.push({ type: 'bonus', text: 'Свисток! Беседа продолжается: +2 хода.' });
      break;
    default: {
      // Мамины карты и подарки: каждая действует один раз за подход.
      if (talk.used.includes(card)) {
        events.push({ type: 'noeffect', reason: SECOND_TIME[card] ?? 'Второй раз за беседу не действует.' });
        break;
      }
      talk.used.push(card);
      learn(card);
      if (temper.hate[card]) break;
      if (card === 'carrot') {
        // Подарок Одноуха: игрушка пробалтывается сразу.
        if (!blab()) events.push({ type: 'noeffect', reason: 'Хрустит. Нового ничего.' });
        break;
      }
      // За одну беседу игрушка оттаивает на ступень; от любимой карты и от Печенья — доверяет сразу;
      // Комплимент действует, даже если за беседу уже оттаивала.
      if (talk.mood < 2 && (temper.love[card] || card === 'cookie')) warm(2);
      else if (talk.mood < 2 && (!talk.warmed || card === 'compliment')) warm(1);
      // Оттаивать больше некуда — карта не пропадает: игрушка пробалтывается.
      else if (!blab()) events.push({ type: 'noeffect', reason: 'Улыбается. Нового ничего.' });
    }
  }
  return { talk, events };
}

const SECOND_TIME: Partial<Record<CardId, string>> = {
  tea: 'Чашка и так полная.',
  joke: 'Эту шутку уже слышали.',
  blanket: 'Плед уже на месте.',
  cookie: 'Печенье ещё не доедено.',
  compliment: 'Второй комплимент подряд — уже лесть.',
  carrot: 'Морковка ещё хрустит.',
};
