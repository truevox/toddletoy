/**
 * Small synthesized sounds for the atoms. WebAudio, created on the first
 * sound, never throws, honours the audio mute and volume settings.
 */
const CLICK_PITCH = { H: 1320, O: 880, N: 784, C: 587 };
export const clickPitch = el => CLICK_PITCH[el] || 880;

export class AtomAudio {
  constructor(configManager) {
    this.cfg = configManager;
    this.ac = null;
    this.noiseBuffer = null;
  }

  level() {
    let a = {};
    try { a = this.cfg?.getAudioConfig?.() ?? {}; } catch (_) { a = {}; }
    if (a.mute) return 0;
    const v = typeof a.volume === 'number' && isFinite(a.volume) ? a.volume : 70;
    return Math.max(0, Math.min(1, v / 100));
  }

  _ctx() {
    try {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ac = new AC();
      }
      if (this.ac.state === 'suspended') this.ac.resume?.()?.catch?.(() => {});
      return this.ac;
    } catch (_) { return null; }
  }

  _envelope(source, at, dur, peak) {
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + Math.min(0.02, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    source.connect(g); g.connect(this.ac.destination);
    source.onended = () => { try { source.disconnect(); g.disconnect(); } catch (_) { /* gone */ } };
    source.start(at);
    source.stop(at + dur + 0.03);
  }

  tone(from, to, delay, dur, peak, type = 'sine') {
    const level = this.level();
    if (level <= 0 || !this._ctx()) return;
    try {
      const at = this.ac.currentTime + delay, osc = this.ac.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, at);
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
      this._envelope(osc, at, dur, peak * level);
    } catch (_) { /* no sound */ }
  }

  noise(cutoff, delay, dur, peak, filter = 'bandpass') {
    const level = this.level();
    if (level <= 0 || !this._ctx()) return;
    try {
      if (!this.noiseBuffer) {
        this.noiseBuffer = this.ac.createBuffer(1, this.ac.sampleRate, this.ac.sampleRate);
        const d = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = this.ac.createBufferSource(), f = this.ac.createBiquadFilter();
      src.buffer = this.noiseBuffer; src.loop = true;
      f.type = filter; f.frequency.value = cutoff;
      src.connect(f);
      const at = this.ac.currentTime + delay, g = this.ac.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * level), at + Math.min(0.08, dur / 3));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      f.connect(g); g.connect(this.ac.destination);
      src.onended = () => { try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) { /* gone */ } };
      src.start(at); src.stop(at + dur + 0.03);
    } catch (_) { /* no sound */ }
  }

  /** Magnet clack: a tick, then the ring of each element. */
  clasp(el, other) {
    this.noise(3200, 0, 0.04, 0.25);
    this.tone(clickPitch(el), clickPitch(el) * 0.96, 0.005, 0.12, 0.2, 'triangle');
    this.tone(clickPitch(other), clickPitch(other) * 0.96, 0.05, 0.14, 0.16, 'triangle');
  }

  pop(el) { this.tone(clickPitch(el) * 0.45, clickPitch(el) * 0.9, 0, 0.11, 0.2); }

  letGo() { this.tone(520, 200, 0, 0.14, 0.18, 'triangle'); }

  hum() {
    this.tone(220, 220, 0, 1.2, 0.09);
    this.tone(277.2, 277.2, 0.08, 1.1, 0.07);
  }

  /** The sound of what it became. */
  became(key) {
    switch (key) {
      case 'h2o': this.noise(1200, 0, 0.45, 0.2); [900, 700, 1000, 620].forEach((f, i) => this.tone(f, f * 0.5, 0.08 * i, 0.16, 0.12)); break;
      case 'co2': this.noise(5200, 0, 1.2, 0.09, 'highpass'); for (let i = 0; i < 6; i++) this.tone(600 + i * 90, 900 + i * 90, 0.15 * i, 0.07, 0.07); break;
      case 'h2': this.tone(300, 900, 0, 1.0, 0.11); break;
      case 'o2': this.noise(900, 0, 1.3, 0.14); this.noise(1600, 0.25, 1.0, 0.07); break;
      case 'n2': this.tone(196, 147, 0, 0.7, 0.14); this.noise(500, 0, 0.5, 0.08, 'lowpass'); break;
      case 'ch4': this.noise(420, 0, 1.6, 0.24, 'lowpass'); this.tone(147, 160, 0, 1.0, 0.05); break;
      case 'nh3': this.noise(2400, 0, 0.3, 0.12); this.noise(2000, 0.38, 0.4, 0.12); break;
      case 'h2o2': for (let i = 0; i < 10; i++) this.tone(1100 + (i * 137) % 600, 1900, 0.11 * i, 0.05, 0.06); break;
      case 'c2h4': [523, 659, 784].forEach((f, i) => this.tone(f, f, 0.14 * i, 0.3, 0.1, 'triangle')); break;
      case 'ethanol': [1568, 1760, 2093].forEach((f, i) => this.tone(f, f * 1.12, 0.18 * i, 0.4, 0.05)); break;
      default: this.hum();
    }
  }

  close() {
    try { this.ac?.close?.()?.catch?.(() => {}); } catch (_) { /* ignore */ }
    this.ac = null; this.noiseBuffer = null;
  }
}
