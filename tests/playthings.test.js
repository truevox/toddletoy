import { Playthings } from '../src/game/playthings/Playthings.js';
import { Attachments, MAX_PER_OBJECT } from '../src/game/playthings/Attachments.js';
import { countPhrase, listPhrases, numberWord, nameOf } from '../src/game/playthings/words.js';
import { PLURALS } from '../src/game/playthings/plurals.js';
import emojis from '../public/emojis.json';
import things from '../public/things.json';
import { REGISTRY } from '../src/game/playthings/registry.js';
import { CombineController } from '../src/game/combine/CombineController.js';
import { installPointerState } from '../src/game/input/pointerState.js';

const go = (extra = {}) => ({
    x: 0, y: 0, width: 50, height: 50, scaleX: 1, scaleY: 1, angle: 0, alpha: 1, visible: true, active: true, depth: 0,
    destroy: jest.fn(), setDepth(d) { this.depth = d; }, ...extra
});
const host = (extra = {}) => go({ x: 300, y: 200, width: 100, height: 100, originX: 0.5, originY: 0.5, ...extra });

describe('words', () => {
    const en = { languages: ['en'], emojis, things };
    const es = { languages: ['es', 'en'], emojis, things };

    test('English counts in full phrases, with irregulars and mass nouns', () => {
        expect(countPhrase(1, '🍎', en)).toBe('one apple');
        expect(countPhrase(1, '🍎')).toBe('one apple');
        expect(countPhrase(2, '🍌', en)).toBe('two bananas');
        expect(countPhrase(3, '🐭', en)).toBe('three mice');
        expect(countPhrase(2, '🐠', en)).toBe('two fish');
        expect(countPhrase(2, '🧀', en)).toBe('two pieces of cheese');
        expect(countPhrase(1, '🍇', en)).toBe('one bunch of grapes');
        expect(countPhrase(2, '🥛', en)).toBe('two glasses of milk');
        expect(countPhrase(2, '😎', en)).toBe('two cool faces');
        expect(countPhrase(25, '🦆', en)).toBe('25 ducks');
    });

    test('every emoji in the toy has an English name to count', () => {
        const missing = emojis.filter((e) => !PLURALS[e.en]).map((e) => e.en);
        expect(missing).toEqual([]);
    });

    test('letters, numbers and coloured shapes', () => {
        expect(countPhrase(2, { value: 'A', case: 'upper', type: 'letter' }, en)).toBe("two A's");
        expect(countPhrase(2, { value: 5, type: 'number' }, en)).toBe('two fives');
        expect(countPhrase(2, { value: 6, type: 'number' }, en)).toBe('two sixes');
        const red = things.colors.find((c) => c.value === 'Red');
        expect(countPhrase(1, { ...things.shapes[0], type: 'shape', color: red }, en)).toBe('one red circle');
    });

    test('other languages: the number word alone, and names without numbers', () => {
        expect(countPhrase(3, '🍎', es)).toBe('Tres');
        expect(numberWord(2, es)).toBe('Dos');
        expect(listPhrases(['🍎', '🍎', '🦆'], es).map((p) => p.text)).toEqual(['Manzana', 'Manzana', 'Pato']);
        expect(nameOf({ value: 2, type: 'number' }, es)).toBe('Dos');
    });

    test('English lists group like with like and say which were named', () => {
        expect(listPhrases(['🍎', '🦆', '🍎'], en)).toEqual([
            { text: 'two apples', indices: [0, 2] },
            { text: 'one duck', indices: [1] }
        ]);
    });

    test('numbers in a list are just the number, each said for itself', () => {
        const five = { value: 5, type: 'number' };
        expect(listPhrases([five], en)).toEqual([{ text: 'five', indices: [0] }]);
        expect(listPhrases([five, '🍎', { ...five }], en).map((p) => p.text)).toEqual(['five', 'one apple', 'five']);
    });
});

