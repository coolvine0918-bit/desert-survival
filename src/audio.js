/**
 * Web Audio API 효과음/모래폭풍 사운드 + 사용자 BGM(bgm.mp3) 통합 엔진
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.stormGain = null;
    this.stormFilter = null;

    this.bgmAudio = new Audio('bgm.mp3');
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.45;
    this.bgmAudio.preload = 'auto';

    this.muted = false;
    this.started = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.78;
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.7;
        this.sfxGain.connect(this.masterGain);

        this._initStormNoise();
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    if (!this.started) {
      this.started = true;
    }

    this.bgmAudio.muted = this.muted;
    if (this.bgmAudio.paused) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  setBgmDucking(ducked) {
    this.bgmAudio.volume = ducked ? 0.18 : 0.45;
  }

  toggleMute() {
    this.muted = !this.muted;
    this.bgmAudio.muted = this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  _initStormNoise() {
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.05 * white) / 1.05;
      lastOut = data[i];
      data[i] *= 3.2;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    this.stormFilter = this.ctx.createBiquadFilter();
    this.stormFilter.type = 'bandpass';
    this.stormFilter.frequency.value = 320;
    this.stormFilter.Q.value = 1.4;

    this.stormGain = this.ctx.createGain();
    this.stormGain.gain.value = 0.015;

    noise.connect(this.stormFilter);
    this.stormFilter.connect(this.stormGain);
    this.stormGain.connect(this.masterGain);
    noise.start();
  }

  setStormIntensity(level) {
    if (!this.ctx || !this.stormGain || !this.stormFilter) return;
    const now = this.ctx.currentTime;
    const targetGain = 0.015 + level * 0.44;
    const targetFreq = 280 + level * 700;
    this.stormGain.gain.setTargetAtTime(targetGain, now, 0.35);
    this.stormFilter.frequency.setTargetAtTime(targetFreq, now, 0.35);
  }

  _playTone(freq, type, duration, vol, dest, startTime, filterFreq = null) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(vol, startTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (filterFreq) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _playDrum(startTime, vol, pitch) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, startTime);
    osc.frequency.exponentialRampToValueAtTime(36, startTime + 0.12);

    gain.gain.setValueAtTime(vol, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + 0.15);
  }

  playPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playTone(523.25, 'triangle', 0.12, 0.3, this.sfxGain, now);
    this._playTone(659.25, 'triangle', 0.16, 0.3, this.sfxGain, now + 0.07);
  }

  playPartPickup() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playTone(523.25, 'sine', 0.14, 0.32, this.sfxGain, now);
    this._playTone(659.25, 'sine', 0.14, 0.32, this.sfxGain, now + 0.08);
    this._playTone(783.99, 'sine', 0.24, 0.35, this.sfxGain, now + 0.16);
  }

  playBuild() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playDrum(now, 0.45, 130);
    this._playDrum(now + 0.12, 0.45, 150);
    this._playTone(440, 'triangle', 0.25, 0.28, this.sfxGain, now + 0.22);
    this._playTone(554.37, 'triangle', 0.3, 0.28, this.sfxGain, now + 0.3);
  }

  playDrink() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playTowerActivate() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      this._playTone(f, 'sawtooth', 0.22, 0.18, this.sfxGain, now + idx * 0.09, 1400);
    });
  }

  playAlert() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playTone(680, 'sawtooth', 0.18, 0.2, this.sfxGain, now, 1200);
    this._playTone(540, 'sawtooth', 0.22, 0.2, this.sfxGain, now + 0.2, 1200);
  }

  playSnakeBite() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.18);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playQuicksand() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playTone(145, 'sine', 0.22, 0.22, this.sfxGain, now);
  }

  playVictory() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._playTone(f, 'triangle', 0.35, 0.32, this.sfxGain, now + i * 0.12);
    });
  }

  playGameOver() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [330, 293.66, 246.94, 196].forEach((f, i) => {
      this._playTone(f, 'sawtooth', 0.32, 0.2, this.sfxGain, now + i * 0.16, 700);
    });
  }
}
