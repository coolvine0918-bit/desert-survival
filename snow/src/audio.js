/**
 * Web Audio API 설원 효과음(눈보라 강풍, 얼음 깨짐, 경보) + BGM 통합 엔진
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.sfxGain = null;

    this.windLowGain = null;
    this.windLowFilter = null;
    this.windHighGain = null;
    this.windHighFilter = null;

    this.bgmAudio = new Audio('no-limits.mp3');
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.24;
    this.bgmAudio.preload = 'none';

    this.muted = false;
    this.started = false;
    this._ducked = false;
    this._lastBlizzard = -1;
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

        this._initBlizzardWind();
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
    this.bgmAudio.volume = ducked ? 0.05 : 0.24;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.bgmAudio.muted = this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.95, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  _createBrownNoiseBuffer(seconds = 3) {
    const bufferSize = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.045 * white) / 1.045;
      lastOut = data[i];
      data[i] = Math.max(-1, Math.min(1, data[i] * 3.6));
    }
    return buffer;
  }

  _initBlizzardWind() {
    const brownBuf = this._createBrownNoiseBuffer(3);
    const whiteBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const wData = whiteBuf.getChannelData(0);
    for (let i = 0; i < wData.length; i++) {
      wData[i] = Math.random() * 2 - 1;
    }

    // 1) 저음 강풍 굉음
    const lowSrc = this.ctx.createBufferSource();
    lowSrc.buffer = brownBuf;
    lowSrc.loop = true;

    this.windLowFilter = this.ctx.createBiquadFilter();
    this.windLowFilter.type = 'lowpass';
    this.windLowFilter.frequency.value = 340;

    this.windLowGain = this.ctx.createGain();
    this.windLowGain.gain.value = 0;

    lowSrc.connect(this.windLowFilter);
    this.windLowFilter.connect(this.windLowGain);
    this.windLowGain.connect(this.masterGain);
    lowSrc.start();

    // 2) 고음 휘몰아치는 눈보라 바람 소리
    const highSrc = this.ctx.createBufferSource();
    highSrc.buffer = whiteBuf;
    highSrc.loop = true;

    this.windHighFilter = this.ctx.createBiquadFilter();
    this.windHighFilter.type = 'bandpass';
    this.windHighFilter.frequency.value = 900;
    this.windHighFilter.Q.value = 1.1;

    this.windHighGain = this.ctx.createGain();
    this.windHighGain.gain.value = 0;

    highSrc.connect(this.windHighFilter);
    this.windHighFilter.connect(this.windHighGain);
    this.windHighGain.connect(this.masterGain);
    highSrc.start();
  }

  setBlizzardLevel(level) {
    if (!this.ctx || !this.windLowGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this._lastBlizzard) < 0.015) return;
    this._lastBlizzard = clamped;
    const now = this.ctx.currentTime;
    this.windLowGain.gain.setTargetAtTime(clamped * 0.85, now, 0.14);
    this.windLowFilter.frequency.setTargetAtTime(280 + clamped * 360, now, 0.18);
    this.windHighGain.gain.setTargetAtTime(clamped * 0.48, now, 0.14);
    this.windHighFilter.frequency.setTargetAtTime(750 + clamped * 850, now, 0.18);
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
    this.playTone(580, 0.1, 'triangle', 0.22);
    setTimeout(() => this.playTone(820, 0.14, 'triangle', 0.2), 65);
  }

  playEat() {
    this.playTone(460, 0.1, 'sine', 0.2);
    setTimeout(() => this.playTone(640, 0.12, 'sine', 0.2), 80);
  }

  playWarm() {
    this.playTone(523, 0.12, 'sine', 0.2);
    setTimeout(() => this.playTone(659, 0.12, 'sine', 0.2), 70);
    setTimeout(() => this.playTone(880, 0.18, 'sine', 0.2), 140);
  }

  playBuild() {
    this.playTone(320, 0.1, 'square', 0.12);
    setTimeout(() => this.playTone(480, 0.12, 'triangle', 0.2), 90);
    setTimeout(() => this.playTone(720, 0.2, 'triangle', 0.22), 180);
  }

  playAlert() {
    this.playTone(480, 0.14, 'sawtooth', 0.15);
    setTimeout(() => this.playTone(360, 0.18, 'sawtooth', 0.15), 160);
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
