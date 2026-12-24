import { ANIMALS, animalNames } from '../src/toys/globe-animals.js';
import { getGlobeData } from '../src/toys/globe-data.js';
import { computeAnchors } from '../src/toys/globe-labels.js';
import { pointInPolygon, angularDistance, DEG } from '../src/toys/globe-math.js';

const { countries } = getGlobeData();
computeAnchors(countries);
const countryAt = (lon, lat) => countries.find(c => c.polys.some(p => pointInPolygon(lon, lat, p.rings)));
const CODES = ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'tlh', 'jbo', 'eo'];
const at = id => ANIMALS.find(a => a.id === id);

describe('animals on the globe', () => {
  test('about twenty, each with a name in every spoken language', () => {
    expect(ANIMALS.length).toBeGreaterThanOrEqual(18);
    expect(ANIMALS.length).toBeLessThanOrEqual(22);
    expect(new Set(ANIMALS.map(a => a.id)).size).toBe(ANIMALS.length);
    for (const a of ANIMALS) for (const code of CODES.filter(c => c !== 'tlh' && c !== 'jbo')) expect([a.id, code, !!a.names[code]]).toEqual([a.id, code, true]);
  });

  test('no made-up or placeholder words for the animals added here', () => {
    const added = ['kangaroo', 'elephant', 'giraffe', 'llama', 'camel', 'bison', 'penguin', 'polarbear'];
    for (const id of added) expect([id, at(id).names.tlh]).toEqual([id, '']);
    expect(added.filter(id => at(id).names.jbo).map(id => at(id).names.jbo).sort()).toEqual(['kumte', 'xanto']);
  });

  test('a missing name is given in English, with an English voice', () => {
    expect(animalNames(at('giraffe'), ['jbo', 'en', 'fr'])).toEqual([
      { code: 'en', lang: 'en-US', name: 'Giraffe' },
      { code: 'fr', lang: 'fr-FR', name: 'Girafe' },
    ]);
    const odd = { names: { en: 'Yak', fr: '' } };
    expect(animalNames(odd, ['fr'])).toEqual([{ code: 'en', lang: 'en-US', name: 'Yak' }]);
    expect(animalNames(odd, [])).toHaveLength(1);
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
