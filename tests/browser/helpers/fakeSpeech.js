/**
 * A fake speechSynthesis (headless Chromium has no voices): it records every utterance in
 * window.__speech, fires start/boundary/end on timers and counts cancel() calls.
 * Use with page.addInitScript(FAKE_SPEECH).
 */
export const FAKE_SPEECH = () => {
    const log = { utterances: [], cancels: 0 };
    let inflight = null;
    const synth = {
        paused: false, pending: false, speaking: false,
        getVoices: () => [],
        addEventListener() {}, removeEventListener() {},
        resume() { this.paused = false; },
        pause() { this.paused = true; },
        cancel() {
            log.cancels++;
            if (inflight) { inflight.cancelled = true; const u = inflight.u; inflight = null; setTimeout(() => u.onerror && u.onerror({ error: 'canceled' }), 0); }
        },
        speak(u) {
            const entry = { text: u.text, lang: u.lang, boundaries: [], u };
            log.utterances.push(entry);
            inflight = entry;
            setTimeout(() => { if (!entry.cancelled && u.onstart) u.onstart({}); }, 20);
            let at = 0;
            u.text.split(' ').forEach((w, i) => {
                const charIndex = at; at += w.length + 1;
                setTimeout(() => { if (!entry.cancelled && u.onboundary) { entry.boundaries.push(charIndex); u.onboundary({ name: 'word', charIndex }); } }, 40 + i * 120);
            });
            setTimeout(() => { if (!entry.cancelled) { if (inflight === entry) inflight = null; u.onend && u.onend({}); } }, 60 + u.text.split(' ').length * 120);
        },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    window.SpeechSynthesisUtterance = function (text) { this.text = text; };
    window.__speech = log;
};
