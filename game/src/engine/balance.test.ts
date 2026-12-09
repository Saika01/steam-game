import { describe, expect, it } from 'vitest';
import { CASE1 } from '../data/case1';
import { TEMPERS } from '../data/toys';
import { type CaseState, canVisit, inspect, leaveTalk, newCase, openTalk, talkMove, talkOf, type TalkMove } from './case';
import { makeRng, type Rng } from './rng';
import { needFor } from './talk';
import { GIRL_CARDS, MOM_CARDS, type ToyId, type Variant } from './types';

/**
 * Прогон баланса: сколько подходов к игрушкам нужно, чтобы узнать всё (24 факта и 4 секрета).
 * «Наугад» — случайная игрушка, случайные карты и улики в случайные темы.
 * «Внимательно» — помнит нрав, начинает с любимой темы, показывает улики к месту, не спрашивает того, кто ещё не оттаял.
 * Секреты наугад почти не открываются: их нужно разгадать. Дело при этом раскрывается и без них.
 */

const CAP = 300;

function allKnown(s: CaseState, v: Variant): boolean {
  return v.toys.every((t) => t.topics.every((tp) => (talkOf(s, t.toy).revealed[tp.id] ?? 0) === 2));
}

function open(s: CaseState, v: Variant, toy: ToyId) {
  const toyCase = v.toys.find((t) => t.toy === toy)!;
  return toyCase.topics.filter((tp) => (talkOf(s, toy).revealed[tp.id] ?? 0) < 2);
}

type Chooser = (s: CaseState, v: Variant, toy: ToyId, rng: Rng) => TalkMove | null;

const random: Chooser = (s, v, toy, rng) => {
  const toyCase = v.toys.find((t) => t.toy === toy)!;
  const topic = toyCase.topics[Math.floor(rng() * 3)].id;
  const anyClue = () => s.found[Math.floor(rng() * s.found.length)];
  if (s.hand.length === 0 || rng() < 0.3) return { kind: 'clue', clue: anyClue(), topic };
  const index = Math.floor(rng() * s.hand.length);
  if (s.hand[index] !== 'gotcha') return { kind: 'hand', index, topic };
  // «А вот и нет!» наугад: любые услышанные слова и любая улика.
  const talk = talkOf(s, toy);
  const heard = toyCase.topics.flatMap((tp) => [...((talk.revealed[tp.id] ?? 0) >= 1 ? [tp.simple.id] : []), ...((talk.revealed[tp.id] ?? 0) >= 2 ? [tp.deep.id] : [])]);
  if (heard.length === 0) return { kind: 'clue', clue: anyClue(), topic };
  return { kind: 'catch', index, fact: heard[Math.floor(rng() * heard.length)], clue: anyClue() };
};

const attentive: Chooser = (s, v, toy) => {
  const temper = TEMPERS[toy];
  const talk = talkOf(s, toy);
  const topics = open(s, v, toy);
  if (topics.length === 0) return null;
  const squintAt = s.hand.indexOf('squint');
  // Секрет: сначала услышать, как игрушка отнекивается, потом поймать на слове.
  const secret = topics.find((tp) => tp.secret);
  if (secret && !talk.caught) {
    const shown = talk.revealed[secret.id] ?? 0;
    const gotcha = s.hand.indexOf('gotcha');
    if (shown >= 1 && gotcha >= 0) return { kind: 'catch', index: gotcha, fact: secret.simple.id, clue: secret.caughtBy![0] };
    if (shown === 0 && squintAt >= 0 && talk.mood >= needFor(secret, 0, temper)) return { kind: 'hand', index: squintAt, topic: secret.id };
  }
  // Улика к месту открывает тему целиком.
  for (const tp of topics) {
    if (tp.secret) continue;
    const clue = v.clues.find((c) => c.fits.some((f) => f.toy === toy && f.topic === tp.id));
    if (clue) return { kind: 'clue', clue: clue.id, topic: tp.id };
  }
  const squint = s.hand.indexOf('squint');
  // Любимая тема помогает оттаять.
  const fav = topics.find((tp) => tp.favorite && !talk.fav.includes(tp.id));
  if (fav && squint >= 0) return { kind: 'hand', index: squint, topic: fav.id };
  // Мамина карта: сначала любимая, потом любая, что ещё не сыграна и не бесполезна.
  if (talk.mood < 2) {
    const usable = s.hand
      .map((card, index) => ({ card, index }))
      .filter((c) => MOM_CARDS.includes(c.card) && !talk.used.includes(c.card) && !temper.hate[c.card]);
    const best = usable.find((c) => temper.love[c.card]) ?? (talk.warmed ? undefined : usable[0]);
    if (best) return { kind: 'hand', index: best.index };
  }
  // Вопрос — только тому, кто готов ответить.
  if (squint >= 0) {
    const ready = topics.find((tp) => !(tp.secret && (talk.revealed[tp.id] ?? 0) >= 1) && talk.mood >= needFor(tp, talk.revealed[tp.id] ?? 0, temper));
    if (ready) return { kind: 'hand', index: squint, topic: ready.id };
  }
  return null;
};

