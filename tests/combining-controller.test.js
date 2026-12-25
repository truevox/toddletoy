import { CombineController } from '../src/game/combine/CombineController.js';
import { installPointerState } from '../src/game/input/pointerState.js';

/** A scene with just enough of the sandbox to offer and combine. */
function makeScene() {
    const scene = installPointerState({
        objects: [],
        configManager: { config: { advanced: { combining: { enabled: true } }, languages: { enabled: [{ code: 'en' }] } } },
        gridMode: { enabled: false },
        events: { emit: jest.fn(), once: jest.fn() },
        removeObject: jest.fn(function (o) { o.active = false; scene.objects.splice(scene.objects.indexOf(o), 1); }),
        saveGameState: jest.fn(),
        speechManager: { speakText: jest.fn() },
        audioManager: { playCombine: jest.fn(), endDrag: jest.fn(), silenceDuring: (fn) => fn() },
        particleManager: { createSpawnBurst: jest.fn() },
        objectLifecycle: { spawnReady: jest.fn((type, item, x, y) => thing(scene, x, y, { ...item, type })) }
    });
    return scene;
}

function thing(scene, x, y, itemData) {
    const o = { x, y, width: 100, height: 100, active: true, id: `o${scene.objects.length}-${x}-${y}`,
        type: itemData.type, itemData, __soft: { l: -50, r: 50, t: -50, b: 80, vx: 0, vy: 0 } };
    scene.objects.push(o);
    return o;
}

// two "a" things fit each other and make a "b"; nothing else fits
const rules = {
    findCombination: jest.fn((d, t) => (d.v === 'a' && t.v === 'a'
        ? { kind: 'sum', type: 'number', item: { v: 'b' }, keepTarget: false, say: [d, t] }
        : null)),
    wantedLetters: () => []
};
const item = (v, type = 'number') => ({ v, type });

/** Put a finger on `obj` and drag it to (x, y), the way the input handler does. */
function drag(scene, obj, x, y, id = 1) {
    const r = scene.pointerRegistry;
    const rec = r.begin(id, obj.x, obj.y, 0);
    r.startDrag(id, obj);
    rec.pickedUp = true;
    rec.x = x; rec.y = y;
    obj.x = x; obj.y = y;
    return rec;
}
const release = (scene, id = 1) => { scene.pointerRegistry.stopDrag(id, { t: 1 }); scene.pointerRegistry.end(id); };

describe('CombineController offers', () => {
    let scene, combine;
    beforeEach(() => { scene = makeScene(); combine = new CombineController(scene, { rules }); });

    test('offers the fitting neighbour only once the bodies would start pushing', () => {
        const target = thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        const rec = drag(scene, dragged, 300, 300);
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(false);
        dragged.x = rec.x = 405;
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(true);
        expect(target.offered).toBe(true);
    });

    test('never offers to a press that has not become a drag, or to a thing that does not fit', () => {
        const target = thing(scene, 300, 300, item('a'));
        const other = thing(scene, 300, 500, item('z'));
        const dragged = thing(scene, 300, 310, item('a'));
        const rec = drag(scene, dragged, 300, 310);
        rec.pickedUp = false;
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(false);
        rec.pickedUp = true;
        dragged.y = 500;
        combine.update(0, 16);
        expect(combine.holds(other)).toBe(false);
    });

    test('keeps the offer while nearby (no flicker) and lets go when the drag moves away', () => {
        const target = thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        const rec = drag(scene, dragged, 395, 300);
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(true);
        dragged.x = rec.x = 375;          // a little beyond the entry distance
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(true);
        dragged.x = rec.x = 250;
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(false);
        expect(target.offered).toBe(false);
    });

    test('a second fitting thing being brushed holds still too, though the first keeps the glow', () => {
        const first = thing(scene, 300, 300, item('a'));
        const second = thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        const rec = drag(scene, dragged, 390, 300);
        combine.update(0, 16);
        expect(combine.offeredTo(dragged)).toBe(first);
        dragged.x = rec.x = 397;          // touching the second now, still nearer the first
        combine.update(0, 16);
        expect(combine.offeredTo(dragged)).toBe(first);
        expect(combine.holds(second)).toBe(true);
        expect(second.offered).toBeFalsy(); // only one glows
        release(scene);
        combine.update(0, 16);
        expect(combine.holds(second)).toBe(false);
    });

    test('two fingers never share a target, and a dragged thing is no target', () => {
        const target = thing(scene, 300, 300, item('a'));
        const one = thing(scene, 200, 300, item('a'));
        const two = thing(scene, 400, 300, item('a'));
        drag(scene, one, 250, 300, 1);
        drag(scene, two, 350, 300, 2);
        combine.update(0, 16);
        const offered = [combine.offeredTo(one), combine.offeredTo(two)].filter(Boolean);
        expect(offered).toEqual([target]);
    });

    test('the carried thing is drawn on top with its captions hushed while offered', () => {
        scene.children = { bringToTop: jest.fn() };
        thing(scene, 300, 300, item('a'));
        const dragged = thing(scene, 200, 300, item('a'));
        const caption = { alpha: 1 };
        dragged.allLanguageWords = [{ words: [caption] }];
        const rec = drag(scene, dragged, 250, 300);
        combine.update(0, 16);
        expect(scene.children.bringToTop).toHaveBeenCalledWith(dragged);
        expect(caption.alpha).toBe(0);
        dragged.x = rec.x = 50;
        combine.update(0, 16);
        expect(caption.alpha).toBe(1);
    });

    test('release, setting off and removal all withdraw the offer', () => {
        const target = thing(scene, 300, 300, item('a'));
        const dragged = thing(scene, 200, 300, item('a'));
        drag(scene, dragged, 250, 300);
        combine.update(0, 16);
        scene.configManager.config.advanced.combining.enabled = false;
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(false);
        scene.configManager.config.advanced.combining.enabled = true;
        combine.update(0, 16);
        combine.objectRemoved(target);
        expect(combine.holds(target)).toBe(false);
        combine.update(0, 16);
        release(scene);
        combine.update(0, 16);
        expect(combine.holds(target)).toBe(false);
    });
});

