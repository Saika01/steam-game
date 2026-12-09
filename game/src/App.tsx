import { useEffect, useMemo, useState } from 'react';
import { CASE1 } from './data/case1';
import { CARDS, GIFTS, TEMPERS, TOYS } from './data/toys';
import {
  type CaseState,
  type Verdict,
  accuse,
  canVisit,
  getVariant,
  giftOffers,
  inspect,
  knownFacts,
  leaveTalk,
  newCase,
  openTalk,
  skipInspect,
  skipTalk,
  talkMove,
  talkOf,
  TRUST_MAX,
} from './engine/case';
import { type Knowledge, loadKnowledge, saveKnowledge, TUTOR_DONE, withMark } from './engine/save';
import { MOOD_NAMES, VISIT_MOVES, whyNot } from './engine/talk';
import { type CardId, MOM_CARDS, type TalkEvent, TOPIC_CARDS, type ToyId } from './engine/types';
import { downloadJournal, record, sessionId } from './journal';

type Screen = 'menu' | 'intro' | 'car' | 'inspect' | 'talk' | 'accuse' | 'summary';
type HelpKey = 'inspect' | 'talk' | 'accuse';

const DEF = CASE1;
/** Через сколько секунд игрушка, с которой наговорились, снова готова к разговору. */
const REST_SECONDS = 30;

/** Введение: по одной фразе на экран. */
const INTRO = [
  'Это Сыщик. Ей семь. Она видала всякое.',
  'Её поезд ходит по кругу. Пассажиры — её игрушки.',
  'Проводница — мама. У мамы всегда есть чай.',
  'Мадам Фуфу везла пирог на ярмарку. Коробка пуста.',
];

/** Шаги обучения действиями: мама подсказывает по одному шагу. */
const T = { inspect: 0, spot: 1, back: 2, meet: 3, warm: 4, ask: 5, clue: 6, free: 7, rest: 8 } as const;
/** С кого мама советует начать: у него нет нелюбимых карт. */
const TUTOR_TOY: ToyId = 'oneear';

const HELP: Record<HelpKey, { title: string; lines: string[] }> = {
  inspect: {
    title: 'Осмотр',
    lines: ['Сначала открыты два места. Остальные подсказывают пассажиры.', 'Улику можно показать в разговоре и назвать в выводе.'],
  },
  talk: {
    title: 'Разговор',
    lines: [
      'Тема, потом карта. Прищур — вопрос, мамины карты помогают оттаять: на ступень за беседу.',
      'Оттаивать некуда — игрушка пробалтывается: подскажет место или нрав соседа.',
      'Никто не обижается: неудачный ход просто ничего не даёт.',
      'За подход — четыре хода. Потом загляните к другим и возвращайтесь.',
      'Улика к месту открывает тему. Секрет сам никто не расскажет.',
      '«А вот и нет!» — выберите слова игрушки и улику, которая с ними не сходится. Не угадали — ничего страшного.',
    ],
  },
  accuse: {
    title: 'Вывод',
    lines: ['Назовите виновного — этого достаточно.', 'С мотивом и уликой дело раскрыто блестяще.', 'Ошиблись — ничего страшного, попробуете снова.'],
  },
};

function describe(e: TalkEvent): string {
  switch (e.type) {
    case 'fact':
      return `${e.secret ? 'Секрет! +♥ ' : ''}«${e.fact.text}»`;
    case 'mood':
      return e.to === 2 ? `${MOOD_NAMES[e.from]} → ${MOOD_NAMES[e.to]} +♥` : `${MOOD_NAMES[e.from]} → ${MOOD_NAMES[e.to]}`;
    case 'lens':
      return e.hasSecret ? 'Лупа: тут секрет.' : 'Лупа: секрета нет.';
    case 'fav':
      return '♥ Любимая тема.';
    case 'dodge':
      return `«${e.text}» ${e.catchOnly ? 'Сам не расскажет: поймайте на слове.' : 'Расскажет, когда оттает.'}`;
    case 'caught':
      return e.trusts ? 'Попался!' : 'Попался! Краснеет, но молчит: расскажет, когда будет доверять.';
    case 'bonus':
      return e.text;
    case 'hint':
      return `Между делом: «${e.hint.text}»${e.hint.spot ? ' Новое место в вагоне!' : ''}${e.hint.mark ? ' Закреплено на карте.' : ''}`;
    case 'lead':
      return 'Новое место в вагоне!';
    case 'miss':
      return 'Улика не про это.';
    case 'noeffect':
      return e.reason;
    case 'learn':
      return `«${e.note}» На карте: ${e.kind === 'love' ? '♥ любит' : '✕ не действует'}.`;
  }
}

