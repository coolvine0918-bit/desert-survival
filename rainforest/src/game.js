import { loadAssets } from './assets.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { MissionManager } from './missions.js';
import { RAINFOREST_QUIZZES } from './quizzes.js';
import { bindStudentInput, submitSurvivalResult } from '../../shared/sheet-logger.js';
import { createGuide, drawGuideMarker, drawInteractPrompt } from '../../shared/guide.js';

const GUIDE_STEPS = [
  {
    icon: '🪵', short: '재료 5개', title: '대나무 재료 5개 모으기',
    desc: '<b>▼ 여기!</b> 표시가 뜬 <b>🪵 대나무 재료 상자</b>로 가서 <b>화면을 터치</b>하세요.<br/>퀴즈를 맞히면 재료 1개를 얻어요. (5개 필요)',
    hint: '🪵 대나무 재료 상자 가까이 가서 화면을 터치! 노란 화살표를 따라가세요.'
  },
  {
    icon: '🏕️', short: '쉼터', title: '고상 쉼터 세우기',
    desc: '재료를 다 모았어요! 캠프 가운데 <b>점선 구역</b>으로 가서 <b>화면을 터치</b>해 고상 쉼터를 세우세요.',
    hint: '🏕️ 캠프 가운데 점선 구역으로 가서 화면을 터치하세요!'
  },
  {
    icon: '🛶', short: '부품 5개', title: '뗏목 부품 5개 찾기',
    desc: '정글 곳곳에 <b>노란 원이 빛나는 🛶 부품 상자</b>가 있어요.<br/>화살표를 따라가서 <b>터치</b>로 퀴즈를 푸세요.',
    hint: '🛶 노란 원이 빛나는 부품 상자를 찾으세요! 화살표가 가장 가까운 부품을 가리켜요.'
  },
  {
    icon: '🔧', short: '뗏목 조립', title: '강가 선착장에서 뗏목 조립',
    desc: '부품을 다 모았어요! 맵 <b>맨 위쪽 가운데 🛶 강가 선착장</b>으로 가서 <b>화면을 터치</b>하세요.',
    hint: '🛶 맵 맨 위쪽 가운데 강가 선착장 앞에서 화면을 터치하세요!'
  },
  {
    icon: '⛈️', short: '10초', title: '10초 버티기!',
    desc: '뗏목 출항 준비 중! <b>🏕️ 고상 쉼터 안</b>으로 들어가 스콜을 <b>10초</b> 버티세요.',
    hint: '🏕️ 고상 쉼터 안으로 들어가서 버티세요!'
  }
];

const WORLD_W = 3200;
const WORLD_H = 1000;
const GROUND_TOP_RATIO = 0.44;
const GROUND_BOTTOM_RATIO = 0.94;

class RainforestSurvivalGame {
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
    this._cachedStripH = 0;
    this.sound = new SoundEngine();
    this.missions = new MissionManager();

    this.state = 'loading'; // 'loading' | 'menu' | 'playing' | 'paused' | 'quiz' | 'ended'
    this.lastTime = 0;
    this.elapsedTime = 0;
    this.squallIntensity = 0;
    this.swarmIntensity = 0;
    this.lightningFlash = 0;
    this.damageFlash = 0;
    this.footsteps = [];
    this.quizDeck = [];
    this.quizIndex = 0;
    this.resourceQuizCount = 0;
    this.pendingQuizReward = null;

    const isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this._isTouch = isTouch;
    this.rainDrops = Array.from({ length: isTouch ? 65 : 110 }, () => ({
      x: Math.random(),
      y: Math.random(),
      len: 20 + Math.random() * 26,
      spd: 1.45 + Math.random() * 0.9
    }));
    this.fireflies = Array.from({ length: isTouch ? 18 : 30 }, () => ({
      x: Math.random() * WORLD_W,
      depth: 0.05 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      spd: 0.7 + Math.random() * 0.9
    }));
    this.swarmBugs = Array.from({ length: isTouch ? 24 : 36 }, () => ({
      angle: Math.random() * Math.PI * 2,
      dist: 40 + Math.random() * 240,
      spd: (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 2.5)
    }));

