/** What combining changes about speech: chunks are said once, and news is never swallowed. */
import { SpeechQueue } from '../src/game/speech/SpeechQueue.js';
import { SpeechManager } from '../src/game/systems/SpeechManager.js';

const config = { languages: { enabled: [{ code: 'en' }, { code: 'es' }] } };
const manager = () => new SpeechManager({
    configManager: { getConfig: () => config, getSpeechConfig: () => ({ mute: false, rate: 1, volume: 50 }) }
});

test('a letter chunk is said once, not once per language', () => {
    const obj = { itemData: { value: 'CA', type: 'letter', case: 'upper', chunk: true } };
    expect(manager().buildSegments(obj, 'both').map(s => s.text)).toEqual(['CA']);
});

test('an animal that is already speaking still announces its letter afterwards', () => {
    const m = manager();
    const bear = { active: true, itemData: { type: 'emoji', emoji: '🐻', en: 'Bear', es: 'Oso' } };
    m.speakText(bear, 'both');
    m.speakText(bear, 'both');
    expect(m.getWaitingObjects()).toEqual([]);           // a plain repeat is still ignored
    m.speakText(bear, 'both', { say: [{ value: 'B', type: 'letter', case: 'upper' }] });
    expect(m.getWaitingObjects()).toEqual([bear]);
    expect(m.queue.waiting[0].segments.map(s => s.text)).toEqual(['B', 'Bear', 'Oso']);
    m.destroy();
});

test('the queue still refuses plain duplicates', () => {
    const q = new SpeechQueue();
    const obj = {};
    q.enqueue({ obj });
    expect(q.enqueue({ obj }).duplicate).toBe(true);
});
