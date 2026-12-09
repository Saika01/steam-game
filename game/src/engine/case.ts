import type { CardId, CaseDef, Fact, TalkEvent, TalkState, Temper, ToyId, Variant } from './types';
import { makeRng, shuffle } from './rng';
import { newTalk, newVisit, playTalk, VISIT_MOVES, whyNot } from './talk';

/** Сердечки только прибавляются: одно за то, что игрушка стала доверять, одно — за то, что поделилась секретом. */
export const TRUST_START = 1;
export const TRUST_MAX = 3;
/** Сколько сердечек нужно, чтобы игрушка оставила подарок. */
export const GIFT_TRUST = 2;
export const HAND_SIZE = VISIT_MOVES;

export interface CaseState {
  caseId: string;
  variant: 'A' | 'B';
  seed: number;
  /** Счётчик обращений к генератору: по нему восстанавливается его состояние. */
  rolls: number;
  found: string[];
  visited: string[];
  /** Места, куда уже можно заглянуть: остальные открываются из разговоров. */
  spotsOpen: string[];
  talks: Partial<Record<ToyId, TalkState>>;
  trust: Partial<Record<ToyId, number>>;
  /** Вся колода дела. На каждый подход из неё сдаётся новая рука. */
  deck: CardId[];
  hand: CardId[];
  /** Игрушка, с которой только что наговорились: к ней можно вернуться, заглянув сначала к кому-то ещё. */
  resting: ToyId | null;
  wrong: ToyId[];
  solved: null | { brilliant: boolean; tries: number };
}

export function getVariant(def: CaseDef, id: 'A' | 'B'): Variant {
  return def.variants.find((v) => v.id === id)!;
}

export function newCase(def: CaseDef, variant: 'A' | 'B', seed: number): CaseState {
  const v = getVariant(def, variant);
  const trust: Partial<Record<ToyId, number>> = {};
  for (const t of v.toys) trust[t.toy] = TRUST_START;
  return {
    caseId: def.id,
    variant,
    seed,
    rolls: 1,
    found: [],
    visited: [],
    spotsOpen: v.spots.filter((s) => s.open).map((s) => s.id),
    talks: {},
    trust,
    deck: [...def.startDeck],
    hand: [],
    resting: null,
    wrong: [],
    solved: null,
  };
}

function bumpTrust(state: CaseState, toy: ToyId, delta: number): void {
  const now = state.trust[toy] ?? TRUST_START;
  state.trust[toy] = Math.max(0, Math.min(TRUST_MAX, now + delta));
}

/** Осмотреть место. Возвращает найденную улику, если она там есть. */
export function inspect(prev: CaseState, v: Variant, spotId: string): CaseState {
  if (prev.visited.includes(spotId)) return prev;
  const spot = v.spots.find((s) => s.id === spotId);
  if (!spot || !prev.spotsOpen.includes(spotId)) return prev;
  // Пока сыщик осматривает вагон, игрушка успевает отдохнуть.
  const state: CaseState = { ...prev, visited: [...prev.visited, spotId], found: [...prev.found], resting: null };
  if (spot.clueId && !state.found.includes(spot.clueId)) state.found.push(spot.clueId);
  return state;
}

/** «Пропустить» в осмотре: выдаются две главные улики. */
export function skipInspect(prev: CaseState, v: Variant): CaseState {
  const found = [...prev.found];
  for (const id of v.keyClues) if (!found.includes(id)) found.push(id);
  return { ...prev, found, resting: null };
}

export function talkOf(state: CaseState, toy: ToyId): TalkState {
  return state.talks[toy] ?? newTalk(toy);
}

/** Можно ли сейчас подойти к игрушке. */
export function canVisit(state: CaseState, toy: ToyId): boolean {
  return state.resting !== toy;
}

/**
 * Начать подход: сдаётся новая рука, ходы возвращаются.
 * `first` — карты, которые должны оказаться в руке, если они есть в колоде (нужно для обучения).
 */
export function openTalk(prev: CaseState, toy: ToyId, first: CardId[] = []): CaseState {
  if (!canVisit(prev, toy)) return prev;
  const pool = [...prev.deck];
  const hand: CardId[] = [];
  for (const card of first) {
    const i = pool.indexOf(card);
    if (i >= 0 && hand.length < HAND_SIZE) hand.push(...pool.splice(i, 1));
  }
  const rest = shuffle(pool, makeRng(prev.seed + prev.rolls * 7919));
  hand.push(...rest.slice(0, HAND_SIZE - hand.length));
  return {
    ...prev,
    rolls: prev.rolls + 1,
    hand,
    // Заглянули к другой игрушке — прежняя собеседница отдохнула.
    resting: null,
    talks: { ...prev.talks, [toy]: newVisit(talkOf(prev, toy)) },
  };
}

export type TalkMove =
  | { kind: 'hand'; index: number; topic?: string }
  | { kind: 'clue'; clue: string; topic: string }
  /** «А вот и нет!» из руки: слова игрушки и улика. */
  | { kind: 'catch'; index: number; fact: string; clue: string };

export interface TalkMoveResult {
  state: CaseState;
  events: TalkEvent[];
}