describe('CombineController commit', () => {
    let scene, combine;
    beforeEach(() => { scene = makeScene(); combine = new CombineController(scene, { rules }); });

    test('a drop on a fitting thing replaces both with the result at the target', () => {
        const target = thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        drag(scene, dragged, 470, 300);
        release(scene);
        expect(combine.tryCombine(dragged)).toBe(true);
        expect(scene.objects).toHaveLength(1);
        const [result] = scene.objects;
        expect(result).toMatchObject({ x: 500, y: 300, made: true });
        expect(result.itemData.v).toBe('b');
        expect(target.active).toBe(false);
        expect(scene.events.emit).toHaveBeenCalledWith('combined', { from: [dragged.itemData, target.itemData], item: result.itemData });
        expect(scene.speechManager.speakText).toHaveBeenCalledWith(result, 'both', { say: [dragged.itemData, target.itemData] });
        expect(scene.saveGameState).toHaveBeenCalled();
        expect(combine.tryCombine(dragged)).toBe(false); // never twice
    });

    test('a resting neighbour that was only tapped or wiggled does not combine', () => {
        thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 450, 300, item('a'));
        const rec = drag(scene, dragged, 450, 300);
        rec.x = rec.downX + 12;
        release(scene);
        expect(combine.tryCombine(dragged)).toBe(false);
        expect(scene.objects).toHaveLength(2);
    });

    test('a drop that only touches the edge does not combine', () => {
        thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        drag(scene, dragged, 400, 300); // a whole glyph apart
        release(scene);
        expect(combine.tryCombine(dragged)).toBe(false);
    });

    test('if the result cannot be made, nothing is lost', () => {
        scene.objectLifecycle.spawnReady.mockReturnValueOnce(null);
        thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        drag(scene, dragged, 480, 300);
        release(scene);
        expect(combine.tryCombine(dragged)).toBe(false);
        expect(scene.objects).toHaveLength(2);
    });

    test('in grid mode nothing combines', () => {
        scene.gridMode.enabled = true;
        thing(scene, 500, 300, item('a'));
        const dragged = thing(scene, 100, 300, item('a'));
        drag(scene, dragged, 480, 300);
        release(scene);
        expect(combine.tryCombine(dragged)).toBe(false);
    });

    test('a match keeps the emoji, whichever of the two was dragged', () => {
        rules.findCombination.mockImplementation(() => ({ kind: 'match', type: 'emoji', item: {}, keepTarget: true, say: [] }));
        const bear = thing(scene, 500, 300, item('bear', 'emoji'));
        const b = thing(scene, 100, 300, item('b', 'letter'));
        drag(scene, bear, 120, 300);
        release(scene);
        expect(combine.tryCombine(bear)).toBe(true);
        expect(scene.objects).toEqual([bear]);
        expect(b.active).toBe(false);
        expect(bear.made).toBe(true);
    });
});
