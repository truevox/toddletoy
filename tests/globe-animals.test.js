import { ANIMALS } from '../src/toys/globe-animals.js';
import { getGlobeData } from '../src/toys/globe-data.js';
import { computeAnchors } from '../src/toys/globe-labels.js';
import { pointInPolygon, angularDistance, DEG } from '../src/toys/globe-math.js';

const { countries } = getGlobeData();
computeAnchors(countries);
const countryAt = (lon, lat) => countries.find(c => c.polys.some(p => pointInPolygon(lon, lat, p.rings)));
const CODES = ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'tlh', 'jbo', 'eo'];
const at = id => ANIMALS.find(a => a.id === id);

describe('animals on the globe', () => {
  test('about twenty, each with a name in every language', () => {
    expect(ANIMALS.length).toBeGreaterThanOrEqual(18);
    expect(ANIMALS.length).toBeLessThanOrEqual(22);
    expect(new Set(ANIMALS.map(a => a.id)).size).toBe(ANIMALS.length);
    // tlh and jbo have no voices, and not every older entry has them
    for (const a of ANIMALS) for (const code of CODES.filter(c => c !== 'tlh' && c !== 'jbo')) expect([a.id, code, !!a.names[code]]).toEqual([a.id, code, true]);
  });

  test('they are where they say they live', () => {
    for (const a of ANIMALS) {
      const c = countryAt(a.lon, a.lat);
      expect([a.id, c ? c.name : null]).toEqual([a.id, a.home]);
    }
    expect(at('panda').home).toBe('China');
    expect(at('kangaroo').home).toBe('Australia');
    expect(at('penguin').home).toBe('Antarctica');
    expect(at('llama').home).toBe('Peru');
    expect(at('polarbear').lat).toBeGreaterThan(70);
  });

  test('land animals leave their country name clear; sea animals are out at sea', () => {
    for (const a of ANIMALS) {
      if (a.home && a.home !== 'Antarctica') {
        const anchor = countries.find(c => c.name === a.home).anchor;
        expect([a.id, angularDistance(a.lon, a.lat, anchor.lon, anchor.lat) * DEG > 3.5]).toEqual([a.id, true]);
      } else if (!a.home) {
        for (let k = 0; k < 8; k++) {
          const t = (k / 8) * Math.PI * 2;
          expect([a.id, countryAt(a.lon + 2.5 * Math.cos(t), a.lat + 2.5 * Math.sin(t))]).toEqual([a.id, undefined]);
        }
      }
    }
  });

  test('no two crowd each other', () => {
    for (let i = 0; i < ANIMALS.length; i++) {
      for (let j = i + 1; j < ANIMALS.length; j++) {
        const a = ANIMALS[i], b = ANIMALS[j];
        expect([a.id, b.id, angularDistance(a.lon, a.lat, b.lon, b.lat) * DEG > 11]).toEqual([a.id, b.id, true]);
      }
    }
  });
});