/** Ход в разговоре: карта из руки или улика. */
export function talkMove(
  prev: CaseState,
  v: Variant,
  tempers: Record<ToyId, Temper>,
  toy: ToyId,
  move: TalkMove,
): TalkMoveResult {
  const toyCase = v.toys.find((t) => t.toy === toy)!;
  const talk = talkOf(prev, toy);
  if (move.kind === 'catch' && prev.hand[move.index] !== 'gotcha') return { state: prev, events: [] };
  const play =
    move.kind === 'clue'
      ? ({ kind: 'clue', clue: move.clue, topic: move.topic } as const)
      : move.kind === 'catch'
        ? ({ kind: 'catch', fact: move.fact, clue: move.clue } as const)
        : ({ kind: 'card', card: prev.hand[move.index], topic: move.topic } as const);
  if (play.kind === 'card' && !play.card) return { state: prev, events: [] };
  // «А вот и нет!» играется только вместе с репликой и уликой.
  if (play.kind === 'card' && play.card === 'gotcha') return { state: prev, events: [{ type: 'noeffect', reason: 'Выберите слова и улику.' }] };

  const blocked = whyNot(talk, toyCase, play);
  if (blocked) return { state: prev, events: [{ type: 'noeffect', reason: blocked }] };

  const res = playTalk(talk, toyCase, tempers[toy], v.clues, play);
  const state: CaseState = {
    ...prev,
    talks: { ...prev.talks, [toy]: res.talk },
    trust: { ...prev.trust },
  };
  if (move.kind !== 'clue') state.hand = prev.hand.filter((_, i) => i !== move.index);
  // Сердечки только прибавляются.
  if (res.events.some((e) => e.type === 'mood' && e.to === 2)) bumpTrust(state, toy, 1);
  if (res.events.some((e) => e.type === 'fact' && e.secret)) bumpTrust(state, toy, 1);
  // Игрушка подсказала, куда заглянуть.
  const spots = res.events.flatMap((e) => (e.type === 'lead' ? [e.spot] : e.type === 'hint' && e.hint.spot ? [e.hint.spot] : []));
  const fresh = spots.filter((id) => !prev.spotsOpen.includes(id));
  if (fresh.length > 0) state.spotsOpen = [...prev.spotsOpen, ...new Set(fresh)];
  return { state, events: res.events };
}

/** Закончить подход. Если в нём был хотя бы один ход, игрушка отдыхает, пока сыщик не заглянет к кому-то ещё. */
export function leaveTalk(prev: CaseState, toy: ToyId): CaseState {
  const talk = prev.talks[toy];
  if (!talk || talk.left >= VISIT_MOVES) return prev;
  return { ...prev, resting: toy };
}

/** «Пропустить» в разговоре: простые факты всех тем, без секрета и сердечек. */
export function skipTalk(prev: CaseState, v: Variant, toy: ToyId): CaseState {
  const toyCase = v.toys.find((t) => t.toy === toy)!;
  const talk = talkOf(prev, toy);
  const revealed = { ...talk.revealed };
  for (const topic of toyCase.topics) revealed[topic.id] = Math.max(revealed[topic.id] ?? 0, 1);
  return { ...prev, talks: { ...prev.talks, [toy]: { ...talk, revealed } } };
}

export interface KnownFact {
  toy: ToyId;
  topic: string;
  fact: Fact;
  secret: boolean;
}

/** Все факты, которые игрок уже услышал. */
export function knownFacts(state: CaseState, v: Variant): KnownFact[] {
  const out: KnownFact[] = [];
  for (const toyCase of v.toys) {
    const talk = state.talks[toyCase.toy];
    if (!talk) continue;
    for (const topic of toyCase.topics) {
      const shown = talk.revealed[topic.id] ?? 0;
      if (shown >= 1) out.push({ toy: toyCase.toy, topic: topic.id, fact: topic.simple, secret: false });
      if (shown >= 2) out.push({ toy: toyCase.toy, topic: topic.id, fact: topic.deep, secret: !!topic.secret });
    }
  }
  return out;
}

export type Verdict = 'wrong' | 'solved' | 'brilliant';

export interface AccuseResult {
  state: CaseState;
  verdict: Verdict;
}

/** Вывод: кто (обязательно), почему и чем доказано (по желанию). Ошибка ничего не отнимает. */
export function accuse(prev: CaseState, v: Variant, who: ToyId, why?: string, proof?: string): AccuseResult {
  if (prev.solved) return { state: prev, verdict: prev.solved.brilliant ? 'brilliant' : 'solved' };
  if (who !== v.culprit) return { state: { ...prev, wrong: [...prev.wrong, who] }, verdict: 'wrong' };
  const brilliant = !!why && v.motiveFacts.includes(why) && !!proof && v.proofClues.includes(proof);
  const state: CaseState = { ...prev, solved: { brilliant, tries: prev.wrong.length + 1 } };
  return { state, verdict: brilliant ? 'brilliant' : 'solved' };
}

/**
 * Какие карты можно получить в подарок: по одной от игрушек с наибольшим доверием,
 * только новые — те, которых в колоде ещё нет. Не больше двух на выбор.
 */
export function giftOffers(state: CaseState, v: Variant, gifts: Partial<Record<ToyId, CardId>>, owned: readonly CardId[]): { toy: ToyId; card: CardId }[] {
  return v.toys
    .map((t) => ({ toy: t.toy, card: gifts[t.toy], trust: state.trust[t.toy] ?? 0 }))
    .filter((o): o is { toy: ToyId; card: CardId; trust: number } => !!o.card && o.trust >= GIFT_TRUST && !owned.includes(o.card))
    .sort((a, b) => b.trust - a.trust)
    .slice(0, 2)
    .map(({ toy, card }) => ({ toy, card }));
}

/** Кто оставит подарок: игрушка с наибольшим доверием, если сердечек хватает. */
export function giftGiver(state: CaseState, v: Variant): ToyId | null {
  let best: ToyId | null = null;
  for (const t of v.toys) {
    const trust = state.trust[t.toy] ?? 0;
    if (trust < GIFT_TRUST) continue;
    if (best === null || trust > (state.trust[best] ?? 0)) best = t.toy;
  }
  return best;
}
