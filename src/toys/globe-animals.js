/**
 * Animals where they really live, for the globe. Names come from
 * public/emojis.json where the animal is there already; the rest are in `names`.
 * Land animals sit in big countries away from the country's name; sea animals
 * sit well clear of land.
 */
import emojiData from '../../public/emojis.json';
import { SPEECH_LANG } from './globe-intl.js';

const CODES = ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'tlh', 'jbo', 'eo'];
const names = list => Object.fromEntries(CODES.map((c, i) => [c, list.split('|')[i]]));

// Not in emojis.json (in the order of CODES). Worth a native speaker's check. Klingon
// and Lojban are left empty unless the word is a real one: English is used instead.
const EXTRA = {
  '🦘': names('Kangaroo|Canguro|袋鼠|कंगारू|كنغر|Kangourou|ক্যাঙ্গারু|Canguru|Кенгуру|Kanguru|||Kanguruo'),
  '🐘': names('Elephant|Elefante|大象|हाथी|فيل|Éléphant|হাতি|Elefante|Слон|Gajah||xanto|Elefanto'),
  '🦒': names('Giraffe|Jirafa|长颈鹿|जिराफ़|زرافة|Girafe|জিরাফ|Girafa|Жираф|Jerapah|||Ĝirafo'),
  '🦙': names('Llama|Llama|美洲驼|लामा|لاما|Lama|লামা|Lhama|Лама|Llama|||Lamao'),
  '🐪': names('Camel|Camello|骆驼|ऊँट|جمل|Chameau|উট|Camelo|Верблюд|Unta||kumte|Kamelo'),
  '🦬': names('Bison|Bisonte|野牛|बाइसन|بيسون|Bison|বাইসন|Bisão|Бизон|Bison|||Bizono'),
  '🐧': names('Penguin|Pingüino|企鹅|पेंगुइन|بطريق|Manchot|পেঙ্গুইন|Pinguim|Пингвин|Penguin|||Pingveno'),
  '🐻‍❄️': names('Polar bear|Oso polar|北极熊|ध्रुवीय भालू|دب قطبي|Ours polaire|মেরু ভালুক|Urso polar|Белый медведь|Beruang kutub|||Blanka urso'),
};

// id, emoji, lon, lat, home (a country name, or null for the sea), voice pitch (Hz)
const ROWS = [
  ['panda', '🐼', 103, 30, 'China', 520],
  ['horse', '🐴', 96, 45.5, 'Mongolia', 330],
  ['tiger', '🐯', 136.5, 47, 'Russia', 220],
  ['bear', '🐻', 68, 62, 'Russia', 180],
  ['koala', '🐨', 147, -33, 'Australia', 440],
  ['kangaroo', '🦘', 127, -24, 'Australia', 360],
  ['camel', '🐪', 6, 24.5, 'Algeria', 250],
  ['giraffe', '🦒', 21, 10, 'Chad', 390],
  ['elephant', '🐘', 28, 0.5, 'Democratic Republic of the Congo', 150],
  ['lion', '🦁', 37.5, -9, 'Tanzania', 200],
  ['monkey', '🐵', -63, -4, 'Brazil', 700],
  ['llama', '🦙', -71, -15, 'Peru', 400],
  ['bison', '🦬', -104, 38, 'United States', 170],
  ['wolf', '🐺', -112, 61, 'Canada', 310],
  ['polarbear', '🐻‍❄️', -140, 75, null, 210],
  ['penguin', '🐧', -9, -71.5, 'Antarctica', 600],
  ['whale', '🐳', -132, -34, null, 110],
  ['dolphin', '🐬', -24, -14, null, 880],
  ['octopus', '🐙', 165, 26, null, 480],
  ['turtle', '🐢', -108, 8, null, 280],
  ['fish', '🐠', 154, -18, null, 760],
];

const known = emoji => emojiData.find(e => e.emoji === emoji);

export const ANIMALS = ROWS.map(([id, emoji, lon, lat, home, pitch]) =>
  ({ id, emoji, lon, lat, home, pitch, names: EXTRA[emoji] || known(emoji) }));

/**
 * [{code, lang, name}] for the chosen languages, never empty. A language with no
 * name for this animal gets the English one, said with an English voice.
 */
export function animalNames(animal, codes) {
  const out = [];
  for (const wanted of codes.length ? codes : ['en']) {
    const code = animal.names[wanted] && SPEECH_LANG[wanted] ? wanted : 'en';
    if (!out.some(n => n.code === code)) out.push({ code, lang: SPEECH_LANG[code], name: animal.names[code] });
  }
  return out;
}
