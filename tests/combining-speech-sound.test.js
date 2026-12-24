import { SpeechManager } from '../src/game/systems/SpeechManager.js';
import { RenderManager } from '../src/game/systems/RenderManager.js';
import { makeSound, EVENTS } from '../src/game/audio/SoundRecipes.js';
import { installFakeSpeech, makeSpeechScene, makeObject } from './speech-helpers.js';

const red = { value: 'Red', es: 'Rojo', en: 'Red' };
const blue = { value: 'Blue', es: 'Azul', en: 'Blue' };
const star = { value: 'Star', en: 'Star', es: 'Estrella' };

describe('combining speech', () => {
    let synth, scene, manager;
    beforeEach(() => {
        synth = installFakeSpeech();
        scene = makeSpeechScene();
        manager = new SpeechManager(scene);
    });
    afterEach(() => manager.destroy());

    const finish = () => synth.spoken[synth.spoken.length - 1].onend();

    test('says what went in (first language), then the result in every language, as one request', () => {
        const obj = makeObject(star, { value: 'Purple', en: 'Purple', es: 'Morado' }, scene);
        manager.speakText(obj, 'both', { say: [{ ...red, type: 'colour' }, { ...blue, type: 'colour' }] });
        expect(synth.spoken[0].text).toBe('Red, Blue');
        expect(obj.allLanguageWords[0].words.some(w => w.setTint.mock.calls.length)).toBe(false);
        expect(scene.delayed).toHaveLength(0); // no highlight timed for the preamble
        expect(manager.getWaitingObjects()).toHaveLength(0);
        finish();
        expect(synth.spoken[1].text).toBe('Purple Star');
        expect(scene.delayed.length).toBeGreaterThan(0); // the caption lights for the result
        finish();
        expect(synth.spoken[2].text).toBe('Estrella morada');
    });

    test('without anything to say first, speech is as before', () => {
        const obj = makeObject(star, red, scene);
        manager.speakText(obj, 'both', { say: [] });
        expect(synth.spoken[0].text).toBe('Red Star');
    });
});

describe('the combine sound', () => {
    const pitches = (spec) => spec.parts.map(p => p.freq).filter(Boolean);

    test('rises through the scale, and climbs higher for a new discovery', () => {
        expect(EVENTS).toContain('combine');
        const usual = makeSound('combine', { noteIndex: 3, strength: 0.5 });
        const fresh = makeSound('combine', { noteIndex: 3, strength: 1 });
        const later = usual.parts.filter(p => p.delay > 0);
        expect(later.length).toBeGreaterThan(0);
        expect(Math.min(...later.map(p => p.freq))).toBeGreaterThan(Math.min(...pitches(usual)));
        expect(Math.max(...pitches(fresh))).toBeGreaterThan(Math.max(...pitches(usual)));
        expect(fresh.dur).toBeLessThan(1.5);
    });
});

describe('chunk captions', () => {
    test('a chunk is written once, however many languages are on', () => {
        const made = [];
        const render = Object.create(RenderManager.prototype);
        render.scene = { configManager: { getLanguages: () => ({ enabled: [{ code: 'en' }, { code: 'es' }] }) } };
        render.textLayoutManager = {
            calculateResponsiveTextStyle: () => ({ fontSize: '20px', labelOffset: 40, lineSpacing: 20 }),
            createWordObjects: (text, x, y) => { made.push(text); return [{ x, y, width: 10 }]; }
        };
        render.displayTextLabels({ x: 0, y: 0, itemData: { value: 'CA', case: 'upper', chunk: true, type: 'letter' } });
        expect(made).toEqual(['CA']);
    });
});
