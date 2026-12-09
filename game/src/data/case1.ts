import type { CaseDef, Clue, Spot, ToyInCase, Topic, Variant } from '../engine/types';

const lead = (t: Topic, spot: string): Topic => ({ ...t, lead: spot });
/** Тема с секретом и улики, которыми игрушку ловят на слове. */
const caught = (t: Topic, ...clueIds: string[]): Topic => ({ ...t, caughtBy: clueIds });

/**
 * Дело 1. Пропавший пирог.
 * Вариант А: Тук не удержался и съел. Вариант Б: Полковник в тоннеле испугался,
 * сел на коробку и спрятал раздавленный пирог.
 * У каждой игрушки есть любимая тема и тема с секретом.
 * Секреты игрушек одни и те же в обоих вариантах; меняется только то, чей секрет привёл к происшествию.
 */

type V = 'A' | 'B';

function topic(toy: string, id: string, title: string, simple: string, deep: string, kind?: 'secret' | 'fav', dodge?: string): Topic {
  return {
    id,
    title,
    simple: { id: `${toy}.${id}.s`, text: simple },
    deep: { id: `${toy}.${id}.d`, text: deep },
    ...(kind === 'secret' ? { secret: true } : {}),
    ...(kind === 'fav' ? { favorite: true } : {}),
    ...(dodge ? { dodge } : {}),
  };
}

