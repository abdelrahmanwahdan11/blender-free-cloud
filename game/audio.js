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

  updateRoll(speed, grounded, ballType = "steel", floorType = "marble") {
    if (!this.ctx || !this.rollGain || this.muted || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    const intensity = grounded ? Math.min(1, Math.max(0, (speed - 0.35) / 11.0)) : 0;

    let ballBaseFreq = 110;
    let ballGainMult = 1.0;
    let ballQ = 1.6;
    if (ballType === "steel") {
      ballBaseFreq = 72;
      ballGainMult = 1.32;
      ballQ = 2.4;
    } else if (ballType === "rubber") {
      ballBaseFreq = 128;
      ballGainMult = 0.78;
      ballQ = 1.1;
    } else if (ballType === "glass") {
      ballBaseFreq = 265;
      ballGainMult = 0.65;
      ballQ = 3.2;
    }

    let floorFreqMult = 1.0;
    let floorGainMult = 1.0;
    if (floorType === "ice") {
      floorFreqMult = 2.25;
      floorGainMult = 0.72;
    } else if (floorType === "wood") {
      floorFreqMult = 1.25;
      floorGainMult = 1.08;
    } else if (floorType === "turf") {
      floorFreqMult = 0.68;
      floorGainMult = 1.38;
    }

    const gainTarget = intensity * 0.052 * ballGainMult * floorGainMult;
    const freqTarget = (ballBaseFreq + intensity * 260) * floorFreqMult;
    this.rollGain.gain.setTargetAtTime(Math.min(0.11, gainTarget), t, 0.05);
    this.rollFilter.frequency.setTargetAtTime(Math.min(2600, freqTarget), t, 0.05);
    this.rollFilter.Q.setTargetAtTime(ballQ, t, 0.06);
  }

  playImpact(material = "metal", velocity = 3, ballType = "steel") {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.055) return;
    this.lastImpactTime = now;

    // Non-linear dynamic scaling so hard hits feel punchy & gentle taps stay subtle
    const vNorm = Math.min(1, Math.max(0.08, (velocity - 0.7) / 11.0));
    const v = Math.pow(vNorm, 1.15);

    // Ball-mass acoustic multiplier
    let pitchMult = 1.0;
    let gainMult = 1.0;
    if (ballType === "steel") {
      pitchMult = 0.68;
      gainMult = 1.22;
    } else if (ballType === "rubber") {
      pitchMult = 0.92;
      gainMult = 0.92;
    } else if (ballType === "glass") {
      pitchMult = 1.62;
      gainMult = 0.85;
    }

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
      osc.frequency.setValueAtTime((220 + v * 160) * pitchMult, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, 95 * pitchMult), now + 0.34);
      oGain.gain.setValueAtTime(v * 0.28 * gainMult, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 1400 * pitchMult;
      nFilter.Q.value = 2.6;
      nGain.gain.setValueAtTime(v * 0.22 * gainMult, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      const ring = this.ctx.createOscillator();
      const rGain = this.ctx.createGain();
      ring.type = "sine";
      ring.frequency.setValueAtTime((840 + Math.random() * 80) * pitchMult, now);
      ring.frequency.exponentialRampToValueAtTime(Math.max(120, 620 * pitchMult), now + 0.38);
      rGain.gain.setValueAtTime(v * 0.14, now);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      ring.connect(rGain).connect(this.ctx.destination);
      ring.start(now);
      ring.stop(now + 0.46);
    } else if (material === "glass") {
      osc.type = "sine";
      osc.frequency.setValueAtTime((1680 + Math.random() * 260) * Math.min(1.4, pitchMult), now);
      osc.frequency.exponentialRampToValueAtTime(1180 * Math.min(1.4, pitchMult), now + 0.16);
      oGain.gain.setValueAtTime(v * 0.22 * gainMult, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      nFilter.type = "highpass";
      nFilter.frequency.value = 2600;
      nGain.gain.setValueAtTime(v * 0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    } else if (material === "wood") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime((195 + Math.random() * 35) * pitchMult, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(38, 78 * pitchMult), now + 0.10);
      oGain.gain.setValueAtTime(v * 0.28 * gainMult, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 460 * pitchMult;
      nFilter.Q.value = 2.0;
      nGain.gain.setValueAtTime(v * 0.16, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    } else if (material === "marble" || material === "ice" || material === "turf") {
      osc.type = ballType === "rubber" ? "triangle" : "sine";
      const base = material === "ice" ? 280 : material === "turf" ? 95 : 140;
      osc.frequency.setValueAtTime((base + Math.random() * 25) * pitchMult, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(32, 56 * pitchMult), now + (ballType === "steel" ? 0.11 : 0.08));
      oGain.gain.setValueAtTime(v * 0.20 * gainMult, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + (ballType === "steel" ? 0.13 : 0.10));
      nFilter.type = material === "ice" ? "highpass" : "lowpass";
      nFilter.frequency.value = material === "ice" ? 1800 : 360;
      nGain.gain.setValueAtTime(v * 0.12 * gainMult, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    } else {
      // Chrome / brushed steel rail clink
      osc.type = "triangle";
      osc.frequency.setValueAtTime((640 + Math.random() * 110 + v * 120) * pitchMult, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(90, 340 * pitchMult), now + 0.16);
      oGain.gain.setValueAtTime(v * 0.24 * gainMult, now);
      oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      nFilter.type = "bandpass";
      nFilter.frequency.value = 1850 * Math.min(1.5, pitchMult);
      nFilter.Q.value = 3.0;
      nGain.gain.setValueAtTime(v * 0.12, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    }

    // Subtle crystalline shimmer for Glass ball or rubber boing harmonic
    if (ballType === "glass" && v > 0.16) {
      const ch = this.ctx.createOscillator();
      const cGain = this.ctx.createGain();
      ch.type = "sine";
      ch.frequency.setValueAtTime(2150 + Math.random() * 450, now);
      ch.frequency.exponentialRampToValueAtTime(1650, now + 0.22);
      cGain.gain.setValueAtTime(v * 0.10, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      ch.connect(cGain).connect(this.ctx.destination);
      ch.start(now);
      ch.stop(now + 0.26);
    } else if (ballType === "rubber" && v > 0.18) {
      const b = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      b.type = "sine";
      b.frequency.setValueAtTime(115, now);
      b.frequency.exponentialRampToValueAtTime(235, now + 0.08);
      bGain.gain.setValueAtTime(v * 0.14, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      b.connect(bGain).connect(this.ctx.destination);
      b.start(now);
      b.stop(now + 0.13);
    }

    osc.start(now);
    osc.stop(now + 0.45);
    nSrc.start(now);
    nSrc.stop(now + 0.16);
  }

  playJump(ballType = "steel") {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const base = ballType === "steel" ? 130 : ballType === "rubber" ? 215 : 290;
    const peak = ballType === "steel" ? 340 : ballType === "rubber" ? 610 : 760;
    osc.type = ballType === "rubber" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(peak, now + 0.16);
    gain.gain.setValueAtTime(ballType === "steel" ? 0.18 : 0.14, now);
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
