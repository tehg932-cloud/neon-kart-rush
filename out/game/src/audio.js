// Tiny WebAudio synth: engine hum + cartoon item sounds. No audio files.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Two detuned saws through a lowpass = puttering kart engine.
    const oscA = this.ctx.createOscillator(); oscA.type = 'sawtooth';
    const oscB = this.ctx.createOscillator(); oscB.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 700; filter.Q.value = 2;
    const gain = this.ctx.createGain(); gain.gain.value = 0;
    oscA.connect(filter); oscB.connect(filter);
    filter.connect(gain); gain.connect(this.master);
    oscA.start(); oscB.start();
    this.engine = { oscA, oscB, filter, gain };
  }
  setEngine(speedRatio, boosting, running) {
    if (!this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speedRatio * 165 + (boosting ? 35 : 0);
    this.engine.oscA.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engine.oscB.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.06);
    this.engine.filter.frequency.setTargetAtTime(500 + speedRatio * 1400, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(running && !this.muted ? 0.055 : 0, t, 0.12);
  }
  tone(freq, dur, { type = 'sine', vol = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  noise(dur, { vol = 0.2, from = 3000, to = 300, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.8;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }
  pickup() { this.tone(880, 0.12, { type: 'triangle', vol: 0.22 }); this.tone(1318, 0.18, { type: 'triangle', vol: 0.22, delay: 0.08 }); }
  boost() { this.noise(0.7, { vol: 0.25, from: 600, to: 4200 }); this.tone(220, 0.6, { type: 'sawtooth', vol: 0.08, slideTo: 660 }); }
  shieldUp() { this.tone(523, 0.35, { type: 'sine', vol: 0.2, slideTo: 1046 }); }
  drop() { this.tone(500, 0.18, { type: 'sine', vol: 0.18, slideTo: 180 }); }
  launch() { this.noise(0.5, { vol: 0.22, from: 2400, to: 500 }); }
  spin() { this.tone(900, 0.55, { type: 'square', vol: 0.12, slideTo: 160 }); }
  bump() { this.noise(0.12, { vol: 0.2, from: 500, to: 120 }); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.5 : 0.18, { type: 'square', vol: 0.16 }); }
  lap() { this.tone(784, 0.14, { type: 'triangle', vol: 0.2 }); this.tone(1046, 0.22, { type: 'triangle', vol: 0.2, delay: 0.12 }); }
  finish() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.32, { type: 'triangle', vol: 0.22, delay: i * 0.16 })); }
  click() { this.tone(660, 0.07, { type: 'triangle', vol: 0.15 }); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
