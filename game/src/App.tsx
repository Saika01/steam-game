import { useEffect, useMemo, useState } from 'react';
import { CASE1 } from './data/case1';
import { CARDS, TEMPERS, TOYS } from './data/toys';
import {
  type CaseState,
  type Verdict,
  accuse,
  askMom,
  getVariant,
  giftGiver,
  inspect,
  knownFacts,
  leaveTalk,
  newCase,
  skipInspect,
  skipTalk,
  talkMove,
  talkOf,
  TRUST_MAX,
} from './engine/case';
import { type Knowledge, loadKnowledge, saveKnowledge, withMark } from './engine/save';
import { MOOD_NAMES, visibleSquintCost, whyNot } from './engine/talk';
import { type CardId, GIRL_CARDS, type TalkEvent, type ToyId } from './engine/types';

type Screen = 'menu' | 'car' | 'inspect' | 'talk' | 'accuse' | 'summary';
type HelpKey = 'inspect' | 'talk' | 'accuse';

const DEF = CASE1;

const HELP: Record<HelpKey, { title: string; lines: string[] }> = {
  inspect: {
    title: 'Осмотр',
    lines: [
      'Нажимайте на места в вагоне. Где-то лежит улика, где-то пусто.',
      'Найденная улика становится картой: её можно показать в разговоре и назвать в выводе.',
      'Двух главных улик хватает, чтобы назвать виновного.',
    ],
  },
  talk: {
    title: 'Разговор',
    lines: [
      'Выберите тему, потом карту. Карты сыщика добывают факты. Мамины карты поднимают настроение.',
      'Простой факт игрушка расскажет, если не дуется. Глубокий — только когда болтает.',
      'Пока игрушка болтает, вопрос ничего не стоит. Два вопроса подряд и больная тема портят настроение.',
      'Улика, показанная к месту, открывает тему целиком и никого не обижает.',
      'Надулась — потеряла сердечко. Мама всегда может её развеселить.',
      'Чего игрушка не выносит и что любит, закрепляется на картах само.',
    ],
  },
  accuse: {
    title: 'Вывод',
    lines: [
      'Назовите виновного. Этого достаточно, чтобы раскрыть дело.',
      'Добавьте мотив и доказательство — дело будет раскрыто блестяще.',
      'Ошиблись — ничего страшного: игрушка обидится, а вы попробуете снова.',
    ],
  },
};

function describe(e: TalkEvent, toyName: string): string {
  switch (e.type) {
    case 'fact':
      return `${e.secret ? 'Секрет. ' : ''}«${e.fact.text}»`;
    case 'mood':
      return `Настроение: ${MOOD_NAMES[e.from]} → ${MOOD_NAMES[e.to]}.`;
    case 'sulk':
      return `${toyName} дуется. Минус сердечко.`;
    case 'lens':
      return e.hasSecret ? 'Лупа: в этой теме что-то спрятано.' : 'Лупа: в этой теме ничего особенного.';
    case 'sore':
      return 'Больная тема! Тут настроение портится сильнее.';
    case 'gossip':
      return `Сплетня: «${e.text}»`;
    case 'miss':
      return 'Улика не к месту.';
    case 'noeffect':
      return e.reason;
    case 'blanket':
      return 'Под пледом уютно: следующий вопрос не обидит.';
    case 'learn':
      return `«${e.note}» Закреплено на карте: ${CARDS[e.card].name} — ${e.kind === 'love' ? 'любит' : 'не выносит'}.`;
  }
}

