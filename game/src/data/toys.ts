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

/** Нрав каждой игрушки. Постоянен во всех делах. Нелюбимая карта никого не обижает — она просто не срабатывает. */
export const TEMPERS: Record<ToyId, Temper> = {
  colonel: {
    love: { tea: 'Крепкий чай — это по-нашему.' },
    hate: { joke: 'Шутка? Я не понял. Повторите по уставу.' },
  },
  fufu: {
    love: { joke: 'Ах, какая прелесть!' },
    hate: { squint: 'Милочка, сначала чай, потом вопросы.' },
  },
  tuk: {
    love: { cookie: 'Печенье! Мне! Всё!' },
    hate: { lens: 'Ой, щекотно! Я в стёклышке вверх ногами!' },
  },
  oneear: {
    love: { blanket: 'Спасибо. Так спокойнее.' },
    hate: {},
  },
  bul: {
    love: { joke: 'Ха! Вот это по-морскому!' },
    hate: { tea: 'Я не пью из чашек. Я пью из моря.' },
  },
  gear: {
    love: { lens: 'О! Стёклышко! Покажи ещё.' },
    hate: { blanket: 'Некогда-некогда-некогда.' },
  },
};

/** Какую карту дарит игрушка на станции. У каждой своя. */
export const GIFTS: Partial<Record<ToyId, CardId>> = {
  fufu: 'compliment',
  colonel: 'whistle',
  tuk: 'cookie',
  oneear: 'carrot',
};

export interface CardInfo {
  name: string;
  who: 'girl' | 'mom';
  text: string;
}

export const CARDS: Record<CardId, CardInfo> = {
  squint: { name: 'Прищур', who: 'girl', text: 'Вопрос по теме.' },
  lens: { name: 'Лупа', who: 'girl', text: 'Есть ли в теме секрет?' },
  tea: { name: 'Чай', who: 'mom', text: 'Помогает оттаять.' },
  joke: { name: 'Шутка', who: 'mom', text: 'Помогает оттаять. Может выдать сплетню.' },
  blanket: { name: 'Плед', who: 'mom', text: 'Помогает оттаять.' },
  cookie: { name: 'Печенье', who: 'mom', text: 'Подарок Тука. Сразу доверяет.' },
  gotcha: { name: 'А вот и нет!', who: 'girl', text: 'Поймать на слове: реплика и улика, которая с ней не сходится.' },
  compliment: { name: 'Комплимент', who: 'mom', text: 'Подарок Фуфу. Помогает оттаять, даже если уже оттаивала.' },
  whistle: { name: 'Свисток', who: 'mom', text: 'Подарок Полковника. +2 хода в этой беседе.' },
  carrot: { name: 'Морковка', who: 'mom', text: 'Подарок Одноуха. Игрушка сразу пробалтывается.' },
};