function toys(v: V): ToyInCase[] {
  return [
    {
      toy: 'fufu',
      hints: [
        { text: 'Заяц всю дорогу прячет лапы в карманы. Что у него там?', spot: 'oneear-seat' },
        { text: 'Полковник без крепкого чая и слова не скажет.', mark: { toy: 'colonel', card: 'tea', kind: 'love' } },
        { text: 'Медведь всю дорогу ёрзает на своём месте.', spot: 'colonel-seat' },
      ],
      topics: [
        topic('fufu', 'pie', 'Пирог', 'Яблочный. Для ярмарки. Лучший в вагоне.', 'Я отошла к зеркалу. Всего на минутку!', 'fav'),
        caught(lead(
          topic('fufu', 'scarf', 'Шарф', 'Шарф как шарф. Не трогайте.', 'Он не мой. Я одолжила и… забыла вернуть.', 'secret', 'Шарф? Какой шарф? Ах, смотрите, яблони!'),
          'fufu-seat',
        ), 'thread'),
        topic(
          'fufu',
          'neighbours',
          'Соседи',
          'Дятел всё время стучит. Медведь всё время ворчит.',
          v === 'A'
            ? 'Когда я вернулась, дятел вытирал клюв салфеткой.'
            : 'Когда я вернулась, медведь сидел не на своём месте.',
        ),
      ],
    },
    {
      toy: 'colonel',
      hints: [
        { text: 'Лиса с этим шарфом носится, будто он золотой. А сама его прячет.', spot: 'fufu-seat' },
        { text: 'Под столиком у дятла непорядок. Проверьте.', spot: 'tuk-table' },
        { text: 'Лиса обожает, когда шутят. Хохочет на весь вагон.', mark: { toy: 'fufu', card: 'joke', kind: 'love' } },
      ],
      topics: [
        caught(
          lead(
            topic('colonel', 'tunnel', 'Тоннель', 'Темноты не боюсь. Тоннель как тоннель.', 'Там темно. А я… не люблю, когда темно.', 'secret', 'Кхм. Тоннель. Да. А вы пробовали здешний чай?'),
            'colonel-under',
          ),
          'torch',
        ),
        topic(
          'colonel',
          'order',
          'Порядок',
          'В вагоне должен быть порядок.',
          v === 'A' ? 'Под столиком у дятла крошки. Безобразие!' : 'Коробки надо ставить на полку, а не на сиденье!',
          'fav',
        ),
        topic(
          'colonel',
          'pie',
          'Пирог',
          'Сладкого не ем. Почти.',
          v === 'A' ? 'Коробка стояла открытая. Я сделал замечание.' : 'В тоннеле я пересел. Куда — не помню.',
        ),
      ],
    },
    {
      toy: 'tuk',
      hints: [
        { text: 'Полковник перед тоннелем что-то прятал под сиденье.', spot: 'colonel-under' },
        { text: 'Заяц кутается в плед и сразу добреет.', mark: { toy: 'oneear', card: 'blanket', kind: 'love' } },
        { text: 'Полковник шуток не понимает. Совсем.', mark: { toy: 'colonel', card: 'joke', kind: 'hate' } },
      ],
      topics: [
        caught(
          topic('tuk', 'sweets', 'Сладкое', 'Я не голодный! Совсем! Ни капельки!', 'Ладно. Я всегда голодный. И таскаю печенье.', 'secret', 'Тук-тук. Кто там? Никого. Я занят.'),
          v === 'A' ? 'crumbs' : 'wrappers',
        ),
        topic(
          'tuk',
          'knock',
          'Стук',
          'Я стучу, когда волнуюсь. Тук. Тук-тук.',
          v === 'A' ? 'По коробке стучал. Чуть-чуть. Она сама открылась!' : 'В тоннеле что-то хрустнуло. Это не я!',
          'fav',
        ),
        topic(
          'tuk',
          'pie',
          'Пирог',
          'Пахло яблоками на весь вагон.',
          v === 'A' ? '…Он был очень вкусный.' : 'Я только понюхал. Честное деревянное.',
        ),
      ],
    },
    {
      toy: 'oneear',
      hints: [
        { text: 'Дятел шуршит чем-то под столом. Я слышал.', spot: 'tuk-table' },
        { text: 'Медведь у себя на месте что-то прячет.', spot: 'colonel-seat' },
        { text: 'Лиса на вопросы не отвечает, пока её не развеселишь.', mark: { toy: 'fufu', card: 'squint', kind: 'hate' } },
      ],
      topics: [
        caught(lead(
          topic('oneear', 'ticket', 'Билет', 'Билет? Он где-то был. Точно был.', 'Я его потерял. Только не говорите проводнице.', 'secret', 'Билет… Ой, у меня ухо зачесалось.'),
          'oneear-seat',
        ), 'pocket'),
        topic(
          'oneear',
          'window',
          'Окно',
          'Я смотрел на яблони. Они красивые.',
          v === 'A' ? 'Слышал стук. Тук-тук-тук, по картону.' : 'В тоннеле кто-то тяжело сел рядом. И охнул.',
          'fav',
        ),
        topic('oneear', 'pie', 'Пирог', 'Я не люблю яблоки.', 'Я вообще морковный.'),
      ],
    },
  ];
}

const sharedClues: Clue[] = [
  {
    id: 'torch',
    title: 'Фонарик',
    text: 'У медведя под сиденьем фонарик. Включённый. Днём.',
    fits: [{ toy: 'colonel', topic: 'tunnel' }],
  },
  {
    id: 'pocket',
    title: 'Пустой кармашек',
    text: 'В кармашке для билета у зайца пусто.',
    fits: [{ toy: 'oneear', topic: 'ticket' }],
  },
  {
    id: 'thread',
    title: 'Чужая метка',
    text: 'На шарфе лисы пришита метка с чужим именем.',
    fits: [{ toy: 'fufu', topic: 'scarf' }],
  },
];

