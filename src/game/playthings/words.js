/**
 * Spoken counts and lists for playthings. Pure.
 *
 * Only the first enabled language is used. English speaks full phrases ("two bananas");
 * other languages can never be made grammatically wrong: countPhrase gives the number
 * word alone and listPhrases names each thing in turn, without numbers.
 *
 *   ctx = { languages: ['en', ...], emojis, things }   (scene.playthings.words())
 *   item = itemData, an emojis.json entry, or an emoji character
 */
import emojisBundled from '../../../public/emojis.json';
import thingsBundled from '../../../public/things.json';
import { detectKind, baseLanguage } from '../speech/labelGrammar.js';
import { buildColorizedLabel, getLocalizedString } from '../utils/localization.js';
import { PLURALS, SHAPE_PLURALS } from './plurals.js';

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

const languageOf = (ctx) => baseLanguage((ctx && ctx.languages && ctx.languages[0]) || 'en');

function resolve(item, ctx) {
    if (typeof item !== 'string') return item || {};
    const found = ((ctx && ctx.emojis) || emojisBundled).find(e => e.emoji === item);
    return found ? { ...found, type: 'emoji' } : { emoji: item, en: item, type: 'emoji' };
}

/** A number as a word: English up to twenty, digits above; other languages from things.json. */
export function numberWord(n, ctx) {
    const lang = languageOf(ctx);
    if (lang === 'en') return ONES[n] || String(n);
    const things = (ctx && ctx.things) || thingsBundled;
    const entry = (things.numbers || []).find(x => x.value === n);
    return (entry && getLocalizedString(entry, lang)) || String(n);
}

function sPlural(word) {
    return /(s|x|ch|sh)$/i.test(word) ? `${word}es` : `${word}s`;
}

/** [one, many] in English. */
function englishForms(data) {
    const kind = data.type || detectKind(data);
    if (kind === 'number') {
        const w = ONES[data.value] || String(data.value);
        return [w, ONES[data.value] ? sPlural(w) : `${w}s`];
    }
    if (kind === 'letter') {
        const v = String(data.value);
        return [v, v.length > 1 ? `${v}s` : `${v}'s`];
    }
    if (kind === 'shape') {
        const forms = SHAPE_PLURALS[data.value] || [String(data.value).toLowerCase(), sPlural(String(data.value).toLowerCase())];
        const colour = data.color ? (getLocalizedString(data.color, 'en') || '').toLowerCase() : '';
        return colour ? forms.map(f => `${colour} ${f}`) : forms;
    }
    const name = data.en || data.emoji || '';
    return PLURALS[name] || [name.toLowerCase(), sPlural(name.toLowerCase())];
}

/** "one apple", "three mice"; other languages: "tres". */
export function countPhrase(n, item, ctx) {
    const number = numberWord(n, ctx);
    if (languageOf(ctx) !== 'en') return number;
    const forms = englishForms(resolve(item, ctx));
    return `${number} ${forms[n === 1 ? 0 : 1]}`;
}

/** The thing's own name in the first enabled language (with colour, where it has one and grammar allows). */
export function nameOf(item, ctx) {
    const data = resolve(item, ctx);
    const lang = languageOf(ctx);
    const things = (ctx && ctx.things) || thingsBundled;
    let source = data;
    if (detectKind(data) === 'number' && !data[lang]) {
        source = { ...((things.numbers || []).find(x => x.value === data.value) || {}), ...data };
    }
    const label = (data.type || detectKind(data)) === 'shape'
        ? buildColorizedLabel(source, lang)
        : getLocalizedString(source, lang);
    return label || String(data.value ?? data.emoji ?? '');
}

/**
 * What to say when telling what is there, one entry per spoken step.
 * English groups like with like in first-seen order ("two apples", "one duck"); numbers stand alone ("five", "five").
 * @returns {{text:string, indices:number[]}[]} indices into `items`, to hop what is named
 */
export function listPhrases(items, ctx) {
    const list = (items || []).map(i => resolve(i, ctx));
    if (languageOf(ctx) !== 'en') return list.map((data, i) => ({ text: nameOf(data, ctx), indices: [i] }));
    const groups = new Map();
    list.forEach((data, i) => {
        // "one five" is a riddle: a number is only itself, and is never counted
        const key = (data.type || detectKind(data)) === 'number' ? i : englishForms(data)[0];
        const group = groups.get(key) || { data, indices: [] };
        group.indices.push(i);
        groups.set(key, group);
    });
    return [...groups].map(([key, g]) => ({
        text: typeof key === 'number' ? numberWord(g.data.value, ctx) : countPhrase(g.indices.length, g.data, ctx),
        indices: g.indices
    }));
}
