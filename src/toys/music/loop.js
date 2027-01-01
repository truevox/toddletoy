// A tiny, local, eight-beat phrase. No microphone, recordings or persistence.
export const BEATS=8, BEAT_MS=400, MAX_NOTES=4;
export class MusicLoop {
    constructor(){this.stop();}
    start(now){this.active=true;this.startAt=now;this.last=0;this.slots=Array.from({length:BEATS},()=>new Map());}
    stop(){this.active=false;this.startAt=0;this.last=0;this.slots=Array.from({length:BEATS},()=>new Map());}
    beat(now){return Math.max(0,Math.floor((now-this.startAt)/BEAT_MS));}
    add(index,now){
        if(!this.active||!Number.isInteger(index)||index<0||index>=8)return;
        const beat=this.beat(now),slot=this.slots[beat%BEATS];
        if(!slot.has(index)&&slot.size<MAX_NOTES)slot.set(index,beat);
    }
    tick(now){
        if(!this.active)return [];
        const beat=this.beat(now);if(beat<=this.last)return [];
        this.last=beat;
        // Never replay missed beats after timer throttling, or echo the original tap.
        return [...this.slots[beat%BEATS]].filter(([,added])=>beat>added).map(([index])=>index);
    }
}
