import { describe, expect, it } from 'vitest';
import { CASE1 } from '../data/case1';
import { GIFTS, TEMPERS } from '../data/toys';
import { accuse, canVisit, giftGiver, giftOffers, HAND_SIZE, inspect, knownFacts, leaveTalk, newCase, openTalk, skipInspect, skipTalk, talkMove } from './case';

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

      it('у каждой игрушки ровно одна любимая тема, и это не тема с секретом', () => {
        for (const t of v.toys) {
          const fav = t.topics.filter((tp) => tp.favorite);
          expect(fav).toHaveLength(1);
          expect(fav[0].secret).toBeFalsy();
        }
      });

      it('у темы с секретом есть своя реплика-увёртка', () => {
        for (const t of v.toys) expect(t.topics.find((tp) => tp.secret)!.dodge).toBeTruthy();
      });

      it('в начале открыты два места, остальные можно открыть разговорами — каждое хотя бы у двух игрушек или темой', () => {
        expect(v.spots.filter((s) => s.open).map((s) => s.id)).toEqual(['box', 'window']);
        for (const s of v.spots.filter((sp) => !sp.open)) {
          const byHint = v.toys.filter((t) => t.hints.some((h) => h.spot === s.id)).length;
          const byTopic = v.toys.filter((t) => t.topics.some((tp) => tp.lead === s.id)).length;
          expect(byHint + byTopic, s.id).toBeGreaterThanOrEqual(2);
        }
      });

      it('подсказки ссылаются на существующие места и на настоящий нрав', () => {
        for (const t of v.toys) {
          expect(t.hints.length).toBeGreaterThanOrEqual(3);
          for (const h of t.hints) {
            if (h.spot) expect(v.spots.some((s) => s.id === h.spot), h.text).toBe(true);
            if (h.mark) {
              expect(h.mark.toy).not.toBe(t.toy);
              expect(TEMPERS[h.mark.toy][h.mark.kind][h.mark.card], h.text).toBeTruthy();
            }
          }
        }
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

  it('закрытое место осмотреть нельзя, пока о нём не проболтались', () => {
    let s = newCase(CASE1, 'A', 1);
    expect(inspect(s, v, 'colonel-seat')).toBe(s);
    s = openTalk(s, 'oneear', ['squint']);
    s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0, topic: 'ticket' }).state;
    expect(s.spotsOpen).toContain('oneear-seat');
    expect(inspect(s, v, 'oneear-seat').found).toEqual(['pocket']);
  });

  it('всё можно пропустить и всё равно раскрыть дело', () => {
    let s = skipInspect(newCase(CASE1, 'A', 1), v);
    for (const t of v.toys) s = skipTalk(s, v, t.toy);
    expect(knownFacts(s, v)).toHaveLength(12);
    expect(accuse(s, v, v.culprit).verdict).toBe('solved');
  });

  it('ошибочное обвинение ничего не отнимает', () => {
    const s = newCase(CASE1, 'A', 1);
    const wrong = accuse(s, v, 'oneear');
    expect(wrong.verdict).toBe('wrong');
    expect(wrong.state.trust).toEqual(s.trust);
    const right = accuse(wrong.state, v, 'tuk', 'tuk.sweets.d', 'crumbs');
    expect(right.verdict).toBe('brilliant');
    expect(right.state.solved).toEqual({ brilliant: true, tries: 2 });
  });

  it('на каждый подход сдаётся новая рука; сыгранная карта из неё уходит', () => {
    let s = openTalk(newCase(CASE1, 'A', 7), 'oneear', ['tea', 'squint']);
    expect(s.hand).toHaveLength(HAND_SIZE);
    expect(s.hand.slice(0, 2)).toEqual(['tea', 'squint']);
    s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 }).state;
    expect(s.hand).toHaveLength(HAND_SIZE - 1);
    expect(s.talks.oneear!.left).toBe(HAND_SIZE - 1);
  });

  it('за подход — не больше четырёх ходов, улики тоже считаются', () => {
    let s = inspect(newCase(CASE1, 'A', 7), v, 'box');
    s = openTalk(s, 'oneear');
    for (let i = 0; i < 6; i++) s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'clue', clue: 'pecked', topic: 'pie' }).state;
    expect(s.talks.oneear!.left).toBe(0);
    expect(s.hand).toHaveLength(HAND_SIZE);
  });

  it('после разговора игрушка отдыхает, пока сыщик не заглянет к кому-то ещё', () => {
    let s = openTalk(newCase(CASE1, 'A', 7), 'oneear', ['tea']);
    s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 }).state;
    s = leaveTalk(s, 'oneear');
    expect(canVisit(s, 'oneear')).toBe(false);
    expect(canVisit(s, 'tuk')).toBe(true);
    expect(openTalk(s, 'oneear')).toBe(s);
    s = openTalk(s, 'tuk', ['tea']);
    expect(canVisit(s, 'oneear')).toBe(true);
  });

  it('осмотр тоже даёт игрушке отдохнуть; подход без ходов не считается', () => {
    let s = openTalk(newCase(CASE1, 'A', 7), 'oneear', ['tea']);
    expect(canVisit(leaveTalk(s, 'oneear'), 'oneear')).toBe(true);
    s = leaveTalk(talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 }).state, 'oneear');
    expect(canVisit(inspect(s, v, 'box'), 'oneear')).toBe(true);
  });

  it('сердечки только прибавляются: за доверие и за секрет', () => {
    let s = openTalk({ ...newCase(CASE1, 'A', 7), found: ['pocket'] }, 'oneear', ['blanket', 'squint', 'gotcha']);
    expect(s.trust.oneear).toBe(1);
    s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 }).state;
    expect(s.trust.oneear).toBe(2);
    s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0, topic: 'ticket' }).state;
    expect(s.hand[0]).toBe('gotcha');
    // Саму по себе карту сыграть нельзя — только вместе со словами и уликой.
    expect(talkMove(s, v, TEMPERS, 'oneear', { kind: 'hand', index: 0 }).state).toBe(s);
    s = talkMove(s, v, TEMPERS, 'oneear', { kind: 'catch', index: 0, fact: 'oneear.ticket.s', clue: 'pocket' }).state;
    expect(s.hand).not.toContain('gotcha');
    expect(s.trust.oneear).toBe(3);
  });

  it('в подарок предлагаются только новые карты — от самых доверяющих, не больше двух', () => {
    const s = { ...newCase(CASE1, 'A', 1), trust: { fufu: 3, colonel: 2, tuk: 2, oneear: 1 } };
    expect(giftOffers(s, v, GIFTS, CASE1.startDeck).map((o) => o.card)).toEqual(['compliment', 'whistle']);
    expect(giftOffers(s, v, GIFTS, [...CASE1.startDeck, 'compliment']).map((o) => o.card)).toEqual(['whistle', 'cookie']);
    expect(giftOffers(s, v, GIFTS, ['compliment', 'whistle', 'cookie', 'carrot'])).toEqual([]);
    for (const card of Object.values(GIFTS)) expect(CASE1.startDeck).not.toContain(card);
  });

  it('подарок оставляет игрушка с наибольшим доверием', () => {
    const s = newCase(CASE1, 'A', 1);
    expect(giftGiver({ ...s, trust: { fufu: 1, colonel: 3, tuk: 2, oneear: 0 } }, v)).toBe('colonel');
    expect(giftGiver({ ...s, trust: { fufu: 1, colonel: 1, tuk: 0, oneear: 0 } }, v)).toBeNull();
  });
});
