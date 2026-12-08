import type { CardId, CaseDef, Fact, TalkEvent, TalkState, Temper, ToyId, Variant } from './types';
import { type DeckState, discardFromHand, newDeck } from './deck';
import { makeRng } from './rng';
import { momHelps, newTalk, playTalk, whyNot } from './talk';

export const TRUST_START = 2;
export const TRUST_MAX = 3;
/** Сколько сердечек нужно, чтобы игрушка оставила подарок. */
export const GIFT_TRUST = 2;

export interface CaseState {
  caseId: string;
  variant: 'A' | 'B';
  seed: number;
  /** Счётчик обращений к генератору: по нему восстанавливается его состояние. */
  rolls: number;
  found: string[];
  visited: string[];
  talks: Partial<Record<ToyId, TalkState>>;
  trust: Partial<Record<ToyId, number>>;
  /** Игрушки, которые уже дали сердечко за разговор, законченный на «болтает». */
  chattyBonus: ToyId[];
  deck: DeckState;
  wrong: ToyId[];
  solved: null | { brilliant: boolean; tries: number };
}

export function getVariant(def: CaseDef, id: 'A' | 'B'): Variant {
  return def.variants.find((v) => v.id === id)!;
}

function rngFor(state: Pick<CaseState, 'seed' | 'rolls'>) {
  const rng = makeRng(state.seed + state.rolls * 7919);
  return rng;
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
    talks: {},
    trust,
    chattyBonus: [],
    deck: newDeck(def.startDeck, makeRng(seed)),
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
  if (!spot) return prev;
  const state: CaseState = { ...prev, visited: [...prev.visited, spotId], found: [...prev.found] };
  if (spot.clueId && !state.found.includes(spot.clueId)) state.found.push(spot.clueId);
  return state;
}

/** «Пропустить» в осмотре: выдаются две главные улики. */
export function skipInspect(prev: CaseState, v: Variant): CaseState {
  const found = [...prev.found];
  for (const id of v.keyClues) if (!found.includes(id)) found.push(id);
  return { ...prev, found };
}

export function talkOf(state: CaseState, toy: ToyId): TalkState {
  return state.talks[toy] ?? newTalk(toy);
}

export type TalkMove =
  | { kind: 'hand'; index: number; topic?: string }
  | { kind: 'clue'; clue: string; topic: string };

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
  const play =
    move.kind === 'clue'
      ? ({ kind: 'clue', clue: move.clue, topic: move.topic } as const)
      : ({ kind: 'card', card: prev.deck.hand[move.index], topic: move.topic } as const);
  if (play.kind === 'card' && !play.card) return { state: prev, events: [] };

  const blocked = whyNot(talk, toyCase, play);
  if (blocked) return { state: prev, events: [{ type: 'noeffect', reason: blocked }] };

  const res = playTalk(talk, toyCase, tempers[toy], v.clues, play);
  const state: CaseState = {
    ...prev,
    talks: { ...prev.talks, [toy]: res.talk },
    trust: { ...prev.trust },
  };
  if (res.events.some((e) => e.type === 'sulk')) bumpTrust(state, toy, -1);
  if (move.kind === 'hand') {
    state.deck = discardFromHand(prev.deck, move.index, rngFor(prev));
    state.rolls = prev.rolls + 1;
  }
  return { state, events: res.events };
}

/** Мама развеселит надувшуюся игрушку. Сердечко при этом не возвращается. */
export function askMom(prev: CaseState, toy: ToyId): TalkMoveResult {
  const res = momHelps(talkOf(prev, toy));
  return { state: { ...prev, talks: { ...prev.talks, [toy]: res.talk } }, events: res.events };
}

/** Закончить разговор. Если игрушка болтает — она получает сердечко (один раз за дело). */
export function leaveTalk(prev: CaseState, toy: ToyId): CaseState {
  const talk = prev.talks[toy];
  if (!talk || talk.mood !== 2 || prev.chattyBonus.includes(toy)) return prev;
  const state: CaseState = { ...prev, trust: { ...prev.trust }, chattyBonus: [...prev.chattyBonus, toy] };
  bumpTrust(state, toy, 1);
  return state;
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

/** Вывод: кто (обязательно), почему и чем доказано (по желанию). */
export function accuse(prev: CaseState, v: Variant, who: ToyId, why?: string, proof?: string): AccuseResult {
  if (prev.solved) return { state: prev, verdict: prev.solved.brilliant ? 'brilliant' : 'solved' };
  if (who !== v.culprit) {
    const state: CaseState = { ...prev, trust: { ...prev.trust }, wrong: [...prev.wrong, who] };
    bumpTrust(state, who, -1);
    return { state, verdict: 'wrong' };
  }
  const brilliant = !!why && v.motiveFacts.includes(why) && !!proof && v.proofClues.includes(proof);
  const state: CaseState = { ...prev, solved: { brilliant, tries: prev.wrong.length + 1 } };
  return { state, verdict: brilliant ? 'brilliant' : 'solved' };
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

export type { CardId };
