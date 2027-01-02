import { test, expect } from '@playwright/test';
import { collectErrors, skipOnboarding, enterSandbox, waitForSpawnReady } from './helpers/app.js';
import { FAKE_SPEECH } from './helpers/fakeSpeech.js';

/** Speech queue, word order and caption highlighting, against the fake speechSynthesis. */
const captions = (page) => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) =>
    o.allLanguageWords.map((g) => g.words.map((w) => w.text).join(' '))));

const spawnAnnounce = (page, fx, fy) => page.evaluate(async ([fx, fy]) => {
    const s = window.appRoutes.getGameScene();
    const { width, height } = s.debugSnapshot();
    return !!(await s.spawnAndAnnounce(width * fx, height * fy, 'shapes'));
}, [fx, fy]);

const spoken = (page) => page.evaluate(() => window.__speech.utterances.map((u) => u.text));

test.describe('Speech', () => {
    test.beforeEach(async ({ context, page }) => {
        await skipOnboarding(context);
        await page.addInitScript(FAKE_SPEECH);
    });

    test('real taps: none spawns while the new one speaks, and older ones are not pulled to the tap', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        const box = await page.locator('#game-container canvas:not(.tt-backdrop)').boundingBox();
        const tap = (fx, fy) => page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
        const things = () => page.evaluate(() => window.appRoutes.getGameScene().objects.map((o) => ({ id: o.id, x: o.x, y: o.y })));
        await tap(0.25, 0.3);
        await expect.poll(async () => (await things()).length).toBe(1);
        await waitForSpawnReady(page);
        const [first] = await things();
        await tap(0.75, 0.55);
        await expect.poll(async () => (await things()).length).toBe(2);
        await tap(0.3, 0.8); // still speaking: the new one jumps here
        await waitForSpawnReady(page);
        let now = await things();
        expect(now).toHaveLength(2);
        expect(Math.hypot(now[0].x - first.x, now[0].y - first.y)).toBeLessThan(40);
        await tap(0.75, 0.2);
        await expect.poll(async () => (await things()).length).toBe(3);
        now = await things();
        expect(Math.hypot(now[0].x - first.x, now[0].y - first.y)).toBeLessThan(40);
        expect(c.pageErrors).toEqual([]);
    });

    test('three quick spawns speak in order and nothing is cut off', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await spawnAnnounce(page, 0.2, 0.3);
        await spawnAnnounce(page, 0.5, 0.3);
        await spawnAnnounce(page, 0.8, 0.3);
        const caps = await captions(page);
        expect(caps).toHaveLength(3);
        const expected = caps.flatMap((c) => c); // en then es for each object, in order
        await expect.poll(async () => (await spoken(page)).length, { timeout: 15000 }).toBe(6);
        expect(await spoken(page)).toEqual(expected);
        expect(await page.evaluate(() => window.__speech.cancels)).toBe(0);
        expect(c.pageErrors).toEqual([]);
    });

    test('four quick spawns drop the oldest waiting request', async ({ page }) => {
        await enterSandbox(page);
        await spawnAnnounce(page, 0.2, 0.25);
        await spawnAnnounce(page, 0.5, 0.25);
        await spawnAnnounce(page, 0.8, 0.25);
        await spawnAnnounce(page, 0.5, 0.65);
        const caps = await captions(page);
        const expected = [...caps[0], ...caps[2], ...caps[3]]; // object 2 was dropped
        await expect.poll(async () => (await spoken(page)).length, { timeout: 15000 }).toBe(6);
        expect(await spoken(page)).toEqual(expected);
        expect(await page.evaluate(() => window.__speech.cancels)).toBe(0);
    });

    test('a red star is "Estrella roja" in speech and caption, and captions highlight on boundaries', async ({ page }) => {
        await enterSandbox(page);
        await page.evaluate(async () => {
            // Hold only the Spanish segment so the test can dispatch its boundary
            // while that utterance is unquestionably active.
            window.__speech.holdIndex = 1;
            window.__speech.suppressBoundaryIndex = 1;
            const s = window.appRoutes.getGameScene();
            const things = await (await fetch('/things.json')).json();
            const star = things.shapes.find((x) => x.value === 'Star');
            const red = things.colors.find((x) => x.value === 'Red');
            const { width, height } = s.debugSnapshot();
            await s.restoreObject({ type: 'shape', id: 'star1', itemData: { ...star, color: red }, x: width / 2, y: height * 0.4 });
            s.announceObject(s.objects[s.objects.length - 1], width / 2, height * 0.4);
        });
        expect(await captions(page)).toEqual([['Red Star', 'Estrella roja']]);
        // Wait until the Spanish utterance is active, then deliver a deterministic
        // word-boundary event. Polling a 120ms highlight window is inherently racy on CI.
        await expect.poll(() => page.evaluate(() => window.__speech.utterances[1]?.started === true), { timeout: 10000 }).toBe(true);
        await page.evaluate(() => {
            const spanish = window.__speech.utterances[1].u;
            if (typeof spanish.onboundary !== 'function') throw new Error('Spanish utterance has no boundary handler');
            spanish.onboundary({ name: 'word', charIndex: 9 });
            window.__speech.holdIndex = null;
            window.__speech.suppressBoundaryIndex = null;
        });
        await expect.poll(() => page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            const o = s.objects[0];
            const words = o.allLanguageWords[1].words;
            const highlighter = s.speechManager.highlighter;
            return {
                lit: highlighter.lit,
                colors: words.map(w => !!w.isTinted ||
                    w.tintTopLeft === 0xffff00 || w.tintTopRight === 0xffff00 ||
                    w.tintBottomLeft === 0xffff00 || w.tintBottomRight === 0xffff00 ||
                    w.style?.color === '#ffff00' || w.style?.color === 'rgb(255, 255, 0)'),
            };
        }), { timeout: 5000, intervals: [10, 25, 50] }).toEqual({ lit: 1, colors: [false, true] });
        await expect.poll(() => spoken(page), { timeout: 10000 }).toEqual(['Red Star', 'Estrella roja']);
        await expect.poll(() => page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            return s.speechManager.highlighter.lit === -1 &&
                s.objects[0].allLanguageWords[1].words.every(w =>
                    w.tintTopLeft !== 0xffff00 && w.tintTopRight !== 0xffff00 &&
                    w.tintBottomLeft !== 0xffff00 && w.tintBottomRight !== 0xffff00 &&
                    w.style?.color !== '#ffff00');
        }), { timeout: 5000 }).toBe(true);
    });

    test('tapping the object that is speaking does not queue a duplicate', async ({ page }) => {
        await enterSandbox(page);
        await spawnAnnounce(page, 0.5, 0.4);
        const result = await page.evaluate(() => {
            const s = window.appRoutes.getGameScene();
            const obj = s.objects[0];
            s.speechManager.speakText(obj, 'both');
            s.speechManager.speakText(obj, 'both');
            return { waiting: s.speechManager.getWaitingObjects().length, speaking: s.speechManager.isObjectSpeaking(obj) };
        });
        expect(result).toEqual({ waiting: 0, speaking: true });
        await expect.poll(async () => (await spoken(page)).length, { timeout: 10000 }).toBe(2);
        await page.waitForTimeout(800);
        expect((await spoken(page)).length).toBe(2);
    });

    test('exiting the toy cancels speech and clears the queue', async ({ page }) => {
        const c = collectErrors(page);
        await enterSandbox(page);
        await spawnAnnounce(page, 0.2, 0.3);
        await spawnAnnounce(page, 0.5, 0.3);
        await expect.poll(async () => (await spoken(page)).length).toBeGreaterThan(0);
        await page.evaluate(() => window.appRoutes.exitToy());
        await expect(page.locator('#toy-mode-selector')).toBeVisible();
        expect(await page.evaluate(() => window.__speech.cancels)).toBeGreaterThan(0);
        const before = (await spoken(page)).length;
        await page.waitForTimeout(1200);
        expect((await spoken(page)).length).toBe(before); // nothing queued survives
        expect(c.pageErrors).toEqual([]);
    });
});
