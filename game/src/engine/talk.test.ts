import { describe, expect, it } from 'vitest';
import { CASE1 } from '../data/case1';
import { TEMPERS } from '../data/toys';
import { newTalk, newVisit, playTalk, VISIT_MOVES, whyNot } from './talk';
import type { CardId, Play, TalkEvent, TalkState, ToyId } from './types';

const A = CASE1.variants[0];
const toyCase = (toy: ToyId) => A.toys.find((t) => t.toy === toy)!;

function run(toy: ToyId, plays: Play[], start?: Partial<TalkState>) {
  let talk: TalkState = { ...newTalk(toy), left: 99, ...start };
  const all: TalkEvent[] = [];
  for (const p of plays) {
    const res = playTalk(talk, toyCase(toy), TEMPERS[toy], A.clues, p);
    talk = res.talk;
    all.push(...res.events);
  }
  return { talk, events: all };
}

const card = (c: CardId, topic?: string): Play => ({ kind: 'card', card: c, topic });

describe('разговор без обид', () => {
  it('начинается со «стесняется»', () => {
    expect(newTalk('tuk').mood).toBe(0);
  });

  it('настроение никогда не падает, что бы игрок ни делал', () => {
    const cards: CardId[] = ['squint', 'lens', 'tea', 'joke', 'blanket', 'cookie'];
    for (const t of A.toys) {
      let talk: TalkState = { ...newTalk(t.toy), left: 9999 };
      let seed = 7;
      for (let i = 0; i < 400; i++) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        const topic = t.topics[seed % 3].id;
        const play: Play =
          seed % 5 === 0
            ? { kind: 'clue', clue: A.clues[seed % A.clues.length].id, topic }
            : { kind: 'card', card: cards[seed % cards.length], topic };
        const next = playTalk({ ...talk, used: seed % 7 === 0 ? [] : talk.used }, t, TEMPERS[t.toy], A.clues, play).talk;
        expect(next.mood).toBeGreaterThanOrEqual(talk.mood);
        talk = next;
      }
    }
  });

  it('Чай помогает оттаять; второй Чай за подход ничего не даёт, но и не вредит', () => {
    const { talk, events } = run('oneear', [card('tea'), card('tea')]);
    expect(talk.mood).toBe(1);
    expect(events.filter((e) => e.type === 'noeffect')).toHaveLength(1);
  });

  it('в новом подходе мамины карты действуют снова', () => {
    const first = run('oneear', [card('tea')]).talk;
    const second = playTalk(newVisit(first), toyCase('oneear'), TEMPERS.oneear, A.clues, card('tea')).talk;
    expect(second.mood).toBe(2);
    expect(second.left).toBe(VISIT_MOVES - 1);
  });

  it('простой факт игрушка рассказывает сразу', () => {
    const { talk } = run('oneear', [card('squint', 'pie')]);
    expect(talk.revealed.pie).toBe(1);
    expect(talk.mood).toBe(0);
  });

  it('пока не оттаяла, от глубокого вопроса уходит — без обид', () => {
    const { talk, events } = run('oneear', [card('squint', 'pie'), card('squint', 'pie')]);
    expect(talk.revealed.pie).toBe(1);
    expect(talk.dodged).toContain('pie');
    expect(events.at(-1)).toMatchObject({ type: 'dodge', need: 1 });
    expect(talk.mood).toBe(0);
  });

  it('секрет вопросом не открыть, даже если игрушка доверяет', () => {
    const { talk, events } = run('oneear', [card('squint', 'ticket'), card('squint', 'ticket')], { mood: 2 });
    expect(talk.revealed.ticket).toBe(1);
    expect(events.at(-1)).toMatchObject({ type: 'dodge', catchOnly: true });
  });

  it('«А вот и нет!»: слова и улика, которая с ними не сходится, — и доверяющая игрушка рассказывает секрет', () => {
    const { talk, events } = run('oneear', [card('squint', 'ticket'), { kind: 'catch', fact: 'oneear.ticket.s', clue: 'pocket' }], { mood: 2 });
    expect(talk.caught).toBe(true);
    expect(talk.revealed.ticket).toBe(2);
    expect(events.at(-1)).toMatchObject({ type: 'fact', secret: true });
  });

  it('пойманная на слове игрушка рассказывает секрет, как только начинает доверять', () => {
    const shy = run('oneear', [card('squint', 'ticket'), { kind: 'catch', fact: 'oneear.ticket.s', clue: 'pocket' }]);
    expect(shy.talk.caught).toBe(true);
    expect(shy.talk.revealed.ticket).toBe(1);
    const later = playTalk(newVisit(shy.talk), toyCase('oneear'), TEMPERS.oneear, A.clues, card('blanket'));
    expect(later.talk.revealed.ticket).toBe(2);
  });

  it('не угадали — «тут всё сходится», и ничего не теряется', () => {
    const wrongClue = run('oneear', [card('squint', 'ticket'), { kind: 'catch', fact: 'oneear.ticket.s', clue: 'crumbs' }], { mood: 2 });
    const wrongFact = run('oneear', [card('squint', 'pie'), { kind: 'catch', fact: 'oneear.pie.s', clue: 'pocket' }], { mood: 2 });
    for (const r of [wrongClue, wrongFact]) {
      expect(r.talk.caught).toBe(false);
      expect(r.talk.mood).toBe(2);
      expect(r.events.at(-1)).toMatchObject({ type: 'noeffect' });
    }
  });

  it('у каждой игрушки секрет ловится своей уликой', () => {
    for (const v of CASE1.variants)
      for (const t of v.toys) {
        const secret = t.topics.find((tp) => tp.secret)!;
        expect(secret.caughtBy?.length, t.toy).toBeGreaterThan(0);
        for (const id of secret.caughtBy!) expect(v.clues.some((c) => c.id === id), `${t.toy}: ${id}`).toBe(true);
        const start: TalkState = { ...newTalk(t.toy), mood: 2, revealed: { [secret.id]: 1 } };
        const res = playTalk(start, t, TEMPERS[t.toy], v.clues, { kind: 'catch', fact: secret.simple.id, clue: secret.caughtBy![0] });
        expect(res.talk.revealed[secret.id]).toBe(2);
      }
  });

  it('вопрос о любимом помогает оттаять — один раз', () => {
    const { talk, events } = run('oneear', [card('squint', 'window'), card('squint', 'window')]);
    expect(talk.mood).toBe(1);
    expect(talk.fav).toEqual(['window']);
    expect(talk.revealed.window).toBe(2);
    expect(events.filter((e) => e.type === 'fav')).toHaveLength(1);
  });

  it('улика к месту открывает тему целиком', () => {
    const { talk, events } = run('oneear', [{ kind: 'clue', clue: 'pecked', topic: 'window' }]);
    expect(talk.revealed.window).toBe(2);
    expect(events.filter((e) => e.type === 'fact')).toHaveLength(2);
  });

  it('просто показать улику к секрету мало: игрушка отнекивается', () => {
    const { talk, events } = run('oneear', [{ kind: 'clue', clue: 'pocket', topic: 'ticket' }], { mood: 2 });
    expect(talk.revealed.ticket).toBe(1);
    expect(events.at(-1)).toMatchObject({ type: 'dodge', catchOnly: true });
  });

  it('улика не к месту ничего не даёт и никого не расстраивает', () => {
    const { talk, events } = run('oneear', [{ kind: 'clue', clue: 'crumbs', topic: 'pie' }], { mood: 2 });
    expect(talk.mood).toBe(2);
    expect(events).toEqual([{ type: 'miss' }]);
  });

  it('Лупа показывает, есть ли в теме секрет', () => {
    const { talk } = run('oneear', [card('lens', 'ticket'), card('lens', 'pie')]);
    expect(talk.lensed).toEqual({ ticket: true, pie: false });
  });

  it('за одну беседу игрушка оттаивает только на ступень', () => {
    const { talk } = run('tuk', [card('tea'), card('blanket'), card('squint', 'knock')]);
    expect(talk.mood).toBe(1);
    expect(talk.fav).toEqual(['knock']);
  });

  it('мамина карта, которой уже нечего согревать, не пропадает: игрушка пробалтывается', () => {
    const { talk, events } = run('tuk', [card('tea'), card('blanket')]);
    expect(talk.mood).toBe(1);
    expect(events.filter((e) => e.type === 'hint')).toHaveLength(1);
    expect(events.find((e) => e.type === 'hint')).toMatchObject({ hint: { spot: 'colonel-under' } });
  });

  it('доверяющая игрушка пробалтывается по порядку, пока есть о чём', () => {
    let talk: TalkState = { ...newTalk('tuk'), mood: 2 };
    const seen: string[] = [];
    for (let visit = 0; visit < 3; visit++) {
      talk = newVisit(talk);
      for (const c of ['tea', 'blanket'] as const) {
        const res = playTalk(talk, toyCase('tuk'), TEMPERS.tuk, A.clues, card(c));
        talk = res.talk;
        for (const e of res.events) seen.push(e.type === 'hint' ? e.hint.text : e.type);
      }
    }
    expect(seen.filter((x) => x !== 'noeffect')).toHaveLength(toyCase('tuk').hints.length);
    expect(seen.filter((x) => x === 'noeffect')).toHaveLength(6 - toyCase('tuk').hints.length);
  });

  it('разговор на тему подсказывает, куда заглянуть', () => {
    const { events } = run('oneear', [card('squint', 'ticket')]);
    expect(events).toContainEqual({ type: 'lead', spot: 'oneear-seat' });
  });

  it('каждый ход тратит ход подхода; когда ходы кончились, игра ход не принимает', () => {
    const { talk } = run('oneear', [card('tea'), card('joke')], { left: 2 });
    expect(talk.left).toBe(0);
    expect(whyNot(talk, toyCase('oneear'), card('blanket'))).toMatch(/Наговорились/);
  });

  it('запрещённый ход не тратится', () => {
    const start: TalkState = { ...newTalk('oneear') };
    const res = playTalk(start, toyCase('oneear'), TEMPERS.oneear, A.clues, card('squint'));
    expect(res.talk).toBe(start);
  });
});

