/** Put chosen things on the sandbox and drag them with a real pointer (combining specs). */
import { canvasPoint } from './app.js';
import { waitForMoveReady } from './scene.js';

export const items = {
    number: (value, fx, fy) => ({ kind: 'number', value, fx, fy }),
    letter: (value, fx, fy) => ({ kind: 'letter', value, fx, fy }),
    shape: (value, colour, fx, fy) => ({ kind: 'shape', value, colour, fx, fy }),
    emoji: (name, fx, fy) => ({ kind: 'emoji', name, fx, fy }),
};

/** Place the listed items (fractions of the screen); resolves to their ids. */
export async function place(page, list) {
    const ids = await page.evaluate((list) => {
        const s = window.appRoutes.getGameScene();
        const t = s.thingsData, { width, height } = s.debugSnapshot();
        const colour = (name) => ({ ...t.colors.find((c) => c.value === name) });
        return list.map((w) => {
            let item;
            if (w.kind === 'number') item = { ...t.numbers.find((n) => n.value === w.value), color: colour('Green') };
            else if (w.kind === 'letter') {
                item = { ...(t.letters.find((l) => l.value === w.value && l.case === 'upper') || { value: w.value, case: 'upper', chunk: true }), color: colour('Orange') };
            } else if (w.kind === 'shape') item = { ...t.shapes.find((x) => x.value === w.value), color: colour(w.colour) };
            else item = { ...s.emojiData.find((e) => e.en.toLowerCase() === w.name) };
            return s.objectLifecycle.spawnReady(w.kind, item, w.fx * width, w.fy * height).id;
        });
    }, list);
    await page.waitForTimeout(700); // pop-in and settling
    return ids;
}

export const at = (page, id) => page.evaluate((id) => {
    const o = window.appRoutes.getGameScene().objects.find((x) => x.id === id);
    return { x: o.x, y: o.y };
}, id);

/** Drag object `id` to a scene point. hold = pause before letting go (0 = a throw). */
export async function dragTo(page, id, to, { steps = 12, hold = 250, release = true } = {}) {
    await waitForMoveReady(page);
    const from = await at(page, id);
    const o = await canvasPoint(page, 0, 0);
    await page.mouse.move(o.x + from.x, o.y + from.y);
    await page.mouse.down();
    await page.mouse.move(o.x + to.x, o.y + to.y, { steps });
    if (!release) return;
    if (hold) await page.waitForTimeout(hold);
    await page.mouse.up();
}

/** A slow drop of one thing onto another, a little to one side of its centre. */
export async function dragOnto(page, id, targetId, { side = 'right' } = {}) {
    const t = await at(page, targetId);
    await dragTo(page, id, { x: t.x + (side === 'left' ? -12 : 12), y: t.y });
}

export const settle = (page, ms = 900) => page.waitForTimeout(ms);

export const state = (page) => page.evaluate(() => {
    const s = window.appRoutes.getGameScene();
    return {
        overlaps: s.debugSnapshot().overlaps,
        halos: s.children.list.filter((c) => c.texture && c.texture.key === 'tt-halo').length,
        objects: s.objects.map((o) => ({
            id: o.id, x: o.x, y: o.y, type: o.type, made: !!o.made,
            value: o.itemData.value, emoji: o.itemData.emoji, chunk: !!o.itemData.chunk,
            colour: o.itemData.color && o.itemData.color.value,
            captions: (o.allLanguageWords || []).map((g) => g.words.map((w) => w.text.trim()).join(' ')),
        })),
    };
});
