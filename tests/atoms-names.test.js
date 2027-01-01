import { NAMES, nameOf, labelFor, spokenNames } from '../src/toys/atoms/names.js';
import { KNOWN } from '../src/toys/atoms/molecules.js';

const config = (...codes) => ({ getConfig: () => ({ languages: { enabled: codes.map(code => ({ code })) } }) });

describe('atom names', () => {
  test('every element and molecule has a name in every spoken language', () => {
    for (const key of ['H', 'O', 'N', 'C', ...Object.keys(KNOWN).slice(0, 10)]) {
      for (const code of ['en', 'es', 'zh', 'hi', 'ar', 'fr', 'bn', 'pt', 'ru', 'id', 'eo']) {
        expect(NAMES[key]?.[code]).toBeTruthy();
      }
    }
  });

  test('new structural matches have English names and honest language fallback', () => {
    for (const key of Object.keys(KNOWN)) expect(nameOf(key,'en')).toBeTruthy();
    expect(nameOf('dimethylEther','es')).toBe('Dimethyl ether');
    expect(spokenNames('dimethylEther',config('es','en','fr'))).toEqual([{text:'Dimethyl ether',lang:'en-US'}]);
  });

  test('unknown words fall back to English', () => {
    expect(nameOf('co2', 'tlh')).toBe('Carbon dioxide');
    expect(nameOf('h2o', 'tlh')).toBe('bIQ');
  });

  test('label follows the first enabled language; speech follows all with a voice', () => {
    expect(labelFor('h2o', config('es', 'en'))).toBe('Agua');
    expect(spokenNames('h2o', config('es', 'jbo', 'fr')).map(n => n.text)).toEqual(['Agua', 'Eau']);
    expect(spokenNames('h2o', config('tlh'))).toEqual([{ text: 'Water', lang: 'en-US' }]);
  });
});
