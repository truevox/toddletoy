// Sound specs, not recordings. Reuse the app's bounded Web Audio voice pool.
import { build, noteParts, sweep, noise } from '../../game/audio/SoundRecipes.js';
import { noteFreq, noteName } from '../../game/audio/Scale.js';

export const INSTRUMENTS = Object.freeze([
    { id: 'marimba', name: 'Xylophone', icon: '🎹', count: 8 },
    { id: 'bells', name: 'Bells', icon: '🔔', count: 8 },
    { id: 'piano', name: 'Piano', icon: '🎹', count: 8 },
    { id: 'drums', name: 'Drums', icon: '🥁', count: 4 }
]);
const DRUM_NAMES = ['Low drum', 'High drum', 'Shaker', 'Cymbal'];
export function padName(bank, i) {
    return bank === 'drums' ? DRUM_NAMES[i] : noteName(i);
}
export function musicSound(bank, index) {
    const instrument = INSTRUMENTS.find(b => b.id === bank);
    if (!instrument || !Number.isInteger(index) || index < 0 || index >= instrument.count) return null;
    const ctx = { kind: bank, noteIndex: index, pan: 0, priority: 3 };
    const f = noteFreq(index);
    if (bank === 'marimba') return build('music', ctx, 0.40, noteParts('emoji', f, { decayScale: 0.75 }));
    if (bank === 'piano') return build('music', ctx, 0.36, noteParts('letter', f, { decayScale: 1.4, bright:true }));
    if (bank === 'bells') return build('music', ctx, 0.36, noteParts('number', f));
    const parts = [
        [sweep('sine', [[0, 125], [1, 52]], 1, 0.004, 0.22)],
        [sweep('sine', [[0, 260], [1, 115]], 0.85, 0.004, 0.15), noise('lowpass', [[0, 1400], [1, 600]], 0.7, 0.24, 0.005, 0.06)],
        [noise('bandpass', [[0, 3400], [1, 2100]], 0.8, 0.65, 0.006, 0.13)],
        [noise('highpass', [[0, 3500], [1, 2400]], 0.7, 0.5, 0.004, 0.38)]
    ][index];
    return build('music', ctx, 0.32, parts);
}
