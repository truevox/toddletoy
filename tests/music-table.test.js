/** @jest-environment jsdom */
import { MusicTable } from '../src/toys/music/MusicTable.js';
import { INSTRUMENTS, musicSound } from '../src/toys/music/sounds.js';

describe('Music Table', () => {
    let toy, engine, router;
    beforeEach(() => {
        router = { navigate: jest.fn() };
        engine = { unlock: jest.fn(() => ({state:'running'})), play: jest.fn(), stopAll: jest.fn(), destroy: jest.fn() };
        toy = new MusicTable(router, {getAudioConfig: () => ({volume:10,mute:false})}, {makeEngine: () => engine});
    });
    afterEach(() => toy.destroy());
    test('all sound specs are bounded, finite and decay', () => {
        for (const b of INSTRUMENTS) for (let i=0;i<b.count;i++) {
            const s=musicSound(b.id,i);
            expect(s.parts.length).toBeGreaterThan(0);
            expect(s.dur).toBeGreaterThan(0);
            expect(s.dur).toBeLessThan(2);
            expect(s.level).toBeLessThanOrEqual(.4);
            for (const p of s.parts) {
                expect(p.attack).toBeGreaterThan(0);
                expect(p.decay).toBeGreaterThan(0);
            }
        }
        expect(musicSound('bad',0)).toBeNull();
        expect(musicSound('drums',4)).toBeNull();
    });
    test('keyboard and assistive activation plays a single note and banks work', () => {
        toy.show();
        toy.pads.children[0].click();
        expect(engine.play).toHaveBeenCalledTimes(1);
        toy.select('drums');
        expect(toy.pads.children).toHaveLength(4);
        toy.pads.children[3].click();
        expect(engine.play.mock.calls[1][0].parts[0].t).toBe('noise');
        toy.root.querySelector('.mt-back').click();
        expect(router.navigate).toHaveBeenCalledWith('/');
    });
    test('leaving stops sound, clears animations and prevents hidden notes', () => {
        toy.show();
        const pad=toy.pads.children[0];
        pad.click();
        expect(pad.classList.contains('is-playing')).toBe(true);
        toy.hide();
        expect(engine.destroy).toHaveBeenCalledTimes(1);
        expect(pad.classList.contains('is-playing')).toBe(false);
        pad.click();
        expect(engine.play).toHaveBeenCalledTimes(1);
    });
    test('a delayed audio unlock cannot sound after exit', async () => {
        let resume;
        const ctx={state:'suspended',resume:()=>new Promise(r=>{resume=r;})};
        engine.unlock.mockReturnValue(ctx);
        toy.show();toy.pads.children[0].click();toy.hide();
        ctx.state='running';resume();await Promise.resolve();await Promise.resolve();
        expect(engine.play).not.toHaveBeenCalled();
    });
});

test('piano voice is distinct from xylophone and stays bounded',()=>{
    const a=musicSound('marimba',2),b=musicSound('piano',2);
    expect(b.parts).not.toEqual(a.parts);expect(b.level).toBeLessThanOrEqual(.4);
    expect(b.dur).toBeLessThan(2);
});
