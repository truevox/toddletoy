/**
 * @jest-environment jsdom
 */
import { AtomsToy } from '../src/toys/atoms/AtomsToy.js';
import { computeLayout } from '../src/toys/atoms/layout.js';

describe('the atoms toy rests when nothing is happening', () => {
  let origGetContext, frames, now, toy;

  beforeEach(() => {
    document.body.innerHTML = '';
    origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = () => null;
    frames = []; now = 0;
    window.requestAnimationFrame = cb => frames.push(cb);
    window.cancelAnimationFrame = () => { frames.length = 0; };
    toy = new AtomsToy({ navigate() {} }, null);
    toy.show();
  });
  afterEach(() => { toy.destroy(); HTMLCanvasElement.prototype.getContext = origGetContext; });

  /** Run frames until the loop stops asking; returns the seconds it took. */
  function runUntilAsleep(limit = 20) {
    const from = now;
    while (frames.length && now - from < limit * 1000) { now += 16; frames.shift()(now); }
    expect(frames).toHaveLength(0);
    return (now - from) / 1000;
  }

  const tray = i => toy.layout.tray[i];

  test('an empty table sleeps after a short settle', () => {
    expect(runUntilAsleep()).toBeLessThan(1.5);
  });

  test('a touch wakes it, a held finger keeps it awake, and it sleeps again', () => {
    runUntilAsleep();
    toy._down(1, tray(0).x, tray(0).y, 0);
    expect(frames).toHaveLength(1);
    for (let i = 0; i < 400; i++) { now += 16; frames.shift()(now); }
    expect(frames).toHaveLength(1);
    toy._up(1, 10, false);
    expect(runUntilAsleep()).toBeLessThan(6);
    expect(toy.snapshot().atoms).toHaveLength(1);
  });

  test('a key press on a tray ball wakes it and pops one out', () => {
    runUntilAsleep();
    document.querySelector('button[aria-label="Oxygen"]').click();
    expect(frames).toHaveLength(1);
    const start = toy.snapshot().atoms[0].y;
    runUntilAsleep();
    expect(toy.snapshot().atoms[0].y).toBeLessThan(start - toy.layout.r);
  });

  test('resize and show wake it', () => {
    runUntilAsleep();
    window.dispatchEvent(new Event('resize'));
    expect(frames).toHaveLength(1);
    runUntilAsleep();
    toy.hide();
    toy.show();
    expect(frames).toHaveLength(1);
  });
});

test('the Back corner grows by the top safe-area inset', () => {
  expect(computeLayout(393, 851, 0, 47).back.h).toBe(computeLayout(393, 851).back.h + 47);
});
