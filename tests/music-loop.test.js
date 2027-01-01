import {MusicLoop,BEATS,BEAT_MS,MAX_NOTES} from '../src/toys/music/loop.js';
test('loop echoes notes on their beat in the next cycle, never on original tap',()=>{
    const l=new MusicLoop();l.start(100);
    l.add(2,110);l.add(5,100+BEAT_MS+20);
    expect(l.tick(100+BEAT_MS)).toEqual([]);
    expect(l.tick(100+BEAT_MS*BEATS)).toEqual([2]);
    expect(l.tick(100+BEAT_MS*BEATS+10)).toEqual([]);
    expect(l.tick(100+BEAT_MS*(BEATS+1))).toEqual([5]);
});
test('bounded, duplicate-free slots, no backlog or hidden replay',()=>{
    const l=new MusicLoop();l.start(0);
    for(let i=0;i<8;i++)l.add(i,5);
    l.add(0,5);l.add(2,5);
    expect(l.slots[0].size).toBe(MAX_NOTES);
    expect(l.tick(BEAT_MS*(BEATS+1))).toEqual([]);
    expect(l.tick(BEAT_MS*BEATS*2)).toEqual([0,1,2,3]);
    l.stop();expect(l.tick(999999)).toEqual([]);expect(l.slots.every(s=>!s.size)).toBe(true);
});
