import { SpawnTurn, SILENT_MS, STUCK_MS } from '../src/game/input/SpawnTurn.js';

const setup = () => {
    const queue = { current: null, waiting: [] };
    let t = 1000;
    const turn = new SpawnTurn({ speechManager: { queue } }, () => t);
    const announce = (name) => async () => {
        const obj = { name };
        const request = { obj };
        if (queue.current) queue.waiting.push(request); else queue.current = request;
        return obj;
    };
    return { queue, turn, announce, pass: (ms) => { t += ms; } };
};

describe('SpawnTurn', () => {
    test('two presses at the same moment make one thing', async () => {
        const { turn, announce } = setup();
        const made = await Promise.all([turn.run(announce('a')), turn.run(announce('b'))]);
        expect(made.map(o => o && o.name)).toEqual(['a', null]);
    });

    test('nothing more until its name has been said', async () => {
        const { turn, announce, queue, pass } = setup();
        await turn.run(announce('a'));
        pass(60000);
        expect(await turn.run(announce('b'))).toBeNull();
        queue.current = null;
        expect((await turn.run(announce('b'))).name).toBe('b');
    });

    test('waiting behind another voice still counts', async () => {
        const { turn, announce, queue } = setup();
        queue.current = { obj: { name: 'old' } };
        await turn.run(announce('a'));
        expect(turn.busy).toBe(true);
        queue.current = queue.waiting.shift();
        expect(turn.busy).toBe(true);
        queue.current = null;
        expect(turn.busy).toBe(false);
    });

    test('hearing its name again later does not take the turn back', async () => {
        const { turn, announce, queue } = setup();
        const obj = await turn.run(announce('a'));
        queue.current = { obj }; // tapped again
        expect(turn.busy).toBe(false);
    });

    test('muted: still one at a time, for a moment', async () => {
        const { turn, pass } = setup();
        await turn.run(async () => ({ name: 'quiet' }));
        expect(turn.busy).toBe(true);
        pass(SILENT_MS);
        expect(turn.busy).toBe(false);
    });

    test('a press that made nothing, or failed, gives the turn straight back', async () => {
        const { turn } = setup();
        await turn.run(async () => null);
        expect(turn.busy).toBe(false);
        await expect(turn.run(async () => { throw new Error('no'); })).rejects.toThrow('no');
        expect(turn.busy).toBe(false);
    });

    test('a spawn that never comes back does not block for ever', () => {
        const { turn, pass } = setup();
        turn.run(() => new Promise(() => {}));
        expect(turn.busy).toBe(true);
        pass(STUCK_MS);
        expect(turn.busy).toBe(false);
    });

    test('a reset frees it, and a late arrival does not take it', async () => {
        const { turn } = setup();
        let done;
        const late = turn.run(() => new Promise(r => { done = r; }));
        turn.reset();
        expect(turn.busy).toBe(false);
        done({ name: 'late' });
        await late;
        expect(turn.busy).toBe(false);
    });
});