function clues(v: V): Clue[] {
  if (v === 'A') {
    return [
      {
        id: 'pecked',
        title: 'Исклёванная крышка',
        text: 'Крышка коробки вся в мелких дырочках.',
        fits: [
          { toy: 'tuk', topic: 'knock' },
          { toy: 'oneear', topic: 'window' },
          { toy: 'fufu', topic: 'pie' },
        ],
      },
      {
        id: 'crumbs',
        title: 'Крошки под столиком',
        text: 'Под столиком дятла яблочные крошки.',
        fits: [
          { toy: 'tuk', topic: 'sweets' },
          { toy: 'tuk', topic: 'pie' },
          { toy: 'colonel', topic: 'order' },
          { toy: 'fufu', topic: 'neighbours' },
        ],
      },
      {
        id: 'torch',
        title: 'Фонарик',
        text: 'У медведя под сиденьем фонарик. Включённый.',
        fits: [{ toy: 'colonel', topic: 'tunnel' }],
      },
      ...sharedClues,
    ];
  }
  return [
    {
      id: 'squashed',
      title: 'Смятая коробка',
      text: 'Коробка сплющена, будто на неё сели.',
      fits: [
        { toy: 'colonel', topic: 'pie' },
        { toy: 'colonel', topic: 'order' },
        { toy: 'oneear', topic: 'window' },
        { toy: 'fufu', topic: 'pie' },
      ],
    },
    {
      id: 'jam',
      title: 'Пятно на заплатке',
      text: 'На заплатке медведя липкое яблочное пятно.',
      fits: [
        { toy: 'colonel', topic: 'tunnel' },
        { toy: 'colonel', topic: 'pie' },
        { toy: 'fufu', topic: 'neighbours' },
      ],
    },
    {
      id: 'wrappers',
      title: 'Фантики',
      text: 'Под столиком дятла горка фантиков. От печенья.',
      fits: [{ toy: 'tuk', topic: 'sweets' }],
    },
    ...sharedClues,
  ];
}

function spots(v: V): Spot[] {
  return [
    { id: 'box', title: 'Коробка от пирога', open: true, clueId: v === 'A' ? 'pecked' : 'squashed' },
    { id: 'tuk-table', title: 'Под столиком дятла', clueId: v === 'A' ? 'crumbs' : 'wrappers' },
    v === 'A'
      ? { id: 'colonel-seat', title: 'Место медведя', emptyText: 'Чисто. Ни крошки. Образцовый порядок.' }
      : { id: 'colonel-seat', title: 'Место медведя', clueId: 'jam' },
    { id: 'colonel-under', title: 'Под сиденьем медведя', clueId: 'torch' },
    { id: 'oneear-seat', title: 'Место зайца', clueId: 'pocket' },
    { id: 'fufu-seat', title: 'Место лисы', clueId: 'thread' },
    { id: 'window', title: 'Окно', open: true, emptyText: 'За окном яблони. Очень похожи на обои.' },
  ];
}

const variantA: Variant = {
  id: 'A',
  culprit: 'tuk',
  motiveFacts: ['tuk.sweets.d', 'tuk.knock.d', 'tuk.pie.d'],
  proofClues: ['pecked', 'crumbs'],
  keyClues: ['pecked', 'crumbs'],
  truth: 'Тук постучал по коробке, она открылась — и он не удержался. Он всегда голодный, просто стеснялся сказать.',
  spots: spots('A'),
  clues: clues('A'),
  toys: toys('A'),
};

const variantB: Variant = {
  id: 'B',
  culprit: 'colonel',
  motiveFacts: ['colonel.tunnel.d', 'colonel.pie.d'],
  proofClues: ['squashed', 'jam'],
  keyClues: ['squashed', 'jam'],
  truth: 'В тоннеле стало темно, Полковник испугался, пересел — прямо на коробку. Раздавленный пирог он спрятал от стыда.',
  spots: spots('B'),
  clues: clues('B'),
  toys: toys('B'),
};

export const CASE1: CaseDef = {
  id: 'pie',
  title: 'Пропавший пирог',
  region: 'Яблоневые сады',
  intro: 'Мадам Фуфу везла пирог на ярмарку. К полудню коробка пуста. Сыщик берётся за дело.',
  victim: 'fufu',
  echo: 'А на кухне кто-то уже отрезал кусок пирога. До ужина.',
  startDeck: ['squint', 'squint', 'lens', 'gotcha', 'gotcha', 'gotcha', 'tea', 'tea', 'joke', 'blanket'],
  variants: [variantA, variantB],
};