describe('нрав игрушек', () => {
  it('Полковник любит Чай, а Шутку просто не понимает', () => {
    expect(run('colonel', [card('tea')]).talk.mood).toBe(2);
    const joke = run('colonel', [card('joke')], { mood: 1 });
    expect(joke.talk.mood).toBe(1);
    expect(joke.events).toContainEqual(expect.objectContaining({ type: 'learn', card: 'joke', kind: 'hate' }));
  });

  it('Мадам Фуфу не отвечает на вопросы, пока не оттает, — но о пироге говорит всегда', () => {
    const cold = run('fufu', [card('squint', 'neighbours')]);
    expect(cold.talk.revealed.neighbours ?? 0).toBe(0);
    expect(cold.events).toContainEqual(expect.objectContaining({ type: 'learn', card: 'squint', kind: 'hate' }));
    expect(run('fufu', [card('squint', 'neighbours')], { mood: 1 }).talk.revealed.neighbours).toBe(1);
    expect(run('fufu', [card('squint', 'pie')]).talk.mood).toBe(1);
  });

  it('Туку от Лупы щекотно: она ничего не показывает', () => {
    const { talk } = run('tuk', [card('lens', 'pie')], { mood: 2 });
    expect(talk.lensed).toEqual({});
    expect(talk.mood).toBe(2);
  });

  it('подарки: Печенье — сразу доверяет, Комплимент — вторая ступень за беседу, Морковка — пробалтывается, Свисток — ещё ходы', () => {
    expect(run('oneear', [card('cookie')]).talk.mood).toBe(2);
    expect(run('oneear', [card('tea'), card('compliment')]).talk.mood).toBe(2);
    expect(run('oneear', [card('carrot')]).events).toContainEqual(expect.objectContaining({ type: 'hint' }));
    expect(run('oneear', [card('whistle')], { left: 2 }).talk.left).toBe(4);
  });

  it('Одноух любит Плед', () => {
    expect(run('oneear', [card('blanket')]).talk.mood).toBe(2);
  });
});