/** Короткий снимок дела для журнала. */
function snap(s: CaseState) {
  return {
    found: s.found,
    trust: s.trust,
    hand: s.hand,
    moods: Object.fromEntries(Object.entries(s.talks).map(([id, t]) => [id, MOOD_NAMES[t.mood]])),
    wrong: s.wrong,
  };
}

/** Дело посреди партии: чтобы обновление страницы ничего не сбрасывало. */
const CASE_KEY = 'chai-i-alibi:case';
interface SavedCase {
  state: CaseState;
  screen: Screen;
  toy: ToyId | null;
}

function loadCase(): SavedCase | null {
  try {
    const saved = JSON.parse(localStorage.getItem(CASE_KEY) ?? 'null') as SavedCase | null;
    // Сохранение от прежней версии правил не подходит: начинаем дело заново.
    if (!saved || saved.state.caseId !== DEF.id || !Array.isArray(saved.state.hand) || !Array.isArray(saved.state.spotsOpen)) return null;
    return saved;
  } catch {
    return null;
  }
}

function pickVariant(k: Knowledge): 'A' | 'B' {
  const fresh = DEF.variants.filter((v) => !k.solvedVariants.includes(`${DEF.id}:${v.id}`));
  const pool = fresh.length > 0 ? fresh : DEF.variants;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

function Hearts({ n }: { n: number }) {
  return (
    <span className="hearts" aria-label={`Доверие: ${n} из ${TRUST_MAX}`}>
      {'♥'.repeat(n)}
      {'♡'.repeat(TRUST_MAX - n)}
    </span>
  );
}

export function App() {
  const [know, setKnow] = useState<Knowledge>(() => loadKnowledge());
  const [saved] = useState(loadCase);
  const [screen, setScreen] = useState<Screen>(saved?.screen ?? 'menu');
  const [state, setState] = useState<CaseState | null>(saved?.state ?? null);
  const [toy, setToy] = useState<ToyId | null>(saved?.toy ?? null);
  const [topic, setTopic] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [help, setHelp] = useState<HelpKey | null>(null);
  const [spotNote, setSpotNote] = useState<string>('');
  const [who, setWho] = useState<ToyId | null>(null);
  const [why, setWhy] = useState<string>('');
  const [proof, setProof] = useState<string>('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [playedInTalk, setPlayedInTalk] = useState(false);
  const [slide, setSlide] = useState(0);
  const [giftTaken, setGiftTaken] = useState<CardId | null>(null);
  /** Играется «А вот и нет!»: какая карта руки, какие слова и какая улика выбраны. */
  const [catching, setCatching] = useState<{ index: number; fact?: string } | null>(null);

  useEffect(() => saveKnowledge(know), [know]);
  useEffect(() => {
    try {
      if (state && screen !== 'menu') localStorage.setItem(CASE_KEY, JSON.stringify({ state, screen, toy }));
      else localStorage.removeItem(CASE_KEY);
    } catch {
      // Хранилище может быть недоступно: игра работает и без сохранения.
    }
  }, [state, screen, toy]);

  // Игрушка, с которой наговорились, отдыхает, пока сыщик не заглянет к другим — или пока не пройдёт немного времени.
  const resting = state?.resting ?? null;
  useEffect(() => {
    if (!resting) return;
    const timer = setTimeout(() => {
      record('rest-over', { toy: resting, by: 'time' });
      setState((s) => (s && s.resting === resting ? { ...s, resting: null } : s));
    }, REST_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [resting]);

  const v = useMemo(() => (state ? getVariant(DEF, state.variant) : null), [state]);

  /** Продвинуть обучение до шага `to`, если оно ещё не дошло туда. */
  const tutorTo = (to: number) => {
    if (know.tutor < to) record('tutor', { from: know.tutor, to });
    setKnow((k) => (k.tutor >= to ? k : { ...k, tutor: to }));
  };
  const markDone = (key: keyof Knowledge['done']) => setKnow((k) => (k.done[key] ? k : { ...k, done: { ...k.done, [key]: true } }));

  const start = () => {
    const variant = pickVariant(know);
    // Подаренные карты остаются в колоде на следующие партии.
    const def = { ...DEF, startDeck: [...DEF.startDeck, ...know.gifts] };
    const seed = Date.now() % 1_000_000;
    const fresh = newCase(def, variant, seed);
    record('case-start', { case: DEF.id, variant, seed, deck: def.startDeck, known: know, ...snap(fresh) });
    setState(fresh);
    setVerdict(null);
    setWho(null);
    setWhy('');
    setProof('');
    setLog([]);
    setGiftTaken(null);
    setSlide(0);
    setScreen(know.done.intro ? 'car' : 'intro');
  };

  if (screen === 'menu' || !state || !v) {
    return (
      <main className="page menu">
        <h1>Чай и алиби</h1>
        <p className="sub">Дело первое: «{DEF.title}»</p>
        <button className="primary" onClick={start}>
          Начать дело
        </button>
        <p className="note">
          Серые карточки: без картинок и звука. Раскрыто вариантов: {know.solvedVariants.length} из {DEF.variants.length}.
        </p>
        <p className="note small">
          Журнал игры: сеанс {sessionId()}. <button onClick={downloadJournal}>Скачать</button>
        </p>
      </main>
    );
  }

  // ---------- Введение ----------
  if (screen === 'intro') {
    const finish = (skipped: boolean) => {
      record('intro-end', { skipped, slide });
      markDone('intro');
      setScreen('car');
    };
    const last = slide === INTRO.length - 1;
    return (
      <main className="page intro">
        <div className="card slide">
          <p className="picture">картинка {slide + 1}</p>
          <p className="lead">{INTRO[slide]}</p>
        </div>
        <section className="bar center">
          <button className="primary" onClick={() => (last ? finish(false) : setSlide(slide + 1))}>
            {last ? 'За дело!' : 'Дальше'}
          </button>
          {!last && <button onClick={() => finish(true)}>Пропустить</button>}
        </section>
      </main>
    );
  }

  const openHelp = (key: HelpKey) => {
    record('help', { key });
    setHelp(key);
  };
  const helpBox = help && (
    <div className="overlay" onClick={() => setHelp(null)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{HELP[help].title}</h2>
        <ul>
          {HELP[help].lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <button className="primary" onClick={() => setHelp(null)}>
          Понятно
        </button>
      </div>
    </div>
  );

  /** Подсказка мамы: одна строка и подсвеченная цель. */
  const tutorBox = (text: string | null) =>
    text && (
      <p className="tutor">
        <span>Мама: «{text}»</span>
        <button
          className="link"
          onClick={() => {
            record('tutor-skip', { at: know.tutor });
            setKnow((k) => ({ ...k, tutor: TUTOR_DONE }));
          }}
        >
          без подсказок
        </button>
      </p>
    );

  const clueOf = (id: string) => v.clues.find((c) => c.id === id)!;
  const whereFound = (id: string) => v.spots.find((s) => s.clueId === id)?.title ?? '';
  const tutor = know.tutor;

  // ---------- Вагон ----------
  if (screen === 'car') {
    const newSpots = state.spotsOpen.filter((id) => !state.visited.includes(id)).length;
    const hint =
      tutor === T.inspect
        ? 'Сыщик, сначала осмотрим вагон.'
        : tutor <= T.meet
          ? `Теперь поговорим. Начни с ${TOYS[TUTOR_TOY].name}а — он тихий.`
          : tutor === T.rest
            ? 'Он пока пьёт чай. Поговори с остальными. Готова — делай вывод.'
            : null;
    return (
      <main className="page">
        <header className="top">
          <div>
            <h1>{DEF.title}</h1>
            <p className="sub">{DEF.intro}</p>
          </div>
        </header>
        {tutorBox(hint)}
        <section className="grid toys">
          {v.toys.map((t) => {
            const info = TOYS[t.toy];
            const talk = state.talks[t.toy];
            const glow = tutor > T.inspect && tutor <= T.meet && t.toy === TUTOR_TOY;
            const resting = !canVisit(state, t.toy);
            return (
              <article className="card" key={t.toy}>
                <h3>{info.name}</h3>
                <p className="muted">{info.look}</p>
                <p>
                  <Hearts n={state.trust[t.toy] ?? 0} /> {talk && <span className="muted">{MOOD_NAMES[talk.mood]}</span>}
                </p>
                <button
                  className={glow ? 'glow' : ''}
                  disabled={resting}
                  onClick={() => {
                    // Пока идёт обучение, в руке должны быть Чай и Прищур: мама учит на них.
                    const next = openTalk(state, t.toy, tutor < TUTOR_DONE ? ['tea', 'squint'] : []);
                    setState(next);
                    setToy(t.toy);
                    setTopic(null);
                    setLog([]);
                    setPlayedInTalk(false);
                    setScreen('talk');
                    record('talk-open', { toy: t.toy, mood: MOOD_NAMES[talkOf(next, t.toy).mood], hand: next.hand });
                    if (tutor === T.rest) tutorTo(TUTOR_DONE);
                    else tutorTo(T.warm);
                  }}
                >
                  {resting ? 'Пьёт чай' : 'Поговорить'}
                </button>
                {resting && <p className="muted small">Загляните пока к другим.</p>}
              </article>
            );
          })}
        </section>
        <section className="bar">
          <button
            className={tutor === T.inspect || (tutor >= TUTOR_DONE && newSpots > 0) ? 'glow' : ''}
            onClick={() => {
              setSpotNote('');
              setScreen('inspect');
              record('inspect-open', { visited: state.visited });
              if (tutor === T.inspect) tutorTo(T.spot);
            }}
          >
            Осмотреть вагон{newSpots > 0 ? ` · новых мест: ${newSpots}` : ''}
          </button>
          <button
            className="primary"
            onClick={() => {
              setScreen('accuse');
              setVerdict(null);
              record('accuse-open', { ...snap(state), facts: knownFacts(state, v).map((f) => f.fact.id) });
              tutorTo(TUTOR_DONE);
            }}
          >
            Сделать вывод
          </button>
        </section>
        {state.found.length > 0 && (
          <section>
            <h2>Улики</h2>
            <div className="grid clues">
              {state.found.map((id) => (
                <article className="card small" key={id}>
                  <h4>{clueOf(id).title}</h4>
                  <p className="muted">{whereFound(id)}</p>
                </article>
              ))}
            </div>
          </section>
        )}
        {helpBox}
      </main>
    );
  }

  // ---------- Осмотр ----------
  if (screen === 'inspect') {
    const leave = () => {
      if (state.visited.length > 0) markDone('inspect');
      record('inspect-leave', { visited: state.visited, found: state.found });
      if (tutor <= T.back) tutorTo(T.meet);
      setScreen('car');
    };
    const hint = tutor === T.spot ? 'Загляни в коробку.' : tutor === T.back ? 'Улика! Где искать дальше, подскажут пассажиры.' : null;
    return (
      <main className="page">
        <header className="top">
          <h1>Осмотр вагона</h1>
          <div className="bar">
            <button onClick={() => openHelp('inspect')}>Как это работает</button>
            {know.done.inspect && (
              <button
                onClick={() => {
                  const next = skipInspect(state, v);
                  record('inspect-skip', { found: next.found });
                  setState(next);
                  setSpotNote('Мама подсказала: две главные улики у вас.');
                }}
              >
                Пропустить
              </button>
            )}
            <button className={`primary ${tutor === T.back ? 'glow' : ''}`} onClick={leave}>
              В вагон
            </button>
          </div>
        </header>
        {tutorBox(hint)}
        <p className="lead">{spotNote}</p>
        <section className="grid spots">
          {v.spots.map((s) => {
            const seen = state.visited.includes(s.id);
            const clue = s.clueId ? clueOf(s.clueId) : null;
            if (!state.spotsOpen.includes(s.id)) {
              return (
                <button key={s.id} className="card spot off" disabled>
                  <h3>?</h3>
                  <p className="muted">Подскажут пассажиры</p>
                </button>
              );
            }
            return (
              <button
                key={s.id}
                className={`card spot ${tutor === T.spot && s.id === 'box' ? 'glow' : ''}`}
                disabled={seen}
                onClick={() => {
                  record('inspect-spot', { spot: s.id, clue: s.clueId ?? null });
                  setState(inspect(state, v, s.id));
                  setSpotNote(clue ? `Улика! ${clue.text}` : (s.emptyText ?? 'Тут ничего.'));
                  if (tutor === T.spot) tutorTo(T.back);
                }}
              >
                <h3>{s.title}</h3>
                {seen && <p className="muted">{clue ? clue.title : 'пусто'}</p>}
              </button>
            );
          })}
        </section>
        {helpBox}
      </main>
    );
  }

  // ---------- Разговор ----------
  if (screen === 'talk' && toy) {
    const info = TOYS[toy];
    const toyCase = v.toys.find((t) => t.toy === toy)!;
    const talk = talkOf(state, toy);
    const marks = know.marks[toy] ?? {};
    const hand = state.hand;
    const done = talk.left <= 0;

    // Обучение: шаг, который сейчас имеет смысл показывать.
    let step: number = tutor;
    if (step === T.warm && (talk.mood > 0 || !hand.some((c) => MOM_CARDS.includes(c)))) step = T.ask;
    if (step === T.ask && !hand.includes('squint')) step = T.clue;
    if (step === T.clue && state.found.length === 0) step = T.free;
    const warmCard = hand.includes('tea') ? 'tea' : hand.find((c) => MOM_CARDS.includes(c));
    const hint = done
      ? tutor < TUTOR_DONE
        ? 'Наговорились. Заканчивай — потом вернёшься.'
        : null
      : step === T.warm
        ? `Стесняется. Сыграй карту «${warmCard ? CARDS[warmCard].name : 'Чай'}».`
        : step === T.ask
          ? topic
            ? 'Теперь Прищур.'
            : 'Выбери тему. О любимом говорят охотнее.'
          : step === T.clue
            ? 'Покажи улику: тема, потом улика. Не подойдёт — не страшно.'
            : step === T.free
              ? 'Дальше сама. Ходов немного — выбирай.'
              : null;

    const apply = (res: { state: CaseState; events: TalkEvent[] }, move: Record<string, unknown>) => {
      record('talk-move', {
        toy,
        ...move,
        moodBefore: MOOD_NAMES[talk.mood],
        moodAfter: MOOD_NAMES[talkOf(res.state, toy).mood],
        changed: res.state !== state,
        events: res.events,
        said: res.events.map(describe),
        revealed: talkOf(res.state, toy).revealed,
        trust: res.state.trust[toy],
        left: talkOf(res.state, toy).left,
        handAfter: res.state.hand,
      });
      setState(res.state);
      // «На карте» пишем только в первый раз; дальше — одна реплика игрушки.
      setLog(res.events.map((e) => (e.type === 'learn' && marks[e.card] ? `«${e.note}»` : describe(e))));
      setKnow((k) => {
        let next = k;
        for (const e of res.events) {
          if (e.type === 'learn') next = withMark(next, toy, e.card, e.kind, e.note);
          // Игрушка проболталась про нрав соседа — метка сразу на карте.
          if (e.type === 'hint' && e.hint.mark) {
            const m = e.hint.mark;
            next = withMark(next, m.toy, m.card, m.kind, TEMPERS[m.toy][m.kind][m.card] ?? e.hint.text);
          }
        }
        return next;
      });
      if (res.state === state) return;
      setPlayedInTalk(true);
      // Обучение идёт дальше, когда сделано то, о чём просила мама.
      const after = talkOf(res.state, toy);
      if (step === T.warm && (move.play === 'card' || after.mood > 0)) tutorTo(T.ask);
      else if (step === T.ask && move.card === 'squint') tutorTo(res.state.found.length > 0 ? T.clue : T.free);
      else if (step === T.clue && move.play === 'clue') tutorTo(T.free);
    };

    const playHand = (index: number) => {
      const card = hand[index];
      if (card === 'gotcha') {
        // Эта карта играется вместе со словами игрушки и уликой.
        const blockedNow = whyNot(talk, toyCase, { kind: 'catch', fact: '', clue: '' });
        if (blockedNow) return setLog([blockedNow]);
        record('catch-open', { toy });
        return setCatching({ index });
      }
      const needsTopic = TOPIC_CARDS.includes(card);
      const blocked = whyNot(talk, toyCase, { kind: 'card', card, topic: topic ?? undefined });
      apply(talkMove(state, v, TEMPERS, toy, { kind: 'hand', index, topic: needsTopic ? (topic ?? undefined) : undefined }), {
        play: 'card',
        card,
        topic: needsTopic ? topic : null,
        blocked,
        handBefore: hand,
      });
    };

    const heard = toyCase.topics.flatMap((t) => {
      const shown = talk.revealed[t.id] ?? 0;
      return [...(shown >= 1 ? [t.simple] : []), ...(shown >= 2 ? [t.deep] : [])];
    });
    const playCatch = (clue: string) => {
      if (!catching?.fact) return;
      apply(talkMove(state, v, TEMPERS, toy, { kind: 'catch', index: catching.index, fact: catching.fact, clue }), {
        play: 'catch',
        card: 'gotcha',
        fact: catching.fact,
        clue,
        handBefore: hand,
      });
      setCatching(null);
    };

    const leave = () => {
      setCatching(null);
      const next = leaveTalk(state, toy);
      record('talk-leave', { toy, mood: MOOD_NAMES[talk.mood], revealed: talk.revealed, dodged: talk.dodged, fav: talk.fav, lensed: talk.lensed, left: talk.left, trust: next.trust[toy] });
      setState(next);
      if (playedInTalk) markDone('talk');
      if (tutor >= T.warm && tutor < T.rest) tutorTo(T.rest);
      setScreen('car');
    };

    return (
      <main className="page">
        <header className="top">
          <div>
            <h1>
              {info.name} <Hearts n={state.trust[toy] ?? 0} />
            </h1>
            <p className="sub">{info.look}</p>
          </div>
          <div className="bar">
            <button onClick={() => openHelp('talk')}>Как это работает</button>
            {know.done.talk && (
              <button
                onClick={() => {
                  const next = skipTalk(state, v, toy);
                  record('talk-skip', { toy, revealed: talkOf(next, toy).revealed });
                  setState(next);
                  setLog(['Мама пересказала главное. Без секрета.']);
                }}
              >
                Пропустить
              </button>
            )}
            <button className={`primary ${done ? 'glow' : ''}`} onClick={leave}>
              Закончить
            </button>
          </div>
        </header>
        {tutorBox(hint)}

        <section className="mood">
          {MOOD_NAMES.map((name, i) => (
            <span key={name} className={`step ${talk.mood === i ? 'on' : ''}`}>
              {name}
            </span>
          ))}
          <span className="moves" aria-label={`Осталось ходов: ${talk.left} из ${VISIT_MOVES}`}>
            {'●'.repeat(talk.left)}
            {'○'.repeat(VISIT_MOVES - talk.left)}
          </span>
        </section>

        <section className="grid topics">
          {toyCase.topics.map((t) => {
            const shown = talk.revealed[t.id] ?? 0;
            const isFav = talk.fav.includes(t.id);
            return (
              <button
                key={t.id}
                className={`card topic ${topic === t.id ? 'picked' : ''} ${step === T.ask && !topic ? 'glow' : ''}`}
                onClick={() => {
                  record('topic', { toy, topic: t.id });
                  setTopic(t.id);
                }}
              >
                <h3>{t.title}</h3>
                <p className="tags">
                  {isFav && <span className="tag good">♥ любимая</span>}
                  {t.id in talk.lensed && <span className="tag">{talk.lensed[t.id] ? 'тут секрет' : 'без секрета'}</span>}
                  {shown < 2 && talk.dodged.includes(t.id) && <span className="tag">{t.secret ? (talk.caught ? 'пойман на слове' : 'что-то скрывает') : 'ещё стесняется'}</span>}
                </p>
                {shown >= 1 && <p>«{t.simple.text}»</p>}
                {shown >= 2 ? <p>«{t.deep.text}»</p> : shown === 1 && <p className="muted">Недоговаривает…</p>}
              </button>
            );
          })}
        </section>

        <section className="log" aria-live="polite">
          {log.map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </section>

        {catching && (
          <section className="card catch">
            <h3>А вот и нет!</h3>
            <p className="muted">{catching.fact ? 'Какая улика с этим не сходится?' : 'Какие слова не сходятся с уликой?'}</p>
            <div className="lines">
              {!catching.fact &&
                heard.map((f) => (
                  <button key={f.id} onClick={() => setCatching({ ...catching, fact: f.id })}>
                    «{f.text}»
                  </button>
                ))}
              {!catching.fact && heard.length === 0 && <p>Пока не к чему придраться: сначала расспросите.</p>}
              {catching.fact && (
                <>
                  <p>«{heard.find((f) => f.id === catching.fact)?.text}»</p>
                  {state.found.map((id) => (
                    <button key={id} onClick={() => playCatch(id)} title={clueOf(id).text}>
                      {clueOf(id).title}
                    </button>
                  ))}
                  {state.found.length === 0 && <p>Улик пока нет: осмотрите вагон.</p>}
                </>
              )}
            </div>
            <button className="link" onClick={() => setCatching(null)}>
              передумала
            </button>
          </section>
        )}

        <section className="grid hand">
          {hand.map((card, i) => {
            const c = CARDS[card];
            const mark = marks[card];
            const blocked = whyNot(talk, toyCase, { kind: 'card', card, topic: topic ?? undefined });
            const glow = (step === T.warm && card === warmCard) || (step === T.ask && !!topic && card === 'squint');
            return (
              <button
                key={`${card}-${i}`}
                className={`card play ${c.who} ${glow ? 'glow' : ''} ${blocked ? 'off' : ''} ${catching?.index === i ? 'picked' : ''}`}
                onClick={() => playHand(i)}
                title={blocked ?? c.text}
              >
                <h4>
                  {c.name} <span className="muted who">{c.who === 'girl' ? 'сыщик' : 'мама'}</span>
                </h4>
                <p>{c.text}</p>
                {mark && <p className={`tag ${mark.kind === 'hate' ? 'bad' : 'good'}`}>{mark.kind === 'love' ? '♥ любит' : '✕ не действует'}</p>}
              </button>
            );
          })}
        </section>

        {state.found.length > 0 && (
          <section className="grid clues">
            {state.found.map((id) => {
              const clue = clueOf(id);
              return (
                <button
                  key={id}
                  className={`card small play ${step === T.clue ? 'glow' : ''}`}
                  title={clue.text}
                  onClick={() => {
                    if (!topic) {
                      record('talk-move', { toy, play: 'clue', clue: id, topic: null, blocked: 'Сначала выберите тему.' });
                      return setLog(['Сначала выберите тему.']);
                    }
                    apply(talkMove(state, v, TEMPERS, toy, { kind: 'clue', clue: id, topic }), { play: 'clue', clue: id, topic });
                  }}
                >
                  <h4>{clue.title}</h4>
                  <p className="muted">{whereFound(id)}</p>
                </button>
              );
            })}
          </section>
        )}
        {helpBox}
      </main>
    );
  }

  // ---------- Вывод ----------
  if (screen === 'accuse') {
    const facts = knownFacts(state, v);
    const submit = () => {
      if (!who) return;
      const res = accuse(state, v, who, why || undefined, proof || undefined);
      record('accuse', {
        who,
        why: why || null,
        proof: proof || null,
        verdict: res.verdict,
        culprit: v.culprit,
        solved: res.state.solved,
        ...snap(res.state),
      });
      setState(res.state);
      setVerdict(res.verdict);
      if (res.verdict !== 'wrong') {
        const id = `${DEF.id}:${v.id}`;
        setKnow((k) => (k.solvedVariants.includes(id) ? k : { ...k, solvedVariants: [...k.solvedVariants, id] }));
        setScreen('summary');
      }
    };
    return (
      <main className="page">
        <header className="top">
          <h1>Вывод</h1>
          <div className="bar">
            <button onClick={() => openHelp('accuse')}>Как это работает</button>
            <button onClick={() => setScreen('car')}>В вагон</button>
          </div>
        </header>
        {verdict === 'wrong' && who && <p className="lead">{TOYS[who].name}: «Это не я! Честное игрушечное». Мама улыбается: «Подумай ещё».</p>}
        <h2>Кто</h2>
        <section className="grid toys">
          {v.toys.map((t) => (
            <button
              key={t.toy}
              className={`card ${who === t.toy ? 'picked' : ''}`}
              onClick={() => {
                record('accuse-who', { who: t.toy });
                setWho(t.toy);
              }}
            >
              <h3>{TOYS[t.toy].name}</h3>
              <Hearts n={state.trust[t.toy] ?? 0} />
            </button>
          ))}
        </section>
        <h2>Почему (по желанию)</h2>
        <select
          value={why}
          onChange={(e) => {
            record('accuse-why', { fact: e.target.value || null });
            setWhy(e.target.value);
          }}
        >
          <option value="">— не называть —</option>
          {facts.map((f) => (
            <option key={f.fact.id} value={f.fact.id}>
              {TOYS[f.toy].name}: {f.fact.text}
            </option>
          ))}
        </select>
        <h2>Чем доказано (по желанию)</h2>
        <select
          value={proof}
          onChange={(e) => {
            record('accuse-proof', { clue: e.target.value || null });
            setProof(e.target.value);
          }}
        >
          <option value="">— не называть —</option>
          {state.found.map((id) => (
            <option key={id} value={id}>
              {clueOf(id).title}
            </option>
          ))}
        </select>
        <section className="bar">
          <button className="primary" disabled={!who} onClick={submit}>
            Назвать виновного
          </button>
        </section>
        {helpBox}
      </main>
    );
  }

  // ---------- Итоги ----------
  const offers = giftOffers(state, v, GIFTS, [...DEF.startDeck, ...know.gifts.filter((c) => c !== giftTaken)]);
  return (
    <main className="page">
      <h1>{state.solved?.brilliant ? 'Дело раскрыто блестяще' : 'Дело раскрыто'}</h1>
      <p className="lead">{v.truth}</p>
      {!state.solved?.brilliant && <p className="muted">Без мотива и улики виновный объясняться не стал.</p>}
      <p className="echo">{DEF.echo}</p>

      <h2>Доверие</h2>
      <section className="grid toys">
        {v.toys.map((t) => (
          <article className="card" key={t.toy}>
            <h3>{TOYS[t.toy].name}</h3>
            <Hearts n={state.trust[t.toy] ?? 0} />
          </article>
        ))}
      </section>

      <h2>Круг дороги</h2>
      <p className="stations">
        <span className="on">● {DEF.region}</span> <span>○ Озёра</span> <span>○ Холмы</span> <span>○ Первый снег</span>
      </p>

      <h2>Станция</h2>
      {offers.length > 0 ? (
        <>
          <p>Пассажиры выходят и дарят карты на память. {offers.length > 1 ? 'Выберите одну:' : ''}</p>
          <section className="grid hand">
            {offers.map(({ toy: from, card }) => (
              <button
                key={card}
                className={`card play mom ${giftTaken === card ? 'picked' : ''}`}
                disabled={giftTaken !== null}
                onClick={() => {
                  record('gift', { from, card });
                  setGiftTaken(card);
                  setKnow((k) => ({ ...k, gifts: [...k.gifts, card] }));
                }}
              >
                <h4>{CARDS[card].name}</h4>
                <p className="muted">от: {TOYS[from].name}</p>
                <p>{CARDS[card].text}</p>
                {giftTaken === card && <p className="tag good">в колоде</p>}
              </button>
            ))}
          </section>
        </>
      ) : (
        <p className="muted">Новых подарков нет: нужна игрушка с двумя сердечками, чьей карты у вас ещё нет.</p>
      )}

      <section className="bar">
        <button className="primary" onClick={start}>
          Сыграть ещё раз
        </button>
        <button onClick={() => setScreen('menu')}>В меню</button>
      </section>
    </main>
  );
}
