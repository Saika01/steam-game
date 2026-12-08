import { describe, expect, it } from 'vitest';
import { CASE1 } from '../data/case1';
import { TEMPERS } from '../data/toys';
import { TRUST_MAX, TRUST_START } from './case';
import { momHelps, newTalk, playTalk, squintCost, whyNot } from './talk';
import type { CardId, Play, TalkState, Temper, ToyInCase, Variant } from './types';

/**
 * Прогон баланса: два способа вести разговор.
 * «Чередование» — бездумно: Прищур, Чай, Прищур, Чай.
 * «Внимательно» — сначала развеселить, показывать улики к месту, не задавать два вопроса подряд.
 * Карты считаются неограниченными: проверяется сама схема правил, а не удача с рукой.
 */

interface Outcome {
  steps: number;
  sulks: number;
  facts: number;
  secret: boolean;
  trust: number;
}

const MAX_STEPS = 80;
const MOM: CardId[] = ['tea', 'joke'];

function finish(talk: TalkState, toyCase: ToyInCase, steps: number, sulks: number): Outcome {
  const facts = Object.values(talk.revealed).reduce((a, b) => a + b, 0);
  const secretTopic = toyCase.topics.find((t) => t.secret)!;
  const trust = Math.max(0, Math.min(TRUST_MAX, TRUST_START - sulks + (talk.mood === 2 ? 1 : 0)));
  return { steps, sulks, facts, secret: (talk.revealed[secretTopic.id] ?? 0) === 2, trust };
}

function simulate(v: Variant, toyCase: ToyInCase, temper: Temper, choose: (talk: TalkState) => Play | 'mom' | null): Outcome {
  let talk = newTalk(toyCase.toy);
  let sulks = 0;
  let steps = 0;
  while (steps < MAX_STEPS) {
    const move = choose(talk);
    if (move === null) break;
    steps++;
    const res = move === 'mom' ? momHelps(talk) : playTalk(talk, toyCase, temper, v.clues, move);
    if (res.events.some((e) => e.type === 'sulk')) sulks++;
    talk = res.talk;
  }
  return finish(talk, toyCase, steps, sulks);
}

/** Мамина карта, которая сейчас сработает лучше всего и не повторяет предыдущую. */
function bestMom(talk: TalkState, temper: Temper): CardId {
  const gain = (c: CardId) => (c === talk.last && c === 'tea' ? 0 : (temper.mood[c] ?? 1));
  return [...MOM].sort((a, b) => gain(b) - gain(a))[0];
}

function naive(toyCase: ToyInCase) {
  return (talk: TalkState): Play | 'mom' | null => {
    if (toyCase.topics.every((t) => (talk.revealed[t.id] ?? 0) === 2)) return null;
    if (talk.mood === 0) return talk.last === 'tea' ? 'mom' : { kind: 'card', card: 'tea' };
    if (talk.last !== 'squint') {
      const t = toyCase.topics.find((tp) => whyNot(talk, toyCase, { kind: 'card', card: 'squint', topic: tp.id }) === null);
      if (t) return { kind: 'card', card: 'squint', topic: t.id };
    }
    return { kind: 'card', card: talk.last === 'tea' ? 'joke' : 'tea' };
  };
}

function attentive(v: Variant, toyCase: ToyInCase, temper: Temper) {
  return (talk: TalkState): Play | 'mom' | null => {
    const open = toyCase.topics.filter((t) => (talk.revealed[t.id] ?? 0) < 2);
    if (open.length === 0) {
      // Всё узнали — заканчиваем на хорошей ноте.
      if (talk.mood === 2) return null;
      if (talk.mood === 0) return 'mom';
      return { kind: 'card', card: bestMom(talk, temper) };
    }
    if (talk.mood === 0) return 'mom';
    // Улика к месту бесплатна.
    for (const t of open) {
      const clue = v.clues.find((c) => c.fits.some((f) => f.toy === toyCase.toy && f.topic === t.id));
      if (clue) return { kind: 'clue', clue: clue.id, topic: t.id };
    }
    if (talk.mood < 2) return { kind: 'card', card: bestMom(talk, temper) };
    // Бесплатный вопрос, если такой есть; иначе разбавляем разговор маминой картой.
    const free = open.find((t) => squintCost(talk, toyCase, temper, t.id) === 0);
    if (free) return { kind: 'card', card: 'squint', topic: free.id };
    if (talk.last === 'squint') return { kind: 'card', card: bestMom(talk, temper) };
    // Остались только дорогие вопросы: спрашиваем самый дешёвый.
    const cheapest = [...open].sort(
      (a, b) => squintCost(talk, toyCase, temper, a.id) - squintCost(talk, toyCase, temper, b.id),
    )[0];
    return { kind: 'card', card: 'squint', topic: cheapest.id };
  };
}

describe('баланс разговора', () => {
  const rows: string[] = [];
  const totals = { naive: { trust: 0, sulks: 0, steps: 0 }, attentive: { trust: 0, sulks: 0, steps: 0 }, n: 0 };

  for (const v of CASE1.variants) {
    for (const toyCase of v.toys) {
      const temper = TEMPERS[toyCase.toy];
      const n = simulate(v, toyCase, temper, naive(toyCase));
      const a = simulate(v, toyCase, temper, attentive(v, toyCase, temper));
      rows.push(
        `${v.id} ${toyCase.toy.padEnd(8)} | чередование: ходов ${String(n.steps).padStart(2)}, надулась ${n.sulks}, сердечек ${n.trust}` +
          ` | внимательно: ходов ${String(a.steps).padStart(2)}, надулась ${a.sulks}, сердечек ${a.trust}`,
      );
      totals.naive.trust += n.trust;
      totals.naive.sulks += n.sulks;
      totals.naive.steps += n.steps;
      totals.attentive.trust += a.trust;
      totals.attentive.sulks += a.sulks;
      totals.attentive.steps += a.steps;
      totals.n++;

      it(`${v.id}/${toyCase.toy}: оба способа доводят разговор до конца`, () => {
        expect(n.facts).toBe(6);
        expect(a.facts).toBe(6);
        expect(n.steps).toBeLessThan(MAX_STEPS);
        expect(a.steps).toBeLessThan(MAX_STEPS);
      });

      it(`${v.id}/${toyCase.toy}: внимательная игра не хуже чередования`, () => {
        expect(a.sulks).toBeLessThanOrEqual(n.sulks);
        expect(a.trust).toBeGreaterThanOrEqual(n.trust);
      });
    }
  }

  it('внимательная игра заметно лучше чередования в среднем', () => {
    const avg = (x: number) => (x / totals.n).toFixed(2);
    console.log(
      [
        '',
        ...rows,
        `В среднем | чередование: ходов ${avg(totals.naive.steps)}, надулась ${avg(totals.naive.sulks)}, сердечек ${avg(totals.naive.trust)}` +
          ` | внимательно: ходов ${avg(totals.attentive.steps)}, надулась ${avg(totals.attentive.sulks)}, сердечек ${avg(totals.attentive.trust)}`,
        '',
      ].join('\n'),
    );
    expect(totals.attentive.trust / totals.n).toBeGreaterThanOrEqual(totals.naive.trust / totals.n + 1);
  });
});
