import { describe, expect, it } from 'vitest';
import { CASE1 } from '../data/case1';
import { TEMPERS } from '../data/toys';
import { momHelps, newTalk, playTalk, squintCost, whyNot } from './talk';
import type { CardId, Play, TalkState, ToyId } from './types';

const A = CASE1.variants[0];
const toyCase = (toy: ToyId) => A.toys.find((t) => t.toy === toy)!;

function run(toy: ToyId, plays: Play[], start?: Partial<TalkState>) {
  let talk: TalkState = { ...newTalk(toy), ...start };
  const all = [];
  for (const p of plays) {
    const res = playTalk(talk, toyCase(toy), TEMPERS[toy], A.clues, p);
    talk = res.talk;
    all.push(...res.events);
  }
  return { talk, events: all };
}

const card = (c: CardId, topic?: string): Play => ({
  kind: 'card',
  card: c,
  topic,
});

describe('разговор', () => {
  it('начинается со «стесняется»', () => {
    expect(newTalk('tuk').mood).toBe(1);
  });

  it('Чай поднимает настроение, второй Чай подряд не действует', () => {
    const { talk, events } = run('oneear', [card('tea')], { mood: 0 });
    expect(talk.mood).toBe(1);
    const again = playTalk(talk, toyCase('oneear'), TEMPERS.oneear, A.clues, card('tea'));
    expect(again.talk.mood).toBe(1);
    expect(again.events[0]).toMatchObject({ type: 'noeffect' });
    expect(events.some((e) => e.type === 'sulk')).toBe(false);
  });

  it('пока игрушка болтает, обычный вопрос ничего не стоит', () => {
    const { talk } = run('oneear', [card('squint', 'window')], { mood: 2 });
    expect(talk.mood).toBe(2);
    expect(talk.revealed.window).toBe(1);
  });

  it('второй Прищур подряд стоит ступень', () => {
    const { talk } = run('oneear', [card('squint', 'window'), card('squint', 'pie')], { mood: 2 });
    expect(talk.mood).toBe(1);
  });

  it('вопрос стеснительной игрушке заставляет её надуться', () => {
    const { talk, events } = run('oneear', [card('squint', 'window')]);
    expect(talk.mood).toBe(0);
    expect(events.some((e) => e.type === 'sulk')).toBe(true);
  });

  it('больная тема стоит две ступени и помечается', () => {
    const { talk, events } = run('oneear', [card('squint', 'ticket')], { mood: 2 });
    expect(talk.mood).toBe(0);
    expect(talk.sore).toContain('ticket');
    expect(events.some((e) => e.type === 'sore')).toBe(true);
  });

  it('глубокий факт открывается, только когда игрушка болтает', () => {
    const shy: TalkState = { ...newTalk('oneear'), revealed: { window: 1 } };
    expect(whyNot(shy, toyCase('oneear'), card('squint', 'window'))).toMatch(/разболтается/);
    expect(whyNot({ ...shy, mood: 2 }, toyCase('oneear'), card('squint', 'window'))).toBeNull();
  });

  it('надувшаяся игрушка не слушает карты сыщика, но мама её развеселит', () => {
    const sulking: TalkState = { ...newTalk('oneear'), mood: 0 };
    expect(whyNot(sulking, toyCase('oneear'), card('squint', 'window'))).toMatch(/Дуется/);
    expect(momHelps(sulking).talk.mood).toBe(1);
  });

  it('улика к месту открывает тему целиком и никого не обижает', () => {
    const { talk, events } = run('oneear', [{ kind: 'clue', clue: 'pocket', topic: 'ticket' }]);
    expect(talk.revealed.ticket).toBe(2);
    expect(talk.mood).toBe(1);
    expect(events.filter((e) => e.type === 'fact')).toHaveLength(2);
  });

  it('улика не к месту портит настроение', () => {
    const { talk, events } = run('oneear', [{ kind: 'clue', clue: 'crumbs', topic: 'ticket' }], { mood: 2 });
    expect(talk.mood).toBe(1);
    expect(events.some((e) => e.type === 'miss')).toBe(true);
  });

  it('Лупа показывает, есть ли в теме секрет', () => {
    const { talk } = run('oneear', [card('lens', 'ticket'), card('lens', 'pie')], { mood: 2 });
    expect(talk.lensed).toEqual({ ticket: true, pie: false });
  });

  it('после удачной Шутки игрушка выдаёт сплетню один раз', () => {
    const { events } = run('oneear', [card('joke'), card('joke')]);
    expect(events.filter((e) => e.type === 'gossip')).toHaveLength(1);
  });

  it('Плед защищает следующий вопрос', () => {
    const { talk } = run('oneear', [card('blanket'), card('squint', 'ticket')], { mood: 1 });
    expect(talk.mood).toBe(2);
    expect(talk.blanket).toBe(false);
  });
});

describe('нрав игрушек', () => {
  it('Полковник любит Чай и обижается на Шутку', () => {
    expect(run('colonel', [card('tea')], { mood: 0 }).talk.mood).toBe(2);
    const joke = run('colonel', [card('joke')], { mood: 2 });
    expect(joke.talk.mood).toBe(1);
    expect(joke.events).toContainEqual(expect.objectContaining({ type: 'learn', card: 'joke', kind: 'hate' }));
  });

  it('Мадам Фуфу не выносит Прищур: он всегда стоит две ступени', () => {
    const talk: TalkState = { ...newTalk('fufu'), mood: 2 };
    expect(squintCost(talk, toyCase('fufu'), TEMPERS.fufu, 'pie')).toBe(2);
  });

  it('Тук пугается Лупы', () => {
    expect(run('tuk', [card('lens', 'pie')], { mood: 2 }).talk.mood).toBe(1);
  });

  it('Капитан Буль не пьёт из чашек', () => {
    const b = CASE1.variants[0];
    const fake = { ...b.toys[0], toy: 'bul' as const };
    const res = playTalk(newTalk('bul'), fake, TEMPERS.bul, b.clues, card('tea'));
    expect(res.talk.mood).toBe(1);
  });
});
