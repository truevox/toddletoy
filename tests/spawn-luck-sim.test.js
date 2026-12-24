// How often a child meets the things that react, with default settings and ordinary taps.
import emojis from '../public/emojis.json';
import { ContentSelector } from '../src/game/systems/ContentSelector.js';
import { ObjectLifecycle } from '../src/game/objects/ObjectLifecycle.js';
import { getDefaults } from '../src/config/manager/ConfigDefaults.js';
import { ContentTypes } from '../src/config/ui/ContentTypes.js';
import { ConfigManager } from '../src/config/ConfigManager.js';

const PLAYTHINGS = { pizza: '🍕', rocket: '🚀', basket: '🧺' };
const TAPS = 20000, ON_SCREEN = 6;

function seeded(seed) {
    let n = seed;
    return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

/** Real selection code, fake scene: the last six things made stay on screen. */
async function tapAway({ off = [], on = [], enabled = true, taps = TAPS } = {}) {
    const config = getDefaults();
    for (const c of off) config.emojiCategories[c].enabled = false;
    for (const c of on) config.emojiCategories[c].enabled = true;
    const scene = {
        objects: [], emojiData: emojis,
        configManager: { getConfig: () => config },
        playthings: { enabled: () => enabled },
        renderManager: {}, saveGameState: () => {}
    };
    const selector = new ContentSelector(scene);
    scene.selectSpawnType = () => selector.selectSpawnType();
    scene.getRandomEmoji = () => selector.getRandomEmoji();
    scene.getRandomShape = async () => ({ value: 'Circle' });
    scene.getRandomLetter = async () => ({ value: 'A' });
    scene.getRandomNumber = async () => ({ value: 3 });
    scene.getRandomColor = async () => ({});
    const lifecycle = new ObjectLifecycle(scene);
    const made = [];
    lifecycle.materialise = (type, itemData) => {
        const obj = { type, itemData, active: true };
        made.push(obj);
        scene.objects.push(obj);
        if (scene.objects.length > ON_SCREEN) scene.objects.shift();
        return obj;
    };
    for (let i = 0; i < taps; i++) await lifecycle.spawnObjectAt(0, 0, 'random');
    return made;
}

const countOf = (made, emoji) => made.filter((o) => o.itemData.emoji === emoji).length;

beforeEach(() => { jest.spyOn(Math, 'random').mockImplementation(seeded(12345)); });
afterEach(() => { Math.random.mockRestore(); });

describe('default taps', () => {
    test('a plaything turns up every 10 to 20 taps, each one every 30 to 60', async () => {
        const made = await tapAway();
        const each = Object.fromEntries(Object.entries(PLAYTHINGS).map(([name, e]) => [name, countOf(made, e)]));
        const any = Object.values(each).reduce((a, b) => a + b, 0);
        process.stdout.write(`taps per plaything: any ${(TAPS / any).toFixed(1)}, ` +
            Object.entries(each).map(([n, c]) => `${n} ${(TAPS / c).toFixed(1)}`).join(', ') + '\n');
        expect(TAPS / any).toBeGreaterThanOrEqual(10);
        expect(TAPS / any).toBeLessThanOrEqual(20);
        for (const [name, count] of Object.entries(each)) {
            expect(TAPS / count).toBeGreaterThanOrEqual(30);
            expect(TAPS / count).toBeLessThanOrEqual(60);
        }
    });

    test.each([
        ['vehicles off: no rocket', ['vehicles'], '🚀'],
        ['food off: no pizza', ['food'], '🍕'],
        ['neither food nor objects: no basket', ['food'], '🧺'],
    ])('%s', async (_, off, emoji) => {
        const made = await tapAway({ off, taps: 5000 });
        expect(countOf(made, emoji)).toBe(0);
    });

    test('the basket still comes with objects on and food off; nothing disabled appears', async () => {
        const made = await tapAway({ off: ['food', 'faces'], on: ['objects'], taps: 5000 });
        expect(countOf(made, '🧺')).toBeGreaterThan(50);
        const cats = new Set(['animals', 'vehicles', 'objects']);
        for (const o of made.filter((x) => x.type === 'emoji')) expect(o.itemData.categories.some((c) => cats.has(c))).toBe(true);
    });
});

describe('the emoji weight default', () => {
    test('40 for a new parent, in the settings form too', () => {
        expect(getDefaults().content.emojis.weight).toBe(40);
        const form = new DOMParser().parseFromString(new ContentTypes(null).render(), 'text/html');
        expect(form.querySelector('#emojis-weight').getAttribute('value')).toBe('40');
        expect(form.querySelector('#emojis-weight-value').textContent).toBe('40');
    });

    test('a saved setting is left as it was', () => {
        const saved = getDefaults();
        saved.content.emojis.weight = 20;
        localStorage.setItem('toddleToyConfig', JSON.stringify(saved));
        expect(new ConfigManager().getConfig().content.emojis.weight).toBe(20);
        localStorage.clear();
    });
});
