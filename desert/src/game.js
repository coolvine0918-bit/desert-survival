import { loadAssets } from './assets.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { MissionManager } from './missions.js';
import { DESERT_QUIZZES } from './quizzes.js';
import { bindStudentInput, submitSurvivalResult } from '../../shared/sheet-logger.js';
import { createGuide, drawGuideMarker, drawInteractPrompt } from '../../shared/guide.js';

const GUIDE_STEPS = [
  {
    icon: '🔩', short: '재료 5개', title: '그늘막 재료 5개 모으기',
    desc: '<b>▼ 여기!</b> 표시가 뜬 <b>🔩 재료 상자</b>로 가서 <b>화면을 터치</b>하세요.<br/>퀴즈를 맞히면 재료 1개를 얻어요. (5개 필요)',
    hint: '🔩 재료 상자 가까이 가서 화면을 터치! 노란 화살표를 따라가세요.'
  },
  {
    icon: '⛺', short: '그늘막', title: '그늘막 설치하기',
    desc: '재료를 다 모았어요! 캠프 가운데 <b>점선 구역</b>으로 가서 <b>화면을 터치</b>해 그늘막을 세우세요.',
    hint: '⛺ 캠프 가운데 점선 구역으로 가서 화면을 터치하세요!'
  },
  {
    icon: '📡', short: '부품 5개', title: '통신 부품 5개 찾기',
    desc: '사막 곳곳에 <b>📡 부품 상자</b>가 있어요.<br/>화살표를 따라가서 <b>터치</b>로 퀴즈를 푸세요.',
    hint: '📡 빛나는 부품 상자를 찾으세요! 화살표가 가장 가까운 부품을 가리켜요.'
  },
  {
    icon: '🔧', short: '통신탑 가동', title: '통신탑 가동하기',
    desc: '부품을 다 모았어요! <b>📡 통신탑</b>으로 돌아가 <b>화면을 터치</b>해 부품을 장착하고 가동하세요.',
    hint: '📡 통신탑 앞에서 화면을 터치하세요!'
  },
  {
    icon: '🚁', short: '10초', title: '10초 버티기!',
    desc: '구조 헬기가 오고 있어요! <b>⛺ 그늘막 안</b>에서 모래폭풍을 <b>10초</b> 버티세요.',
    hint: '⛺ 그늘막 안으로 들어가서 버티세요!'
  }
];

const WORLD_W = 2400;
const WORLD_H = 1800;

class DesertSurvivalGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.minimap = document.getElementById('minimap-canvas');
    this.mctx = this.minimap.getContext('2d');

    this.assets = {};
    this._hudCache = {};
    this._perfScale = 1;
    this._frameAccum = 0;
    this._frameCount = 0;
    this._hudTimer = 0;
    this.sound = new SoundEngine();
    this.missions = new MissionManager();

    this.state = 'loading'; // 'loading' | 'menu' | 'playing' | 'paused' | 'ended'
    this.lastTime = 0;
    this.elapsedTime = 0;
    this.stormIntensity = 0;
    this.stormScrollX = 0;
    this.stormScrollY = 0;
    this.floodIntensity = 0;
    this.floodScrollX = 0;
    this.floodScrollY = 0;
    this.damageFlash = 0;

    // UI 요소
    this.ui = {
      hpVal: document.getElementById('hp-val'),
      hpBar: document.getElementById('hp-bar'),
      waterVal: document.getElementById('water-val'),
      waterBar: document.getElementById('water-bar'),
      heatVal: document.getElementById('heat-val'),
      heatBar: document.getElementById('heat-bar'),
      missionStage: document.getElementById('mission-stage'),
      missionDesc: document.getElementById('mission-desc'),
      invWater: document.getElementById('inv-water').querySelector('b'),
      invRaft: document.getElementById('inv-raft').querySelector('b'),
      invScrap: document.getElementById('inv-scrap').querySelector('b'),
      invParts: document.getElementById('inv-parts').querySelector('b'),
      surviveTimer: document.getElementById('survive-timer'),
      alertBanner: document.getElementById('alert-banner'),
      alertIcon: document.getElementById('alert-icon'),
      alertText: document.getElementById('alert-text'),
      alertCountdown: document.getElementById('alert-countdown'),
      toastMsg: document.getElementById('toast-msg'),
      btnInteract: document.getElementById('btn-interact'),
      interactLabel: document.getElementById('interact-label'),
      btnDrink: document.getElementById('btn-drink'),
      btnWaterCount: document.getElementById('btn-water-count'),
      btnSound: document.getElementById('btn-sound'),
      overlay: document.getElementById('overlay-screen'),
      startCard: document.getElementById('start-card'),
      endCard: document.getElementById('end-card'),
      pauseCard: document.getElementById('pause-card'),
      quizCard: document.getElementById('quiz-card'),
      quizProgress: document.getElementById('quiz-progress'),
      quizRewardLabel: document.getElementById('quiz-reward-label'),
      quizQuestion: document.getElementById('quiz-question'),
      quizOptions: document.getElementById('quiz-options'),
      quizHint: document.getElementById('quiz-hint'),
      endTag: document.getElementById('end-tag'),
      endTitle: document.getElementById('end-title'),
      endDesc: document.getElementById('end-desc'),
      endStats: document.getElementById('end-stats')
    };

    this.input = new InputManager({
      joystickZone: document.getElementById('joystick-zone'),
      joystickBase: document.getElementById('joystick-base'),
      joystickKnob: document.getElementById('joystick-knob'),
      onInteract: () => {
        this.sound.unlock();
        this.handleInteract();
      },
      onDrink: () => {
        this.sound.unlock();
        this.handleDrink();
      }
    });

    this.sandCloudTex = this._createSandCloudTexture();
    this.floodWaterTex = this._createFloodWaterTexture();
    this.floodFoamTex = this._createFloodFoamTexture();
    this._shadeZoneCanvas = this._createShadeZoneCanvas();
    this._isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this.guide = createGuide({
      accent: '#fbbf24',
      steps: GUIDE_STEPS,
      onIdle: (step) => this.showToast(`💡 힌트: ${step.hint}`, 3.5)
    });
    this._bindButtons();
    bindStudentInput(document.getElementById('student-name-input'));
    this._resize();
    window.addEventListener('resize', () => this._resize());

    this._init();
  }

  _createShadeZoneCanvas() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 16, 64, 64, 64);
    grad.addColorStop(0, 'rgba(18, 28, 48, 0.34)');
    grad.addColorStop(0.75, 'rgba(18, 28, 48, 0.16)');
    grad.addColorStop(1, 'rgba(18, 28, 48, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return c;
  }

  _createSandCloudTexture() {
    // 실사 같은 모래폭풍 구름/먼지 텍스처 생성 (타일링 가능)
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');

    for (let i = 0; i < 32; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 24 + Math.random() * 55;
      const alpha = 0.04 + Math.random() * 0.09;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, `rgba(218, 158, 86, ${alpha})`);
      grad.addColorStop(0.55, `rgba(186, 124, 58, ${alpha * 0.65})`);
      grad.addColorStop(1, 'rgba(186, 124, 58, 0)');

      // 경계선 심리스 래핑
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          g.fillStyle = grad;
          g.beginPath();
          g.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // 미세한 모래 알갱이 노이즈
    for (let i = 0; i < 350; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      g.fillStyle = `rgba(255, 228, 178, ${0.06 + Math.random() * 0.14})`;
      g.fillRect(x, y, 1.5, 1.5);
    }

    return c;
  }

  _createFloodWaterTexture() {
    // 실사 같은 사막 돌발 홍수 흙탕물/격류 텍스처 (타일링 가능)
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');

    g.fillStyle = 'rgba(42, 54, 52, 0.78)';
    g.fillRect(0, 0, size, size);

    // 소용돌이치는 흙탕물 & 퇴적물 흐름
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const rx = 22 + Math.random() * 55;
      const ry = 7 + Math.random() * 17;
      const isSilty = Math.random() > 0.45;
      const alpha = 0.08 + Math.random() * 0.16;

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          g.save();
          g.translate(x + ox, y + oy);
          g.rotate(0.28);
          const grad = g.createRadialGradient(0, 0, 1, 0, 0, rx);
          grad.addColorStop(0, isSilty ? `rgba(112, 86, 54, ${alpha})` : `rgba(22, 46, 56, ${alpha})`);
          grad.addColorStop(1, 'rgba(30, 42, 42, 0)');
          g.fillStyle = grad;
          g.beginPath();
          g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
    }

    // 수면 빛 반사 (스페큘러 하이라이트)
    for (let i = 0; i < 75; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 10 + Math.random() * 24;
      g.strokeStyle = `rgba(186, 224, 232, ${0.06 + Math.random() * 0.14})`;
      g.lineWidth = 1 + Math.random() * 1.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + len * 0.28);
      g.stroke();
    }

    return c;
  }

  _createFloodFoamTexture() {
    // 실사 같은 급류 물거품/파도 포말 텍스처
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');

    for (let i = 0; i < 50; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 14 + Math.random() * 41;
      const thick = 1.5 + Math.random() * 4;
      const alpha = 0.08 + Math.random() * 0.18;

      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          g.strokeStyle = `rgba(236, 248, 255, ${alpha})`;
          g.lineWidth = thick;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(x + ox, y + oy);
          g.quadraticCurveTo(x + ox + len * 0.5, y + oy + 5, x + ox + len, y + oy + len * 0.28);
          g.stroke();
        }
      }
    }

    return c;
  }

  async _init() {
    this.assets = await loadAssets();
    this._desertTile = this._buildDesertTile(this.assets.desertBg);
    this.resetWorld();
    this.state = 'menu';
    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _buildDesertTile(img) {
    if (!img) return null;
    const half = 512;
    const size = half * 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, half, half);
    g.save();
    g.translate(size, 0);
    g.scale(-1, 1);
    g.drawImage(img, 0, 0, half, half);
    g.restore();
    g.save();
    g.translate(0, size);
    g.scale(1, -1);
    g.drawImage(img, 0, 0, half, half);
    g.restore();
    g.save();
    g.translate(size, size);
    g.scale(-1, -1);
    g.drawImage(img, 0, 0, half, half);
    g.restore();
    return c;
  }

  _bindButtons() {
    document.getElementById('btn-start').addEventListener('click', () => {
      this.sound.unlock();
      this.ui.overlay.classList.add('hidden');
      this.ui.startCard.classList.add('hidden');
      this.sound.setBgmDucking(false);
      this.resetWorld();
      this.state = 'playing';
      this.guide.reset();
      this.guide.update(0, this._getGuideInfo());
    });

    document.getElementById('btn-restart').addEventListener('click', () => {
      this.sound.unlock();
      this.sound.setBgmDucking(false);
      this.resetWorld();
      this.state = 'playing';
      this.guide.reset();
      this.guide.update(0, this._getGuideInfo());
      this.ui.overlay.classList.add('hidden');
      this.ui.endCard.classList.add('hidden');
    });

    document.getElementById('btn-pause').addEventListener('click', () => {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.sound.setStormIntensity(0);
      this.sound.setFloodIntensity(0);
      this.sound.setBgmDucking(true);
      this.ui.overlay.classList.remove('hidden');
      this.ui.pauseCard.classList.remove('hidden');
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      if (this.state !== 'paused') return;
      this.sound.unlock();
      this.sound.setBgmDucking(false);
      this.state = 'playing';
      this.ui.overlay.classList.add('hidden');
      this.ui.pauseCard.classList.add('hidden');
    });

    document.getElementById('btn-quit').addEventListener('click', () => {
      this.state = 'menu';
      this.guide.hide();
      this.sound.setStormIntensity(0);
      this.sound.setFloodIntensity(0);
      this.sound.setBgmDucking(true);
      this.ui.pauseCard.classList.add('hidden');
      this.ui.startCard.classList.remove('hidden');
    });

    this.ui.btnSound.addEventListener('click', () => {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.ui.btnSound.textContent = muted ? '🔇' : '🔊';
    });

    const bindAction = (btn, fn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.sound.unlock();
        fn();
      });
    };
    bindAction(this.ui.btnInteract, () => this.handleInteract());
    bindAction(this.ui.btnDrink, () => this.handleDrink());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      if (!this.nearbyTarget) return;
      e.preventDefault();
      this.sound.unlock();
      this.handleInteract();
    });
  }

  _resize() {
    const isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this._isTouch = isTouch;
    const maxDpr = isTouch ? (Math.max(window.innerWidth, window.innerHeight) > 1000 ? 0.8 : 0.95) : 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const renderScale = Math.max(0.55, dpr * (this._perfScale || 1));
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * renderScale);
    this.canvas.height = Math.floor(this.viewH * renderScale);
    this.ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    this.ctx.imageSmoothingQuality = 'low';
    if (this.state !== 'playing' && this.player) this._render();
  }

  resetWorld() {
    this._hudCache = {};
    this.missions.reset();
    this.elapsedTime = 0;
    this.toastTimer = 0;
    this.stormIntensity = 0;
    this.floodIntensity = 0;
    this.damageFlash = 0;
    this.quicksandSfxCooldown = 0;
    this.sound.setStormIntensity(0);
    this.sound.setFloodIntensity(0);

    this.player = {
      x: WORLD_W / 2,
      y: WORLD_H / 2 + 120,
      angle: -Math.PI / 2,
      speed: 235,
      radius: 26,
      hp: 100,
      water: 100,
      heat: 20,
      bottles: 1,
      maxBottles: 3,
      rafts: 0,
      maxRafts: 2,
      raftActive: false,
      scrap: 0,
      parts: 0,
      inShade: false,
      inHighGround: false,
      inQuicksand: false,
      facing: 1,
      isMoving: false,
      dashTimer: 0,
      dashCooldown: 0
    };

    this.footprints = [];
    this.stepAccum = 0;
    this.quizDeck = [...DESERT_QUIZZES].sort(() => Math.random() - 0.5);
    this.quizIndex = 0;
    this.quizCombo = 0;
    this.firstTryCount = 0;
    this.resourceQuizCount = 0;
    this.ui.quizCard?.classList.add('hidden');

    // 다층 모래폭풍 파티클 (근경/원경 모래 줄기 + 알갱이)
    const isTouch = this._isTouch;
    this.sandParticles = Array.from({ length: isTouch ? 70 : 120 }, () => ({
      x: Math.random() * this.viewW,
      y: Math.random() * this.viewH,
      len: 14 + Math.random() * 44,
      thickness: 1 + Math.random() * 2.2,
      speed: 620 + Math.random() * 820,
      alpha: 0.18 + Math.random() * 0.55
    }));

    // 돌발 홍수 빗줄기 / 물보라 파티클
    this.rainDrops = Array.from({ length: isTouch ? 65 : 110 }, () => ({
      x: Math.random() * this.viewW,
      y: Math.random() * this.viewH,
      len: 18 + Math.random() * 34,
      speed: 780 + Math.random() * 520,
      alpha: 0.22 + Math.random() * 0.45
    }));

    this.ambientDust = Array.from({ length: isTouch ? 20 : 36 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      r: 1.5 + Math.random() * 3.2,
      vx: 16 + Math.random() * 26,
      vy: 4 + Math.random() * 12
    }));

    // 캠프 & 통신탑 (중앙)
    this.campSpot = { x: WORLD_W / 2 - 90, y: WORLD_H / 2 + 20, radius: 95 };
    this.commTower = { x: WORLD_W / 2 + 100, y: WORLD_H / 2 - 30, size: 130, active: false };

    // 오아시스 2곳
    this.oases = [
      { x: 640, y: 560, size: 220, shadeRadius: 120 },
      { x: 1860, y: 1260, size: 220, shadeRadius: 120 }
    ];

    // 사막 바위 그늘 (모래폭풍 대피처)
    this.rocks = [
      { x: 960, y: 460, size: 155, shadeRadius: 105 },
      { x: 1520, y: 520, size: 170, shadeRadius: 112 },
      { x: 520, y: 1220, size: 165, shadeRadius: 110 },
      { x: 1360, y: 1380, size: 160, shadeRadius: 108 },
      { x: 1960, y: 660, size: 150, shadeRadius: 100 }
    ];

    // 선인장 (수분 보충)
    this.cacti = [
      { x: 850, y: 780, size: 78, cooldown: 0 },
      { x: 1480, y: 840, size: 82, cooldown: 0 },
      { x: 920, y: 1240, size: 76, cooldown: 0 },
      { x: 1620, y: 1080, size: 80, cooldown: 0 },
      { x: 1140, y: 380, size: 74, cooldown: 0 }
    ];

    // 함정 1: 모래늪 (Quicksand Pits)
    this.quicksands = [
      { x: 760, y: 420, radius: 66, size: 145 },
      { x: 1720, y: 580, radius: 70, size: 152 },
      { x: 780, y: 1180, radius: 68, size: 148 },
      { x: 1540, y: 1420, radius: 72, size: 155 },
      { x: 1280, y: 620, radius: 62, size: 138 }
    ];

    // 함정 2: 사막 방울뱀 (11마리 — 빠른 순찰 + 근접 시 추격)
    this.snakes = [
      { homeX: 500, homeY: 440, x: 500, y: 440, phase: 0.2, patrolR: 130, speed: 2.3, size: 74, biteCooldown: 0, angle: 0 },
      { homeX: 1890, homeY: 460, x: 1890, y: 460, phase: 1.4, patrolR: 150, speed: 2.5, size: 74, biteCooldown: 0, angle: 0 },
      { homeX: 1680, homeY: 1320, x: 1680, y: 1320, phase: 2.8, patrolR: 145, speed: 2.7, size: 74, biteCooldown: 0, angle: 0 },
      { homeX: 680, homeY: 960, x: 680, y: 960, phase: 4.1, patrolR: 125, speed: 2.2, size: 74, biteCooldown: 0, angle: 0 },
      { homeX: 1420, homeY: 1120, x: 1420, y: 1120, phase: 5.2, patrolR: 135, speed: 2.4, size: 74, biteCooldown: 0, angle: 0 },
      { homeX: 860, homeY: 560, x: 860, y: 560, phase: 0.9, patrolR: 120, speed: 2.6, size: 70, biteCooldown: 0, angle: 0 },
      { homeX: 1580, homeY: 740, x: 1580, y: 740, phase: 2.1, patrolR: 140, speed: 2.8, size: 76, biteCooldown: 0, angle: 0 },
      { homeX: 1160, homeY: 1340, x: 1160, y: 1340, phase: 3.4, patrolR: 155, speed: 2.5, size: 74, biteCooldown: 0, angle: 0 },
      { homeX: 460, homeY: 1440, x: 460, y: 1440, phase: 4.7, patrolR: 135, speed: 2.4, size: 72, biteCooldown: 0, angle: 0 },
      { homeX: 2040, homeY: 980, x: 2040, y: 980, phase: 1.8, patrolR: 145, speed: 2.9, size: 76, biteCooldown: 0, angle: 0 },
      { homeX: 1120, homeY: 420, x: 1120, y: 420, phase: 3.9, patrolR: 130, speed: 2.6, size: 72, biteCooldown: 0, angle: 0 }
    ];

    // 그늘막 재료 상자 5개 (Mission 1)
    this.scrapCrates = [
      { x: this.campSpot.x - 190, y: this.campSpot.y - 120, size: 72, collected: false, label: '천막 천 & 폴대' },
      { x: this.campSpot.x + 210, y: this.campSpot.y + 160, size: 72, collected: false, label: '고정 로프 & 말뚝' },
      { x: this.campSpot.x - 260, y: this.campSpot.y + 190, size: 72, collected: false, label: '차광 방수포' },
      { x: this.campSpot.x + 280, y: this.campSpot.y - 140, size: 72, collected: false, label: '알루미늄 지지대' },
      { x: this.campSpot.x + 20, y: this.campSpot.y + 280, size: 72, collected: false, label: '단열 매트' }
    ];

    // 통신 부품 5종 (Mission 2)
    this.commParts = [
      { x: 360, y: 340, size: 78, collected: false, name: '배터리 팩', color: '#38bdf8' },
      { x: 2040, y: 360, size: 78, collected: false, name: '안테나 모듈', color: '#fbbf24' },
      { x: 1760, y: 1520, size: 78, collected: false, name: '태양광 패널', color: '#34d399' },
      { x: 420, y: 1460, size: 78, collected: false, name: '증폭기 회로', color: '#a78bfa' },
      { x: 1220, y: 280, size: 78, collected: false, name: '고주파 송신기', color: '#fb7185' }
    ];

    // 돌발 홍수 회피 아이템: 비상 구명튜브 (재생성)
    this.lifeRafts = [
      { x: WORLD_W / 2 + 230, y: WORLD_H / 2 + 160, size: 68, cooldown: 0 },
      { x: 760, y: 650, size: 68, cooldown: 0 },
      { x: 1730, y: 1170, size: 68, cooldown: 0 },
      { x: 1210, y: 470, size: 68, cooldown: 0 }
    ];

    this.nearbyTarget = null;
    this._updateHUD();
  }

  showToast(msg, duration = 2.4) {
    this.ui.toastMsg.textContent = msg;
    this.ui.toastMsg.classList.remove('hidden');
    this.toastTimer = duration;
  }

  handleDash() {
    if (this.state !== 'playing') return;
    if (this.player.dashCooldown > 0) return;
    this.player.dashTimer = 0.34;
    this.player.dashCooldown = 3.2;
    this.sound.playPickup?.();
  }

  handleDrink() {
    if (this.state !== 'playing') return;
    if (this.player.bottles <= 0) {
      this.showToast('물통이 비었습니다! 오아시스나 선인장에서 보충하세요.');
      return;
    }
    if (this.player.water >= 98 && this.player.heat <= 25) {
      this.showToast('수분이 충분합니다.');
      return;
    }
    this.player.bottles -= 1;
    this.player.water = Math.min(100, this.player.water + 45);
    this.player.heat = Math.max(0, this.player.heat - 28);
    this.player.hp = Math.min(100, this.player.hp + 8);
    this.sound.playDrink();
    this.showToast('💧 시원한 물을 마셨습니다! (수분 +45, 열기 -28)');
  }

  _openQuiz(rewardLabel, onCorrect) {
    if (this.quizIndex >= this.quizDeck.length) {
      onCorrect();
      return;
    }

    const qData = this.quizDeck[this.quizIndex];
    this.state = 'quiz';
    this.sound.setStormIntensity(0);
    this.sound.setFloodIntensity(0);
    this.sound.setBgmDucking(true);

    this.ui.quizProgress.textContent = `사막 기후 퀴즈 ${this.quizIndex + 1} / ${this.quizDeck.length}`;
    this.ui.quizRewardLabel.textContent = `보상: ${rewardLabel}`;
    this.ui.quizQuestion.textContent = qData.q;
    this.ui.quizHint.classList.add('hidden');
    this.ui.quizHint.textContent = '';
    this.ui.quizOptions.innerHTML = '';

    const shuffled = qData.options
      .map((text, idx) => ({ text, isCorrect: idx === qData.answer }))
      .sort(() => Math.random() - 0.5);

    let hadWrongAttempt = false;
    let solved = false;

    shuffled.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-opt-btn';
      btn.textContent = `${idx + 1}. ${opt.text}`;
      btn.addEventListener('click', () => {
        if (solved) return;
        if (opt.isCorrect) {
          solved = true;
          this.ui.quizOptions.querySelectorAll('button').forEach((b) => { b.disabled = true; });
          btn.classList.add('correct');
          this.sound.playPartPickup();
          this.quizIndex += 1;
          if (!hadWrongAttempt) {
            this.quizCombo += 1;
            this.firstTryCount += 1;
            this.player.hp = Math.min(100, this.player.hp + 8);
            this.player.water = Math.min(100, this.player.water + 10);
          } else {
            this.quizCombo = 0;
          }
          setTimeout(() => {
            this.ui.quizCard.classList.add('hidden');
            this.ui.overlay.classList.add('hidden');
            this.state = 'playing';
            this.sound.setBgmDucking(false);
            onCorrect();
            if (!hadWrongAttempt && this.quizCombo >= 2) {
              this.showToast(`🔥 ${this.quizCombo}연속 원샷 정답! 보너스 체력·수분 회복!`);
            }
          }, 360);
        } else {
          hadWrongAttempt = true;
          this.quizCombo = 0;
          btn.classList.add('wrong');
          btn.disabled = true;
          this.sound.playHit?.();
          this.player.hp = Math.max(5, this.player.hp - 5);
          if (this.missions.disasterState === 'calm') {
            this.missions.disasterTimer = Math.max(1, this.missions.disasterTimer - 5);
          }
          this.ui.quizHint.textContent = `❌ 오답! (체력 -5 · 재난 접근 5초 단축) 💡 힌트: ${qData.hint}`;
          this.ui.quizHint.classList.remove('hidden');
        }
      });
      this.ui.quizOptions.appendChild(btn);
    });

    this.ui.overlay.classList.remove('hidden');
    this.ui.quizCard.classList.remove('hidden');
  }

  handleInteract() {
    if (this.state !== 'playing') return;
    if (!this.nearbyTarget) {
      const step = GUIDE_STEPS[this.missions.stage - 1];
      this.showToast(step ? `여기엔 아무것도 없어요. ${step.hint}` : '근처에 상호작용할 대상이 없습니다.');
      this.guide.remind();
      return;
    }
    const t = this.nearbyTarget;
    if (t.type === 'locked') {
      this.showToast(t.msg, 3.0);
      this.guide.remind();
      return;
    }

    if (t.type === 'scrap') {
      this._openQuiz(`🔩 ${t.obj.label} & 수분 +10`, () => {
        t.obj.collected = true;
        this.player.scrap += 1;
        this.player.water = Math.min(100, this.player.water + 10);
        this.missions.onCollectScrap();
        this.sound.playPickup();
        this.showToast(`🔩 퀴즈 정답! ${t.obj.label} 획득 (${this.missions.scrapCollected}/${this.missions.scrapRequired})`);
      });
    } else if (t.type === 'buildShelter') {
      this.missions.onBuildShelter();
      this.sound.playBuild();
      this.showToast('⛺ 그늘막 설치 완료! 이제 열기와 모래폭풍을 피할 수 있습니다.');
    } else if (t.type === 'part') {
      this._openQuiz(`📡 ${t.obj.name} & 체력 +10`, () => {
        t.obj.collected = true;
        this.player.parts += 1;
        this.player.hp = Math.min(100, this.player.hp + 10);
        this.missions.onCollectPart();
        this.sound.playPartPickup();
        this.showToast(`📡 퀴즈 정답! ${t.obj.name} 회수 (${this.missions.partsCollected}/${this.missions.partsRequired})`);
      });
    } else if (t.type === 'tower') {
      this.commTower.active = true;
      this.missions.onActivateTower();
      this.sound.playTowerActivate();
      this.showToast('🚨 구조 신호 송신 시작! 10초간 모래폭풍을 버티세요!');
    } else if (t.type === 'oasis') {
      const giveOasis = () => {
        this.player.water = 100;
        this.player.heat = Math.max(0, this.player.heat - 35);
        this.player.bottles = this.player.maxBottles;
        this.sound.playDrink();
        this.showToast('💧 오아시스에서 수분을 완전히 채우고 물통을 가득 채웠습니다!');
      };
      if (this.resourceQuizCount < 5 && this.quizIndex < this.quizDeck.length) {
        this.resourceQuizCount += 1;
        this._openQuiz('💧 수분 100% & 물통 가득', giveOasis);
      } else {
        giveOasis();
      }
    } else if (t.type === 'cactus') {
      const giveCactus = () => {
        t.obj.cooldown = 25;
        this.player.water = Math.min(100, this.player.water + 22);
        this.sound.playPickup();
        if (this.player.bottles < this.player.maxBottles) {
          this.player.bottles += 1;
          this.showToast('🌵 선인장 수액으로 수분 +22 & 물통 1개 보충!');
        } else {
          this.showToast('🌵 선인장 수액으로 수분 +22 회복!');
        }
      };
      if (this.resourceQuizCount < 5 && this.quizIndex < this.quizDeck.length) {
        this.resourceQuizCount += 1;
        this._openQuiz('🌵 수분 +22 & 물통 보충', giveCactus);
      } else {
        giveCactus();
      }
    } else if (t.type === 'lifeRaft') {
      if (this.player.rafts >= this.player.maxRafts) {
        this.showToast(`🛟 구명튜브를 이미 최대(${this.player.maxRafts}개) 보유 중입니다.`);
        return;
      }
      const giveRaft = () => {
        t.obj.cooldown = 40;
        this.player.rafts += 1;
        this.sound.playPickup();
        this.showToast(`🛟 구명튜브 획득! (${this.player.rafts}/${this.player.maxRafts}) 돌발 홍수 시 자동 전개됩니다.`);
      };
      if (this.resourceQuizCount < 5 && this.quizIndex < this.quizDeck.length) {
        this.resourceQuizCount += 1;
        this._openQuiz('🛟 구명튜브 +1', giveRaft);
      } else {
        giveRaft();
      }
    }
  }

  _loop(timestamp) {
    const rawDt = this.lastTime ? (timestamp - this.lastTime) : 16;
    const dt = Math.min(0.05, rawDt / 1000 || 0.016);
    this.lastTime = timestamp;

    if (this.state === 'playing') {
      if (rawDt > 0 && rawDt < 150) {
        this._frameAccum += rawDt;
        this._frameCount += 1;
        if (this._frameCount >= 45) {
          const avgMs = this._frameAccum / this._frameCount;
          this._frameAccum = 0;
          this._frameCount = 0;
          if (avgMs > 22 && this._perfScale > 0.65) {
            this._perfScale = Math.max(0.65, Number((this._perfScale - 0.15).toFixed(2)));
            this._resize();
          }
        }
      }
      this._update(dt);
      this._render();
    }
    requestAnimationFrame((t) => this._loop(t));
  }

  _update(dt) {
    this.elapsedTime += dt;
    this.player.dashTimer = Math.max(0, this.player.dashTimer - dt);
    this.player.dashCooldown = Math.max(0, this.player.dashCooldown - dt);
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
    if (this.quicksandSfxCooldown > 0) this.quicksandSfxCooldown = Math.max(0, this.quicksandSfxCooldown - dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.ui.toastMsg.classList.add('hidden');
      }
    }

    // 선인장 & 구명튜브 쿨다운
    for (const c of this.cacti) {
      if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);
    }
    for (const lr of this.lifeRafts) {
      if (lr.cooldown > 0) lr.cooldown = Math.max(0, lr.cooldown - dt);
    }

    // 모래늪 함정 체크
    let inQuicksand = false;
    for (const q of this.quicksands) {
      const dx = q.x - this.player.x;
      const dy = q.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < q.radius) {
        inQuicksand = true;
        // 중앙으로 서서히 빨려 들어감
        if (dist > 6) {
          this.player.x += (dx / dist) * 38 * dt;
          this.player.y += (dy / dist) * 38 * dt;
        }
        if (this.quicksandSfxCooldown <= 0) {
          this.quicksandSfxCooldown = 1.6;
          this.sound.playQuicksand();
          this.showToast('⚠️ 모래늪에 빠졌습니다! 빠르게 벗어나세요!', 1.5);
        }
        break;
      }
    }
    this.player.inQuicksand = inQuicksand;

    // 사막 방울뱀 빠른 순찰 + 근접 추격 및 물림 판정
    for (let i = 0; i < this.snakes.length; i++) {
      const s = this.snakes[i];
      if (s.biteCooldown > 0) s.biteCooldown = Math.max(0, s.biteCooldown - dt);

      const dxToPlayer = this.player.x - s.x;
      const dyToPlayer = this.player.y - s.y;
      const distToPlayer = Math.hypot(dxToPlayer, dyToPlayer);
      const distFromHome = Math.hypot(s.x - s.homeX, s.y - s.homeY);

      let nx = s.x;
      let ny = s.y;
      if (distToPlayer < 210 && distFromHome < 240 && s.biteCooldown <= 0.4) {
        if (!s.alerted) {
          s.alerted = true;
          s.telegraphTimer = 0.65;
          this.sound.playAlert?.();
        }
        if (s.telegraphTimer > 0) {
          s.telegraphTimer = Math.max(0, s.telegraphTimer - dt);
        } else {
          const chaseSpd = 148;
          nx += (dxToPlayer / Math.max(1, distToPlayer)) * chaseSpd * dt;
          ny += (dyToPlayer / Math.max(1, distToPlayer)) * chaseSpd * dt;
        }
      } else {
        s.alerted = false;
        s.telegraphTimer = 0;
        s.phase += s.speed * dt;
        const targetX = s.homeX + Math.cos(s.phase) * s.patrolR;
        const targetY = s.homeY + Math.sin(s.phase * 1.35) * (s.patrolR * 0.72);
        nx += (targetX - s.x) * Math.min(1, dt * 4.5);
        ny += (targetY - s.y) * Math.min(1, dt * 4.5);
      }

      const moveDx = nx - s.x;
      const moveDy = ny - s.y;
      if (Math.hypot(moveDx, moveDy) > 0.2) {
        s.facing = moveDx >= 0 ? 1 : -1;
        s.angle = Math.sin(this.elapsedTime * 15 + i) * 0.09;
      }
      s.x = nx;
      s.y = ny;

      const dx = this.player.x - s.x;
      const dy = this.player.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 38 && s.biteCooldown <= 0 && this.player.dashTimer <= 0 && s.telegraphTimer <= 0) {
        s.biteCooldown = 2.2;
        this.player.hp = Math.max(0, this.player.hp - 18);
        this.damageFlash = 0.85;
        if (dist > 0.1) {
          this.player.x += (dx / dist) * 44;
          this.player.y += (dy / dist) * 44;
        }
        this.sound.playSnakeBite();
        this.showToast('🐍 사막 방울뱀에게 물렸습니다! (체력 -18)', 2.2);
      }
    }

    // 플레이어 이동
    const vec = this.input.getVector();
    const moveMag = Math.hypot(vec.x, vec.y);
    const stormSlow = this.missions.stormState === 'active' && !this.player.inShade ? 0.72 : 1;
    const floodActiveNow = this.missions.floodState === 'active';
    const floodSlow =
      floodActiveNow && !this.player.inHighGround
        ? this.player.raftActive
          ? 1.05
          : 0.65
        : 1;
    const sandSlow = inQuicksand ? 0.52 : 1;

    if (moveMag > 0.05) {
      this.player.isMoving = true;
      if (Math.abs(vec.x) > 0.12) {
        this.player.facing = vec.x >= 0 ? 1 : -1;
      }
      const dashMult = this.player.dashTimer > 0 ? 2.15 : 1;
      const spd = this.player.speed * stormSlow * floodSlow * sandSlow * dashMult;
      this.player.x += vec.x * spd * dt;
      this.player.y += vec.y * spd * dt;
      this.player.angle = Math.atan2(vec.y, vec.x);
    } else {
      this.player.isMoving = false;
    }

    // 돌발 홍수 급류 밀려남 (고지대 밖)
    if (floodActiveNow && !this.player.inHighGround) {
      const pushMult = this.player.raftActive ? 0.2 : 1;
      this.player.x += 108 * pushMult * dt;
      this.player.y += 34 * pushMult * dt;
    }

    if (moveMag > 0.05 || (floodActiveNow && !this.player.inHighGround)) {
      // 바위 충돌 밀어내기
      for (const r of this.rocks) {
        const dx = this.player.x - r.x;
        const dy = this.player.y - r.y;
        const dist = Math.hypot(dx, dy);
        const minDist = this.player.radius + 36;
        if (dist < minDist && dist > 0.01) {
          this.player.x = r.x + (dx / dist) * minDist;
          this.player.y = r.y + (dy / dist) * minDist;
        }
      }

      // 월드 경계
      this.player.x = Math.max(40, Math.min(WORLD_W - 40, this.player.x));
      this.player.y = Math.max(40, Math.min(WORLD_H - 40, this.player.y));

      if (moveMag > 0.05 && !floodActiveNow) {
        // 모래 위 발자국
        const spd = this.player.speed * stormSlow * sandSlow;
        this.stepAccum += spd * dt;
        if (this.stepAccum >= 28) {
          this.stepAccum = 0;
          this.footprints.push({
            x: this.player.x,
            y: this.player.y,
            angle: this.player.angle,
            life: 4.0
          });
          if (this.footprints.length > 60) this.footprints.shift();
        }
      }
    }

    for (let i = this.footprints.length - 1; i >= 0; i--) {
      this.footprints[i].life -= dt;
      if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
    }

    // 그늘 및 돌발 홍수 고지대 여부 판정
    let inShade = false;
    let inHighGround = false;
    if (this.missions.shelterBuilt && Math.hypot(this.player.x - this.campSpot.x, this.player.y - this.campSpot.y) < this.campSpot.radius) {
      inShade = true;
    }
    for (const r of this.rocks) {
      const distR = Math.hypot(this.player.x - r.x, this.player.y - r.y);
      if (distR < r.shadeRadius) {
        inShade = true;
      }
      if (distR < r.shadeRadius + 14) {
        inHighGround = true;
      }
    }
    if (Math.hypot(this.player.x - this.commTower.x, this.player.y - this.commTower.y) < 88) {
      inHighGround = true;
    }
    for (const o of this.oases) {
      if (Math.hypot(this.player.x - o.x, this.player.y - o.y) < o.shadeRadius) {
        inShade = true;
        break;
      }
    }
    this.player.inShade = inShade;
    this.player.inHighGround = inHighGround;

    // 자연재해(모래폭풍 / 돌발 홍수) & 미션 타이머
    const missionOutcome = this.missions.updateStorm(dt);
    if (missionOutcome === 'sandstorm_warning') {
      this.sound.playAlert();
      this.showToast('🌪️ 모래폭풍 접근 중! 그늘막이나 바위 뒤로 대피하세요!', 2.8);
    } else if (missionOutcome === 'sandstorm_active') {
      this.sound.playAlert();
    } else if (missionOutcome === 'flood_warning') {
      this.sound.playFloodAlert();
      this.showToast('🌊 돌발 홍수 경보! 고지대 바위 위나 🛟구명튜브를 확보하세요!', 3.2);
    } else if (missionOutcome === 'flood_active') {
      this.sound.playFloodAlert();
    } else if (missionOutcome === 'flood_calm') {
      this.player.raftActive = false;
      this.showToast('☀️ 돌발 홍수가 잦아들었습니다.', 2.2);
    } else if (missionOutcome === 'victory') {
      this._endGame(true);
      return;
    }

    const floodActive = this.missions.floodState === 'active';

    // 돌발 홍수 회피 아이템(구명튜브) 자동 전개 규칙
    if (floodActive && !inHighGround && !this.player.raftActive && this.player.rafts > 0) {
      this.player.rafts -= 1;
      this.player.raftActive = true;
      this.sound.playEquipRaft();
      this.showToast('🛟 구명튜브 자동 전개! 급류와 홍수 피해를 막아냅니다!', 2.8);
    }

    // 모래폭풍 & 돌발 홍수 강도 보간 + 웅장한 자연재해 사운드
    const targetStorm =
      this.missions.stormState === 'active'
        ? 1
        : this.missions.stormState === 'warning'
        ? 0.28
        : 0;
    this.stormIntensity += (targetStorm - this.stormIntensity) * Math.min(1, dt * 2.5);
    this.sound.setStormIntensity(this.stormIntensity);

    const targetFlood =
      this.missions.floodState === 'active'
        ? 1
        : this.missions.floodState === 'warning'
        ? 0.24
        : 0;
    this.floodIntensity += (targetFlood - this.floodIntensity) * Math.min(1, dt * 2.5);
    this.sound.setFloodIntensity(this.floodIntensity);

    this.sound.setBgmDucking(this.stormIntensity > 0.35 || this.floodIntensity > 0.35);

    this.stormScrollX = (this.stormScrollX - (360 + this.stormIntensity * 420) * dt) % 512;
    this.stormScrollY = (this.stormScrollY + (95 + this.stormIntensity * 130) * dt) % 512;

    this.floodScrollX = (this.floodScrollX + (260 + this.floodIntensity * 340) * dt) % 512;
    this.floodScrollY = (this.floodScrollY + (82 + this.floodIntensity * 110) * dt) % 512;

    // 생존 게이지 계산
    const stormActive = this.missions.stormState === 'active';
    const waterDrain = (1.35 + (moveMag > 0.1 ? 0.65 : 0) + (stormActive && !inShade ? 1.4 : 0) + (inQuicksand ? 1.8 : 0)) * dt;
    this.player.water = Math.max(0, this.player.water - waterDrain);

    if (floodActive && !inHighGround) {
      this.player.heat = Math.max(10, this.player.heat - 16 * dt);
    } else if (inShade) {
      this.player.heat = Math.max(10, this.player.heat - 11 * dt);
    } else {
      const heatGain = (2.8 + (stormActive ? 1.2 : 0)) * dt;
      this.player.heat = Math.min(100, this.player.heat + heatGain);
    }

    // 체력 변화
    let hpDelta = 0;
    if (this.player.water <= 0) hpDelta -= 6.5;
    if (this.player.heat >= 95) hpDelta -= 5.5;
    if (stormActive && !inShade) hpDelta -= 4.2;
    if (floodActive && !inHighGround && !this.player.raftActive) hpDelta -= 9.5;
    if (inQuicksand) hpDelta -= 3.5;
    if (hpDelta === 0 && this.player.water > 45 && this.player.heat < 65) {
      hpDelta += 2.2;
    }
    this.player.hp = Math.max(0, Math.min(100, this.player.hp + hpDelta * dt));

    if (this.player.hp <= 0) {
      this._endGame(false);
      return;
    }

    // 모래 입자 업데이트
    const pMult = 0.6 + this.stormIntensity * 1.1;
    for (const p of this.sandParticles) {
      p.x -= p.speed * pMult * dt;
      p.y += p.speed * 0.25 * pMult * dt;
      if (p.x < -50 || p.y > this.viewH + 50) {
        p.x = this.viewW + Math.random() * 90;
        p.y = Math.random() * this.viewH - 90;
      }
    }
    for (const d of this.ambientDust) {
      d.x = (d.x + d.vx * dt) % WORLD_W;
      d.y = (d.y + d.vy * dt) % WORLD_H;
    }

    // 돌발 홍수 빗줄기 업데이트
    if (this.floodIntensity > 0.05) {
      const rMult = 0.5 + this.floodIntensity * 0.9;
      for (const r of this.rainDrops) {
        r.x -= r.speed * 0.25 * rMult * dt;
        r.y += r.speed * rMult * dt;
        if (r.y > this.viewH + 40 || r.x < -40) {
          r.x = Math.random() * (this.viewW + 160);
          r.y = -30 - Math.random() * 80;
        }
      }
    }

    this._findNearbyTarget();
    this._hudTimer += dt;
    if (this._hudTimer >= 0.1) {
      this.guide.update(this._hudTimer, this._getGuideInfo());
      this._hudTimer = 0;
      this._updateHUD();
    }
  }

  /** 현재 단계의 목표물(가장 가까운 것)과 안내 문구 */
  _getObjective() {
    const px = this.player.x;
    const py = this.player.y;
    const nearest = (list) => {
      let best = null;
      let bestD = Infinity;
      for (const o of list) {
        if (o.collected) continue;
        const d = Math.hypot(px - o.x, py - o.y);
        if (d < bestD) { bestD = d; best = o; }
      }
      return best;
    };
    const m = this.missions;
    switch (m.stage) {
      case 1: return { target: nearest(this.scrapCrates), label: '🔩 재료', text: `🔩 그늘막 재료 상자에서 퀴즈 풀기 (${m.scrapCollected}/${m.scrapRequired})` };
      case 2: return { target: this.campSpot, label: '⛺ 그늘막', text: '⛺ 캠프 가운데 점선 구역에서 화면 터치 → 그늘막 설치' };
      case 3: {
        const t = nearest(this.commParts);
        return { target: t, label: t ? `📡 ${t.name}` : '📡 부품', text: `📡 사막 곳곳의 통신 부품 찾기 (${m.partsCollected}/${m.partsRequired})` };
      }
      case 4: return { target: this.commTower, label: '📡 통신탑', text: '📡 통신탑으로 돌아가 화면 터치 → 통신탑 가동' };
      case 5: return { target: this.campSpot, label: '⛺ 그늘막', text: `⛺ 그늘막 안에서 ${Math.ceil(m.finalHoldTimer)}초만 버티기!` };
      default: return { target: null, label: '', text: '🚁 구조 성공!' };
    }
  }

  _getGuideInfo() {
    const obj = this._getObjective();
    let distance = null;
    if (obj.target) {
      const d = Math.hypot(this.player.x - obj.target.x, this.player.y - obj.target.y);
      distance = d > 110 ? d / 10 : null;
    }
    const m = this.missions;
    return {
      stage: Math.min(m.stage, GUIDE_STEPS.length),
      text: obj.text,
      distance,
      progressKey: `${m.scrapCollected}-${m.partsCollected}-${m.shelterBuilt}`
    };
  }

  _findNearbyTarget() {
    const px = this.player.x;
    const py = this.player.y;
    let best = null;
    let bestDist = Infinity;

    const check = (type, obj, x, y, range, label) => {
      const d = Math.hypot(px - x, py - y);
      if (d <= range && d < bestDist) {
        bestDist = d;
        best = { type, obj, label };
      }
    };

    if (this.missions.stage === 1) {
      for (const s of this.scrapCrates) {
        if (!s.collected) check('scrap', s, s.x, s.y, 75, '재료 줍기');
      }
    }
    if (this.missions.stage === 2) {
      check('buildShelter', this.campSpot, this.campSpot.x, this.campSpot.y, 90, '그늘막 설치');
    }
    if (this.missions.stage === 3) {
      for (const p of this.commParts) {
        if (!p.collected) check('part', p, p.x, p.y, 78, '부품 회수');
      }
    } else if (this.missions.stage < 3) {
      for (const p of this.commParts) {
        if (!p.collected) check('locked', p, p.x, p.y, 78, '🔒 그늘막 먼저');
        if (best && best.type === 'locked' && !best.msg) {
          best.msg = '🔒 통신 부품은 STEP 3에서 모아요! 먼저 그늘막 재료 5개를 모아 그늘막을 설치하세요.';
        }
      }
    }
    if (this.missions.stage === 4) {
      check('tower', this.commTower, this.commTower.x, this.commTower.y, 95, '통신탑 가동');
    }
    for (const o of this.oases) {
      check('oasis', o, o.x, o.y, 105, '물 보충');
    }
    for (const c of this.cacti) {
      if (c.cooldown <= 0) check('cactus', c, c.x, c.y, 72, '선인장 채집');
    }
    for (const lr of this.lifeRafts) {
      if (lr.cooldown <= 0) check('lifeRaft', lr, lr.x, lr.y, 76, '구명튜브 줍기');
    }

    this.nearbyTarget = best;
    if (best) {
      this.ui.interactLabel.textContent = best.label;
      this.ui.btnInteract.classList.add('ready');
    } else {
      this.ui.interactLabel.textContent = '탐색 / 채집';
      this.ui.btnInteract.classList.remove('ready');
    }
  }

  _setText(key, el, val) {
    if (this._hudCache[key] !== val) {
      this._hudCache[key] = val;
      el.textContent = val;
    }
  }

  _setWidth(key, el, pct) {
    if (this._hudCache[key] !== pct) {
      this._hudCache[key] = pct;
      el.style.width = `${pct}%`;
    }
  }

  _updateHUD() {
    const p = this.player;
    this._setText('hpVal', this.ui.hpVal, Math.ceil(p.hp));
    this._setWidth('hpBar', this.ui.hpBar, p.hp);

    this._setText('waterVal', this.ui.waterVal, Math.ceil(p.water));
    this._setWidth('waterBar', this.ui.waterBar, p.water);

    this._setText('heatVal', this.ui.heatVal, Math.ceil(p.heat));
    this._setWidth('heatBar', this.ui.heatBar, p.heat);

    const m = this.missions.getHudInfo();
    this._setText('missionStage', this.ui.missionStage, m.badge);
    this._setText('missionDesc', this.ui.missionDesc, m.text);

    this._setText('invWater', this.ui.invWater, p.bottles);
    this._setText('btnWaterCount', this.ui.btnWaterCount, p.bottles);
    this._setText('invRaft', this.ui.invRaft, p.rafts);
    this._setText('invScrap', this.ui.invScrap, `${this.missions.scrapCollected}/${this.missions.scrapRequired}`);
    this._setText('invParts', this.ui.invParts, `${this.missions.partsCollected}/${this.missions.partsRequired}`);

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    this._setText('timer', this.ui.surviveTimer, `${mins}:${secs}`);

    let alertState = 'none';
    let alertIcon = '';
    let alertText = '';
    let alertCd = '';
    if (this.missions.stormState === 'warning') {
      alertState = 'storm';
      alertIcon = '🌪️';
      alertText = '모래폭풍 접근 중! 그늘막이나 바위 뒤로 대피하세요!';
      alertCd = `${Math.ceil(this.missions.stormTimer)}s`;
    } else if (this.missions.stormState === 'active') {
      alertState = 'storm';
      alertIcon = '🌪️';
      if (this.missions.stage === 5) {
        alertText = '최종 모래폭풍! 그늘에서 구조 헬기를 기다리세요!';
        alertCd = `${Math.ceil(this.missions.finalHoldTimer)}s`;
      } else {
        alertText = '모래폭풍 강타 중! 그늘에 머무르세요!';
        alertCd = `${Math.ceil(this.missions.stormTimer)}s`;
      }
    } else if (this.missions.floodState === 'warning') {
      alertState = 'flood';
      alertIcon = '🌊';
      alertText = '돌발 홍수 경보! 고지대 바위 위나 🛟구명튜브를 확보하세요!';
      alertCd = `${Math.ceil(this.missions.disasterTimer)}s`;
    } else if (this.missions.floodState === 'active') {
      alertState = 'flood';
      alertIcon = '🌊';
      alertText = this.player.raftActive
        ? '돌발 홍수 발생! 🛟 구명튜브로 안전하게 버티는 중!'
        : this.player.inHighGround
        ? '돌발 홍수 발생! 고지대 안전 구역에 대피 중!'
        : '돌발 홍수 급류! 고지대 바위로 대피하세요!';
      alertCd = `${Math.ceil(this.missions.disasterTimer)}s`;
    }

    if (this._hudCache.alertState !== alertState) {
      this._hudCache.alertState = alertState;
      this.ui.alertBanner.classList.toggle('hidden', alertState === 'none');
      this.ui.alertBanner.classList.toggle('flood', alertState === 'flood');
    }
    if (alertState !== 'none') {
      this._setText('alertIcon', this.ui.alertIcon, alertIcon);
      this._setText('alertText', this.ui.alertText, alertText);
      this._setText('alertCountdown', this.ui.alertCountdown, alertCd);
    }
  }

  _endGame(victory) {
    this.state = 'ended';
    this.guide.hide();
    this.sound.setStormIntensity(0);
    this.sound.setFloodIntensity(0);
    this.sound.setBgmDucking(true);
    if (victory) {
      this.sound.playVictory();
    } else {
      this.sound.playGameOver();
    }

    this.ui.overlay.classList.remove('hidden');
    this.ui.endCard.classList.remove('hidden');
    this.ui.alertBanner.classList.add('hidden');

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');

    if (victory) {
      this.ui.endTag.textContent = 'MISSION COMPLETE';
      this.ui.endTitle.textContent = '🚁 구조 성공!';
      this.ui.endDesc.textContent = '극한의 사막과 모래폭풍을 이겨내고 무사히 구조 신호를 보냈습니다!';
    } else {
      this.ui.endTag.textContent = 'SURVIVAL FAILED';
      this.ui.endTitle.textContent = '💀 조난 실패';
      this.ui.endDesc.textContent =
        this.player.water <= 0
          ? '수분이 고갈되어 더 이상 버틸 수 없었습니다. 오아시스와 선인장을 활용해보세요!'
          : '열기, 모래폭풍 또는 함정으로 체력이 소진되었습니다. 그늘과 위험 지대를 살피세요!';
    }

    let grade = 'C';
    let titleText = '재도전 필요';
    if (victory) {
      if (this.firstTryCount >= 4 && this.player.hp >= 80 && this.elapsedTime <= 180) {
        grade = 'S+';
        titleText = '🏆 전설의 사막 마스터';
      } else if (this.firstTryCount >= 3 && this.player.hp >= 65) {
        grade = 'S';
        titleText = '🌟 일급 생존 전문가';
      } else if (this.player.hp >= 40) {
        grade = 'A';
        titleText = '🎖️ 우수 사막 탐험가';
      } else {
        grade = 'B';
        titleText = '🧭 사막 생존 완주자';
      }
    }

    this.ui.endStats.innerHTML = `
      <div class="result-stat-box"><small>생존 등급</small><b>${grade} · ${titleText}</b></div>
      <div class="result-stat-box"><small>생존 시간</small><b>${mins}:${secs}</b></div>
      <div class="result-stat-box"><small>원샷 퀴즈</small><b>${this.firstTryCount}/${this.quizIndex}</b></div>
    `;

    submitSurvivalResult({
      episode: 'EP.1 사막 생존',
      victory,
      grade,
      title: titleText,
      elapsedTime: this.elapsedTime,
      firstTryCount: this.firstTryCount,
      quizIndex: this.quizIndex,
      hp: this.player.hp
    });
  }

  _render() {
    const ctx = this.ctx;
    const vw = this.viewW;
    const vh = this.viewH;

    // 모래폭풍 또는 돌발 홍수 강타 시 미세한 화면 흔들림
    let shakeX = 0;
    let shakeY = 0;
    if (this.state === 'playing') {
      let mag = 0;
      if (this.stormIntensity > 0.4 && !this.player.inShade) {
        mag = Math.max(mag, (this.stormIntensity - 0.4) * 5);
      }
      if (this.floodIntensity > 0.45 && !this.player.inHighGround && !this.player.raftActive) {
        mag = Math.max(mag, (this.floodIntensity - 0.45) * 6.5);
      }
      if (mag > 0) {
        shakeX = (Math.random() - 0.5) * mag;
        shakeY = (Math.random() - 0.5) * mag;
      }
    }

    const camX = Math.max(0, Math.min(WORLD_W - vw, this.player.x - vw / 2)) + shakeX;
    const camY = Math.max(0, Math.min(WORLD_H - vh, this.player.y - vh / 2)) + shakeY;
    const inView = (x, y, pad = 180) =>
      x + pad >= camX && x - pad <= camX + vw && y + pad >= camY && y - pad <= camY + vh;

    ctx.save();
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // 1. 실사 사막 모래 배경
    this._drawDesertBackground(ctx, camX, camY, vw, vh);

    // 2. 모래늪 함정 (지면 밀착 - 타원 원근)
    for (const q of this.quicksands) {
      if (!inView(q.x, q.y)) continue;
      ctx.save();
      ctx.translate(q.x, q.y);
      ctx.scale(1, 0.74);
      this._drawSpriteWithShadow(ctx, this.assets.quicksand, 0, 0, q.size, q.size, false);
      ctx.restore();
    }

    // 3. 모래 위 발자국
    for (const fp of this.footprints) {
      if (!inView(fp.x, fp.y, 40)) continue;
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(fp.angle);
      ctx.fillStyle = `rgba(92, 58, 28, ${0.28 * (fp.life / 4)})`;
      ctx.beginPath();
      ctx.ellipse(0, -5, 6, 3, 0, 0, Math.PI * 2);
      ctx.ellipse(-6, 5, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3.5. 돌발 홍수 실사형 급류 수면 (지면 위, 바위/오브젝트 아래 레이어)
    if (this.floodIntensity > 0.02) {
      this._drawFlashFloodLayer(ctx, camX, camY, vw, vh);
    }

    // 4. 그늘 / 고지대 안전 영역 및 설치 가이드 (바닥 레이어)
    const showHighGround = this.missions.floodState !== 'calm';
    for (const r of this.rocks) {
      if (!inView(r.x, r.y)) continue;
      this._drawShadeZone(ctx, r.x, r.y, r.shadeRadius);
      if (showHighGround) {
        this._drawHighlightRing(ctx, r.x, r.y, r.shadeRadius + 10, '#38bdf8');
      }
    }
    if (showHighGround) {
      this._drawHighlightRing(ctx, this.commTower.x, this.commTower.y, 86, '#38bdf8');
    }
    if (this.missions.shelterBuilt) {
      this._drawShadeZone(ctx, this.campSpot.x, this.campSpot.y, this.campSpot.radius);
    } else {
      ctx.save();
      ctx.translate(this.campSpot.x, this.campSpot.y);
      ctx.scale(1, 0.72);
      ctx.strokeStyle = this.missions.stage === 2 ? '#fbbf24' : 'rgba(255, 240, 200, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⛺ 그늘막 설치 구역', this.campSpot.x, this.campSpot.y + 4);
      ctx.restore();
      if (this.missions.stage === 2) {
        drawGuideMarker(ctx, this.campSpot.x, this.campSpot.y - 36, this.elapsedTime, '#fbbf24', '여기를 터치!');
      }
    }

    // 5. 쿼터뷰 깊이 정렬(Y-Sorting) 렌더링 큐
    const renderQueue = [];

    for (const o of this.oases) {
      if (!inView(o.x, o.y)) continue;
      renderQueue.push({
        y: o.y,
        draw: () => this._drawSpriteWithShadow(ctx, this.assets.oasis, o.x, o.y - 12, o.size, o.size, false)
      });
    }

    if (this.missions.shelterBuilt && inView(this.campSpot.x, this.campSpot.y)) {
      renderQueue.push({
        y: this.campSpot.y,
        draw: () => {
          this._drawSpriteWithShadow(ctx, this.assets.shelter, this.campSpot.x, this.campSpot.y - 20, 185, 185, true);
          if (this.missions.stage === 5) {
            drawGuideMarker(ctx, this.campSpot.x, this.campSpot.y - 108, this.elapsedTime, '#fb923c', '여기로 대피!');
          }
        }
      });
    }

    for (const r of this.rocks) {
      if (!inView(r.x, r.y)) continue;
      renderQueue.push({
        y: r.y,
        draw: () => this._drawSpriteWithShadow(ctx, this.assets.rock, r.x, r.y - 16, r.size, r.size, true)
      });
    }

    for (const c of this.cacti) {
      if (!inView(c.x, c.y)) continue;
      renderQueue.push({
        y: c.y,
        draw: () => {
          ctx.save();
          if (c.cooldown > 0) ctx.globalAlpha = 0.5;
          this._drawSpriteWithShadow(ctx, this.assets.cactus, c.x, c.y - 16, c.size, c.size, true);
          ctx.restore();
        }
      });
    }

    for (const lr of this.lifeRafts) {
      if (lr.cooldown > 0 || !inView(lr.x, lr.y)) continue;
      renderQueue.push({
        y: lr.y,
        draw: () => {
          this._drawHighlightRing(ctx, lr.x, lr.y, 40, '#fb923c');
          this._drawSpriteWithShadow(ctx, this.assets.liferaft, lr.x, lr.y - 10, lr.size, lr.size, true);
          ctx.save();
          ctx.fillStyle = 'rgba(15, 10, 5, 0.8)';
          ctx.beginPath();
          ctx.roundRect(lr.x - 42, lr.y - 54, 84, 20, 10);
          ctx.fill();
          ctx.fillStyle = '#fdba74';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('🛟 구명튜브', lr.x, lr.y - 40);
          ctx.restore();
        }
      });
    }

    for (const s of this.snakes) {
      if (!inView(s.x, s.y)) continue;
      renderQueue.push({
        y: s.y,
        draw: () => {
          const d = Math.hypot(this.player.x - s.x, this.player.y - s.y);
          if (d < 140) {
            this._drawHighlightRing(ctx, s.x, s.y, 40, '#ef4444');
          }
          ctx.save();
          ctx.translate(s.x, s.y - 6);
          ctx.scale(s.facing || 1, 1);
          ctx.rotate(s.angle);
          if (this.assets.snake) {
            ctx.drawImage(this.assets.snake, -s.size / 2, -s.size / 2, s.size, s.size);
          }
          ctx.restore();
          if (s.alerted) {
            ctx.save();
            ctx.fillStyle = '#ef4444';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(s.x, s.y - 46, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 15px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('!', s.x, s.y - 45);
            ctx.restore();
          }
        }
      });
    }

    for (const s of this.scrapCrates) {
      if (s.collected || !inView(s.x, s.y)) continue;
      renderQueue.push({
        y: s.y,
        draw: () => {
          if (this.missions.stage === 1) {
            this._drawHighlightRing(ctx, s.x, s.y, 42, '#fbbf24');
            this._drawSpriteWithShadow(ctx, this.assets.crate, s.x, s.y - 12, s.size, s.size, true);
            drawGuideMarker(ctx, s.x, s.y - 54, this.elapsedTime, '#fbbf24', '여기!');
          } else {
            ctx.save();
            ctx.globalAlpha = 0.5;
            this._drawSpriteWithShadow(ctx, this.assets.crate, s.x, s.y - 12, s.size, s.size, true);
            ctx.restore();
          }
        }
      });
    }

    for (const p of this.commParts) {
      if (p.collected || !inView(p.x, p.y)) continue;
      renderQueue.push({
        y: p.y,
        draw: () => {
          const active = this.missions.stage === 3;
          if (active) {
            this._drawHighlightRing(ctx, p.x, p.y, 46, p.color);
            this._drawSpriteWithShadow(ctx, this.assets.crate, p.x, p.y - 12, p.size, p.size, true);
            ctx.save();
            ctx.fillStyle = 'rgba(15, 10, 5, 0.8)';
            ctx.beginPath();
            ctx.roundRect(p.x - 46, p.y - 64, 92, 22, 11);
            ctx.fill();
            ctx.fillStyle = p.color;
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(p.name, p.x, p.y - 49);
            ctx.restore();
            drawGuideMarker(ctx, p.x, p.y - 72, this.elapsedTime, '#fbbf24', '여기!');
          } else {
            ctx.save();
            ctx.globalAlpha = 0.5;
            this._drawSpriteWithShadow(ctx, this.assets.crate, p.x, p.y - 12, p.size, p.size, true);
            ctx.globalAlpha = 1;
            ctx.fillStyle = 'rgba(15, 10, 5, 0.8)';
            ctx.beginPath();
            ctx.roundRect(p.x - 56, p.y - 64, 112, 22, 11);
            ctx.fill();
            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`🔒 ${p.name} (STEP 3)`, p.x, p.y - 49);
            ctx.restore();
          }
        }
      });
    }

    renderQueue.push({
      y: this.commTower.y,
      draw: () => {
        if (this.missions.stage === 4) {
          this._drawHighlightRing(ctx, this.commTower.x, this.commTower.y, 68, '#fbbf24');
        } else if (this.missions.stage === 5) {
          this._drawHighlightRing(ctx, this.commTower.x, this.commTower.y, 74, '#34d399');
        }
        this._drawSpriteWithShadow(ctx, this.assets.commTower, this.commTower.x, this.commTower.y - 22, this.commTower.size, this.commTower.size, true);
        if (this.missions.stage === 4) {
          drawGuideMarker(ctx, this.commTower.x, this.commTower.y - 96, this.elapsedTime, '#fbbf24', '여기를 터치!');
        }
      }
    });

    renderQueue.push({
      y: this.player.y,
      draw: () => {
        this._drawPlayer(ctx);
        if (this.nearbyTarget && this.state === 'playing') {
          const isGoal = ['scrap', 'buildShelter', 'part', 'tower'].includes(this.nearbyTarget.type);
          drawInteractPrompt(ctx, this.player.x, this.player.y - 98, this.nearbyTarget.label, isGoal);
        }
      }
    });

    renderQueue.sort((a, b) => a.y - b.y);
    for (const item of renderQueue) {
      item.draw();
    }

    // 13. 목표 방향 가이드 화살표
    this._drawObjectiveArrow(ctx);

    // 14. 부유 모래 먼지
    ctx.fillStyle = 'rgba(255, 236, 195, 0.35)';
    for (const d of this.ambientDust) {
      if (!inView(d.x, d.y, 20)) continue;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 15. 화면 전체 환경 필터 (열기 비네팅 + 실사 다층 모래폭풍 + 피격 플래시)
    this._drawEnvironmentOverlays(ctx, vw, vh);

    // 16. 미니맵 (8프레임당 1회 갱신)
    this._renderFrame = (this._renderFrame || 0) + 1;
    if (this._renderFrame % 8 === 1) {
      this._renderMinimap();
    }
  }

  _drawDesertBackground(ctx, camX, camY, vw, vh) {
    const tile = this._desertTile;
    if (!tile) {
      ctx.fillStyle = '#d4a36a';
      ctx.fillRect(camX, camY, vw, vh);
      return;
    }

    const size = tile.width;
    const startX = Math.floor(camX / size) * size;
    const endX = camX + vw;
    const startY = Math.floor(camY / size) * size;
    const endY = camY + vh;

    for (let y = startY; y < endY; y += size) {
      for (let x = startX; x < endX; x += size) {
        ctx.drawImage(tile, x, y);
      }
    }
  }

  _drawFlashFloodLayer(ctx, camX, camY, vw, vh) {
    const fi = this.floodIntensity;
    const tile = this.floodWaterTex ? this.floodWaterTex.width : 256;

    // 1) 젖은 모래 바닥 어두워짐
    ctx.fillStyle = `rgba(28, 24, 18, ${0.32 * fi})`;
    ctx.fillRect(camX, camY, vw, vh);

    // 2) 실사형 흙탕물 급류 텍스처 타일링
    if (this.floodWaterTex) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.84, fi * 0.86);
      const startX = Math.floor(camX / tile) * tile + ((this.floodScrollX % tile) + tile) % tile - tile;
      const startY = Math.floor(camY / tile) * tile + ((this.floodScrollY % tile) + tile) % tile - tile;
      for (let y = startY; y < camY + vh + tile; y += tile) {
        for (let x = startX; x < camX + vw + tile; x += tile) {
          ctx.drawImage(this.floodWaterTex, x, y, tile, tile);
        }
      }
      ctx.restore();
    }

    // 3) 빠르게 흐르는 하얀 물거품 & 포말 레이어
    if (this.floodFoamTex) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.75, fi * 0.72);
      const fx = ((this.floodScrollX * 1.45) % tile + tile) % tile;
      const fy = ((this.floodScrollY * 1.35) % tile + tile) % tile;
      const startX = Math.floor(camX / tile) * tile + fx - tile;
      const startY = Math.floor(camY / tile) * tile + fy - tile;
      for (let y = startY; y < camY + vh + tile; y += tile) {
        for (let x = startX; x < camX + vw + tile; x += tile) {
          ctx.drawImage(this.floodFoamTex, x, y, tile, tile);
        }
      }
      ctx.restore();
    }

    // 4) 고지대 바위 & 통신탑 주변에 부딪히는 하얀 물보라(포말) 고리
    const obstacles = [...this.rocks.map((r) => ({ x: r.x, y: r.y, rad: 56 })), { x: this.commTower.x, y: this.commTower.y, rad: 64 }];
    for (const ob of obstacles) {
      if (ob.x + 120 < camX || ob.x - 120 > camX + vw || ob.y + 120 < camY || ob.y - 120 > camY + vh) continue;
      const pulse = 1 + Math.sin(this.elapsedTime * 7 + ob.x) * 0.06;
      ctx.save();
      ctx.translate(ob.x, ob.y + 8);
      ctx.scale(1, 0.72);
      ctx.strokeStyle = `rgba(235, 248, 255, ${0.42 * fi})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, ob.rad * pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(186, 230, 253, ${0.28 * fi})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(10, 4, (ob.rad + 14) * pulse, -0.8, 1.1);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawShadeZone(ctx, x, y, radius) {
    if (!this._shadeZoneCanvas) return;
    ctx.save();
    ctx.translate(x + 14, y + 12);
    ctx.scale(1, 0.72);
    ctx.drawImage(this._shadeZoneCanvas, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }

  _drawSpriteWithShadow(ctx, img, x, y, w, h, shadow = true) {
    if (!img) return;
    ctx.save();
    if (shadow) {
      // 모래 지면 접촉 그림자 (쿼터뷰 입체감)
      ctx.fillStyle = 'rgba(26, 14, 4, 0.28)';
      ctx.beginPath();
      ctx.ellipse(x + 8, y + h * 0.32, w * 0.36, h * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  _drawHighlightRing(ctx, x, y, radius, color) {
    const pulse = 0.75 + Math.sin(this.elapsedTime * 5) * 0.25;
    ctx.save();
    ctx.translate(x, y + 4);
    ctx.scale(1, 0.72);
    ctx.strokeStyle = color;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawPlayer(ctx) {
    const p = this.player;
    const inFloodWater = this.floodIntensity > 0.35 && !p.inHighGround;
    const bob = p.raftActive
      ? Math.sin(this.elapsedTime * 6) * 3.5
      : 0;
    const shoulderSway = (!p.raftActive && p.isMoving)
      ? Math.sin(this.elapsedTime * 11) * 0.045
      : 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // 홍수 물속 파문
    if (inFloodWater) {
      const rippleR = 32 + ((this.elapsedTime * 26) % 18);
      const rippleAlpha = Math.max(0, 1 - ((rippleR - 32) / 18)) * 0.55 * this.floodIntensity;
      ctx.save();
      ctx.scale(1, 0.72);
      ctx.strokeStyle = `rgba(224, 242, 254, ${rippleAlpha})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 8, rippleR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 발밑 타원형 보호/모래늪 링
    if (p.raftActive) {
      ctx.save();
      ctx.scale(1, 0.72);
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 6, 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.inShade) {
      ctx.save();
      ctx.scale(1, 0.72);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 6, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (p.inQuicksand) {
      ctx.save();
      ctx.scale(1, 0.72);
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 6, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 발밑 접촉 그림자
    ctx.fillStyle = 'rgba(26, 14, 4, 0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 12, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 구명튜브 전개 시 플레이어 아래에 실사형 구명튜브 렌더링
    if (p.raftActive && this.assets.liferaft) {
      ctx.save();
      ctx.translate(0, 2 - bob * 0.6);
      ctx.drawImage(this.assets.liferaft, -44, -44, 88, 88);
      ctx.restore();
    }

    // 쿼터뷰 캐릭터 (실사 다리 관절 교차 보행 + 3/4 정면 얼굴 시점)
    ctx.translate(0, 18 - bob);

    if (this.assets.player) {
      const img = this.assets.player;
      const iw = img.width;
      const ih = img.height;
      const w = 84;
      const h = 88;
      const hipRatio = 0.58;
      const kneeRatio = 0.77;
      const hipY = -h + h * hipRatio;
      const thighH = h * (kneeRatio - hipRatio);
      const shinH = h * (1 - kneeRatio);
      const walkPhase = this.elapsedTime * 10;
      const moving = p.isMoving && !p.raftActive;
      const stride = moving ? Math.sin(walkPhase) : 0;

      ctx.save();
      ctx.scale(-p.facing, 1);
      if (moving) ctx.rotate(0.045);

      const drawLeg = (isLeft, phaseVal) => {
        const sx = isLeft ? 0 : iw * 0.49;
        const sw = iw * 0.51;
        const dxBase = isLeft ? -w * 0.5 : -w * 0.01;
        const dw = w * 0.51;
        const pivotX = isLeft ? -w * 0.13 : w * 0.13;
        const thighAngle = moving ? phaseVal * 0.24 : 0;
        const kneeBend = moving
          ? -Math.max(0, -phaseVal) * 0.46 - Math.max(0, Math.cos(walkPhase + (isLeft ? 0 : Math.PI))) * 0.18
          : 0;

        ctx.save();
        ctx.translate(pivotX, hipY);
        ctx.rotate(thighAngle);
        ctx.drawImage(
          img,
          sx, ih * (hipRatio - 0.02), sw, ih * (kneeRatio - hipRatio + 0.04),
          dxBase - pivotX, -2, dw, thighH + 4
        );
        ctx.translate(0, thighH);
        ctx.rotate(kneeBend);
        ctx.drawImage(
          img,
          sx, ih * (kneeRatio - 0.01), sw, ih * (1 - kneeRatio + 0.01),
          dxBase - pivotX, -2, dw, shinH + 2
        );
        ctx.restore();
      };

      if (stride >= 0) {
        drawLeg(false, -stride);
        drawLeg(true, stride);
      } else {
        drawLeg(true, stride);
        drawLeg(false, -stride);
      }

      ctx.save();
      ctx.translate(0, hipY);
      if (moving) ctx.rotate(Math.sin(walkPhase) * 0.02);
      ctx.drawImage(img, 0, 0, iw, ih * (hipRatio + 0.04), -w * 0.5, -h * (hipRatio + 0.02), w, h * (hipRatio + 0.04));
      ctx.restore();
      ctx.restore();
    } else {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, -36, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawObjectiveArrow(ctx) {
    const { target, label } = this._getObjective();

    if (!target) return;
    const dx = target.x - this.player.x;
    const dy = target.y - this.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 120) return;

    const angle = Math.atan2(dy, dx);
    const orbitR = 64;
    const ax = this.player.x + Math.cos(angle) * orbitR;
    const ay = this.player.y + Math.sin(angle) * orbitR;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#1a120b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (label) {
      ctx.font = 'bold 12px sans-serif';
      const w = ctx.measureText(label).width + 16;
      ctx.fillStyle = 'rgba(15, 10, 5, 0.85)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-w / 2, -29, w, 20, 10);
      else ctx.rect(-w / 2, -29, w, 20);
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, -19);
    }
    ctx.restore();
  }

  _drawEnvironmentOverlays(ctx, vw, vh) {
    // 열기 상승 시 붉은-주황 비네팅 (터치 기기에서는 경량 플랫 틴트)
    if (this.player.heat > 60) {
      const intensity = ((this.player.heat - 60) / 40) * 0.42;
      if (this._isTouch) {
        ctx.fillStyle = `rgba(220, 38, 38, ${intensity * 0.45})`;
        ctx.fillRect(0, 0, vw, vh);
      } else {
        const grad = ctx.createRadialGradient(vw / 2, vh / 2, vw * 0.25, vw / 2, vh / 2, vw * 0.72);
        grad.addColorStop(0, 'rgba(234, 88, 12, 0)');
        grad.addColorStop(1, `rgba(220, 38, 38, ${intensity})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, vw, vh);
      }
    }

    // 실사형 다층 모래폭풍 (구름 레이어 + 모래 안개 비네팅 + 배치 모래 알갱이)
    if (this.stormIntensity > 0.02) {
      const si = this.stormIntensity;
      const shadeFactor = this.player.inShade ? 0.55 : 1;

      // 1) 대기 모래 안개
      ctx.fillStyle = `rgba(196, 134, 62, ${0.36 * si * shadeFactor})`;
      ctx.fillRect(0, 0, vw, vh);

      // 2) 흐르는 모래 구름 레이어
      if (this.sandCloudTex) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.85, si * 0.78 * shadeFactor);
        const tile = this.sandCloudTex.width;
        const ox1 = ((this.stormScrollX % tile) + tile) % tile - tile;
        const oy1 = ((this.stormScrollY % tile) + tile) % tile - tile;
        for (let y = oy1; y < vh + tile; y += tile) {
          for (let x = ox1; x < vw + tile; x += tile) {
            ctx.drawImage(this.sandCloudTex, x, y, tile, tile);
          }
        }
        ctx.restore();
      }

      // 3) 시야 제한 비네팅 (데스크톱)
      if (!this._isTouch) {
        const stormVig = ctx.createRadialGradient(vw / 2, vh / 2, vw * 0.18, vw / 2, vh / 2, vw * 0.78);
        stormVig.addColorStop(0, 'rgba(160, 98, 38, 0)');
        stormVig.addColorStop(1, `rgba(120, 68, 22, ${0.52 * si * shadeFactor})`);
        ctx.fillStyle = stormVig;
        ctx.fillRect(0, 0, vw, vh);
      }

      // 4) 고속 모래 줄기 (단일 배치 스트로크)
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 185, 0.72)';
      ctx.globalAlpha = 0.52 * si;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (const p of this.sandParticles) {
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.len, p.y - p.len * 0.25);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 돌발 홍수 폭우 & 대기 분위기 오버레이
    if (this.floodIntensity > 0.02) {
      const fi = this.floodIntensity;

      // 흐린 폭풍우 하늘빛 필터
      ctx.fillStyle = `rgba(14, 34, 48, ${0.26 * fi})`;
      ctx.fillRect(0, 0, vw, vh);

      // 가장자리 물보라/비네팅 (데스크톱)
      if (!this._isTouch) {
        const floodVig = ctx.createRadialGradient(vw / 2, vh / 2, vw * 0.22, vw / 2, vh / 2, vw * 0.78);
        floodVig.addColorStop(0, 'rgba(12, 74, 110, 0)');
        floodVig.addColorStop(1, `rgba(8, 47, 73, ${0.46 * fi})`);
        ctx.fillStyle = floodVig;
        ctx.fillRect(0, 0, vw, vh);
      }

      // 폭우 빗줄기 (단일 배치 스트로크)
      ctx.save();
      ctx.strokeStyle = 'rgba(210, 238, 255, 0.65)';
      ctx.globalAlpha = 0.55 * fi;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const r of this.rainDrops) {
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - r.len * 0.25, r.y + r.len);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 뱀 물림 등 피격 플래시
    if (this.damageFlash > 0) {
      ctx.fillStyle = `rgba(220, 38, 38, ${this.damageFlash * 0.35})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  _renderMinimap() {
    const mctx = this.mctx;
    const mw = this.minimap.width;
    const mh = this.minimap.height;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    mctx.clearRect(0, 0, mw, mh);

    // 모래늪
    mctx.fillStyle = '#92400e';
    for (const q of this.quicksands) {
      mctx.beginPath();
      mctx.arc(q.x * sx, q.y * sy, 3.5, 0, Math.PI * 2);
      mctx.fill();
    }

    // 오아시스
    mctx.fillStyle = '#38bdf8';
    for (const o of this.oases) {
      mctx.beginPath();
      mctx.arc(o.x * sx, o.y * sy, 5, 0, Math.PI * 2);
      mctx.fill();
    }

    // 바위
    mctx.fillStyle = '#a8a29e';
    for (const r of this.rocks) {
      mctx.beginPath();
      mctx.arc(r.x * sx, r.y * sy, 3.5, 0, Math.PI * 2);
      mctx.fill();
    }

    // 사막뱀
    mctx.fillStyle = '#ef4444';
    for (const s of this.snakes) {
      mctx.beginPath();
      mctx.arc(s.x * sx, s.y * sy, 2.5, 0, Math.PI * 2);
      mctx.fill();
    }

    // 구명튜브 아이템
    mctx.fillStyle = '#fb923c';
    for (const lr of this.lifeRafts) {
      if (lr.cooldown <= 0) {
        mctx.beginPath();
        mctx.arc(lr.x * sx, lr.y * sy, 3, 0, Math.PI * 2);
        mctx.fill();
      }
    }

    // 통신탑
    mctx.fillStyle = '#f59e0b';
    mctx.fillRect(this.commTower.x * sx - 3, this.commTower.y * sy - 3, 6, 6);

    // 미션 아이템
    if (this.missions.stage === 1) {
      mctx.fillStyle = '#fde047';
      for (const s of this.scrapCrates) {
        if (!s.collected) mctx.fillRect(s.x * sx - 2.5, s.y * sy - 2.5, 5, 5);
      }
    } else if (this.missions.stage === 3) {
      mctx.fillStyle = '#34d399';
      for (const p of this.commParts) {
        if (!p.collected) mctx.fillRect(p.x * sx - 3, p.y * sy - 3, 6, 6);
      }
    }

    // 플레이어
    mctx.fillStyle = '#ffffff';
    mctx.beginPath();
    mctx.arc(this.player.x * sx, this.player.y * sy, 4, 0, Math.PI * 2);
    mctx.fill();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new DesertSurvivalGame();
});
