import { describe, expect, it } from 'vitest';
import { CASE1 } from '../data/case1';
import { TEMPERS } from '../data/toys';
import { accuse, giftGiver, inspect, knownFacts, leaveTalk, newCase, skipInspect, skipTalk, talkMove } from './case';

describe('дело «Пропавший пирог»: данные согласованы', () => {
  it('у дела два варианта с разными виновными', () => {
    const culprits = CASE1.variants.map((v) => v.culprit);
    expect(new Set(culprits).size).toBe(2);
  });

  for (const v of CASE1.variants) {
    describe(`вариант ${v.id}`, () => {
      const factIds = v.toys.flatMap((t) => t.topics.flatMap((tp) => [tp.simple.id, tp.deep.id]));
      const clueIds = v.clues.map((c) => c.id);

      it('у каждой игрушки ровно одна тема с секретом', () => {
        for (const t of v.toys) expect(t.topics.filter((tp) => tp.secret)).toHaveLength(1);
      });

      it('идентификаторы фактов не повторяются', () => {
        expect(new Set(factIds).size).toBe(factIds.length);
      });

      it('каждую улику можно найти при осмотре', () => {
        const inSpots = v.spots.map((s) => s.clueId).filter(Boolean);
        for (const id of clueIds) expect(inSpots).toContain(id);
      });

      it('улики ссылаются на существующие темы', () => {
        for (const c of v.clues)
          for (const f of c.fits) {
            const toy = v.toys.find((t) => t.toy === f.toy);
            expect(toy?.topics.some((tp) => tp.id === f.topic), `${c.id} → ${f.toy}.${f.topic}`).toBe(true);
          }
      });

      it('мотив и доказательства существуют и указывают на виновного', () => {
        for (const id of v.motiveFacts) {
          expect(factIds).toContain(id);
          expect(id.startsWith(`${v.culprit}.`)).toBe(true);
        }
        for (const id of [...v.proofClues, ...v.keyClues]) expect(clueIds).toContain(id);
      });

      it('главные улики подходят к темам виновного, а не только к чужим', () => {
        for (const id of v.keyClues) {
          const clue = v.clues.find((c) => c.id === id)!;
          expect(clue.fits.some((f) => f.toy === v.culprit)).toBe(true);
        }
      });

      it('секрет каждой игрушки можно открыть уликой, никого не обидев', () => {
        for (const t of v.toys) {
          const secret = t.topics.find((tp) => tp.secret)!;
          const hasClue = v.clues.some((c) => c.fits.some((f) => f.toy === t.toy && f.topic === secret.id));
          expect(hasClue, `${t.toy}: нет улики к секрету`).toBe(true);
        }
      });
    });
  }

  it('улики одного варианта не доказывают вину в другом', () => {
    const [a, b] = CASE1.variants;
    for (const id of a.proofClues) expect(b.clues.map((c) => c.id)).not.toContain(id);
    for (const id of b.proofClues) expect(a.clues.map((c) => c.id)).not.toContain(id);
  });
});

describe('ход дела', () => {
  const v = CASE1.variants[0];

  it('осмотр находит улику, «Пропустить» выдаёт две главные', () => {
    let s = newCase(CASE1, 'A', 1);
    s = inspect(s, v, 'box');
    expect(s.found).toEqual(['pecked']);
    expect(skipInspect(newCase(CASE1, 'A', 1), v).found).toEqual(['pecked', 'crumbs']);
  });

  it('всё можно пропустить и всё равно раскрыть дело', () => {
    let s = skipInspect(newCase(CASE1, 'A', 1), v);
    for (const t of v.toys) s = skipTalk(s, v, t.toy);
    expect(knownFacts(s, v)).toHaveLength(12);
    const res = accuse(s, v, v.culprit);
    expect(res.verdict).toBe('solved');
  });

  it('ошибочное обвинение не проигрыш: минус сердечко и новая попытка', () => {
    const s = newCase(CASE1, 'A', 1);
    const wrong = accuse(s, v, 'oneear');
    expect(wrong.verdict).toBe('wrong');
    expect(wrong.state.trust.oneear).toBe(1);
    const right = accuse(wrong.state, v, 'tuk', 'tuk.sweets.d', 'crumbs');
    expect(right.verdict).toBe('brilliant');
    expect(right.state.solved).toEqual({ brilliant: true, tries: 2 });
  });

  it('карта из руки уходит в сброс, рука остаётся из четырёх карт', () => {
    const s = newCase(CASE1, 'A', 7);
    const teaIndex = s.deck.hand.indexOf('tea');
    const index = teaIndex >= 0 ? teaIndex : s.deck.hand.indexOf('joke');
    expect(index).toBeGreaterThanOrEqual(0);
    const res = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index });
    expect(res.state.deck.hand).toHaveLength(4);
    expect(res.state.deck.discard).toHaveLength(1);
  });

  it('надувшаяся игрушка теряет сердечко, разболтавшаяся — получает, но один раз', () => {
    let s = newCase(CASE1, 'A', 1);
    s = { ...s, deck: { ...s.deck, hand: ['squint', 'tea', 'joke', 'tea'] } };
    let r = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0, topic: 'window' });
    expect(r.state.trust.oneear).toBe(1);
    s = { ...r.state, deck: { ...r.state.deck, hand: ['tea', 'joke', 'tea', 'lens'] } };
    r = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 });
    s = { ...r.state, deck: { ...r.state.deck, hand: ['joke', 'tea', 'lens', 'tea'] } };
    r = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 });
    const left = leaveTalk(r.state, 'oneear');
    expect(left.trust.oneear).toBe(2);
    expect(leaveTalk(left, 'oneear').trust.oneear).toBe(2);
  });

  it('подарок оставляет игрушка с наибольшим доверием', () => {
    const s = newCase(CASE1, 'A', 1);
    expect(giftGiver({ ...s, trust: { fufu: 1, colonel: 3, tuk: 2, oneear: 0 } }, v)).toBe('colonel');
    expect(giftGiver({ ...s, trust: { fufu: 1, colonel: 1, tuk: 0, oneear: 0 } }, v)).toBeNull();
  });
});
