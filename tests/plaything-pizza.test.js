import { pizzaParts } from '../src/game/playthings/pizzaArt.js';
import { placeTopping, clampToPizza, isPizza, isTopped, MAX_TOPPINGS, PLACE_RADIUS, TOPPING_SCALE } from '../src/game/playthings/pizzaRules.js';

const apart = (list) => list.flatMap((a, i) => list.slice(i + 1).map(b => Math.hypot(a.dx - b.dx, a.dy - b.dy)));

describe('pizza toppings', () => {
    test('stay where they were dropped', () => {
        expect(placeTopping(0.2, -0.3, [])).toEqual({ dx: 0.2, dy: -0.3 });
    });

    test('are pulled onto the pizza when dropped at its edge or off it', () => {
        const p = placeTopping(2, 0, []);
        expect(p.dx).toBeCloseTo(PLACE_RADIUS);
        expect(clampToPizza(NaN, undefined)).toEqual({ dx: 0, dy: 0 });
    });

    test('eight dropped on the very same spot can all still be seen', () => {
        const list = [];
        for (let i = 0; i < MAX_TOPPINGS; i++) list.push(placeTopping(0.1, 0.1, list));
        expect(Math.min(...apart(list))).toBeGreaterThan(TOPPING_SCALE * 0.75);
        for (const p of list) expect(Math.hypot(p.dx, p.dy)).toBeLessThanOrEqual(PLACE_RADIUS + 1e-9);
    });

    test('only a pizza is a pizza, and only a topped one is topped', () => {
        const pizza = { itemData: { type: 'emoji', emoji: '🍕' } };
        expect(isPizza(pizza)).toBe(true);
        expect(isPizza({ itemData: { type: 'letter', value: 'P' } })).toBe(false);
        expect(isTopped(pizza)).toBe(false);
        expect(isTopped({ ...pizza, pizzaToppings: [{}] })).toBe(true);
    });
});

describe('the pizza disc texture', () => {
    function fakePlay() {
        const textures = new Map();
        const children = [];
        const scene = {
            scale: { width: 1000, height: 800 },
            textures: {
                exists: (k) => textures.has(k),
                createCanvas: (k) => textures.set(k, {}) && { getContext: () => context, refresh: () => {} },
                getTextureKeys: () => [...textures.keys()],
                remove: (k) => textures.delete(k)
            },
            add: {
                image: (x, y, key) => {
                    const gone = [];
                    const go = {
                        texture: { key }, once: (name, fn) => gone.push(fn),
                        destroy: () => { gone.forEach((fn) => fn()); children.splice(children.indexOf(go), 1); }
                    };
                    children.push(go);
                    return go;
                }
            },
            children: { list: children }
        };
        const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
        return { play: { scene }, textures, children, scene };
    }

    test('the old size goes once nothing shows it, and not before', () => {
        const { play, textures, children, scene } = fakePlay();
        textures.set('something-else', {});
        pizzaParts(play, []);
        const [small] = [...textures.keys()].slice(1);
        scene.scale = { width: 500, height: 400 };
        pizzaParts(play, []);
        expect(textures.has(small)).toBe(true); // the first pizza is still on screen
        children.splice(0, 1);
        pizzaParts(play, []);
        expect(textures.has(small)).toBe(false);
        expect(textures.size).toBe(2); // the current disc, and what is not ours
    });

    test('an old picture still fading out takes its size with it when it goes', () => {
        const { play, textures, children, scene } = fakePlay();
        pizzaParts(play, []);
        scene.scale = { width: 500, height: 400 };
        pizzaParts(play, []); // rebuilt while the first is still leaving
        children[0].destroy();
        expect(textures.size).toBe(1);
    });
});