    this.ui = {
      dangerVignette: document.getElementById('danger-vignette'),
      hpVal: document.getElementById('hp-val'),
      hpBar: document.getElementById('hp-bar'),
      energyVal: document.getElementById('energy-val'),
      energyBar: document.getElementById('energy-bar'),
      infectionVal: document.getElementById('infection-val'),
      infectionBar: document.getElementById('infection-bar'),
      missionStage: document.getElementById('mission-stage'),
      missionDesc: document.getElementById('mission-desc'),
      invFruit: document.getElementById('inv-fruit').querySelector('b'),
      invHerb: document.getElementById('inv-herb').querySelector('b'),
      invWood: document.getElementById('inv-wood').querySelector('b'),
      invParts: document.getElementById('inv-parts').querySelector('b'),
      surviveTimer: document.getElementById('survive-timer'),
      alertBanner: document.getElementById('alert-banner'),
      alertIcon: document.getElementById('alert-icon'),
      alertText: document.getElementById('alert-text'),
      alertCountdown: document.getElementById('alert-countdown'),
      toastMsg: document.getElementById('toast-msg'),
      btnInteract: document.getElementById('btn-interact'),
      interactLabel: document.getElementById('interact-label'),
      btnEat: document.getElementById('btn-eat'),
      btnFruitCount: document.getElementById('btn-fruit-count'),
      btnHerb: document.getElementById('btn-herb'),
      btnHerbCount: document.getElementById('btn-herb-count'),
      btnSound: document.getElementById('btn-sound'),
      overlay: document.getElementById('overlay-screen'),
      startCard: document.getElementById('start-card'),
      endCard: document.getElementById('end-card'),
      endHeroMedia: document.getElementById('end-hero-media'),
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
      onEat: () => {
        this.sound.unlock();
        this.handleEat();
      },
      onHerb: () => {
        this.sound.unlock();
        this.handleHerb();
      }
    });

    this.guide = createGuide({
      accent: '#6ee7b7',
      steps: GUIDE_STEPS,
      onIdle: (step) => this._showToast(`💡 힌트: ${step.hint}`)
    });

    this._bindButtons();
    bindStudentInput(document.getElementById('student-name-input'));
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._init();
  }

  _bindButtons() {
    document.getElementById('btn-start').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.sound.unlock();
      this.startGame();
    });
    document.getElementById('btn-restart').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.sound.unlock();
      this.startGame();
    });
    document.getElementById('btn-restart-pause').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.sound.unlock();
      this.startGame();
    });
    document.getElementById('btn-pause').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (this.state === 'playing') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    });
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
    this.ui.btnSound.addEventListener('click', (e) => {
      e.currentTarget.blur();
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
    bindAction(this.ui.btnEat, () => this.handleEat());
    bindAction(this.ui.btnHerb, () => this.handleHerb());
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      const near = this._getNearestInteractable();
      if (!near) return;
      e.preventDefault();
      this.sound.unlock();
      this.handleInteract();
    });
  }

  _resize() {
    const isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    const maxDpr = isTouch ? (Math.max(window.innerWidth, window.innerHeight) > 1000 ? 0.8 : 0.95) : 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const renderScale = Math.max(0.55, dpr * (this._perfScale || 1));
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * renderScale);
    this.canvas.height = Math.floor(this.viewH * renderScale);
    this.ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    this.ctx.imageSmoothingQuality = 'low';
    if (this.assets && (this.assets.jungleBg || this.assets.bgFar)) {
      this._rebuildRenderCaches();
      if (this.state !== 'playing') this._render();
    }
  }

  async _init() {
    this.assets = await loadAssets();
    this._rebuildRenderCaches();
    this._resetWorld();
    this.state = 'menu';
    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _resetWorld() {
    this._hudCache = {};
    this.missions.reset();
    this.elapsedTime = 0;
    this.squallIntensity = 0;
    this.swarmIntensity = 0;
    this.lightningFlash = 0;
    this.damageFlash = 0;
    this.footsteps = [];
    this.stepAccum = 0;

    // 10문항 퀴즈 셔플
    this.quizDeck = [...RAINFOREST_QUIZZES].sort(() => Math.random() - 0.5);
    this.quizIndex = 0;
    this.quizCombo = 0;
    this.firstTryCount = 0;
    this.resourceQuizCount = 0;
    this.pendingQuizReward = null;

    // 2.5D 좌표: x (0..WORLD_W), depth (0.05 = 강변 뒤쪽 .. 0.95 = 화면 앞쪽)
    this.player = {
      x: 1600,
      depth: 0.56,
      vx: 0,
      vDepth: 0,
      speed: 280,
      hp: 100,
      energy: 100,
      infection: 10,
      fruits: 1,
      herbs: 1,
      wood: 0,
      parts: 0,
      facing: 1,
      walkPhase: 0,
      moving: false,
      hitCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0
    };

    this.shelterZone = { x: 1600, depth: 0.42 };
    this.raftDock = { x: 1600, depth: 0.08, built: false };

    this.woods = [
      { id: 1, x: 1460, depth: 0.66, collected: false },
      { id: 2, x: 2050, depth: 0.54, collected: false },
      { id: 3, x: 760, depth: 0.68, collected: false },
      { id: 4, x: 2420, depth: 0.62, collected: false },
      { id: 5, x: 420, depth: 0.34, collected: false },
      { id: 6, x: 2780, depth: 0.42, collected: false }
    ];

    this.parts = [
      { id: 1, name: '덩굴 밧줄', x: 340, depth: 0.72, collected: false },
      { id: 2, name: '부력 통나무', x: 2860, depth: 0.74, collected: false },
      { id: 3, name: '방향타 노', x: 2640, depth: 0.24, collected: false },
      { id: 4, name: '방수 돛천', x: 1180, depth: 0.22, collected: false },
      { id: 5, name: '대나무 닻', x: 1580, depth: 0.84, collected: false }
    ];

    this.fruitTrees = [
      { x: 920, depth: 0.26, cooldown: 0 },
      { x: 2220, depth: 0.28, cooldown: 0 },
      { x: 520, depth: 0.64, cooldown: 0 },
      { x: 2560, depth: 0.66, cooldown: 0 },
      { x: 1420, depth: 0.78, cooldown: 0 },
      { x: 220, depth: 0.28, cooldown: 0 },
      { x: 740, depth: 0.36, cooldown: 0 },
      { x: 1260, depth: 0.62, cooldown: 0 },
      { x: 1840, depth: 0.70, cooldown: 0 },
      { x: 2140, depth: 0.44, cooldown: 0 },
      { x: 2920, depth: 0.30, cooldown: 0 },
      { x: 1040, depth: 0.84, cooldown: 0 }
    ];

    this.herbs = [
      { x: 1320, depth: 0.30, cooldown: 0 },
      { x: 1890, depth: 0.32, cooldown: 0 },
      { x: 640, depth: 0.80, cooldown: 0 },
      { x: 2340, depth: 0.82, cooldown: 0 },
      { x: 2940, depth: 0.44, cooldown: 0 },
      { x: 340, depth: 0.50, cooldown: 0 },
      { x: 860, depth: 0.56, cooldown: 0 },
      { x: 1520, depth: 0.24, cooldown: 0 },
      { x: 1740, depth: 0.54, cooldown: 0 },
      { x: 2120, depth: 0.76, cooldown: 0 },
      { x: 2680, depth: 0.52, cooldown: 0 },
      { x: 1180, depth: 0.36, cooldown: 0 }
    ];

    this.swamps = [
      { x: 680, depth: 0.56, radiusX: 90 },
      { x: 2280, depth: 0.58, radiusX: 92 },
      { x: 1240, depth: 0.76, radiusX: 84 },
      { x: 1960, depth: 0.76, radiusX: 86 },
      { x: 2740, depth: 0.44, radiusX: 82 },
      { x: 380, depth: 0.68, radiusX: 80 },
      { x: 960, depth: 0.40, radiusX: 78 },
      { x: 1760, depth: 0.34, radiusX: 80 },
      { x: 2520, depth: 0.82, radiusX: 86 }
    ];

    this.bamboos = [
      { x: 300, depth: 0.22 }, { x: 890, depth: 0.66 }, { x: 1020, depth: 0.24 },
      { x: 1980, depth: 0.26 }, { x: 2360, depth: 0.28 }, { x: 3020, depth: 0.58 },
      { x: 240, depth: 0.48 }, { x: 1740, depth: 0.78 }, { x: 1460, depth: 0.28 },
      { x: 160, depth: 0.78 }, { x: 580, depth: 0.42 }, { x: 640, depth: 0.88 },
      { x: 1060, depth: 0.60 }, { x: 1320, depth: 0.52 }, { x: 1740, depth: 0.66 },
      { x: 1920, depth: 0.46 }, { x: 2180, depth: 0.22 }, { x: 2290, depth: 0.76 },
      { x: 2540, depth: 0.44 }, { x: 2700, depth: 0.86 }, { x: 3040, depth: 0.44 },
      { x: 1320, depth: 0.88 }
    ];

    this.jaguars = [
      { x: 540, depth: 0.66, homeX: 540, homeDepth: 0.66, angle: 0, facing: 1, speed: 125, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 2580, depth: 0.64, homeX: 2580, homeDepth: 0.64, angle: 2, facing: -1, speed: 130, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 2240, depth: 0.32, homeX: 2240, homeDepth: 0.32, angle: 4, facing: 1, speed: 125, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 960, depth: 0.76, homeX: 960, homeDepth: 0.76, angle: 1.2, facing: 1, speed: 120, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 1940, depth: 0.40, homeX: 1940, homeDepth: 0.40, angle: 3.5, facing: -1, speed: 124, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 }
    ];

    this._updateHud();
  }

  _depthToScreenY(depth) {
    const top = this.viewH * GROUND_TOP_RATIO;
    const bottom = this.viewH * GROUND_BOTTOM_RATIO;
    return top + depth * (bottom - top);
  }

  _depthScale(depth) {
    return 0.74 + depth * 0.44;
  }

  _dist25D(x1, d1, x2, d2) {
    return Math.hypot(x1 - x2, (d1 - d2) * 320);
  }

  startGame() {
    this._resetWorld();
    this.state = 'playing';
    this.ui.overlay.classList.add('hidden');
    this.ui.startCard.classList.add('hidden');
    this.ui.endCard.classList.add('hidden');
    this.ui.pauseCard.classList.add('hidden');
    this.ui.quizCard.classList.add('hidden');
    this.ui.alertBanner.classList.add('hidden');
    this.sound.setSquallLevel(0);
    this.sound.setSwarmLevel(0);
    this.sound.setBgmDucking(false);
    this.guide.reset();
    this.guide.update(0, this._getGuideInfo());
    this._render();
  }

  pauseGame() {
    this.state = 'paused';
    this.sound.setSquallLevel(0);
    this.sound.setSwarmLevel(0);
    this.sound.setBgmDucking(true);
    this.ui.overlay.classList.remove('hidden');
    this.ui.pauseCard.classList.remove('hidden');
    this._render();
  }

  resumeGame() {
    this.state = 'playing';
    this.sound.setBgmDucking(false);
    this.ui.overlay.classList.add('hidden');
    this.ui.pauseCard.classList.add('hidden');
  }

  _openQuiz(rewardLabel, onCorrect) {
    if (this.quizIndex >= this.quizDeck.length) {
      onCorrect();
      return;
    }

    const qData = this.quizDeck[this.quizIndex];
    this.state = 'quiz';
    this.sound.setSquallLevel(0);
    this.sound.setSwarmLevel(0);
    this.sound.setBgmDucking(true);

    this.ui.quizProgress.textContent = `열대우림 기후 퀴즈 ${this.quizIndex + 1} / ${this.quizDeck.length}`;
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
          this.sound.playHerb();
          this.quizIndex += 1;
          if (!hadWrongAttempt) {
            this.quizCombo += 1;
            this.firstTryCount += 1;
            this.player.hp = Math.min(100, this.player.hp + 8);
            this.player.energy = Math.min(100, this.player.energy + 10);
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
              this._showToast(`🔥 ${this.quizCombo}연속 원샷 정답! 보너스 체력·에너지 회복!`);
            }
            this._updateHud();
          }, 360);
        } else {
          hadWrongAttempt = true;
          this.quizCombo = 0;
          btn.classList.add('wrong');
          btn.disabled = true;
          this.sound.playHit();
          this.player.hp = Math.max(5, this.player.hp - 5);
          if (this.missions.disasterState === 'calm') {
            this.missions.disasterTimer = Math.max(1, this.missions.disasterTimer - 5);
          }
          this.ui.quizHint.textContent = `❌ 오답! (체력 -5 · 재난 접근 5초 단축) 💡 힌트: ${qData.hint}`;
          this.ui.quizHint.classList.remove('hidden');
          this._updateHud();
        }
      });
      this.ui.quizOptions.appendChild(btn);
    });

    this.ui.overlay.classList.remove('hidden');
    this.ui.quizCard.classList.remove('hidden');
    this._render();
  }

  _endGame(victory, reason) {
    this.state = 'ended';
    this.guide.hide();
    this.sound.setSquallLevel(0);
    this.sound.setSwarmLevel(0);
    this.sound.setBgmDucking(true);

    if (victory) {
      this.sound.playVictory();
      this.ui.endHeroMedia.style.backgroundImage = "url('assets/ui-victory.jpg')";
      this.ui.endTag.textContent = 'MISSION COMPLETE';
      this.ui.endTitle.textContent = '정글 탈출 성공!';
      this.ui.endDesc.textContent = '거센 열대 스콜을 뚫고 뗏목 출항에 성공했습니다!';
    } else {
      this.sound.playGameOver();
      this.ui.endHeroMedia.style.backgroundImage = "url('assets/ui-defeat.jpg')";
      this.ui.endTag.textContent = 'MISSION FAILED';
      this.ui.endTitle.textContent = '생존 실패';
      this.ui.endDesc.textContent = reason || '정글의 극한 환경에서 탈진했습니다.';
    }

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    let grade = 'C';
    let titleText = '재도전 필요';
    if (victory) {
      if (this.firstTryCount >= 5 && this.player.hp >= 80 && this.elapsedTime <= 180) {
        grade = 'S+';
        titleText = '🏆 전설의 기후 마스터';
      } else if (this.firstTryCount >= 4 && this.player.hp >= 65) {
        grade = 'S';
        titleText = '🌟 일급 생존 전문가';
      } else if (this.player.hp >= 40) {
        grade = 'A';
        titleText = '🎖️ 우수 정글 탐험가';
      } else {
        grade = 'B';
        titleText = '🧭 정글 생존 완주자';
      }
    }
    this.ui.endStats.innerHTML = `
      <div class="end-stat-box"><div class="label">생존 등급</div><div class="val">${grade} · ${titleText}</div></div>
      <div class="end-stat-box"><div class="label">생존 시간</div><div class="val">${mins}:${secs}</div></div>
      <div class="end-stat-box"><div class="label">원샷 퀴즈</div><div class="val">${this.firstTryCount}/${this.quizIndex}</div></div>
    `;

    submitSurvivalResult({
      episode: 'EP.2 열대우림 생존',
      victory,
      grade,
      title: titleText,
      elapsedTime: this.elapsedTime,
      firstTryCount: this.firstTryCount,
      quizIndex: this.quizIndex,
      hp: this.player.hp
    });

    this.ui.overlay.classList.remove('hidden');
    this.ui.endCard.classList.remove('hidden');
    this._render();
  }

  _showToast(msg) {
    this.ui.toastMsg.textContent = msg;
    this.ui.toastMsg.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.ui.toastMsg.classList.add('hidden');
    }, 2700);
  }

  handleEat() {
    if (this.state !== 'playing') return;
    if (this.player.fruits <= 0) {
      this._showToast('남은 열대 과일이 없습니다! 바나나 나무를 찾으세요.');
      return;
    }
    this.player.fruits -= 1;
    this.player.energy = Math.min(100, this.player.energy + 38);
    this.player.hp = Math.min(100, this.player.hp + 8);
    this.sound.playEat();
    this._showToast('🍌 열대 과일을 먹어 에너지(+38)와 체력(+8)을 회복했습니다!');
    this._updateHud();
  }

  handleHerb() {
    if (this.state !== 'playing') return;
    if (this.player.herbs <= 0) {
      this._showToast('남은 약초가 없습니다! 정글의 푸른 약초를 채집하세요.');
      return;
    }
    this.player.herbs -= 1;
    this.player.infection = Math.max(0, this.player.infection - 42);
    this.player.hp = Math.min(100, this.player.hp + 12);
    this.sound.playHerb();
    this._showToast('🌿 약초로 감염·습기(-42)를 치료했습니다!');
    this._updateHud();
  }

  handleDash() {
    if (this.state !== 'playing') return;
    if (this.player.dashCooldown > 0) return;
    this.player.dashTimer = 0.34;
    this.player.dashCooldown = 3.2;
    this.sound.playTone(640, 0.12, 'triangle', 0.18);
    this._updateHud();
  }

  _getNearestInteractable() {
    const p = this.player;

    if (this.missions.stage === 2 && this._dist25D(p.x, p.depth, this.shelterZone.x, this.shelterZone.depth) < 110) {
      return { type: 'build_shelter', label: '쉼터 건설' };
    }
    if (this.missions.stage === 4 && this._dist25D(p.x, p.depth, this.raftDock.x, this.raftDock.depth) < 110) {
      return { type: 'build_raft', label: '뗏목 조립' };
    }

    if (this.missions.stage === 1) {
      for (const w of this.woods) {
        if (!w.collected && this._dist25D(p.x, p.depth, w.x, w.depth) < 88) {
          return { type: 'wood', obj: w, label: '퀴즈 · 재료' };
        }
      }
    }

    for (const part of this.parts) {
      if (!part.collected && this._dist25D(p.x, p.depth, part.x, part.depth) < 92) {
        if (this.missions.stage < 3) {
          return { type: 'locked', label: '🔒 쉼터 먼저', msg: '🔒 부품은 STEP 3에서 모아요! 먼저 재료 5개로 고상 쉼터를 세우세요.' };
        }
        return { type: 'part', obj: part, label: '퀴즈 · 부품' };
      }
    }

    for (const tree of this.fruitTrees) {
      if (tree.cooldown <= 0 && this._dist25D(p.x, p.depth, tree.x, tree.depth) < 95) {
        return { type: 'fruit', obj: tree, label: '과일 따기' };
      }
    }

    for (const herb of this.herbs) {
      if (herb.cooldown <= 0 && this._dist25D(p.x, p.depth, herb.x, herb.depth) < 86) {
        return { type: 'herb', obj: herb, label: '약초 채집' };
      }
    }

    return null;
  }

  handleInteract() {
    if (this.state !== 'playing') return;
    const target = this._getNearestInteractable();
    if (!target) {
      const step = GUIDE_STEPS[this.missions.stage - 1];
      this._showToast(step ? `여기엔 아무것도 없어요. ${step.hint}` : '근처에 상호작용할 대상이 없습니다.');
      this.guide.remind();
      return;
    }
    if (target.type === 'locked') {
      this._showToast(target.msg);
      this.guide.remind();
      return;
    }

    if (target.type === 'wood') {
      this._openQuiz('🪵 쉼터 재료 +1 & 에너지 +10', () => {
        target.obj.collected = true;
        this.player.wood += 1;
        this.player.energy = Math.min(100, this.player.energy + 10);
        this.missions.onCollectWood();
        this.sound.playCollect();
        this._showToast(
          this.missions.stage === 2
            ? '재료 5개 확보 완료! 캠프 중앙에 고상 쉼터를 세우세요!'
            : `🪵 퀴즈 정답! 재료 확보 (${this.missions.woodCollected}/${this.missions.woodRequired})`
        );
      });
    } else if (target.type === 'build_shelter') {
      this.missions.onBuildShelter();
      this.sound.playBuild();
      this._showToast('🏕️ 고상 쉼터 & 모닥불 완성! 스콜과 독충을 피할 수 있습니다.');
    } else if (target.type === 'part') {
      this._openQuiz(`🛶 ${target.obj.name} & 체력 +10`, () => {
        target.obj.collected = true;
        this.player.parts += 1;
        this.player.hp = Math.min(100, this.player.hp + 10);
        this.missions.onCollectPart();
        this.sound.playCollect();
        this._showToast(
          this.missions.stage === 4
            ? `🛶 ${target.obj.name} 회수! 강가 선착장으로 이동하세요!`
            : `🛶 퀴즈 정답! ${target.obj.name} 회수 (${this.missions.partsCollected}/5)`
        );
      });
    } else if (target.type === 'build_raft') {
      this.raftDock.built = true;
      this.missions.onBuildRaft();
      this.sound.playBuild();
      this.sound.playThunder();
      this._showToast('🛶 뗏목 조립 완료! 최종 스콜을 10초 버티면 탈출합니다!');
    } else if (target.type === 'fruit') {
      const giveFruit = (bonus = 1) => {
        target.obj.cooldown = 25;
        this.player.fruits += bonus;
        this.sound.playCollect();
        this._showToast(`🍌 열대 과일 +${bonus} 채집 완료!`);
      };
      if (this.resourceQuizCount < 4 && this.quizIndex < this.quizDeck.length) {
        this.resourceQuizCount += 1;
        this._openQuiz('🍌 열대 과일 +2', () => giveFruit(2));
      } else {
        giveFruit(1);
      }
    } else if (target.type === 'herb') {
      const giveHerb = (bonus = 1) => {
        target.obj.cooldown = 28;
        this.player.herbs += bonus;
        this.sound.playCollect();
        this._showToast(`🌿 치료 약초 +${bonus} 채집 완료!`);
      };
      if (this.resourceQuizCount < 4 && this.quizIndex < this.quizDeck.length) {
        this.resourceQuizCount += 1;
        this._openQuiz('🌿 치료 약초 +2', () => giveHerb(2));
      } else {
        giveHerb(1);
      }
    }

    this._updateHud();
  }

  _loop(timestamp) {
    if (!this.lastTime) this.lastTime = timestamp;
    const rawDt = timestamp - this.lastTime;
    const dt = Math.min(0.05, rawDt / 1000);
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
    const p = this.player;
    p.hitCooldown = Math.max(0, p.hitCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.0);

    for (const t of this.fruitTrees) t.cooldown = Math.max(0, t.cooldown - dt);
    for (const h of this.herbs) h.cooldown = Math.max(0, h.cooldown - dt);

    for (let i = this.footsteps.length - 1; i >= 0; i--) {
      this.footsteps[i].life -= dt * 1.4;
      if (this.footsteps[i].life <= 0) this.footsteps.splice(i, 1);
    }

    // 1. 재난 상태 업데이트
    const event = this.missions.updateDisaster(dt);
    if (event === 'victory') {
      this._endGame(true);
      return;
    } else if (event === 'squall_warning') {
      this.sound.playAlert();
      this._showToast('⛈️ 열대 스콜이 다가옵니다! 고상 쉼터로 대피하세요!');
    } else if (event === 'squall_active') {
      this.sound.playThunder();
      this.lightningFlash = 0.85;
    } else if (event === 'swarm_warning') {
      this.sound.playAlert();
      this._showToast('🦟 독충 떼 경보! 쉼터 모닥불 옆으로 대피하세요!');
    }

    const squallActive = this.missions.disasterType === 'squall' && this.missions.disasterState === 'active';
    const swarmActive = this.missions.disasterType === 'swarm' && this.missions.disasterState === 'active';

    this.squallIntensity += ((squallActive ? 1 : 0) - this.squallIntensity) * Math.min(1, dt * 2.5);
    this.swarmIntensity += ((swarmActive ? 1 : 0) - this.swarmIntensity) * Math.min(1, dt * 2.5);

    this.sound.setSquallLevel(this.squallIntensity);
    this.sound.setSwarmLevel(this.swarmIntensity);
    this.sound.setBgmDucking(this.squallIntensity > 0.35 || this.swarmIntensity > 0.35);

    if (squallActive && Math.random() < dt * 0.25) {
      this.lightningFlash = 0.75;
      this.sound.playThunder();
    }

    // 2. 늪지대 & 쉼터 판정
    let inSwamp = false;
    for (const s of this.swamps) {
      if (this._dist25D(p.x, p.depth, s.x, s.depth) < s.radiusX) {
        inSwamp = true;
        break;
      }
    }

    const inShelter = this.missions.shelterBuilt &&
      this._dist25D(p.x, p.depth, this.shelterZone.x, this.shelterZone.depth) < 105;

    // 3. 2.5D 이동 처리
    const vec = this.input.getVector();
    let spd = p.speed;
    if (inSwamp) spd *= 0.52;
    if (squallActive && !inShelter) spd *= 0.78;
    if (p.energy < 15) spd *= 0.72;
    if (p.dashTimer > 0) spd *= 2.15;

    p.vx = vec.x * spd;
    p.vDepth = vec.y * (spd / 380);
    p.x = Math.max(55, Math.min(WORLD_W - 55, p.x + p.vx * dt));
    p.depth = Math.max(0.05, Math.min(0.94, p.depth + p.vDepth * dt));

    p.moving = Math.hypot(vec.x, vec.y) > 0.08;
    if (Math.abs(p.vx) > 8) p.facing = p.vx > 0 ? 1 : -1;
    if (p.moving) {
      p.walkPhase += dt * 10;
      this.stepAccum += spd * dt;
      if (this.stepAccum >= 46) {
        this.stepAccum = 0;
        this.footsteps.push({ x: p.x, depth: p.depth, life: 1 });
        if (this.footsteps.length > 20) this.footsteps.shift();
      }
    }

    // 대나무 장애물 충돌
    for (const b of this.bamboos) {
      const dx = p.x - b.x;
      const dy = (p.depth - b.depth) * 320;
      const dist = Math.hypot(dx, dy);
      if (dist < 56 && dist > 0.001) {
        const push = 56 - dist;
        p.x += (dx / dist) * push;
        p.depth = Math.max(0.05, Math.min(0.94, p.depth + ((dy / dist) * push) / 320));
      }
    }

    // 4. 생존 지표 계산
    p.energy = Math.max(0, p.energy - (p.moving ? 1.45 : 0.6) * dt);

    if (inShelter) {
      p.infection = Math.max(0, p.infection - 9.5 * dt);
      p.hp = Math.min(100, p.hp + 1.8 * dt);
    } else {
      if (squallActive) p.infection = Math.min(100, p.infection + 5.6 * dt);
      if (swarmActive) p.infection = Math.min(100, p.infection + 7.0 * dt);
      if (inSwamp) p.infection = Math.min(100, p.infection + 5.0 * dt);
    }

    if (p.infection >= 78) p.hp -= 4.0 * dt;
    if (p.energy <= 0) p.hp -= 3.2 * dt;

    // 5. 재규어 순찰 & 돌진 예고(!) + 덮치기
    for (const j of this.jaguars) {
      const dPlayer = this._dist25D(p.x, p.depth, j.x, j.depth);
      const prevX = j.x;

      if (j.aiState === 'telegraph') {
        j.aiTimer -= dt;
        j.facing = p.x >= j.x ? 1 : -1;
        if (j.aiTimer <= 0) {
          const dx = p.x - j.x;
          const dy = (p.depth - j.depth) * 320;
          const len = Math.max(1, Math.hypot(dx, dy));
          j.lungeVX = (dx / len) * 440;
          j.lungeVD = ((dy / len) * 440) / 320;
          j.aiState = 'lunge';
          j.aiTimer = 0.42;
        }
      } else if (j.aiState === 'lunge') {
        j.aiTimer -= dt;
        j.x = Math.max(55, Math.min(WORLD_W - 55, j.x + j.lungeVX * dt));
        j.depth = Math.max(0.08, Math.min(0.92, j.depth + j.lungeVD * dt));
        if (j.aiTimer <= 0) {
          j.aiState = 'recover';
          j.aiTimer = 1.0;
        }
      } else if (j.aiState === 'recover') {
        j.aiTimer -= dt;
        if (j.aiTimer <= 0) j.aiState = 'patrol';
      } else {
        if (dPlayer < 240 && !inShelter) {
          j.aiState = 'telegraph';
          j.aiTimer = 0.7;
          this.sound.playAlert();
        } else {
          j.angle += dt * 0.9;
          const tx = j.homeX + Math.cos(j.angle) * 150;
          const td = j.homeDepth + Math.sin(j.angle) * 0.14;
          j.x += (tx - j.x) * Math.min(1, dt * 1.6);
          j.depth += (td - j.depth) * Math.min(1, dt * 1.6);
        }
      }

      if (Math.abs(j.x - prevX) > 0.2) j.facing = j.x >= prevX ? 1 : -1;

      if (dPlayer < 52 && p.hitCooldown <= 0 && p.dashTimer <= 0 && !inShelter) {
        p.hp -= 20;
        p.infection = Math.min(100, p.infection + 10);
        p.hitCooldown = 1.4;
        this.damageFlash = 0.85;
        this.sound.playHit();
        this._showToast('🐆 재규어에게 습격당했습니다! (체력 -20)');
      }
    }

    if (p.hp <= 0) {
      p.hp = 0;
      this._updateHud();
      this._endGame(false, p.infection >= 78 ? '감염과 습기로 쓰러졌습니다.' : '체력이 모두 소진되었습니다.');
      return;
    }

    this._hudTimer += dt;
    if (this._hudTimer >= 0.1) {
      this.guide.update(this._hudTimer, this._getGuideInfo());
      this._hudTimer = 0;
      this._updateHud();
    }
  }

  /** 현재 단계의 목표물(가장 가까운 것)과 안내 문구 */
  _getObjective() {
    const p = this.player;
    const nearest = (list) => {
      let best = null;
      let bestD = Infinity;
      for (const o of list) {
        if (o.collected) continue;
        const d = this._dist25D(p.x, p.depth, o.x, o.depth);
        if (d < bestD) { bestD = d; best = o; }
      }
      return best;
    };
    const m = this.missions;
    switch (m.stage) {
      case 1: return { target: nearest(this.woods), label: '🪵 재료', text: `🪵 대나무 재료 상자에서 퀴즈 풀기 (${m.woodCollected}/${m.woodRequired})` };
      case 2: return { target: this.shelterZone, label: '⛺ 쉼터', text: '🏕️ 캠프 가운데 점선 구역에서 화면 터치 → 고상 쉼터 세우기' };
      case 3: {
        const t = nearest(this.parts);
        return { target: t, label: t ? `🛶 ${t.name}` : '🛶 부품', text: `🛶 노란 원이 빛나는 부품 상자 찾기 (${m.partsCollected}/${m.partsRequired})` };
      }
      case 4: return { target: this.raftDock, label: '🛶 선착장', text: '🛶 맵 맨 위 \'강가 선착장\'에서 화면 터치 → 뗏목 조립' };
      case 5: return { target: this.shelterZone, label: '⛺ 쉼터', text: `🏕️ 고상 쉼터 안에서 ${Math.ceil(m.finalHoldTimer)}초만 버티기!` };
      default: return { target: null, label: '', text: '🛶 탈출 성공!' };
    }
  }

  _getGuideInfo() {
    const obj = this._getObjective();
    let distance = null;
    if (obj.target) {
      const d = this._dist25D(this.player.x, this.player.depth, obj.target.x, obj.target.depth);
      distance = d > 110 ? d / 10 : null;
    }
    const m = this.missions;
    return {
      stage: Math.min(m.stage, GUIDE_STEPS.length),
      text: obj.text,
      distance,
      progressKey: `${m.woodCollected}-${m.partsCollected}-${m.shelterBuilt}`
    };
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

  _updateHud() {
    const p = this.player;
    const hp = Math.max(0, Math.round(p.hp));
    const energy = Math.max(0, Math.round(p.energy));
    const inf = Math.max(0, Math.round(p.infection));

    this._setText('hpVal', this.ui.hpVal, hp);
    this._setWidth('hpBar', this.ui.hpBar, hp);
    this._setText('energyVal', this.ui.energyVal, energy);
    this._setWidth('energyBar', this.ui.energyBar, energy);
    this._setText('infVal', this.ui.infectionVal, inf);
    this._setWidth('infBar', this.ui.infectionBar, inf);

    this._setText('invFruit', this.ui.invFruit, p.fruits);
    this._setText('btnFruitCount', this.ui.btnFruitCount, p.fruits);
    this._setText('invHerb', this.ui.invHerb, p.herbs);
    this._setText('btnHerbCount', this.ui.btnHerbCount, p.herbs);
    this._setText('invWood', this.ui.invWood, p.wood);
    const partsStr = `${p.parts}/5`;
    this._setText('invParts', this.ui.invParts, partsStr);

    const hud = this.missions.getHudInfo();
    this._setText('missionStage', this.ui.missionStage, hud.badge);
    this._setText('missionDesc', this.ui.missionDesc, hud.text);

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    this._setText('timer', this.ui.surviveTimer, `${mins}:${secs}`);

    const nearest = this._getNearestInteractable();
    this._setText('interactLabel', this.ui.interactLabel, nearest ? nearest.label : '탐색 / 채집');

    const danger = hp <= 32 || inf >= 75 || this.squallIntensity > 0.4 || this.swarmIntensity > 0.4;
    if (this._hudCache.danger !== danger) {
      this._hudCache.danger = danger;
      this.ui.dangerVignette.classList.toggle('active', danger);
    }

    const dState = this.missions.disasterState;
    const dType = this.missions.disasterType;
    const showAlert = dState === 'warning' || dState === 'active';
    if (this._hudCache.showAlert !== showAlert) {
      this._hudCache.showAlert = showAlert;
      this.ui.alertBanner.classList.toggle('hidden', !showAlert);
    }
    if (showAlert) {
      const isSwarm = dType === 'swarm';
      if (this._hudCache.swarmMode !== isSwarm) {
        this._hudCache.swarmMode = isSwarm;
        this.ui.alertBanner.classList.toggle('swarm-mode', isSwarm);
      }
      this._setText('alertIcon', this.ui.alertIcon, dType === 'squall' ? '⛈️' : '🦟');
      let alertMsg;
      if (dType === 'squall') {
        alertMsg = dState === 'warning'
          ? '열대 스콜 접근 중! 고상 쉼터로 대피하세요!'
          : '거센 열대 스콜 발생 중! 쉼터 밖은 위험합니다!';
      } else {
        alertMsg = dState === 'warning'
          ? '독충 떼 접근 중! 모닥불(쉼터)로 피하세요!'
          : '독충 떼 습격 중! 쉼터 밖 감염 위험!';
      }
      this._setText('alertText', this.ui.alertText, alertMsg);
      const cdText = this.missions.stage === 5
        ? `${Math.ceil(this.missions.finalHoldTimer)}s`
        : `${Math.ceil(this.missions.disasterTimer)}s`;
      this._setText('alertCountdown', this.ui.alertCountdown, cdText);
    }
  }

  _buildGroundTile(img) {
    if (!img) return null;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;
    const tileW = 512;
    const tileH = Math.max(128, Math.round(tileW * (ih / iw) * (0.62 / 1.1)));
    const c = document.createElement('canvas');
    c.width = tileW;
    c.height = tileH;
    c.getContext('2d').drawImage(img, 0, 0, tileW, tileH);
    return c;
  }

  _rebuildRenderCaches() {
    if (!this.groundTile && this.assets.jungleBg) {
      this.groundTile = this._buildGroundTile(this.assets.jungleBg);
    }
    const horizonY = this.viewH * GROUND_TOP_RATIO;
    const stripH = Math.max(1, Math.ceil(horizonY + 34));
    if (this.assets.bgFar && this.viewH > 0 && this._cachedStripH !== stripH) {
      const img = this.assets.bgFar;
      const nh = img.naturalHeight || img.height;
      const nw = img.naturalWidth || img.width;
      if (nh > 0 && nw > 0) {
        this._cachedStripH = stripH;
        const tileW = Math.max(1, Math.round(nw * (stripH / nh)));
        const c = document.createElement('canvas');
        c.width = tileW * 2;
        c.height = stripH;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0, tileW + 1, stripH);
        g.save();
        g.translate(tileW * 2, 0);
        g.scale(-1, 1);
        g.drawImage(img, 0, 0, tileW + 1, stripH);
        g.restore();

        // 중경 강물 그라데이션을 원경 스트립 하단에 사전 베이킹
        const riverTopInStrip = Math.max(0, Math.floor(horizonY - 46));
        const riverGrad = g.createLinearGradient(0, riverTopInStrip, 0, stripH);
        riverGrad.addColorStop(0, 'rgba(12, 48, 52, 0.25)');
        riverGrad.addColorStop(0.55, 'rgba(15, 76, 92, 0.85)');
        riverGrad.addColorStop(1, 'rgba(22, 52, 30, 0.96)');
        g.fillStyle = riverGrad;
        g.fillRect(0, riverTopInStrip, c.width, stripH - riverTopInStrip);

        this.parallaxStrip = c;
      }
    }

    const mistGrad = this.ctx.createLinearGradient(0, horizonY, 0, horizonY + 85);
    mistGrad.addColorStop(0, 'rgba(18, 46, 32, 0.72)');
    mistGrad.addColorStop(1, 'rgba(18, 46, 32, 0)');
    this._mistGrad = mistGrad;

    if (!this._shelterGlow) {
      const gc = document.createElement('canvas');
      gc.width = 128;
      gc.height = 128;
      const gg = gc.getContext('2d');
      const glow = gg.createRadialGradient(64, 64, 4, 64, 64, 64);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.42)');
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      gg.fillStyle = glow;
      gg.fillRect(0, 0, 128, 128);
      this._shelterGlow = gc;
    }
  }

  _drawParallaxMirrored(scrollX, topY) {
    const strip = this.parallaxStrip;
    if (!strip) return;
    const period = strip.width;
    let startX = -((scrollX % period) + period) % period;
    const iy = Math.floor(topY);
    for (let x = startX; x < this.viewW; x += period) {
      this.ctx.drawImage(strip, Math.floor(x), iy);
    }
  }

  _drawWorldBadge(text, x, y, color = '#ecfdf5') {
    if (!this._badgeCanvasCache) this._badgeCanvasCache = new Map();
    const key = `${text}|${color}`;
    let entry = this._badgeCanvasCache.get(key);
    if (!entry) {
      const c = document.createElement('canvas');
      const g = c.getContext('2d');
      g.font = 'bold 12px Pretendard, sans-serif';
      const w = Math.max(82, Math.ceil(g.measureText(text).width + 20));
      c.width = w + 2;
      c.height = 24;
      g.font = 'bold 12px Pretendard, sans-serif';
      g.fillStyle = 'rgba(6, 16, 10, 0.84)';
      g.strokeStyle = 'rgba(255, 255, 255, 0.18)';
      g.lineWidth = 1;
      g.beginPath();
      g.roundRect(1, 1, w, 22, 11);
      g.fill();
      g.stroke();
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2 + 1, 12);
      entry = { canvas: c, w };
      this._badgeCanvasCache.set(key, entry);
    }
    this.ctx.drawImage(entry.canvas, Math.round(x - entry.w / 2), Math.round(y - 23));
  }

  _drawAnimatedExplorer(ctx, img, w, h, moving, walkPhase, facing, breath) {
    if (!img) return;
    const iw = img.width;
    const ih = img.height;
    const hipRatio = 0.58;
    const kneeRatio = 0.77;
    const hipY = -h + h * hipRatio;
    const thighH = h * (kneeRatio - hipRatio);
    const shinH = h * (1 - kneeRatio);
    const stride = moving ? Math.sin(walkPhase) : 0;

    ctx.save();
    ctx.scale(-facing, moving ? 1 : breath);
    if (moving) ctx.rotate(0.045);

    // 1) 2관절 다리 (허벅지 + 무릎 굽힘 + 정강이/군화)
    const drawLeg = (isLeft, phaseVal) => {
      const sx = isLeft ? 0 : iw * 0.49;
      const sw = iw * 0.51;
      const dxBase = isLeft ? -w * 0.5 : -w * 0.01;
      const dw = w * 0.51;
      const pivotX = isLeft ? -w * 0.13 : w * 0.13;

      // 허벅지 각도 (+ = 전방, - = 후방)
      const thighAngle = moving ? phaseVal * 0.24 : 0;
      // 무릎은 항상 뒤쪽(-)으로만 굽혀짐: 뒤로 찰 때와 앞으로 들어올릴 때 자연스럽게 굽힘
      const kneeBend = moving
        ? -Math.max(0, -phaseVal) * 0.46 - Math.max(0, Math.cos(walkPhase + (isLeft ? 0 : Math.PI))) * 0.18
        : 0;

      ctx.save();
      ctx.translate(pivotX, hipY);
      ctx.rotate(thighAngle);

      // 허벅지
      ctx.drawImage(
        img,
        sx, ih * (hipRatio - 0.02), sw, ih * (kneeRatio - hipRatio + 0.04),
        dxBase - pivotX, -2, dw, thighH + 4
      );

      // 무릎 관절 -> 정강이 + 군화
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

    // 2) 상체 (조끼·모자·배낭)
    ctx.save();
    ctx.translate(0, hipY);
    if (moving) ctx.rotate(Math.sin(walkPhase) * 0.02);
    ctx.drawImage(img, 0, 0, iw, ih * (hipRatio + 0.04), -w * 0.5, -h * (hipRatio + 0.02), w, h * (hipRatio + 0.04));
    ctx.restore();

    ctx.restore();
  }

  _render() {
    const ctx = this.ctx;
    const camX = Math.max(0, Math.min(WORLD_W - this.viewW, this.player.x - this.viewW / 2));
    const horizonY = this.viewH * GROUND_TOP_RATIO;
    const horizonYi = Math.floor(horizonY);
    const inViewX = (x, pad = 200) => x + pad >= camX && x - pad <= camX + this.viewW;

    // 1. 원경 패럴랙스 (안개 낀 아마존 정글 캐노피 + 중경 강물 그라데이션 베이킹)
    this._drawParallaxMirrored(camX * 0.22, 0);

    // 2. 중경 강물 물결
    const riverTop = horizonY - 46;
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 190 - camX * 0.48 + this.elapsedTime * 28) % (this.viewW + 140) + (this.viewW + 140)) % (this.viewW + 140) - 70;
      const ry = riverTop + 20 + (i % 3) * 11;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 56, ry);
    }
    ctx.stroke();

    // 3. 근경 2.5D 정글 바닥 (사전 축소 정수 좌표 타일링 + 수평선 안개 그라데이션)
    if (this.groundTile) {
      const tw = this.groundTile.width;
      const th = this.groundTile.height;
      const startX = -((camX % tw) + tw) % tw;
      for (let y = horizonYi; y < this.viewH; y += th) {
        const iy = Math.floor(y);
        for (let x = startX; x < this.viewW; x += tw) {
          ctx.drawImage(this.groundTile, Math.floor(x), iy);
        }
      }
    } else {
      ctx.fillStyle = '#142b1a';
      ctx.fillRect(0, horizonYi, this.viewW, this.viewH - horizonYi);
    }

    // 지평선 안개 블렌딩
    ctx.fillStyle = this._mistGrad || 'rgba(18, 46, 32, 0.35)';
    ctx.fillRect(0, horizonYi, this.viewW, 85);

    // 발자국 이펙트
    for (const fs of this.footsteps) {
      if (!inViewX(fs.x, 40)) continue;
      const sx = fs.x - camX;
      const sy = this._depthToScreenY(fs.depth);
      const sc = this._depthScale(fs.depth);
      ctx.fillStyle = `rgba(34, 24, 16, ${0.42 * fs.life})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 10 * sc, 4 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 2.5D 깊이 정렬(Y-Sort) 엔티티 렌더링
    const renderList = [];

    for (const s of this.swamps) {
      if (!inViewX(s.x)) continue;
      renderList.push({
        depth: s.depth - 0.02,
        draw: (sc) => {
          const sx = s.x - camX;
          const sy = this._depthToScreenY(s.depth);
          if (this.assets.swamp) ctx.drawImage(this.assets.swamp, sx - 72 * sc, sy - 30 * sc, 144 * sc, 64 * sc);
        }
      });
    }

    if (inViewX(this.raftDock.x)) {
      renderList.push({
        depth: this.raftDock.depth,
        draw: (sc) => {
          const sx = this.raftDock.x - camX;
          const sy = this._depthToScreenY(this.raftDock.depth);
          if (this.assets.raftDock) ctx.drawImage(this.assets.raftDock, sx - 90 * sc, sy - 110 * sc, 180 * sc, 145 * sc);
          this._drawWorldBadge('🛶 강가 선착장 (뗏목)', sx, sy - 112 * sc, '#7dd3fc');
          if (this.missions.stage === 4) drawGuideMarker(ctx, sx, sy - 132 * sc, this.elapsedTime, '#facc15', '여기를 터치!');
        }
      });
    }

    if (inViewX(this.shelterZone.x)) {
      renderList.push({
        depth: this.shelterZone.depth,
        draw: (sc) => {
          const sx = this.shelterZone.x - camX;
          const sy = this._depthToScreenY(this.shelterZone.depth);
          if (this.missions.shelterBuilt) {
            if (this._shelterGlow) {
              const r = 140 * sc;
              ctx.drawImage(this._shelterGlow, sx - r, sy - 20 * sc - r, r * 2, r * 2);
            }
            if (this.assets.shelter) ctx.drawImage(this.assets.shelter, sx - 92 * sc, sy - 125 * sc, 184 * sc, 155 * sc);
            this._drawWorldBadge('🔥 고상 쉼터 (대피소)', sx, sy - 128 * sc, '#fed7aa');
            if (this.missions.stage === 5) drawGuideMarker(ctx, sx, sy - 148 * sc, this.elapsedTime, '#fb923c', '여기로 대피!');
          } else {
            ctx.save();
            ctx.strokeStyle = 'rgba(110, 231, 183, 0.8)';
            ctx.lineWidth = 3;
            ctx.setLineDash([10, 8]);
            ctx.beginPath();
            ctx.ellipse(sx, sy, 80 * sc, 30 * sc, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
            ctx.fill();
            ctx.restore();
            this._drawWorldBadge('⛺ 고상 쉼터 설치 구역', sx, sy - 34 * sc, '#6ee7b7');
            if (this.missions.stage === 2) drawGuideMarker(ctx, sx, sy - 54 * sc, this.elapsedTime, '#facc15', '여기를 터치!');
          }
        }
      });
    }

    for (const w of this.woods) {
      if (w.collected || this.missions.stage !== 1 || !inViewX(w.x)) continue;
      renderList.push({
        depth: w.depth,
        draw: (sc) => {
          const sx = w.x - camX;
          const sy = this._depthToScreenY(w.depth);
          const pulse = 1 + Math.sin(this.elapsedTime * 5) * 0.09;
          ctx.save();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.92)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(sx, sy - 6 * sc, 38 * sc * pulse, 16 * sc * pulse, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          if (this.assets.crate) ctx.drawImage(this.assets.crate, sx - 38 * sc, sy - 54 * sc, 76 * sc, 68 * sc);
          this._drawWorldBadge('🪵 대나무 재료', sx, sy - 58 * sc, '#fde68a');
          drawGuideMarker(ctx, sx, sy - 78 * sc, this.elapsedTime);
        }
      });
    }

    for (const part of this.parts) {
      if (part.collected || !inViewX(part.x)) continue;
      renderList.push({
        depth: part.depth,
        draw: (sc) => {
          const sx = part.x - camX;
          const sy = this._depthToScreenY(part.depth);
          const active = this.missions.stage === 3;
          if (active) {
            const pulse = 1 + Math.sin(this.elapsedTime * 5) * 0.09;
            ctx.save();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(sx, sy - 8 * sc, 42 * sc * pulse, 18 * sc * pulse, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          ctx.globalAlpha = active ? 1 : 0.5;
          if (this.assets.crate) ctx.drawImage(this.assets.crate, sx - 42 * sc, sy - 60 * sc, 84 * sc, 74 * sc);
          ctx.globalAlpha = 1;
          if (active) {
            this._drawWorldBadge(`🛶 ${part.name}`, sx, sy - 64 * sc, '#facc15');
            drawGuideMarker(ctx, sx, sy - 84 * sc, this.elapsedTime);
          } else {
            this._drawWorldBadge(`🔒 ${part.name} (STEP 3)`, sx, sy - 64 * sc, '#94a3b8');
          }
        }
      });
    }

    for (const tree of this.fruitTrees) {
      if (!inViewX(tree.x)) continue;
      renderList.push({
        depth: tree.depth,
        draw: (sc) => {
          const sx = tree.x - camX;
          const sy = this._depthToScreenY(tree.depth);
          ctx.globalAlpha = tree.cooldown > 0 ? 0.52 : 1;
          if (this.assets.fruitTree) ctx.drawImage(this.assets.fruitTree, sx - 64 * sc, sy - 115 * sc, 128 * sc, 128 * sc);
          ctx.globalAlpha = 1;
          if (tree.cooldown <= 0) this._drawWorldBadge('🍌 열대 과일', sx, sy - 116 * sc, '#fde047');
        }
      });
    }

    for (const h of this.herbs) {
      if (!inViewX(h.x)) continue;
      renderList.push({
        depth: h.depth,
        draw: (sc) => {
          const sx = h.x - camX;
          const sy = this._depthToScreenY(h.depth);
          ctx.globalAlpha = h.cooldown > 0 ? 0.45 : 1;
          if (this.assets.herb) ctx.drawImage(this.assets.herb, sx - 34 * sc, sy - 52 * sc, 68 * sc, 62 * sc);
          ctx.globalAlpha = 1;
          if (h.cooldown <= 0) this._drawWorldBadge('🌿 치료 약초', sx, sy - 54 * sc, '#86efac');
        }
      });
    }

    for (const b of this.bamboos) {
      if (!inViewX(b.x)) continue;
      renderList.push({
        depth: b.depth,
        draw: (sc) => {
          const sx = b.x - camX;
          const sy = this._depthToScreenY(b.depth);
          if (this.assets.bamboo) ctx.drawImage(this.assets.bamboo, sx - 68 * sc, sy - 120 * sc, 136 * sc, 136 * sc);
        }
      });
    }

    for (const j of this.jaguars) {
      if (!inViewX(j.x)) continue;
      renderList.push({
        depth: j.depth,
        draw: (sc) => {
          const sx = j.x - camX;
          const sy = this._depthToScreenY(j.depth);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.scale(j.facing, 1);
          if (this.assets.jaguar) ctx.drawImage(this.assets.jaguar, -52 * sc, -78 * sc, 104 * sc, 88 * sc);
          ctx.restore();
          if (j.aiState === 'telegraph' || j.aiState === 'lunge') {
            ctx.save();
            ctx.fillStyle = '#ef4444';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sx, sy - 94 * sc, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 16px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('!', sx, sy - 93 * sc);
            ctx.restore();
          }
        }
      });
    }

    // 플레이어 (실사 다리 관절 교차 보행 애니메이션)
    renderList.push({
      depth: this.player.depth,
      draw: (sc) => {
        const p = this.player;
        const sx = p.x - camX;
        const sy = this._depthToScreenY(p.depth);
        const breath = 1 + Math.sin(this.elapsedTime * 2.6) * 0.014;

        ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 24 * sc, 8 * sc, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(sx, sy);
        this._drawAnimatedExplorer(ctx, this.assets.player, 88 * sc, 94 * sc, p.moving, p.walkPhase, p.facing, breath);
        ctx.restore();

        const near = this._getNearestInteractable();
        if (near && this.state === 'playing') {
          const isGoal = ['wood', 'build_shelter', 'part', 'build_raft'].includes(near.type);
          drawInteractPrompt(ctx, sx, sy - 112 * sc, near.label, isGoal);
        }
      }
    });

    renderList.sort((a, b) => a.depth - b.depth);
    for (const item of renderList) {
      item.draw(this._depthScale(item.depth));
    }

    // 5. 반딧불이
    if (this.squallIntensity < 0.3) {
      for (const f of this.fireflies) {
        const sx = f.x - camX;
        if (sx < -20 || sx > this.viewW + 20) continue;
        const sy = this._depthToScreenY(f.depth) - 35;
        const a = 0.28 + 0.58 * Math.abs(Math.sin(this.elapsedTime * f.spd + f.phase));
        ctx.fillStyle = `rgba(190, 242, 100, ${a})`;
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
    }

    // 6. 근경 덩굴 실루엣 패럴랙스 (1.28x 속도)
    ctx.fillStyle = 'rgba(4, 14, 8, 0.72)';
    for (let i = 0; i < 6; i++) {
      const vx = ((i * 580 - camX * 1.28) % (this.viewW + 400) + (this.viewW + 400)) % (this.viewW + 400) - 200;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.quadraticCurveTo(vx + 24, 55, vx + 8, 115);
      ctx.quadraticCurveTo(vx - 10, 55, vx + 16, 0);
      ctx.fill();
    }

    // 7. 화면 공간 재난 이펙트 (폭우 / 독충 / 번개 / 피격)
    if (this.squallIntensity > 0.02) {
      ctx.fillStyle = `rgba(4, 15, 22, ${0.46 * this.squallIntensity})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.strokeStyle = `rgba(186, 230, 253, ${0.58 * this.squallIntensity})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (const r of this.rainDrops) {
        const rx = ((r.x + this.elapsedTime * 0.35 * r.spd) % 1) * this.viewW;
        const ry = ((r.y + this.elapsedTime * 1.45 * r.spd) % 1) * this.viewH;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 9, ry + r.len);
      }
      ctx.stroke();
    }

    if (this.swarmIntensity > 0.02) {
      ctx.fillStyle = `rgba(20, 8, 28, ${0.28 * this.swarmIntensity})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
      ctx.fillStyle = `rgba(15, 15, 15, ${0.85 * this.swarmIntensity})`;
      for (const bug of this.swarmBugs) {
        const ang = bug.angle + this.elapsedTime * bug.spd;
        const bx = this.viewW / 2 + Math.cos(ang) * bug.dist;
        const by = this.viewH / 2 + Math.sin(ang * 1.3) * (bug.dist * 0.68);
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      }
    }

    if (this.lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(224, 242, 254, ${this.lightningFlash * 0.55})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    if (this.damageFlash > 0.01) {
      ctx.fillStyle = `rgba(220, 38, 38, ${this.damageFlash * 0.45})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }

    this._drawObjectiveArrow(camX);
    this._renderFrame = (this._renderFrame || 0) + 1;
    if (this._renderFrame % 8 === 1) {
      this._renderMinimap();
    }
  }

  _drawObjectiveArrow(camX) {
    const { target, label } = this._getObjective();
    if (!target) return;

    const px = this.player.x - camX;
    const py = this._depthToScreenY(this.player.depth) - 36;
    const tx = target.x - camX;
    const ty = this._depthToScreenY(target.depth) - 24;
    const dx = tx - px;
    const dy = ty - py;
    const dist = Math.hypot(dx, dy);
    if (dist < 115) return;

    const ang = Math.atan2(dy, dx);
    const orbitR = 68;
    const ax = px + Math.cos(ang) * orbitR;
    const ay = py + Math.sin(ang) * orbitR;

    const ctx = this.ctx;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-9, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    this._drawWorldBadge(label, 0, -20, '#facc15');
    ctx.restore();
  }

  _renderMinimap() {
    const m = this.mctx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    const sx = w / WORLD_W;
    const mapY = (d) => 20 + d * (h - 24);

    m.clearRect(0, 0, w, h);
    m.fillStyle = '#0a1f12';
    m.fillRect(0, 0, w, h);

    // 강
    m.fillStyle = '#0e7490';
    m.fillRect(0, 0, w, 17);

    // 늪지대
    m.fillStyle = 'rgba(120, 113, 108, 0.7)';
    for (const s of this.swamps) {
      m.beginPath();
      m.arc(s.x * sx, mapY(s.depth), 3.2, 0, Math.PI * 2);
      m.fill();
    }

    // 대나무 숲
    m.fillStyle = 'rgba(22, 101, 52, 0.85)';
    for (const b of this.bamboos) {
      m.fillRect(b.x * sx - 1.5, mapY(b.depth) - 1.5, 3, 3);
    }

    // 열대 과일 & 치료 약초
    m.fillStyle = '#fb923c';
    for (const t of this.fruitTrees) {
      if (t.cooldown <= 0) m.fillRect(t.x * sx - 1.5, mapY(t.depth) - 1.5, 3, 3);
    }
    m.fillStyle = '#4ade80';
    for (const hb of this.herbs) {
      if (hb.cooldown <= 0) m.fillRect(hb.x * sx - 1.5, mapY(hb.depth) - 1.5, 3, 3);
    }

    // 대나무 재료 상자
    if (this.missions.stage === 1) {
      m.fillStyle = '#facc15';
      for (const wd of this.woods) {
        if (!wd.collected) m.fillRect(wd.x * sx - 2.5, mapY(wd.depth) - 2.5, 5, 5);
      }
    }

    // 쉼터 & 선착장
    m.fillStyle = this.missions.shelterBuilt ? '#f97316' : '#34d399';
    m.beginPath();
    m.arc(this.shelterZone.x * sx, mapY(this.shelterZone.depth), 4.2, 0, Math.PI * 2);
    m.fill();

    m.fillStyle = '#38bdf8';
    m.fillRect(this.raftDock.x * sx - 4, 14, 8, 6);

    // 뗏목 부품
    const partsActive = this.missions.stage === 3;
    m.fillStyle = partsActive ? '#facc15' : 'rgba(148, 163, 184, 0.35)';
    const partR = partsActive ? 3.8 : 2.2;
    for (const part of this.parts) {
      if (!part.collected) {
        m.beginPath();
        m.arc(part.x * sx, mapY(part.depth), partR, 0, Math.PI * 2);
        m.fill();
      }
    }

    // 재규어 (위험 표시)
    m.fillStyle = '#ef4444';
    for (const j of this.jaguars) {
      m.beginPath();
      m.arc(j.x * sx, mapY(j.depth), 2.6, 0, Math.PI * 2);
      m.fill();
    }

    // 플레이어
    m.fillStyle = '#ffffff';
    m.beginPath();
    m.arc(this.player.x * sx, mapY(this.player.depth), 4, 0, Math.PI * 2);
    m.fill();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RainforestSurvivalGame();
});
