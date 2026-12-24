// A step list (a pizza's toppings, a countdown) never holds up another thing's name.
import { SpeechManager } from '../src/game/systems/SpeechManager.js';
import { installFakeSpeech, makeSpeechScene, makeObject } from './speech-helpers.js';
import things from '../public/things.json';

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); delete global.speechSynthesis; delete global.SpeechSynthesisUtterance; });

const tracker = () => {
    const log = [];
    return { log, onStep: (i) => log.push(i), onDone: (ok) => log.push(ok ? 'done' : 'stopped') };
};
const setup = () => {
    const synth = installFakeSpeech();
    const scene = makeSpeechScene({ languages: ['en'] });
    const speech = new SpeechManager(scene);
    const car = makeObject(things.shapes[0], things.colors[0], scene, ['en']);
    const said = () => synth.spoken.map((u) => u.text);
    const end = () => synth.spoken[synth.spoken.length - 1].onend({});
    return { synth, speech, car, said, end };
};
const LIST = ['one banana', 'one apple', 'one cheese'];

describe('a step list yields to another thing\'s name', () => {
    test('the word being said finishes, the name follows, the rest runs silently on time', () => {
        const { synth, speech, car, said, end } = setup();
        const t = tracker();
        speech.speakSteps({}, LIST, t);
        jest.advanceTimersByTime(200);
        speech.speakText(car, 'both');
        expect(said()).toEqual(['one banana']); // the word is not cut
        expect(synth.cancel).not.toHaveBeenCalled();
        end(); // the word ends at once
        expect(said()).toHaveLength(2);
        expect(said()[1]).not.toMatch(/apple/);
        expect(t.log).toEqual([0]); // the second step keeps its own time
        jest.advanceTimersByTime(3000 * LIST.length);
        expect(t.log).toEqual([0, 1, 2, 'done']);
        expect(said()).toHaveLength(2);
    });

    test('between two words the name starts straight away', () => {
        const { speech, car, said, end } = setup();
        const t = tracker();
        speech.speakSteps({}, LIST, t);
        end(); // said quickly; the list is waiting out the step
        speech.speakText(car, 'both');
        expect(said()).toHaveLength(2);
        jest.advanceTimersByTime(500);
        expect(t.log).toEqual([0]);
        jest.advanceTimersByTime(3000 * LIST.length);
        expect(t.log).toEqual([0, 1, 2, 'done']);
    });

    test('a list still waiting its turn runs silently instead of going first', () => {
        const { speech, car, said, end } = setup();
        const t = tracker();
        speech.speakText(car, 'both');
        speech.speakSteps({}, LIST, t);
        const dog = makeObject(things.shapes[1], things.colors[1], speech.scene, ['en']);
        speech.speakText(dog, 'both');
        expect(t.log).toEqual([0]);
        end();
        expect(said()).toHaveLength(2);
        expect(said()[1]).not.toMatch(/banana/);
    });

    test('another thing\'s list takes over the voice the same way; both finish', () => {
        const { speech, said, end } = setup();
        const a = tracker(), b = tracker();
        speech.speakSteps({}, LIST, a);
        speech.speakSteps({}, ['three', 'two'], b);
        end();
        expect(said()).toEqual(['one banana', 'three']);
        jest.advanceTimersByTime(10000);
        expect(a.log).toEqual([0, 1, 2, 'done']);
        expect(b.log[b.log.length - 1]).toBe('done');
    });

    test('the list\'s own thing keeps today\'s behaviour, and an empty list disturbs nothing', () => {
        const { speech, car, said, end } = setup();
        const t = tracker();
        speech.speakSteps(car, LIST, t);
        speech.speakText(car, 'both'); // a repeat tap adds nothing
        speech.speakSteps({}, [], { queue: false }); // a hush for something else
        end();
        jest.advanceTimersByTime(1500);
        expect(said()).toEqual(['one banana', 'one apple']);
    });

    test('a removed or replaced thing stops its silent rest, once', () => {
        const { speech, car, end } = setup();
        const obj = {}, t = tracker();
        speech.speakSteps(obj, LIST, t);
        speech.speakText(car, 'both');
        end();
        speech.objectRemoved(obj);
        jest.advanceTimersByTime(10000);
        expect(t.log).toEqual([0, 'stopped']);
    });
});
