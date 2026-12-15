/**
 * Web Audio API 열대우림 효과음(열대 스콜 폭우/천둥, 독충 떼 윙윙거림) + BGM 통합 엔진
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.sfxGain = null;

    this.rainGain = null;
    this.rainFilter = null;
    this.swarmGain = null;
    this.swarmOsc = null;
    this.swarmLfo = null;

    this.bgmAudio = new Audio('escape.mp3');
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.36;
    this.bgmAudio.preload = 'none';

    this.muted = false;
    this.started = false;
    this._ducked = false;
    this._lastSquall = -1;
    this._lastSwarm = -1;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.95;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.78;
        this.sfxGain.connect(this.masterGain);

        this._initRainNoise();
        this._initSwarmSound();
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.started = true;
    this.bgmAudio.muted = this.muted;
    if (this.bgmAudio.paused) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  setBgmDucking(ducked) {
    if (this._ducked === ducked) return;
    this._ducked = ducked;
    this.bgmAudio.volume = ducked ? 0.1 : 0.36;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.bgmAudio.muted = this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.95, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  _createWhiteNoiseBuffer(seconds = 2) {
    const bufferSize = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _initRainNoise() {
    const src = this.ctx.createBufferSource();
    src.buffer = this._createWhiteNoiseBuffer(2);
    src.loop = true;

    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 1100;
    this.rainFilter.Q.value = 0.7;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    src.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    src.start();
  }

  _initSwarmSound() {
    this.swarmOsc = this.ctx.createOscillator();
    this.swarmOsc.type = 'sawtooth';
    this.swarmOsc.frequency.value = 185;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    filter.Q.value = 2.4;

    this.swarmLfo = this.ctx.createOscillator();
    this.swarmLfo.frequency.value = 9;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 22;
    this.swarmLfo.connect(lfoGain);
    lfoGain.connect(this.swarmOsc.frequency);

    this.swarmGain = this.ctx.createGain();
    this.swarmGain.gain.value = 0;

    this.swarmOsc.connect(filter);
    filter.connect(this.swarmGain);
    this.swarmGain.connect(this.masterGain);

    this.swarmOsc.start();
    this.swarmLfo.start();
  }

  setSquallLevel(level) {
    if (!this.ctx || !this.rainGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this._lastSquall) < 0.015) return;
    this._lastSquall = clamped;
    this.rainGain.gain.setTargetAtTime(clamped * 0.42, this.ctx.currentTime, 0.12);
    this.rainFilter.frequency.setTargetAtTime(850 + clamped * 950, this.ctx.currentTime, 0.15);
  }

  setSwarmLevel(level) {
    if (!this.ctx || !this.swarmGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this._lastSwarm) < 0.015) return;
    this._lastSwarm = clamped;
    this.swarmGain.gain.setTargetAtTime(clamped * 0.14, this.ctx.currentTime, 0.12);
  }

  playThunder() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.9);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  playTone(freq, duration = 0.15, type = 'sine', vol = 0.2) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playCollect() {
    this.playTone(540, 0.1, 'triangle', 0.22);
    setTimeout(() => this.playTone(760, 0.14, 'triangle', 0.2), 65);
  }

  playEat() {
    this.playTone(440, 0.1, 'sine', 0.2);
    setTimeout(() => this.playTone(620, 0.12, 'sine', 0.2), 80);
  }

  playHerb() {
    this.playTone(523, 0.12, 'sine', 0.2);
    setTimeout(() => this.playTone(659, 0.12, 'sine', 0.2), 70);
    setTimeout(() => this.playTone(784, 0.18, 'sine', 0.2), 140);
  }

  playBuild() {
    this.playTone(300, 0.1, 'square', 0.12);
    setTimeout(() => this.playTone(460, 0.12, 'triangle', 0.2), 90);
    setTimeout(() => this.playTone(680, 0.2, 'triangle', 0.22), 180);
  }

  playAlert() {
    this.playTone(420, 0.14, 'sawtooth', 0.15);
    setTimeout(() => this.playTone(320, 0.18, 'sawtooth', 0.15), 160);
  }

  playHit() {
    this.playTone(135, 0.18, 'sawtooth', 0.24);
  }

  playVictory() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.26, 'triangle', 0.22), i * 110);
    });
  }

  playGameOver() {
    [340, 270, 210, 150].forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.26, 'sawtooth', 0.16), i * 130);
    });
  }
}
