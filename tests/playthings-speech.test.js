import { SpeechManager } from '../src/game/systems/SpeechManager.js';
import { installFakeSpeech, makeSpeechScene, makeObject } from './speech-helpers.js';
import { AudioManager } from '../src/game/systems/AudioManager.js';
import { CUES, makeCue, cueNoteIndex } from '../src/game/audio/CueRecipes.js';
import { isScaleFreq } from '../src/game/audio/Scale.js';
import things from '../public/things.json';

beforeEach(() => { jest.useFakeTimers(); jest.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { jest.useRealTimers(); console.warn.mockRestore(); delete global.speechSynthesis; delete global.SpeechSynthesisUtterance; });

const end = (synth, i = synth.spoken.length - 1) => synth.spoken[i].onend({});
const tracker = () => {
    const log = [];
    return { log, onStep: (i) => log.push(i), onDone: (ok) => log.push(ok ? 'done' : 'stopped') };
};
const thing = () => ({});

describe('speechManager.speakSteps', () => {
    test('says each text in turn in the first language, paced, then done once', () => {
        const synth = installFakeSpeech();
        const speech = new SpeechManager(makeSpeechScene());
        const t = tracker();
        speech.speakSteps(thing(), ['three', 'two'], t);
        expect(t.log).toEqual([0]);
        end(synth); // the voice is quick: the next one still waits its moment
        expect(synth.spoken).toHaveLength(1);
        jest.advanceTimersByTime(700);
        expect(synth.spoken.map((u) => u.text)).toEqual(['three', 'two']);
        end(synth);
        jest.advanceTimersByTime(700);
        expect(t.log).toEqual([0, 1, 'done']);
        expect(speech.getIsSpeaking()).toBe(false);
    });

    test.each([['muted', { mute: true }, true], ['without speech', {}, false]])('%s: paced and finished just the same', (_, opts, hasSpeech) => {
        const synth = hasSpeech ? installFakeSpeech() : null;
        const speech = new SpeechManager(makeSpeechScene(opts));
        const t = tracker();
        speech.speakSteps(thing(), ['one', 'two'], t);
        expect(t.log).toEqual([0]);
        jest.advanceTimersByTime(3000);
        expect(t.log).toEqual([0, 1, 'done']);
        if (synth) expect(synth.spoken).toHaveLength(0);
    });

    test('waits for the word being spoken, never cuts it', () => {
        const synth = installFakeSpeech();
        const scene = makeSpeechScene({ languages: ['en'] });
        const speech = new SpeechManager(scene);
        const circle = makeObject(things.shapes[0], things.colors[0], scene, ['en']);
        speech.speakText(circle, 'both');
        const t = tracker();
        speech.speakSteps(thing(), ['one'], t);
        expect(synth.spoken).toHaveLength(1);
        expect(synth.cancel).not.toHaveBeenCalled();
        end(synth);
        expect(synth.spoken[1].text).toBe('one');
    });

    test('queue:false says only the latest, without a backlog or a cut word', () => {
        const synth = installFakeSpeech();
        const speech = new SpeechManager(makeSpeechScene());
        const obj = thing(), first = tracker(), second = tracker(), third = tracker();
        speech.speakSteps(obj, ['one banana', 'more'], { ...first, queue: false });
        speech.speakSteps(obj, ['two bananas'], { ...second, queue: false });
        speech.speakSteps(obj, ['three bananas'], { ...third, queue: false });
        expect(second.log).toEqual(['stopped']);
        expect(synth.cancel).not.toHaveBeenCalled();
        end(synth);
        jest.advanceTimersByTime(3000);
        expect(synth.spoken.map((u) => u.text)).toEqual(['one banana', 'three bananas']);
        expect(first.log).toEqual([0, 'stopped']);
    });

    test('a list pushed out of the queue still finishes, silently', () => {
        installFakeSpeech();
        const speech = new SpeechManager(makeSpeechScene());
        const runs = [1, 2, 3, 4].map(() => tracker());
        runs.forEach((r) => speech.speakSteps(thing(), ['one'], r));
        jest.advanceTimersByTime(1000);
        expect(runs[1].log).toEqual([0, 'done']);
    });

    test('a removed object stops its lists; cancelling stops everything; each hears it once', () => {
        const synth = installFakeSpeech();
        const speech = new SpeechManager(makeSpeechScene());
        const a = thing(), b = thing(), ta = tracker(), tb = tracker(), tc = tracker();
        speech.speakSteps(a, ['one', 'two'], ta);
        speech.speakSteps(b, ['one'], tb);
        speech.objectRemoved(a);
        end(synth);
        expect(ta.log).toEqual([0, 'stopped']);
        speech.speakSteps(a, ['one'], tc);
        speech.cancelSpeech();
        jest.advanceTimersByTime(5000);
        expect([tb.log, tc.log]).toEqual([[0, 'stopped'], ['stopped']]);
    });

    test('nothing to say is done at once; a throwing callback does not jam the queue', () => {
        installFakeSpeech();
        const speech = new SpeechManager(makeSpeechScene({ mute: true }));
        const t = tracker();
        speech.speakSteps(thing(), [], t);
        expect(t.log).toEqual(['done']);
        speech.speakSteps(thing(), ['a'], { onStep: () => { throw new Error('x'); }, onDone: () => { throw new Error('y'); } });
        jest.advanceTimersByTime(2000);
        expect(speech.getIsSpeaking()).toBe(false);
    });
});

describe('cues', () => {
    test('each is its own short soft sound in the scale', () => {
        const specs = CUES.map((name) => makeCue(name, { noteIndex: 4 }));
        for (const s of specs) {
            expect(isScaleFreq(s.freq)).toBe(true);
            expect(s.dur).toBeLessThan(1);
            expect(s.level).toBeLessThanOrEqual(0.5);
        }
        expect(new Set(specs.map((s) => JSON.stringify(s.parts))).size).toBe(CUES.length);
    });

    test('a tick rises with the step; a big bubble pops low and a small one high', () => {
        expect(cueNoteIndex('tick', { step: 3 })).toBeGreaterThan(cueNoteIndex('tick', { step: 1 }));
        expect(cueNoteIndex('bubblePop', { size: 1 })).toBeLessThan(cueNoteIndex('bubblePop', { size: 0 }));
    });

    test('playCue obeys mute and the rate limit, and ignores unknown names', () => {
        let mute = false;
        const am = new AudioManager({ configManager: { getAudioConfig: () => ({ volume: 10, mute }) }, scale: { width: 800, height: 600 } });
        const obj = { id: 'o', type: 'emoji', x: 100, y: 100 };
        am.playCue('munch', obj);
        am.playCue('munch', obj);
        am.playCue('nonsense', obj);
        mute = true;
        am.playCue('stick', obj);
        expect(am.debugLog().map((e) => e.event)).toEqual(['munch']);
        am.destroy();
    });
});
