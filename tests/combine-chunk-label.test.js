// A letter chunk is captioned and spoken as itself: no colour word, in any language.
import fs from 'fs';
import path from 'path';
import { buildColorizedLabel } from '../src/game/utils/localization.js';
import { SpeechManager } from '../src/game/systems/SpeechManager.js';

const things = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/things.json'), 'utf8'));
const red = things.colors.find(c => c.value === 'Red');
const chunk = { value: 'CA', type: 'letter', case: 'upper', color: red, chunk: true };
const CODES = ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'tlh', 'jbo', 'eo'];

describe('chunk labels', () => {
    test.each(CODES)('%s: caption and speech are the chunk alone', code => {
        expect(buildColorizedLabel(chunk, code)).toBe('CA');
        const tokens = SpeechManager.prototype.tokensFor.call(null, chunk, code);
        expect(tokens).toEqual([{ key: 'letter:CA', role: 'noun', text: 'CA' }]);
    });

    test('a plain letter still has its colour', () => {
        const letter = { value: 'A', type: 'letter', case: 'upper', color: red };
        expect(buildColorizedLabel(letter, 'en')).toBe('Red A');
        expect(SpeechManager.prototype.tokensFor.call(null, letter, 'es').map(t => t.text)).toEqual(['A', 'roja']);
    });
});
