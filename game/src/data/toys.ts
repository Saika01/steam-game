import type { CardId, Temper, ToyId } from '../engine/types';

export interface ToyInfo {
  name: string;
  kind: string;
  look: string;
}

export const TOYS: Record<ToyId, ToyInfo> = {
  fufu: { name: 'Мадам Фуфу', kind: 'вязаная лиса', look: 'модница, говорит свысока' },
  colonel: { name: 'Полковник', kind: 'плюшевый медведь с заплаткой', look: 'важный, ворчит, любит порядок' },
  tuk: { name: 'Тук', kind: 'деревянный дятел на колёсиках', look: 'суетливый, всё время стучит' },
  oneear: { name: 'Одноух', kind: 'тряпичный заяц с одним ухом', look: 'тихий и вежливый' },
  bul: { name: 'Капитан Буль', kind: 'резиновый бегемот из ванной', look: 'громкий, хвастается плаваниями' },
  gear: { name: 'Шестерёнка', kind: 'заводная мышь', look: 'быстрая, говорит скороговоркой' },
};

/** Нрав каждой игрушки. Постоянен во всех делах. */
export const TEMPERS: Record<ToyId, Temper> = {
  colonel: {
    love: { tea: 'Крепкий чай — это по-нашему.' },
    hate: { joke: 'Шутки в вагоне? Безобразие.' },
    mood: { tea: 2, joke: -1 },
  },
  fufu: {
    love: { joke: 'Ах, какая прелесть!' },
    hate: { squint: 'Не смотрите на меня так.' },
    mood: { joke: 2 },
    squintMin: 2,
  },
  tuk: {
    love: { cookie: 'Печенье! Мне! Всё!' },
    hate: { lens: 'Ой. Не надо меня разглядывать.' },
    mood: { lens: -1 },
    cookieMax: true,
  },
  oneear: {
    love: { blanket: 'Спасибо. Так спокойнее.' },
    hate: {},
    mood: { blanket: 1 },
  },
  bul: {
    love: { joke: 'Ха! Вот это по-морскому!' },
    hate: { tea: 'Я не пью из чашек. Я пью из моря.' },
    mood: { joke: 2, tea: 0 },
  },
  gear: {
    love: { lens: 'О! Стёклышко! Покажи ещё.' },
    hate: { blanket: 'Некогда-некогда-некогда.' },
    mood: { lens: 1 },
    blanketUseless: true,
  },
};

export interface CardInfo {
  name: string;
  who: 'girl' | 'mom';
  text: string;
}

export const CARDS: Record<CardId, CardInfo> = {
  squint: { name: 'Прищур', who: 'girl', text: 'Открывает следующий факт в теме. Может испортить настроение.' },
  lens: { name: 'Лупа', who: 'girl', text: 'Показывает, есть ли в теме секрет.' },
  tea: { name: 'Чай', who: 'mom', text: 'Настроение лучше на ступень. Дважды подряд не действует.' },
  joke: { name: 'Шутка', who: 'mom', text: 'Настроение лучше на ступень. Разболтавшись, игрушка выдаст сплетню.' },
  blanket: { name: 'Плед', who: 'mom', text: 'Следующий вопрос не испортит настроение.' },
  cookie: { name: 'Печенье', who: 'mom', text: 'Настроение лучше сразу на две ступени.' },
};