function play(v: Variant, seed: number, choose: Chooser, smart: boolean): number {
  const rng = makeRng(seed);
  let s = newCase(CASE1, v.id, seed);
  // Считаем, что все улики уже найдены: проверяется разговор, а не осмотр.
  s = { ...s, spotsOpen: v.spots.map((sp) => sp.id) };
  for (const spot of v.spots) s = inspect(s, v, spot.id);
  let visits = 0;
  while (!allKnown(s, v) && visits < CAP) {
    const free = v.toys.map((t) => t.toy).filter((toy) => canVisit(s, toy));
    const wanted = smart ? free.filter((toy) => open(s, v, toy).length > 0) : free;
    const pool = wanted.length > 0 ? wanted : free;
    const toy = pool[Math.floor(rng() * pool.length)];
    s = openTalk(s, toy);
    visits++;
    let guard = 0;
    while (talkOf(s, toy).left > 0 && guard++ < 20) {
      const move = choose(s, v, toy, rng);
      if (!move) break;
      s = talkMove(s, v, TEMPERS, toy, move).state;
    }
    // Чтобы подход считался, в нём должен быть хотя бы один ход; иначе игрушка не отдыхает.
    s = leaveTalk(s, toy);
  }
  return visits;
}

describe('баланс разговора без обид', () => {
  const SEEDS = 200;
  const stats = (choose: Chooser, smart: boolean) => {
    const runs: number[] = [];
    for (const v of CASE1.variants) for (let i = 1; i <= SEEDS; i++) runs.push(play(v, i * 31, choose, smart));
    runs.sort((a, b) => a - b);
    return { avg: runs.reduce((a, b) => a + b, 0) / runs.length, min: runs[0], max: runs.at(-1)!, runs };
  };
  const rnd = stats(random, false);
  const att = stats(attentive, true);

  it('внимательная игра всегда узнаёт всё; наугад секреты не перебрать — их нужно разгадать', () => {
    // Проиграть при этом нельзя: назвать виновного можно в любой момент, секреты для этого не обязательны.
    expect(att.max).toBeLessThan(CAP);
    expect(rnd.avg).toBeGreaterThan(att.avg * 3);
  });

  it('внимательная игра заметно короче игры наугад', () => {
    console.log(
      `\nПодходов, чтобы узнать всё (4 игрушки, 24 факта):\n` +
        `  наугад:      в среднем ${rnd.avg.toFixed(1)}, от ${rnd.min} до ${rnd.max}\n` +
        `  внимательно: в среднем ${att.avg.toFixed(1)}, от ${att.min} до ${att.max}\n`,
    );
    expect(att.avg).toBeLessThan(rnd.avg * 0.7);
  });

  it('за один подход всё про игрушку не узнать', () => {
    // Три темы по два факта, одна из них с секретом, а ходов четыре.
    expect(att.min).toBeGreaterThan(CASE1.variants[0].toys.length);
  });

  it('в колоде есть и карты сыщика, и мамины', () => {
    expect(CASE1.startDeck.some((c) => GIRL_CARDS.includes(c))).toBe(true);
    expect(CASE1.startDeck.some((c) => MOM_CARDS.includes(c))).toBe(true);
  });
});
