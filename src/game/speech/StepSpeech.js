/**
 * StepSpeech - the bookkeeping for speechManager.speakSteps: paced texts, one callback as
 * each starts, one onDone at the end whatever happens. The queue and the voice are
 * SpeechManager's; a list pushed out of the queue still runs here, silently, on timers,
 * so whatever it paces (a countdown) always finishes.
 */
import { getLabelWords } from './labelGrammar.js';
import { readSpeechSettings } from './SystemVoiceSource.js';

const MIN_STEP_MS = 650;
const MS_PER_CHAR = 90;

export function stepDuration(text, rate) {
    return Math.max(MIN_STEP_MS, text.length * MS_PER_CHAR + 250) / Math.max(rate || 1, 0.25);
}

export function createRun(obj, steps, { onStep, onDone } = {}) {
    const texts = (Array.isArray(steps) ? steps : [steps]).filter(t => t !== undefined && t !== null).map(String).filter(t => t.trim());
    let done = false;
    return {
        obj,
        texts,
        stopped: false,
        step(i) {
            if (done || this.stopped || !onStep) return;
            try { onStep(i); } catch (error) { console.warn('speakSteps onStep failed:', error); }
        },
        /** @param {boolean} completed every step was reached */
        finish(completed) {
            if (done) return;
            done = true;
            if (!onDone) return;
            try { onDone(completed); } catch (error) { console.warn('speakSteps onDone failed:', error); }
        }
    };
}

/** Runs that are not (or no longer) in the speech queue. */
export class SilentRuns {
    constructor() { this.timers = new Map(); } // run -> timeout id

    start(run, rate, i = 0) {
        if (run.stopped || i >= run.texts.length) {
            this.timers.delete(run);
            run.finish(!run.stopped);
            return;
        }
        this.timers.set(run, setTimeout(() => this.start(run, rate, i + 1), stepDuration(run.texts[i], rate)));
        run.step(i);
    }

    /** Carry on at step `i`, `delay` ms from now (when the voice would have got there). */
    resume(run, rate, i, delay) {
        this.timers.set(run, setTimeout(() => this.start(run, rate, i), delay));
    }

    /** Stop the runs of `obj` (all of them without one); each still gets its onDone(false). */
    stop(obj) {
        for (const [run, timer] of [...this.timers]) {
            if (obj !== undefined && run.obj !== obj) continue;
            clearTimeout(timer);
            this.timers.delete(run);
            run.finish(false);
        }
    }
}

// ---- speechManager.speakSteps -----------------------------------------------------

/**
 * @param {Object} manager - the SpeechManager
 * @param {Object} obj - the thing speaking (any object; used to replace and cancel)
 * @param {string[]} steps
 * @param {{onStep?:Function, onDone?:Function, queue?:boolean}} [options]
 *   queue:false replaces this object's waiting or running list (and its waiting name)
 */
export function queueSteps(manager, obj, steps, { onStep, onDone, queue = true } = {}) {
    const run = createRun(obj, steps, { onStep, onDone });
    dropWaiting(manager, obj, { plainOnly: queue });
    if (!queue) {
        manager.silentRuns.stop(obj);
        const current = manager.session && manager.session.request;
        if (current && current.run && current.obj === obj) {
            current.run.stopped = true;
            manager.session.skipRest = true; // the word being said is finished first
        }
    }
    if (!run.texts.length) { run.finish(true); return; }
    yieldLists(manager, obj);
    const scene = manager.scene;
    if (scene.updateObjectTouchTime && obj) scene.updateObjectTouchTime(obj);
    const config = scene.configManager ? scene.configManager.getConfig() : null;
    const code = config?.languages?.enabled?.[0]?.code || 'en';
    const request = {
        obj, run, language: code,
        segments: run.texts.map(text => ({ languageCode: code, tokens: [], text, words: getLabelWords(text), silent: true }))
    };
    const result = manager.queue.enqueue(request, { always: true });
    runSilently(manager, result.dropped);
    if (result.start) manager.startRequest(request);
}

export function dropWaiting(manager, obj, { plainOnly = false } = {}) {
    const gone = manager.queue.waiting.filter(r => r.obj === obj && !(plainOnly && r.run));
    if (!gone.length) return;
    manager.queue.waiting = manager.queue.waiting.filter(r => !gone.includes(r));
    for (const r of gone) if (r.run) r.run.finish(false);
}

/**
 * Something else wants to be heard, so no list of another thing holds it up: waiting lists
 * run silently at once; the one being voiced finishes its word, then does the same.
 */
export function yieldLists(manager, obj) {
    const lists = manager.queue.waiting.filter(r => r.run && r.obj !== obj);
    manager.queue.waiting = manager.queue.waiting.filter(r => !lists.includes(r));
    runSilently(manager, lists);
    const session = manager.session;
    if (!session || !session.request.run || session.request.obj === obj || session.skipRest) return;
    session.handOff = true;
    if (session.wordEnded) handOff(manager);
}

/** The voiced list carries on silently, keeping its own time, and the queue moves on. */
export function handOff(manager) {
    const session = manager.session;
    const { run } = session.request;
    const config = manager.scene.configManager ? manager.scene.configManager.getSpeechConfig() : null;
    const { rate } = readSpeechSettings(config);
    manager.silentRuns.resume(run, rate, session.index + 1, Math.max(0, session.stepDue - Date.now()));
    session.request.run = null; // no longer the queue's to finish
    manager.finishRequest();
}

export function runSilently(manager, requests) {
    if (!requests || !requests.length) return;
    const config = manager.scene.configManager ? manager.scene.configManager.getSpeechConfig() : null;
    const { rate } = readSpeechSettings(config);
    for (const r of requests) if (r.run) manager.silentRuns.start(r.run, rate);
}
