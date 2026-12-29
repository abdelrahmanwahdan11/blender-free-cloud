// Procedural Web Audio API engine for Endless Highway Racer (engine hum, nitro jet, metal scrape, crash, near-miss)
export class CarAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.scrapeFilter = null;
    this.scrapeGain = null;
    this.rainGain = null;
    this.lastImpactAt = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this._createNoise();
      this._createLoops();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted && this.ctx) {
      this.engineGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.scrapeGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      this.rainGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  _createNoise() {
    const sr = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, sr * 1.5, sr);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  _createLoops() {
    // Dual-oscillator sport engine drone
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const engFilter = this.ctx.createBiquadFilter();
    const engGain = this.ctx.createGain();
    o1.type = "sawtooth";
    o2.type = "triangle";
    o1.frequency.value = 62;
    o2.frequency.value = 124;
    engFilter.type = "lowpass";
    engFilter.frequency.value = 280;
    engGain.gain.value = 0;
    o1.connect(engFilter);
    o2.connect(engFilter);
    engFilter.connect(engGain).connect(this.ctx.destination);
    o1.start();
    o2.start();
    this.engineOsc1 = o1;
    this.engineOsc2 = o2;
    this.engineFilter = engFilter;
    this.engineGain = engGain;

    // Continuous metallic barrier scrape noise loop
    const sSrc = this.ctx.createBufferSource();
    sSrc.buffer = this.noiseBuffer;
    sSrc.loop = true;
    const sFilter = this.ctx.createBiquadFilter();
    sFilter.type = "bandpass";
    sFilter.frequency.value = 2100;
    sFilter.Q.value = 4.2;
    const sGain = this.ctx.createGain();
    sGain.gain.value = 0;
    sSrc.connect(sFilter).connect(sGain).connect(this.ctx.destination);
    sSrc.start();
    this.scrapeFilter = sFilter;
    this.scrapeGain = sGain;

    // Soft ambient rain hiss loop
    const rSrc = this.ctx.createBufferSource();
    rSrc.buffer = this.noiseBuffer;
    rSrc.loop = true;
    const rFilter = this.ctx.createBiquadFilter();
    rFilter.type = "bandpass";
    rFilter.frequency.value = 1450;
    rFilter.Q.value = 0.65;
    const rGain = this.ctx.createGain();
    rGain.gain.value = 0;
    rSrc.connect(rFilter).connect(rGain).connect(this.ctx.destination);
    rSrc.start();
    this.rainGain = rGain;
  }

  update(speedRatio, nitroActive, scraping, activePlay, weather = "clear") {
    if (!this.ctx || !this.engineGain || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime;
    if (this.muted) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      this.scrapeGain.gain.setTargetAtTime(0, t, 0.04);
      this.rainGain?.gain.setTargetAtTime(0, t, 0.08);
      return;
    }

    const rainTarget = weather === "rain" ? 0.055 : weather === "snow" ? 0.012 : 0;
    this.rainGain?.gain.setTargetAtTime(rainTarget, t, 0.35);

    if (!activePlay) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.06);
      this.scrapeGain.gain.setTargetAtTime(0, t, 0.04);
      return;
    }

    const rpm = Math.max(0.18, Math.min(1.6, speedRatio + (nitroActive ? 0.35 : 0)));
    this.engineOsc1.frequency.setTargetAtTime(52 + rpm * 102, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(104 + rpm * 212, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(240 + rpm * 680 + (nitroActive ? 480 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(nitroActive ? 0.072 : 0.044, t, 0.06);

    if (scraping) {
      this.scrapeGain.gain.setTargetAtTime(0.13, t, 0.025);
      this.scrapeFilter.frequency.setTargetAtTime(1750 + Math.random() * 700, t, 0.03);
    } else {
      this.scrapeGain.gain.setTargetAtTime(0, t, 0.05);
    }
  }

  playCrash(intensity = 1.0) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactAt < 0.09) return;
    this.lastImpactAt = now;

    const v = Math.min(1.2, Math.max(0.35, intensity));

    // Metallic crunch burst
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.24);
    filter.Q.value = 1.6;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.28 * v, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    nSrc.connect(filter).connect(nGain).connect(this.ctx.destination);
    nSrc.start(now);
    nSrc.stop(now + 0.28);

    // Low chassis thud
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.20);
    oGain.gain.setValueAtTime(0.25 * v, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(oGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playNearMiss(combo = 1) {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const base = 520 + Math.min(6, combo) * 65;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.14);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playRepair() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      const t0 = now + i * 0.05;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.15, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  playThunder() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 1.25);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.10);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    nSrc.connect(filter).connect(gain).connect(this.ctx.destination);
    nSrc.start(now);
    nSrc.stop(now + 1.4);
  }

  playExplosion() {
    if (!this.ctx || this.muted || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + 0.85);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    nSrc.connect(filter).connect(nGain).connect(this.ctx.destination);
    nSrc.start(now);
    nSrc.stop(now + 1.0);

    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.65);
    oGain.gain.setValueAtTime(0.36, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(oGain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.75);
  }
}
