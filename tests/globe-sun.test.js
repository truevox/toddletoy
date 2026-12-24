import { sunDirection, nightAmount, cityGlow, fillShade, keepClear, SUN_SPAN, SUN_MAX_ANGLE, NIGHT_ALPHA } from '../src/toys/globe-sun.js';
import { CITIES } from '../src/toys/globe-cities.js';
import { getGlobeData } from '../src/toys/globe-data.js';
import { pointInPolygon } from '../src/toys/globe-math.js';

const len = s => Math.hypot(s.x, s.y, s.z);
const angle = s => Math.acos(s.z);

describe('where the light comes from', () => {
  test('over the middle of the globe it is straight from the viewer', () => {
    expect(sunDirection(0, 0)).toEqual({ x: 0, y: 0, z: 1 });
  });

  test('side on at 1.15 radii, towards the finger (screen up is view up)', () => {
    const up = sunDirection(0, -SUN_SPAN);
    expect(up.y).toBeCloseTo(1);
    expect(up.z).toBeCloseTo(0);
    const right = sunDirection(SUN_SPAN, 0);
    expect(right.x).toBeCloseTo(1);
    expect(angle(sunDirection(0.575, 0))).toBeCloseTo(Math.PI / 4);
  });

  test('far away it stops at 150 degrees: nearly, never wholly, night', () => {
    const s = sunDirection(-4, 3);
    expect(angle(s)).toBeCloseTo(SUN_MAX_ANGLE);
    expect(len(s)).toBeCloseTo(1);
    expect(s.x).toBeLessThan(0);
    expect(s.y).toBeLessThan(0);
  });
});

describe('night', () => {
  test('day is clear, night is dark, the edge is soft', () => {
    expect(nightAmount(0.5)).toBe(0);
    expect(nightAmount(-0.5)).toBe(1);
    expect(nightAmount(0)).toBeGreaterThan(0.2);
    expect(nightAmount(0)).toBeLessThan(0.8);
  });

  test('cities glow only on the dark side', () => {
    expect(cityGlow(0.05)).toBe(0);
    expect(cityGlow(-0.3)).toBe(1);
  });

  // The shade is right for any Sun: check pixels against the true dot product.
  const size = 32;
  const alphaAt = (data, x, y) => {
    const i = Math.floor(((x + 1) / 2) * size), j = Math.floor(((1 - y) / 2) * size);
    return data[(j * size + i) * 4 + 3] / 255;
  };
  const shade = sun => { const d = new Uint8ClampedArray(size * size * 4); fillShade(d, size, sun); return d; };

  test.each([
    ['in front', { x: 0, y: 0, z: 1 }, 0, 0],
    ['nearly behind', sunDirection(-9, 0), NIGHT_ALPHA, NIGHT_ALPHA],
    ['to the right', sunDirection(SUN_SPAN, 0), NIGHT_ALPHA, 0],
    ['to the left', sunDirection(-SUN_SPAN, 0), 0, NIGHT_ALPHA],
  ])('Sun %s', (_n, sun, left, right) => {
    const d = shade(sun);
    expect(alphaAt(d, -0.6, 0)).toBeCloseTo(left, 1);
    expect(alphaAt(d, 0.6, 0)).toBeCloseTo(right, 1);
  });

  test('with the Sun behind, a thin day crescent stays on the Sun side', () => {
    const d = shade(sunDirection(-9, 0));
    expect(alphaAt(d, -0.97, 0)).toBeLessThan(0.2);
    expect(alphaAt(d, 0.97, 0)).toBeGreaterThan(0.5);
  });
});

describe('keeping the Sun grabbable', () => {
  const box = { left: 0, top: 0, right: 100, bottom: 60 };
  test('leaves a free spot alone and stays on screen', () => {
    expect(keepClear(300, 300, 24, 800, 600, [box])).toEqual({ x: 300, y: 300 });
    expect(keepClear(-50, 900, 24, 800, 600, [])).toEqual({ x: 24, y: 576 });
  });
  test('slides off a button', () => {
    const p = keepClear(50, 30, 24, 800, 600, [box]);
    expect(p.x >= 124 || p.y >= 84).toBe(true);
    expect(Math.hypot(p.x - 50, p.y - 30)).toBeLessThan(70);
  });
});

describe('city lights are real places', () => {
  const { countries } = getGlobeData();
  const inside = (lon, lat, c) => c.polys.some(p => pointInPolygon(lon, lat, p.rings));
  const near = (city, c) => {
    for (let r = 0; r <= 1.5; r += 0.25) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        if (inside(city.lon + (r * Math.cos(a)) / Math.cos((city.lat * Math.PI) / 180), city.lat + r * Math.sin(a), c)) return true;
      }
    }
    return false;
  };

  test('about 150 of them, none twice', () => {
    expect(CITIES.length).toBeGreaterThanOrEqual(150);
    expect(new Set(CITIES.map(c => c.name)).size).toBe(CITIES.length);
    expect(new Set(CITIES.map(c => `${c.lat},${c.lon}`)).size).toBe(CITIES.length);
  });

  test('each is in (or on the coast of) its country', () => {
    const wrong = CITIES.filter(city => {
      const c = countries.find(k => k.name === city.country || k.rawName === city.country);
      return !c || !near(city, c);
    }).map(c => `${c.name}, ${c.country}`);
    expect(wrong).toEqual([]);
  });
});
