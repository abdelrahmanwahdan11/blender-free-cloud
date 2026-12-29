// Procedural Web Audio API engine for Desert Camel Taxi (sand steps, bellow/رغاء, water lapping, wind/storm, coins, Hijaz oud melody)
export class DesertAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
    this.windGain = null;
    this.windFilter = null;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._createNoise();
      this._createWindLoop();
      this._startAmbientMusic();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted && this.ctx && this.windGain) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  _createNoise() {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 2.0, sr);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      d[i] = (last + 0.05 * w) / 1.05;
      last = d[i];
      d[i] *= 2.8;
    }
    this.noiseBuf = buf;
  }

  _createWindLoop() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 340;
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start();
    this.windFilter = filter;
    this.windGain = gain;
  }

  _startAmbientMusic() {
    // Gentle Hijaz-scale plucked desert motif (subtle, non-intrusive)
    const hijazNotes = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 554.37, 587.33];
    const pattern = [0, 2, 4, 3, 2, 1, 0, 4, 5, 4, 2, 1, 0, -1, 0, 2];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.ctx.state !== "running") return;
      const idx = pattern[this.musicStep % pattern.length];
      this.musicStep++;
      if (idx < 0) return;
      const now = this.ctx.currentTime;
      const freq = hijazNotes[idx];
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(980, now);
      filter.frequency.exponentialRampToValueAtTime(320, now + 0.72);
      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.85);
      osc.connect(filter).connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    }, 680);
  }

  updateWind(stormLevel = 0, active = true) {
    if (!this.ctx || !this.windGain || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    if (this.muted || !active) {
      this.windGain.gain.setTargetAtTime(0, t, 0.15);
      return;
    }
    const g = 0.015 + stormLevel * 0.095;
    const f = 260 + stormLevel * 580 + Math.sin(t * 0.9) * 80;
    this.windGain.gain.setTargetAtTime(g, t, 0.25);
    this.windFilter.frequency.setTargetAtTime(f, t, 0.2);
  }

  playFootstep(running = false) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = running ? 620 + Math.random() * 140 : 420 + Math.random() * 90;
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(running ? 0.065 : 0.036, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.8, 0.12);
  }

  playBellow() {
    // Deep organic Arabian camel bellow (رغاء)!
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const formant = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    o1.type = "sawtooth";
    o2.type = "triangle";
    o1.frequency.setValueAtTime(118, now);
    o1.frequency.linearRampToValueAtTime(168, now + 0.18);
    o1.frequency.exponentialRampToValueAtTime(76, now + 0.85);
    o2.frequency.setValueAtTime(176, now);
    o2.frequency.exponentialRampToValueAtTime(98, now + 0.85);

    lfo.frequency.value = 22;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(o1.frequency);

    formant.type = "bandpass";
    formant.frequency.setValueAtTime(340, now);
    formant.frequency.linearRampToValueAtTime(640, now + 0.25);
    formant.frequency.exponentialRampToValueAtTime(240, now + 0.85);
    formant.Q.value = 2.8;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);

    o1.connect(formant);
    o2.connect(formant);
    formant.connect(gain).connect(this.ctx.destination);

    o1.start(now);
    o2.start(now);
    lfo.start(now);
    o1.stop(now + 0.95);
    o2.stop(now + 0.95);
    lfo.stop(now + 0.95);
  }

  playDrink() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(1320, now + 0.14);
    filter.frequency.linearRampToValueAtTime(680, now + 0.28);
    filter.Q.value = 4.0;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(now, Math.random() * 0.5, 0.32);
  }

  playEat() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.11;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1100 + Math.random() * 350;
      f.Q.value = 1.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(f).connect(g).connect(this.ctx.destination);
      src.start(t, Math.random() * 0.5, 0.10);
    }
  }

  playJump() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playCoins() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    [880, 1108.73, 1318.5, 1760].forEach((freq, i) => {
      const t = now + i * 0.06;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  playUpgrade() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  playHurt() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}
