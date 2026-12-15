/**
 * Web Audio API 효과음/모래폭풍/돌발 홍수 사운드 + 사용자 BGM(bgm.mp3) 통합 엔진
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.sfxGain = null;

    // 모래폭풍 다층 사운드 노드
    this.stormLowGain = null;
    this.stormLowFilter = null;
    this.stormHighGain = null;
    this.stormHighFilter = null;

    // 돌발 홍수 다층 사운드 노드
    this.floodLowGain = null;
    this.floodLowFilter = null;
    this.floodMidGain = null;
    this.floodMidFilter = null;
    this.floodSprayGain = null;

    this.bgmAudio = new Audio('bgm.mp3');
    this.bgmAudio.loop = true;
    this.bgmAudio.volume = 0.42;
    this.bgmAudio.preload = 'none';

    this.muted = false;
    this.started = false;
    this._ducked = false;
    this._lastStorm = -1;
    this._lastFlood = -1;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();

        // 마스터 컴프레서: 자연재해(모래폭풍/돌발홍수) 사운드를 크고 웅장하게 출력하면서 클리핑 방지
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.005;
        this.compressor.release.value = 0.15;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.95;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.78;
        this.sfxGain.connect(this.masterGain);

        this._initStormNoise();
        this._initFloodNoise();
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
    if (this._ducked === ducked) return;
    this._ducked = ducked;
    this.bgmAudio.volume = ducked ? 0.12 : 0.42;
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

  _createWhiteNoiseBuffer(seconds = 2) {
    const bufferSize = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _initStormNoise() {
    const brownBuf = this._createBrownNoiseBuffer(3);
    const whiteBuf = this._createWhiteNoiseBuffer(2);

    // 1) 저음 강풍 굉음 (Howling Wind)
    const lowSrc = this.ctx.createBufferSource();
    lowSrc.buffer = brownBuf;
    lowSrc.loop = true;

    this.stormLowFilter = this.ctx.createBiquadFilter();
    this.stormLowFilter.type = 'lowpass';
    this.stormLowFilter.frequency.value = 240;

    this.stormLowGain = this.ctx.createGain();
    this.stormLowGain.gain.value = 0.015;

    // 돌풍 LFO
    const gustLfo = this.ctx.createOscillator();
    const gustLfoGain = this.ctx.createGain();
    gustLfo.frequency.value = 0.28;
    gustLfoGain.gain.value = 110;
    gustLfo.connect(gustLfoGain);
    gustLfoGain.connect(this.stormLowFilter.frequency);
    gustLfo.start();

    lowSrc.connect(this.stormLowFilter);
    this.stormLowFilter.connect(this.stormLowGain);
    this.stormLowGain.connect(this.masterGain);
    lowSrc.start();

    // 2) 모래 알갱이 휘몰아치는 소리 (Sand Hiss)
    const highSrc = this.ctx.createBufferSource();
    highSrc.buffer = whiteBuf;
    highSrc.loop = true;

    this.stormHighFilter = this.ctx.createBiquadFilter();
    this.stormHighFilter.type = 'bandpass';
    this.stormHighFilter.frequency.value = 950;
    this.stormHighFilter.Q.value = 0.9;

    this.stormHighGain = this.ctx.createGain();
    this.stormHighGain.gain.value = 0.005;

    highSrc.connect(this.stormHighFilter);
    this.stormHighFilter.connect(this.stormHighGain);
    this.stormHighGain.connect(this.masterGain);
    highSrc.start();
  }

  _initFloodNoise() {
    const brownBuf = this._createBrownNoiseBuffer(3);
    const whiteBuf = this._createWhiteNoiseBuffer(2);

    // 1) 거대한 물살의 저음 굉음 (Torrential Rumble)
    const lowSrc = this.ctx.createBufferSource();
    lowSrc.buffer = brownBuf;
    lowSrc.loop = true;

    this.floodLowFilter = this.ctx.createBiquadFilter();
    this.floodLowFilter.type = 'lowpass';
    this.floodLowFilter.frequency.value = 200;

    this.floodLowGain = this.ctx.createGain();
    this.floodLowGain.gain.value = 0;

    lowSrc.connect(this.floodLowFilter);
    this.floodLowFilter.connect(this.floodLowGain);
    this.floodLowGain.connect(this.masterGain);
    lowSrc.start();

    // 2) 격류 소용돌이 & 급류 (Rushing Rapids)
    const midSrc = this.ctx.createBufferSource();
    midSrc.buffer = whiteBuf;
    midSrc.loop = true;

    this.floodMidFilter = this.ctx.createBiquadFilter();
    this.floodMidFilter.type = 'bandpass';
    this.floodMidFilter.frequency.value = 720;
    this.floodMidFilter.Q.value = 0.75;

    // 물결 출렁임 LFO
    const waveLfo = this.ctx.createOscillator();
    const waveLfoGain = this.ctx.createGain();
    waveLfo.frequency.value = 1.35;
    waveLfoGain.gain.value = 220;
    waveLfo.connect(waveLfoGain);
    waveLfoGain.connect(this.floodMidFilter.frequency);
    waveLfo.start();

    this.floodMidGain = this.ctx.createGain();
    this.floodMidGain.gain.value = 0;

    midSrc.connect(this.floodMidFilter);
    this.floodMidFilter.connect(this.floodMidGain);
    this.floodMidGain.connect(this.masterGain);
    midSrc.start();

    // 3) 물보라 & 거품 치는 소리 (Whitewater Spray)
    const spraySrc = this.ctx.createBufferSource();
    spraySrc.buffer = whiteBuf;
    spraySrc.loop = true;

    const sprayFilter = this.ctx.createBiquadFilter();
    sprayFilter.type = 'highpass';
    sprayFilter.frequency.value = 2200;

    this.floodSprayGain = this.ctx.createGain();
    this.floodSprayGain.gain.value = 0;

    spraySrc.connect(sprayFilter);
    sprayFilter.connect(this.floodSprayGain);
    this.floodSprayGain.connect(this.masterGain);
    spraySrc.start();
  }

  setStormIntensity(level) {
    if (!this.ctx || !this.stormLowGain || !this.stormHighGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this._lastStorm) < 0.015) return;
    this._lastStorm = clamped;
    const now = this.ctx.currentTime;
    this.stormLowGain.gain.setTargetAtTime(0.015 + clamped * 0.92, now, 0.28);
    this.stormLowFilter.frequency.setTargetAtTime(220 + clamped * 340, now, 0.28);
    this.stormHighGain.gain.setTargetAtTime(0.005 + clamped * 0.62, now, 0.28);
    this.stormHighFilter.frequency.setTargetAtTime(850 + clamped * 1350, now, 0.28);
  }

  setFloodIntensity(level) {
    if (!this.ctx || !this.floodLowGain || !this.floodMidGain || !this.floodSprayGain) return;
    const clamped = Math.max(0, Math.min(1, level));
    if (Math.abs(clamped - this._lastFlood) < 0.015) return;
    this._lastFlood = clamped;
    const now = this.ctx.currentTime;
    this.floodLowGain.gain.setTargetAtTime(clamped * 0.98, now, 0.24);
    this.floodLowFilter.frequency.setTargetAtTime(180 + clamped * 260, now, 0.24);
    this.floodMidGain.gain.setTargetAtTime(clamped * 0.76, now, 0.24);
    this.floodMidFilter.frequency.setTargetAtTime(620 + clamped * 780, now, 0.24);
    this.floodSprayGain.gain.setTargetAtTime(clamped * 0.28, now, 0.24);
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
    this._playTone(680, 'sawtooth', 0.18, 0.25, this.sfxGain, now, 1200);
    this._playTone(540, 'sawtooth', 0.22, 0.25, this.sfxGain, now + 0.2, 1200);
  }

  playFloodAlert() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playTone(260, 'sawtooth', 0.24, 0.3, this.sfxGain, now, 800);
    this._playTone(420, 'triangle', 0.24, 0.3, this.sfxGain, now + 0.16, 1100);
    this._playTone(260, 'sawtooth', 0.28, 0.3, this.sfxGain, now + 0.34, 800);
  }

  playEquipRaft() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._playTone(220, 'sine', 0.14, 0.32, this.sfxGain, now);
    this._playTone(360, 'triangle', 0.18, 0.32, this.sfxGain, now + 0.08);
    this._playTone(580, 'sine', 0.22, 0.3, this.sfxGain, now + 0.16);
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
