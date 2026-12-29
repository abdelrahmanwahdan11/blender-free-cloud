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
    const intensity = grounded ? Math.min(1, Math.max(0, (speed - 0.35) / 11.0)) : 0;
    this.rollGain.gain.setTargetAtTime(intensity * 0.052, t, 0.05);
    this.rollFilter.frequency.setTargetAtTime(95 + intensity * 290, t, 0.05);
  }

  playImpact(material = "metal", velocity = 3) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.055) return;
    this.lastImpactTime = now;

    // Non-linear dynamic scaling so hard hits feel punchy & gentle taps stay subtle
    const vNorm = Math.min(1, Math.max(0.08, (velocity - 0.7) / 11.0));
    const v = Math.pow(vNorm, 1.15);

    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    const nGain = this.ctx.createGain();
    nSrc.connect(nFilter).connect(nGain).connect(this.ctx.destination);

    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.connect(oGain).connect(this.ctx.destination);

    if (material === "hammer") {
      // Heavy metallic pendulum gong impact
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220 + v * 160, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.34);
      oGain.gain.setValueAtTime(v * 0.28, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 1400;
      nFilter.Q.value = 2.6;
      nGain.gain.setValueAtTime(v * 0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      // Secondary metallic ring harmonic
      const ring = this.ctx.createOscillator();
      const rGain = this.ctx.createGain();
      ring.type = "sine";
      ring.frequency.setValueAtTime(840 + Math.random() * 80, now);
      ring.frequency.exponentialRampToValueAtTime(620, now + 0.38);
      rGain.gain.setValueAtTime(v * 0.14, now);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      ring.connect(rGain).connect(this.ctx.destination);
      ring.start(now);
      ring.stop(now + 0.46);
    } else if (material === "glass") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(1680 + Math.random() * 260, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      oGain.gain.setValueAtTime(v * 0.22, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      nFilter.type = "highpass";
      nFilter.frequency.value = 2600;
      nGain.gain.setValueAtTime(v * 0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (material === "wood") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(195 + Math.random() * 35, now);
      osc.frequency.exponentialRampToValueAtTime(78, now + 0.10);
      oGain.gain.setValueAtTime(v * 0.28, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 460;
      nFilter.Q.value = 2.0;
      nGain.gain.setValueAtTime(v * 0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (material === "marble") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(140 + Math.random() * 25, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);
      oGain.gain.setValueAtTime(v * 0.18, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      nFilter.type = "lowpass";
      nFilter.frequency.value = 360;
      nGain.gain.setValueAtTime(v * 0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    } else {
      // Chrome / brushed steel rail clink
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640 + Math.random() * 110 + v * 120, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.16);
      oGain.gain.setValueAtTime(v * 0.24, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 1850;
      nFilter.Q.value = 3.0;
      nGain.gain.setValueAtTime(v * 0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    }

    osc.start(now);
    osc.stop(now + 0.45);
    nSrc.start(now);
    nSrc.stop(now + 0.16);
  }

  playJump() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(185, now);
    osc.frequency.exponentialRampToValueAtTime(510, now + 0.16);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playMagPad(kind = "boost") {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = "triangle";
    osc2.type = "sine";
    if (kind === "jump") {
      osc1.frequency.setValueAtTime(220, now);
      osc1.frequency.exponentialRampToValueAtTime(880, now + 0.28);
      osc2.frequency.setValueAtTime(330, now);
      osc2.frequency.exponentialRampToValueAtTime(1320, now + 0.28);
    } else {
      osc1.frequency.setValueAtTime(190, now);
      osc1.frequency.exponentialRampToValueAtTime(760, now + 0.22);
      osc2.frequency.setValueAtTime(285, now);
      osc2.frequency.exponentialRampToValueAtTime(980, now + 0.22);
    }
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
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

  playLevelClear() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      const t0 = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.14, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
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
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.9);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.94);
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
