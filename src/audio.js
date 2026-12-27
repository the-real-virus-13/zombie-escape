// All sounds are synthesised, so there are no files to load.
export class GameAudio {
  constructor() {
    this.volume = 0.7;
    this.heart = 0;
    this.groanIn = 1;
  }

  start() {
    if (this.ctx) return void this.ctx.resume();
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    const n = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;

    this.bed = ctx.createGain();
    this.bed.gain.value = 0;
    this.bed.connect(this.master);
    for (const f of [41, 43.7, 61.5]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const lp = ctx.createBiquadFilter();
      lp.frequency.value = 130;
      const g = ctx.createGain();
      g.gain.value = 0.1;
      o.connect(lp).connect(g).connect(this.bed);
      o.start();
    }
    // Rotor: noise chopped by a slow oscillator
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.frequency.value = 420;
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 11;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(chop.gain);
    this.rotor = ctx.createGain();
    this.rotor.gain.value = 0;
    src.connect(lp).connect(chop).connect(this.rotor).connect(this.master);
    src.start();
    lfo.start();
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  tone(type, f0, f1, dur, vol, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  hiss(freq, dur, vol, delay = 0, type = 'lowpass') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random());
    s.stop(t + dur);
  }

  step() { this.hiss(320 + Math.random() * 160, 0.11, 0.35); }
  slam() { this.hiss(700, 0.3, 0.9); this.tone('sine', 110, 38, 0.35, 0.9); }
  locked() {
    for (const d of [0, 0.11]) this.hiss(3200, 0.05, 0.5, d, 'bandpass');
    this.tone('triangle', 520, 520, 0.18, 0.25, 0.2);
    this.tone('triangle', 780, 780, 0.3, 0.25, 0.32);
  }
  wrong() { this.tone('square', 150, 105, 0.35, 0.16); }
  bang(vol) { this.tone('sine', 95, 40, 0.22, vol); this.hiss(480, 0.14, vol * 0.7); }
  burst() { this.slam(); this.hiss(2400, 0.45, 0.35); }
  lose() { this.tone('sawtooth', 260, 45, 1.3, 0.4); this.hiss(900, 1, 0.5); }
  win() { [392, 494, 587, 784].forEach((f, i) => this.tone('triangle', f, f, 0.6, 0.22, i * 0.16)); }

  groan(vol) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = 0.8 + Math.random() * 0.8;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    const f = 62 + Math.random() * 45;
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 1.35, t + dur * 0.35);
    o.frequency.linearRampToValueAtTime(f * 0.7, t + dur);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 380 + Math.random() * 350;
    bp.Q.value = 3;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.15);
    g.gain.linearRampToValueAtTime(0, t + dur);
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    o.connect(bp).connect(g).connect(pan).connect(this.master);
    o.start(t);
    o.stop(t + dur);
  }

  // Called every frame; danger is 0..1, rotor is 0..1.
  ambience(dt, { active, danger, rotor }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.bed.gain.setTargetAtTime(active ? 0.5 + danger * 0.6 : 0, t, 0.4);
    this.rotor.gain.setTargetAtTime(rotor * 0.8, t, 0.3);
    if (!active) return;
    this.groanIn -= dt;
    if (this.groanIn <= 0) {
      this.groan(0.12 + danger * 0.75);
      this.groanIn = 2.6 - danger * 2.1 + Math.random();
    }
    this.heart -= dt;
    if (danger > 0.25 && this.heart <= 0) {
      this.tone('sine', 68, 42, 0.13, danger * 0.8);
      this.tone('sine', 58, 38, 0.13, danger * 0.6, 0.17);
      this.heart = 1.05 - danger * 0.5;
    }
  }
}
