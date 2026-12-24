import { CombineController } from '../src/game/combine/CombineController.js';
import { enforceCapacity } from '../src/game/systems/ScreenCapacity.js';
import { AutoCleanupManager } from '../src/game/systems/AutoCleanupManager.js';
import things from '../public/things.json';

const rules = { findCombination: () => null, wantedLetters: () => ['T'] };
const config = () => ({
    advanced: { combining: { enabled: true } },
    content: { uppercaseLetters: { enabled: true, weight: 10 }, lowercaseLetters: { enabled: true, weight: 10 } },
    languages: { enabled: [{ code: 'en' }] }
});
const chunk = (value = 'CA', letterCase = 'upper') => ({ type: 'letter', active: true, itemData: { value, case: letterCase, chunk: true } });
const letter = (value) => ({ type: 'letter', active: true, itemData: { value, case: 'upper' } });
const emoji = () => ({ type: 'emoji', active: true, itemData: {} });

function setup(objects, rolls = []) {
    const cfg = config();
    const scene = { objects, thingsData: things, configManager: { config: cfg, getConfig: () => cfg }, gridMode: { enabled: false } };
    const combine = new CombineController(scene, { rules, random: () => (rolls.length ? rolls.shift() : 0) });
    scene.combine = combine;
    return { scene, combine };
}

describe('helpful luck', () => {
    test('with a chunk on screen about 45% of random spawns become a letter, of the chunk\'s case', () => {
        expect(setup([chunk()], [0.44]).combine.luckySpawnType()).toBe('uppercaseLetters');
        expect(setup([chunk()], [0.46]).combine.luckySpawnType()).toBeNull();
        expect(setup([chunk('ca', 'lower')], [0.1]).combine.luckySpawnType()).toBe('lowercaseLetters');
    });

    test('about 65% of random letters are ones the chunk wants', () => {
        expect(setup([chunk()], [0.64, 0]).combine.luckyLetter('uppercaseLetters')).toMatchObject({ value: 'T', case: 'upper', type: 'letter' });
        expect(setup([chunk()], [0.66]).combine.luckyLetter('uppercaseLetters')).toBeNull();
        expect(setup([chunk()], [0, 0]).combine.luckyLetter('lowercaseLetters')).toMatchObject({ value: 't', case: 'lower' });
    });

    test('no chunk, letters off, or combining off: the usual random pick', () => {
        expect(setup([emoji()]).combine.luckySpawnType()).toBeNull();
        expect(setup([emoji()]).combine.luckyLetter('uppercaseLetters')).toBeNull();
        const off = setup([chunk()]);
        off.scene.configManager.config.advanced.combining.enabled = false;
        expect(off.combine.luckySpawnType()).toBeNull();
        expect(off.combine.luckyLetter('uppercaseLetters')).toBeNull();
        const noLetters = setup([chunk()]);
        noLetters.scene.configManager.config.content = {};
        expect(noLetters.combine.luckySpawnType()).toBeNull();
    });
});

describe('what a child made lasts longer', () => {
    test('made things live at least 60 s, single letters 30 s while a chunk waits', () => {
        const { combine } = setup([]);
        expect(combine.keepFor({ ...emoji(), made: true }, 10000, false)).toBe(60000);
        expect(combine.keepFor({ ...emoji(), made: true }, 90000, false)).toBe(90000);
        expect(combine.keepFor(letter('T'), 10000, true)).toBe(30000);
        expect(combine.keepFor(letter('T'), 10000, false)).toBe(10000);
        expect(combine.keepFor(emoji(), 10000, true)).toBe(10000);
    });

    test('auto-cleanup follows those limits', () => {
        const made = { ...emoji(), made: true }, plain = emoji(), waiting = letter('T'), ca = { ...chunk(), made: true };
        const { scene } = setup([made, plain, waiting, ca]);
        scene.objects.forEach(o => { o.lastTouchedTime = Date.now() - 20000; });
        scene.configManager.getAutoCleanupConfig = () => ({ enabled: true, timeoutSeconds: 10 });
        scene.particleManager = { createCleanupParticleEffect: jest.fn() };
        const gone = [];
        scene.removeObject = (o) => gone.push(o);
        new AutoCleanupManager(scene).forceCleanupCheck();
        expect(gone).toEqual([plain]);
    });

    test('a full screen drops plain things first, then wanted letters, and made things last', () => {
        const made = { ...emoji(), made: true }, wanted = letter('T'), spare = letter('Q'), newest = emoji();
        const { scene } = setup([made, wanted, chunk(), spare, newest]);
        scene.objects[2].made = true;
        const gone = [];
        scene.removeObject = (o) => { gone.push(o); scene.objects.splice(scene.objects.indexOf(o), 1); };
        enforceCapacity(scene, 800, 600, 2);
        expect(gone).toEqual([spare, wanted, made]);
    });
});
