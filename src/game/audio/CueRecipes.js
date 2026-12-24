/**
 * The playthings' sounds: soft, short, in the same scale and built from the same parts
 * as every other event (SoundRecipes.js). Played through audioManager.playCue.
 */
import { build, noteParts, sweep, noise } from './SoundRecipes.js';
import { noteFreq, SCALE_SIZE } from './Scale.js';

export const CUES = ['munch', 'stick', 'plop', 'tumble', 'tick', 'launch', 'land', 'join', 'step', 'blow', 'bubblePop'];
const PRIORITY = { munch: 3, tick: 3, launch: 3, stick: 2, plop: 2, tumble: 2, land: 2, join: 2, blow: 2, bubblePop: 2, step: 1 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** A fixed note where the cue's pitch means something; null = by height on screen. */
export function cueNoteIndex(name, { step, size } = {}) {
    if (name === 'tick' && Number.isFinite(step)) return clamp(Math.round(step), 0, SCALE_SIZE - 1);
    if (name === 'bubblePop' && Number.isFinite(size)) return Math.round((1 - clamp(size, 0, 1)) * (SCALE_SIZE - 1));
    return null;
}

export function makeCue(name, opts = {}) {
    const ctx = {
        kind: opts.kind || 'emoji', noteIndex: clamp(opts.noteIndex | 0, 0, SCALE_SIZE - 1),
        pan: clamp(Number.isFinite(opts.pan) ? opts.pan : 0, -1, 1), priority: PRIORITY[name],
    };
    const f = noteFreq(ctx.noteIndex);
    const later = (parts, delay) => parts.map(p => ({ ...p, delay: (p.delay || 0) + delay }));
    const notes = (steps, gap, decayScale) => steps.flatMap((s, i) =>
        later(noteParts(ctx.kind, noteFreq(ctx.noteIndex + s), { decayScale }), i * gap));
    switch (name) {
        case 'munch': // two soft crunches
            return build(name, ctx, 0.45, [0, 0.13].flatMap(d => [
                noise('lowpass', [[0, 1400], [1, 500]], 1.2, 0.8, 0.004, 0.08, d),
                sweep('sine', [[0, 190], [1, 110]], 0.5, 0.004, 0.07, d)]));
        case 'stick': // a little "tup"
            return build(name, ctx, 0.4, [sweep('sine', [[0, f * 1.2], [1, f]], 1, 0.003, 0.08),
                noise('lowpass', [[0, 900], [1, 700]], 0.7, 0.3, 0.002, 0.02)]);
        case 'plop': // something drops in
            return build(name, ctx, 0.45, [sweep('sine', [[0, f * 0.6], [1, f * 1.5]], 1, 0.005, 0.09)]);
        case 'tumble': // three falling notes
            return build(name, ctx, 0.38, notes([4, 2, 0], 0.07, 0.4));
        case 'tick': // a woodblock-like count
            return build(name, ctx, 0.42, noteParts(ctx.kind, f, { bright: true, decayScale: 0.35 }));
        case 'launch':
            return build(name, ctx, 0.4, [noise('bandpass', [[0, 300], [1, 3200]], 1.2, 0.8, 0.08, 0.6),
                sweep('sine', [[0, f], [1, f * 3]], 0.45, 0.05, 0.6)]);
        case 'land':
            return build(name, ctx, 0.38, [sweep('sine', [[0, 220], [1, 110]], 1, 0.02, 0.25),
                noise('lowpass', [[0, 700], [1, 300]], 0.7, 0.3, 0.01, 0.15)]);
        case 'join': // two notes together
            return build(name, ctx, 0.4, notes([0, 2], 0.06, 0.6));
        case 'step': // a tiny footfall
            return build(name, ctx, 0.16, noteParts(ctx.kind, f, { decayScale: 0.25 }));
        case 'blow': // airy
            return build(name, ctx, 0.3, [noise('bandpass', [[0, 600], [1, 1500]], 1, 0.8, 0.1, 0.3),
                sweep('sine', [[0, f * 0.8], [1, f]], 0.25, 0.08, 0.28)]);
        case 'bubblePop': // high for small, low for big (by the note)
            return build(name, ctx, 0.45, [sweep('sine', [[0, f * 0.8], [1, f * 2]], 1, 0.002, 0.07),
                noise('highpass', [[0, 1800], [1, 1800]], 0.7, 0.3, 0.001, 0.02)]);
        default:
            return build('tap', ctx, 0.3, noteParts(ctx.kind, f));
    }
}
