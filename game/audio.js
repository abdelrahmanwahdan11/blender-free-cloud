// Procedural Web Audio API sound engine (zero external audio files, iOS Safari safe)
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.rollGain = null;
    this.rollFilter = null;
    this.lastImpactTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._createNoiseBuffer();
      this._createRollLoop();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.rollGain && this.ctx) {
      this.rollGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  _createNoiseBuffer() {
    const sr = this.ctx.sampleRate;
    const len = sr * 1.5;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pinkish tint
      data[i] = (last + 0.08 * white) / 1.08;
      last = data[i];
      data[i] *= 2.4;
    }
    this.noiseBuffer = buf;
  }

  _createRollLoop() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 140;
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start();
    this.rollFilter = filter;
    this.rollGain = gain;
  }

  updateRoll(speed, grounded) {
    if (!this.ctx || !this.rollGain || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const intensity = grounded ? Math.min(1, Math.max(0, (speed - 0.35) / 10.0)) : 0;
    this.rollGain.gain.setTargetAtTime(intensity * 0.048, t, 0.05);
    this.rollFilter.frequency.setTargetAtTime(95 + intensity * 260, t, 0.05);
  }

  playImpact(material = "metal", velocity = 3) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.065) return;
    this.lastImpactTime = now;

    const v = Math.min(1, Math.max(0.12, (velocity - 0.8) / 9.0));

    // Short filtered noise thud
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    const nGain = this.ctx.createGain();
    nSrc.connect(nFilter).connect(nGain).connect(this.ctx.destination);

    // Resonant tonal body tailored by material
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.connect(oGain).connect(this.ctx.destination);

    if (material === "glass") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(1650 + Math.random() * 240, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      oGain.gain.setValueAtTime(v * 0.18, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      nFilter.type = "highpass";
      nFilter.frequency.value = 2600;
      nGain.gain.setValueAtTime(v * 0.08, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (material === "wood") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(195 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(82, now + 0.09);
      oGain.gain.setValueAtTime(v * 0.24, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 480;
      nFilter.Q.value = 2.0;
      nGain.gain.setValueAtTime(v * 0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (material === "marble") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(140 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.07);
      oGain.gain.setValueAtTime(v * 0.15, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      nFilter.type = "lowpass";
      nFilter.frequency.value = 340;
      nGain.gain.setValueAtTime(v * 0.11, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    } else {
      // Chrome / brushed steel rail clink
      osc.type = "triangle";
      osc.frequency.setValueAtTime(620 + Math.random() * 110, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
      oGain.gain.setValueAtTime(v * 0.20, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 1800;
      nFilter.Q.value = 3.0;
      nGain.gain.setValueAtTime(v * 0.10, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    }

    osc.start(now);
    osc.stop(now + 0.24);
    nSrc.start(now);
    nSrc.stop(now + 0.12);
  }

  playJump() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(490, now + 0.16);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playGem(comboIndex = 0) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.5];
    const base = pentatonic[comboIndex % pentatonic.length];

    [base, base * 1.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = idx === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(idx === 0 ? 0.18 : 0.09, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42 + idx * 0.06);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + 0.52);
    });
  }

  playTick() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(920, now);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playWin() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      const t0 = now + i * 0.075;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.14, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.9);
    });
  }

  playLose() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      const t0 = now + i * 0.11;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.13, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.4);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.44);
    });
  }
}