function pickVariant(k: Knowledge): 'A' | 'B' {
  const fresh = DEF.variants.filter((v) => !k.solvedVariants.includes(`${DEF.id}:${v.id}`));
  const pool = fresh.length > 0 ? fresh : DEF.variants;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function App() {
  const [know, setKnow] = useState<Knowledge>(() => loadKnowledge());
  const [screen, setScreen] = useState<Screen>('menu');
  const [state, setState] = useState<CaseState | null>(null);
  const [toy, setToy] = useState<ToyId | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [help, setHelp] = useState<HelpKey | null>(null);
  const [spotNote, setSpotNote] = useState<string>('');
  const [who, setWho] = useState<ToyId | null>(null);
  const [why, setWhy] = useState<string>('');
  const [proof, setProof] = useState<string>('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [playedInTalk, setPlayedInTalk] = useState(false);

  useEffect(() => saveKnowledge(know), [know]);

  const v = useMemo(() => (state ? getVariant(DEF, state.variant) : null), [state]);

  const start = () => {
    const variant = pickVariant(know);
    // Подаренные карты остаются в колоде на следующие партии.
    const def = { ...DEF, startDeck: [...DEF.startDeck, ...know.gifts] };
    setState(newCase(def, variant, Date.now() % 1_000_000));
    setScreen('car');
    setVerdict(null);
    setWho(null);
    setWhy('');
    setProof('');
    setLog([]);
  };

  if (screen === 'menu' || !state || !v) {
    return (
      <main className="page menu">
        <h1>Чай и алиби</h1>
        <p className="sub">Пробная версия на серых карточках. Дело первое: «{DEF.title}».</p>
        <button className="primary" onClick={start}>
          Начать дело
        </button>
        <p className="note">
          Картинок, звука и анимации пока нет: проверяем, интересно ли играть. Раскрыто вариантов дела:{' '}
          {know.solvedVariants.length} из {DEF.variants.length}.
        </p>
      </main>
    );
  }

  const openHelp = (key: HelpKey) => setHelp(key);
  const helpBox = help && (
    <div className="overlay" onClick={() => setHelp(null)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Как это работает: {HELP[help].title}</h2>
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

  const clueOf = (id: string) => v.clues.find((c) => c.id === id)!;

  // ---------- Вагон ----------
  if (screen === 'car') {
    return (
      <main className="page">
        <header className="top">
          <div>
            <h1>{DEF.title}</h1>
            <p className="sub">За окном: {DEF.region}</p>
          </div>
        </header>
        <p className="lead">{DEF.intro}</p>
        <section className="grid toys">
          {v.toys.map((t) => {
            const info = TOYS[t.toy];
            const talk = state.talks[t.toy];
            return (
              <article className="card" key={t.toy}>
                <h3>{info.name}</h3>
                <p className="muted">{info.kind}</p>
                <p>{info.look}</p>
                <p className="muted">{talk ? `Сейчас ${MOOD_NAMES[talk.mood]}` : 'Ещё не говорили'}</p>
                <button
                  onClick={() => {
                    setToy(t.toy);
                    setTopic(null);
                    setLog([]);
                    setPlayedInTalk(false);
                    setScreen('talk');
                    if (!know.done.talk) openHelp('talk');
                  }}
                >
                  Поговорить
                </button>
              </article>
            );
          })}
        </section>
        <section className="bar">
          <button
            onClick={() => {
              setSpotNote('');
              setScreen('inspect');
              if (!know.done.inspect) openHelp('inspect');
            }}
          >
            Осмотреть вагон
          </button>
          <button
            className="primary"
            onClick={() => {
              setScreen('accuse');
              setVerdict(null);
            }}
          >
            Сделать вывод
          </button>
        </section>
        <section>
          <h2>Улики: {state.found.length}</h2>
          <div className="grid clues">
            {state.found.map((id) => (
              <article className="card small" key={id}>
                <h4>{clueOf(id).title}</h4>
                <p>{clueOf(id).text}</p>
              </article>
            ))}
            {state.found.length === 0 && <p className="muted">Пока ни одной. Осмотрите вагон.</p>}
          </div>
        </section>
        {helpBox}
      </main>
    );
  }

  // ---------- Осмотр ----------
  if (screen === 'inspect') {
    const leave = () => {
      if (state.visited.length > 0 && !know.done.inspect) setKnow({ ...know, done: { ...know.done, inspect: true } });
      setScreen('car');
    };
    return (
      <main className="page">
        <header className="top">
          <h1>Осмотр вагона</h1>
          <div className="bar">
            <button onClick={() => openHelp('inspect')}>Как это работает</button>
            {know.done.inspect && (
              <button
                onClick={() => {
                  setState(skipInspect(state, v));
                  setSpotNote('Мама подсказала, где искать: две главные улики у вас.');
                }}
              >
                Пропустить
              </button>
            )}
            <button className="primary" onClick={leave}>
              Вернуться в вагон
            </button>
          </div>
        </header>
        <p className="lead">{spotNote || 'Куда посмотрим?'}</p>
        <section className="grid spots">
          {v.spots.map((s) => {
            const seen = state.visited.includes(s.id);
            const clue = s.clueId ? clueOf(s.clueId) : null;
            return (
              <button
                key={s.id}
                className={`card spot ${seen ? 'seen' : ''}`}
                disabled={seen}
                onClick={() => {
                  setState(inspect(state, v, s.id));
                  setSpotNote(clue ? `Улика! ${clue.title}. ${clue.text}` : (s.emptyText ?? 'Тут ничего.'));
                }}
              >
                <h3>{s.title}</h3>
                <p className="muted">{seen ? (clue ? `Найдено: ${clue.title}` : 'Пусто') : 'Посмотреть'}</p>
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

    const apply = (res: { state: CaseState; events: TalkEvent[] }) => {
      setState(res.state);
      setLog(res.events.map((e) => describe(e, info.name)));
      let next = know;
      for (const e of res.events) if (e.type === 'learn') next = withMark(next, toy, e.card, e.kind, e.note);
      if (next !== know) setKnow(next);
      if (res.state !== state) setPlayedInTalk(true);
    };

    const playHand = (index: number) => {
      const card = state.deck.hand[index];
      const needsTopic = GIRL_CARDS.includes(card);
      apply(talkMove(state, v, TEMPERS, toy, { kind: 'hand', index, topic: needsTopic ? (topic ?? undefined) : undefined }));
    };

    const leave = () => {
      setState(leaveTalk(state, toy));
      if (playedInTalk && !know.done.talk) setKnow({ ...know, done: { ...know.done, talk: true } });
      setScreen('car');
    };

    return (
      <main className="page">
        <header className="top">
          <div>
            <h1>{info.name}</h1>
            <p className="sub">
              {info.kind} · {info.look}
            </p>
          </div>
          <div className="bar">
            <button onClick={() => openHelp('talk')}>Как это работает</button>
            {know.done.talk && (
              <button
                onClick={() => {
                  setState(skipTalk(state, v, toy));
                  setLog(['Мама пересказала главное. Секрета и сердечек так не получить.']);
                }}
              >
                Пропустить
              </button>
            )}
            <button className="primary" onClick={leave}>
              Закончить разговор
            </button>
          </div>
        </header>

        <section className="mood">
          {MOOD_NAMES.map((name, i) => (
            <span key={name} className={`step ${talk.mood === i ? 'on' : ''}`}>
              {name}
            </span>
          ))}
          {talk.blanket && <span className="tag">под пледом</span>}
          {talk.mood === 0 && <button onClick={() => apply(askMom(state, toy))}>Мама, помоги</button>}
        </section>

        <section className="grid topics">
          {toyCase.topics.map((t) => {
            const shown = talk.revealed[t.id] ?? 0;
            const cost = visibleSquintCost(talk, TEMPERS[toy], t.id, Boolean(marks.squint));
            return (
              <button key={t.id} className={`card topic ${topic === t.id ? 'picked' : ''}`} onClick={() => setTopic(t.id)}>
                <h3>{t.title}</h3>
                <p className="tags">
                  {talk.sore.includes(t.id) && <span className="tag bad">больная тема</span>}
                  {t.id in talk.lensed && (
                    <span className={`tag ${talk.lensed[t.id] ? 'bad' : ''}`}>
                      {talk.lensed[t.id] ? 'тут секрет' : 'секрета нет'}
                    </span>
                  )}
                </p>
                <p>{shown >= 1 ? `«${t.simple.text}»` : '…'}</p>
                <p>{shown >= 2 ? `«${t.deep.text}»` : shown === 1 ? 'Что-то недоговаривает.' : ''}</p>
                {shown < 2 && talk.mood > 0 && <p className="muted">{cost === 0 ? 'Прищур сейчас: даром' : `Прищур сейчас: −${cost} к настроению`}</p>}
              </button>
            );
          })}
        </section>

        <section className="log" aria-live="polite">
          {log.length === 0 ? <p className="muted">Выберите тему, потом карту.</p> : log.map((l, i) => <p key={i}>{l}</p>)}
        </section>

        <h2>Карты в руке</h2>
        <section className="grid hand">
          {state.deck.hand.map((card, i) => {
            const c = CARDS[card];
            const mark = marks[card];
            const blocked = whyNot(talk, toyCase, { kind: 'card', card, topic: topic ?? undefined });
            return (
              <button key={`${card}-${i}`} className={`card play ${c.who}`} onClick={() => playHand(i)} title={blocked ?? c.text}>
                <h4>{c.name}</h4>
                <p className="muted">{c.who === 'girl' ? 'сыщик' : 'мама'}</p>
                <p>{c.text}</p>
                {mark && <p className={`tag ${mark.kind === 'hate' ? 'bad' : 'good'}`}>{mark.kind === 'love' ? '♥ любит' : '✕ не выносит'}</p>}
                {blocked && <p className="muted">{blocked}</p>}
              </button>
            );
          })}
        </section>

        <h2>Улики</h2>
        <section className="grid clues">
          {state.found.length === 0 && <p className="muted">Улик пока нет. Они находятся при осмотре вагона.</p>}
          {state.found.map((id) => {
            const clue = clueOf(id);
            return (
              <button
                key={id}
                className="card small play"
                onClick={() => {
                  if (!topic) return setLog(['Сначала выберите тему.']);
                  apply(talkMove(state, v, TEMPERS, toy, { kind: 'clue', clue: id, topic }));
                }}
              >
                <h4>{clue.title}</h4>
                <p>{clue.text}</p>
              </button>
            );
          })}
        </section>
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
      setState(res.state);
      setVerdict(res.verdict);
      if (res.verdict !== 'wrong') {
        const id = `${DEF.id}:${v.id}`;
        if (!know.solvedVariants.includes(id)) setKnow({ ...know, solvedVariants: [...know.solvedVariants, id] });
        setScreen('summary');
      }
    };
    return (
      <main className="page">
        <header className="top">
          <h1>Вывод</h1>
          <div className="bar">
            <button onClick={() => openHelp('accuse')}>Как это работает</button>
            <button onClick={() => setScreen('car')}>Вернуться в вагон</button>
          </div>
        </header>
        {verdict === 'wrong' && who && (
          <p className="lead">
            Мама: «Сыщик, ты уверена?» {TOYS[who].name} обиженно отворачивается. Попробуйте ещё раз.
          </p>
        )}
        <h2>Кто</h2>
        <section className="grid toys">
          {v.toys.map((t) => (
            <button key={t.toy} className={`card ${who === t.toy ? 'picked' : ''}`} onClick={() => setWho(t.toy)}>
              <h3>{TOYS[t.toy].name}</h3>
              <p className="muted">{TOYS[t.toy].kind}</p>
            </button>
          ))}
        </section>
        <h2>Почему (по желанию)</h2>
        <select value={why} onChange={(e) => setWhy(e.target.value)}>
          <option value="">— не называть —</option>
          {facts.map((f) => (
            <option key={f.fact.id} value={f.fact.id}>
              {TOYS[f.toy].name}: {f.fact.text}
            </option>
          ))}
        </select>
        <h2>Чем доказано (по желанию)</h2>
        <select value={proof} onChange={(e) => setProof(e.target.value)}>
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
  const giver = giftGiver(state, v);
  const giftOptions: CardId[] = ['blanket', 'cookie'];
  return (
    <main className="page">
      <h1>{state.solved?.brilliant ? 'Дело раскрыто блестяще' : 'Дело раскрыто'}</h1>
      <p className="lead">{v.truth}</p>
      {state.solved?.brilliant ? (
        <p>{TOYS[v.culprit].name} сам всё объяснил и помирился с {TOYS[DEF.victim].name}.</p>
      ) : (
        <p className="muted">Мотив и доказательство названы не были: виновный найден, но объясняться не стал.</p>
      )}
      <p className="muted">Попыток: {state.solved?.tries ?? 1}.</p>
      <p className="echo">{DEF.echo}</p>

      <h2>Доверие</h2>
      <section className="grid toys">
        {v.toys.map((t) => {
          const n = state.trust[t.toy] ?? 0;
          return (
            <article className="card" key={t.toy}>
              <h3>{TOYS[t.toy].name}</h3>
              <p className="hearts">
                {'♥'.repeat(n)}
                {'♡'.repeat(TRUST_MAX - n)}
              </p>
            </article>
          );
        })}
      </section>

      <h2>Круг дороги</h2>
      <p className="stations">
        <span className="on">● {DEF.region}</span> <span>○ Озёра</span> <span>○ Холмы</span> <span>○ Первый снег</span>
      </p>

      <h2>Станция</h2>
      {giver ? (
        <>
          <p>{TOYS[giver].name} выходит и оставляет подарок на память. Выберите одну карту:</p>
          <section className="grid hand">
            {giftOptions.map((card) => (
              <button
                key={card}
                className={`card play mom ${know.gifts.includes(card) ? 'picked' : ''}`}
                onClick={() => !know.gifts.includes(card) && setKnow({ ...know, gifts: [...know.gifts, card] })}
              >
                <h4>{CARDS[card].name}</h4>
                <p>{CARDS[card].text}</p>
                {know.gifts.includes(card) && <p className="tag good">в колоде</p>}
              </button>
            ))}
          </section>
        </>
      ) : (
        <p className="muted">Никто не оставил подарка: для этого игрушке нужно хотя бы два сердечка.</p>
      )}

      <section className="bar">
        <button className="primary" onClick={start}>
          Сыграть дело ещё раз
        </button>
        <button onClick={() => setScreen('menu')}>В меню</button>
      </section>
      <p className="note">Второе дело появится в следующей версии. У этого дела два варианта виновного.</p>
    </main>
  );
}
