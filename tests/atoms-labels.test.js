import { placeLabel } from '../src/toys/atoms/labels.js';
import { computeLayout } from '../src/toys/atoms/layout.js';

const L = computeLayout(1024, 768);
const w = 160, h = 36;
const hits = (at, b) => Math.hypot(b.x - Math.max(at.x, Math.min(at.x + w, b.x)), b.y - Math.max(at.y, Math.min(at.y + h, b.y))) < L.r;

function place(box, bodies, placed = []) {
  const at = { x: 0, y: 0 };
  const slot = placeLabel(at, L, box, w, h, bodies, placed, placed.length, 0);
  return { at, slot };
}

describe('name labels', () => {
  const box = { left: 400, right: 500, top: 300, bottom: 300 };

  test('below when that is clear', () => {
    const { at, slot } = place(box, []);
    expect(slot).toBe(0);
    expect(at.y).toBeGreaterThan(box.bottom + L.r);
  });

  test("moves off another molecule's balls", () => {
    const other = { x: 450, y: 300 + L.r * 1.6 };
    const { at } = place(box, [other]);
    expect(hits(at, other)).toBe(false);
  });

  test('never lands on the tray', () => {
    const low = { left: 400, right: 500, top: L.bounds.bottom, bottom: L.bounds.bottom };
    const { at } = place(low, [{ x: 400, y: low.top }, { x: 450, y: low.top }, { x: 500, y: low.top }]);
    expect(at.y + h).toBeLessThanOrEqual(L.trayTop);
    expect(at.y + h).toBeLessThan(low.top);
  });

  test('keeps clear of a name already placed', () => {
    const first = place(box, []).at;
    const { at } = place(box, [], [{ x: first.x, y: first.y, w, h }]);
    expect(at.y).not.toBeCloseTo(first.y);
  });
});
