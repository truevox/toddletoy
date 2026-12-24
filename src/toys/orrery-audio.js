/**
 * Sound for the orrery: xylophone-style chimes (WebAudio, lazily created,
 * never throws) and language-tagged speech (never throws, honours
 * mute/volume/rate).
 */
import { resolveSpeechSettings } from './toy-speech.js';

// C major pentatonic stepping up with distance from the Sun (Sun .. Neptune).
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
export const chimeFrequency = i => SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];

export function audioLevel(configManager) {
  let a = {};
  try { a = configManager?.getAudioConfig?.() ?? {}; } catch (_) { a = {}; }
  if (a.mute) return 0;
  const v = typeof a.volume === 'number' && isFinite(a.volume) ? a.volume : 70;
  return Math.max(0, Math.min(1, v / 100));
}

/** First enabled language we have certain translations for, else 'en'. */
export function pickLanguage(configManager) {
  try {
    const code = configManager?.getConfig?.()?.languages?.enabled?.[0]?.code;
    const p = String(code || 'en').toLowerCase().split(/[-_]/)[0];
    return ['es', 'fr', 'pt'].includes(p) ? p : 'en';
  } catch (_) { return 'en'; }
}

export function speakLocal(configManager, text, { lang = 'en', pitch = 1.15 } = {}) {
  try {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const { mute, rate, volume } = resolveSpeechSettings(configManager);
    if (mute || volume <= 0) return false;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate; u.volume = volume; u.pitch = pitch;
    if (lang && lang !== 'en') u.lang = lang;
    synth.speak(u);
    return true;
  } catch (_) { return false; }
}

export class Chimes {
  constructor(configManager) {
    this.cfg = configManager;
    this.ac = null;
    this.live = new Set();
  }

  _ctx() {
    try {
      if (this.ac) return this.ac;
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      this.ac = new AC();
      return this.ac;
    } catch (_) { return null; }
  }

  _note(freq, delay, dur, peak) {
    try {
      const ac = this._ctx();
      if (!ac) return false;
      if (ac.state === 'suspended') ac.resume?.();
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ac.destination);
      osc.onended = () => { this.live.delete(osc); try { osc.disconnect(); g.disconnect(); } catch (_) { /* ignore */ } };
      this.live.add(osc);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
      return true;
    } catch (_) { return false; }
  }

  chime(i) {
    const v = audioLevel(this.cfg);
    if (v <= 0) return false;
    const f = chimeFrequency(i);
    const ok = this._note(f, 0, 0.9, 0.22 * v);
    this._note(f * 2, 0, 0.35, 0.05 * v);
    return ok;
  }

  /** A short filtered hiss: the raw material of puffs and fizzes. */
  _noise(freq, delay, dur, peak, type = 'lowpass') {
    try {
      const ac = this._ctx();
      if (!ac) return false;
      if (ac.state === 'suspended') ac.resume?.();
      if (!this.noiseBuf || this.noiseBuf.ac !== ac) {
        const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.8), ac.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = { ac, buf };
      }
      const t0 = ac.currentTime + delay;
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = this.noiseBuf.buf;
      f.type = type; f.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(ac.destination);
      src.onended = () => { this.live.delete(src); try { src.disconnect(); f.disconnect(); g.disconnect(); } catch (_) { /* ignore */ } };
      this.live.add(src);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
      return true;
    } catch (_) { return false; }
  }

  /** The little noise a thing in the tray makes when poked. */
  blip(i = 0) {
    const v = audioLevel(this.cfg);
    if (v <= 0) return false;
    return this._note(i ? 420 : 880, 0, 0.18, 0.16 * v);
  }

  /** A comet falling into the Sun: a soft "pff". */
  pff() {
    const v = audioLevel(this.cfg);
    if (v <= 0) return false;
    return this._noise(1100, 0, 0.45, 0.22 * v);
  }

  /** A ball landing on rock; strength 0..1. */
  boop(strength = 1) {
    const v = audioLevel(this.cfg);
    if (v <= 0) return false;
    return this._note(150 + 110 * strength, 0, 0.16, v * (0.05 + 0.2 * strength));
  }

  /** A ball going deep into a giant's clouds. */
  thump() {
    const v = audioLevel(this.cfg);
    if (v <= 0) return false;
    this._noise(260, 0, 0.5, 0.2 * v);
    return this._note(62, 0, 0.55, 0.32 * v);
  }

  /** A ball in the Sun. */
  fizz() {
    const v = audioLevel(this.cfg);
    if (v <= 0) return false;
    this._noise(5200, 0.12, 0.5, 0.08 * v, 'highpass');
    return this._noise(3800, 0, 0.6, 0.13 * v, 'highpass');
  }

  close() {
    this.live.forEach(o => { try { o.stop(); } catch (_) { /* ignore */ } });
    this.live.clear();
    try { this.ac?.close?.(); } catch (_) { /* ignore */ }
    this.ac = null;
  }
}
