import { AtomAudio, clickPitch } from '../src/toys/atoms/audio.js';
import { KNOWN } from '../src/toys/atoms/molecules.js';

describe('atom sounds', () => {
  let made;
  beforeEach(() => {
    made = 0;
    window.AudioContext = function () { made++; throw new Error('no audio here'); };
  });
  afterEach(() => { delete window.AudioContext; });

  test('each element clicks at its own pitch', () => {
    expect(new Set(['H', 'O', 'N', 'C'].map(clickPitch)).size).toBe(4);
  });

  test.each([{ mute: true, volume: 80 }, { mute: false, volume: 0 }])('%o: nothing is even created', cfg => {
    const a = new AtomAudio({ getAudioConfig: () => cfg });
    a.clasp('H', 'O'); a.pop('C'); a.hum();
    Object.keys(KNOWN).forEach(k => a.became(k));
    expect(made).toBe(0);
  });

  test('a browser without working audio is silent, not broken', () => {
    const a = new AtomAudio(null);
    expect(() => { a.clasp('H', 'H'); a.became('h2o'); a.close(); }).not.toThrow();
    expect(made).toBeGreaterThan(0);
  });
});