describe('Playthings', () => {
    let scene;
    beforeEach(() => {
        scene = { objects: [], events: { once: jest.fn() }, configManager: { config: { advanced: {} } }, gridMode: { enabled: false } };
        jest.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => console.warn.mockRestore());

    test('ships with an empty registry, and with no modules every question is no', () => {
        expect(REGISTRY).toEqual(expect.any(Array));
        const play = new Playthings(scene, []);
        for (const hook of ['fits', 'owns', 'keeps', 'tap', 'fling', 'pointerDown']) expect(play[hook]({})).toBe(false);
        expect(play.serialize({})).toBeUndefined();
    });

    test('a module that throws is logged once and breaks nothing', () => {
        const bad = { id: 'bad', tap() { throw new Error('x'); }, update() { throw new Error('y'); }, save() { throw new Error('z'); } };
        const good = { id: 'good', tap: () => true, update: jest.fn(), save: () => ({ n: 1 }) };
        const play = new Playthings(scene, [() => bad, () => good]);
        expect(play.tap({})).toBe(true);
        play.tap({});
        play.update(0, 16);
        play.update(16, 16);
        expect(good.update).toHaveBeenCalledTimes(2);
        expect(play.serialize({})).toEqual({ good: { n: 1 } });
        expect(console.warn).toHaveBeenCalledTimes(3);
    });

    test('switched off or in grid mode: hooks are quiet, reset once, data still saved', () => {
        const m = { id: 'm', tap: () => true, owns: () => true, reset: jest.fn(), update: jest.fn(), save: () => ({ a: 1 }), removed: jest.fn() };
        const play = new Playthings(scene, [() => m]);
        scene.configManager.config.advanced.combining = { enabled: false };
        play.update(0, 16);
        play.update(0, 16);
        expect(m.reset).toHaveBeenCalledTimes(1);
        expect(m.update).not.toHaveBeenCalled();
        expect(play.tap({})).toBe(false);
        expect(play.owns({})).toBe(false);
        expect(play.serialize({})).toEqual({ m: { a: 1 } });
        play.objectRemoved({});
        expect(m.removed).toHaveBeenCalled();
        scene.configManager.config.advanced.combining.enabled = true;
        scene.gridMode.enabled = true;
        expect(play.tap({})).toBe(false);
    });

    test('unknown saved data is kept, a late module restores it, corrupt data is ignored', () => {
        const obj = {};
        const play = new Playthings(scene, []);
        play.restore(obj, 'rubbish');
        play.restore(obj, [1]);
        expect(obj.playData).toBeUndefined();
        play.restore(obj, { late: { n: 2 } });
        expect(play.serialize(obj)).toEqual({ late: { n: 2 } });
        scene.objects.push(obj);
        const restore = jest.fn(() => { throw new Error('bad data'); });
        play.add({ id: 'late', restore, save: () => undefined });
        expect(restore).toHaveBeenCalledWith(obj, { n: 2 }, undefined);
        expect(play.serialize(obj)).toBeUndefined();
    });

    test('drop goes only to a module whose fits says yes, first one first', () => {
        const a = { id: 'a', fits: () => false, drop: jest.fn(() => true) };
        const b = { id: 'b', fits: () => true, drop: jest.fn(() => true) };
        const play = new Playthings(scene, [() => a, () => b]);
        expect(play.drop({}, {})).toBe(true);
        expect(a.drop).not.toHaveBeenCalled();
        expect(b.drop).toHaveBeenCalled();
    });
});

describe('CombineController with playthings', () => {
    const make = () => {
        const scene = installPointerState({
            objects: [], events: { once: jest.fn() }, gridMode: { enabled: false },
            configManager: { config: { advanced: {}, languages: { enabled: [{ code: 'en' }] } } }
        });
        const rules = { findCombination: jest.fn(() => null) };
        const combine = new CombineController(scene, { rules });
        return { scene, combine, rules };
    };

    test('a module fit is asked every time (a full basket stops glowing)', () => {
        const { scene, combine, rules } = make();
        let full = false;
        scene.playthings = new Playthings(scene, [() => ({ id: 'm', fits: () => !full })]);
        const a = { itemData: { en: 'a' } }, b = { itemData: { en: 'b' } };
        expect(combine.fits(a, b)).toBe(true);
        full = true;
        expect(combine.fits(a, b)).toBe(false);
        expect(rules.findCombination).toHaveBeenCalledTimes(2); // the rule answer is cached (both sides once)
    });

    test('an owned thing is no target unless its module says so, and no rule applies to it', () => {
        const { scene, combine } = make();
        combine.rules.findCombination.mockReturnValue({ kind: 'x' });
        let targetable = false;
        const target = { itemData: {}, active: true };
        scene.playthings = new Playthings(scene, [() => ({ id: 'm', owns: (o) => o === target, targetable: () => targetable, fits: () => false })]);
        expect(combine.available(target, {})).toBe(false);
        targetable = true;
        expect(combine.available(target, {})).toBe(true);
        expect(combine.fits({ itemData: {} }, target)).toBe(false);
    });
});

describe('Attachments', () => {
    const sceneWith = (list) => ({ children: { list }, movementManager: { setObjectPosition: jest.fn() } });

    test('offsets and sizes are shares of the host glyph, turned with it', () => {
        const obj = host(), a = go(), list = [obj, a];
        const att = new Attachments(sceneWith(list));
        att.add(obj, a, { dx: 0.5, dy: 0, scale: 0.4 });
        expect([a.x, a.y]).toEqual([350, 200]);
        expect(a.scaleY).toBeCloseTo(0.8); // 40 px tall from a 50 px object
        obj.angle = 90;
        obj.scaleX = obj.scaleY = 2; // lifted twice as big: the attachment follows
        att.place(obj);
        expect(a.x).toBeCloseTo(300);
        expect(a.y).toBeCloseTo(300);
        expect(a.scaleY).toBeCloseTo(1.6);
        expect(a.angle).toBe(90);
    });

    test('bounds and hit box are at rest, so motion never changes a size', () => {
        const obj = host(), att = new Attachments(sceneWith([obj]));
        const one = att.add(obj, go(), { dx: 1, scale: 0.5 });
        obj.angle = 45; obj.scaleX = 1.2;
        expect(one.getBounds()).toMatchObject({ x: 375, y: 175, width: 50, height: 50 });
        expect(one.getBounds().contains(400, 200)).toBe(true);
    });

    test('drawn directly above or below the host, wherever the host moves in the order', () => {
        const obj = host(), other = go(), front = go(), back = go();
        const list = [obj, other, front, back];
        const att = new Attachments(sceneWith(list));
        att.add(obj, front);
        att.add(obj, back, { behind: true });
        expect(list).toEqual([back, obj, front, other]);
        list.splice(list.indexOf(obj), 1); list.push(obj); // brought to the top
        att.update(16);
        expect(list).toEqual([other, back, obj, front]);
    });

    test('destroyed exactly once, by remove, clear or the ghost, and bounded in number', () => {
        const obj = host(), att = new Attachments(sceneWith([obj]));
        const a = go(), b = go();
        const one = att.add(obj, a);
        att.add(obj, b);
        att.remove(one);
        att.remove(one);
        att.clear(obj);
        att.clear(obj);
        expect([a.destroy.mock.calls.length, b.destroy.mock.calls.length]).toEqual([1, 1]);
        const c = go();
        const three = att.add(obj, c);
        att.detach(obj, true); // the ghost has it now
        att.remove(three);
        expect(c.destroy).not.toHaveBeenCalled();
        for (let i = 0; i < MAX_PER_OBJECT; i++) att.add(obj, go());
        const extra = go();
        expect(att.add(obj, extra)).toBeNull();
        expect(extra.destroy).toHaveBeenCalled();
    });

    test('a hidden glyph stays hidden while attachments show, and a hop lifts then lands', () => {
        const obj = host(), a = go(), att = new Attachments(sceneWith([obj, a]));
        const one = att.add(obj, a);
        att.hideGlyph(obj);
        expect(obj.alpha).toBe(0);
        expect(a.alpha).toBe(1);
        att.hop(one);
        att.update(100);
        expect(a.y).toBeLessThan(200);
        for (let i = 0; i < 6; i++) att.update(100);
        expect(a.y).toBe(200);
    });
});
