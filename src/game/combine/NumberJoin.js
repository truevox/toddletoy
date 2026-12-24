/** Adding: two numbers make their sum, counted aloud when it is small. */
import { generateRangeFallback } from '../utils/numberRangeGenerator.js';
import { copy, plain } from './items.js';

export const MAX_SUM = 9999;
export const COUNT_ALOUD_UP_TO = 10;
export const BOOK_NUMBERS_UP_TO = 20;

/** Spawn-ready number data (no colour) with its words in every enabled language. */
export function numberItem(value, ctx) {
    const entry = (ctx.things?.numbers || []).find(n => n.value === value);
    if (entry) return { ...copy(entry), type: 'number' };
    // Beyond the word list: localised digits, made the same way as large random numbers
    const enabled = (ctx.languages || []).map(code => ({ code }));
    const configManager = { getConfig: () => ({ languages: { enabled } }) };
    return generateRangeFallback({ min: value, max: value, configType: 'largeNumbers', configManager });
}

export function joinNumbers(dragged, target, ctx) {
    const sum = Number(dragged.value) + Number(target.value);
    if (!Number.isInteger(sum) || sum < 0 || sum > MAX_SUM) return null;
    const item = numberItem(sum, ctx);
    if (target.color) item.color = copy(target.color);
    const say = sum <= COUNT_ALOUD_UP_TO
        ? Array.from({ length: sum }, (_, i) => numberItem(i + 1, ctx))
        : [plain(dragged), plain(target)];
    const inBook = sum >= 1 && sum <= BOOK_NUMBERS_UP_TO;
    return {
        kind: 'sum',
        type: 'number',
        item,
        keepTarget: false,
        say,
        discovery: inBook ? { page: 'numbers', key: String(sum) } : null
    };
}
