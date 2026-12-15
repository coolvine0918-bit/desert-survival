import { loadAssets } from './assets.js';
import { SoundEngine } from './audio.js';
import { InputManager } from './input.js';
import { MissionManager } from './missions.js';
import { SNOW_QUIZZES } from './quizzes.js';
import { bindStudentInput, submitSurvivalResult } from '../../shared/sheet-logger.js';
import { createGuide, drawGuideMarker, drawInteractPrompt } from '../../shared/guide.js';

const GUIDE_STEPS = [
  {
    icon: '🪵', short: '재료 5개', title: '방한 재료 5개 모으기',
    desc: '<b>▼ 여기!</b> 표시가 뜬 <b>🪵 방한 재료 상자</b>로 가서 <b>화면을 터치</b>하세요.<br/>퀴즈를 맞히면 재료 1개를 얻어요. (5개 필요)',
    hint: '🪵 방한 재료 상자 가까이 가서 화면을 터치! 파란 화살표를 따라가세요.'
  },
  {
    icon: '🛖', short: '이글루', title: '이글루 세우기',
    desc: '재료를 다 모았어요! 캠프 가운데 <b>점선 구역</b>으로 가서 <b>화면을 터치</b>해 이글루를 세우세요.',
    hint: '🛖 캠프 가운데 점선 구역으로 가서 화면을 터치하세요!'
  },
  {
    icon: '📡', short: '부품 5개', title: '무전 기지 부품 5개 찾기',
    desc: '설원 곳곳에 <b>노란 원이 빛나는 📡 부품 상자</b>가 있어요.<br/>화살표를 따라가서 <b>터치</b>로 퀴즈를 푸세요.',
    hint: '📡 노란 원이 빛나는 부품 상자를 찾으세요! 화살표가 가장 가까운 부품을 가리켜요.'
  },
  {
    icon: '🔧', short: '기지 가동', title: '무전 기지 가동하기',
    desc: '부품을 다 모았어요! 맵 <b>맨 위쪽 가운데 📡 극지 무전 기지</b>로 가서 <b>화면을 터치</b>하세요.',
    hint: '📡 맵 맨 위쪽 가운데 무전 기지 앞에서 화면을 터치하세요!'
  },
  {
    icon: '🚁', short: '10초', title: '10초 버티기!',
    desc: '구조 헬기가 오고 있어요! <b>🛖 이글루 안</b>으로 들어가 눈보라를 <b>10초</b> 버티세요.',
    hint: '🛖 이글루 안으로 들어가서 버티세요!'
  }
];

const WORLD_W = 3200;
const GROUND_TOP_RATIO = 0.44;
const GROUND_BOTTOM_RATIO = 0.94;

class SnowSurvivalGame {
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

    this.state = 'loading';
    this.lastTime = 0;
    this.elapsedTime = 0;
    this.blizzardIntensity = 0;
    this.freezeIntensity = 0;
    this.damageFlash = 0;
    this.footsteps = [];
    this.stepAccum = 0;
    this.quizDeck = [];
    this.quizIndex = 0;
    this.quizCombo = 0;
    this.firstTryCount = 0;
    this.resourceQuizCount = 0;

    const isTouch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    this._isTouch = isTouch;
    this.snowFlakes = Array.from({ length: isTouch ? 55 : 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.5 + Math.random() * 2.6,
      spd: 0.7 + Math.random() * 1.1
    }));

    this.ui = {
      dangerVignette: document.getElementById('danger-vignette'),
      hpVal: document.getElementById('hp-val'),
      hpBar: document.getElementById('hp-bar'),
      warmthVal: document.getElementById('warmth-val'),
      warmthBar: document.getElementById('warmth-bar'),
      foodVal: document.getElementById('food-val'),
      foodBar: document.getElementById('food-bar'),
      missionStage: document.getElementById('mission-stage'),
      missionDesc: document.getElementById('mission-desc'),
      invFood: document.getElementById('inv-food').querySelector('b'),
      invHeat: document.getElementById('inv-heat').querySelector('b'),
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
      btnFoodCount: document.getElementById('btn-food-count'),
      btnHeat: document.getElementById('btn-heat'),
      btnHeatCount: document.getElementById('btn-heat-count'),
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
      onInteract: () => { this.sound.unlock(); this.handleInteract(); },
      onEat: () => { this.sound.unlock(); this.handleEat(); },
      onHeat: () => { this.sound.unlock(); this.handleHeat(); }
    });

    this.guide = createGuide({
      accent: '#7dd3fc',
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
    bindAction(this.ui.btnHeat, () => this.handleHeat());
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
    if (this.assets && (this.assets.snowBg || this.assets.bgFar)) {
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
    this.blizzardIntensity = 0;
    this.freezeIntensity = 0;
    this.damageFlash = 0;
    this.footsteps = [];
    this.stepAccum = 0;

    this.quizDeck = [...SNOW_QUIZZES].sort(() => Math.random() - 0.5);
    this.quizIndex = 0;
    this.quizCombo = 0;
    this.firstTryCount = 0;
    this.resourceQuizCount = 0;

    this.player = {
      x: 1600,
      depth: 0.56,
      vx: 0,
      vDepth: 0,
      speed: 280,
      hp: 100,
      warmth: 100,
      food: 100,
      rations: 1,
      heatPacks: 1,
      wood: 0,
      parts: 0,
      facing: 1,
      walkPhase: 0,
      moving: false,
      hitCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0
    };

    this.shelterZone = { x: 1600, depth: 0.44 };
    this.commBase = { x: 1600, depth: 0.12, active: false };

    this.woods = [
      { id: 1, x: 1460, depth: 0.66, collected: false },
      { id: 2, x: 2050, depth: 0.54, collected: false },
      { id: 3, x: 760, depth: 0.68, collected: false },
      { id: 4, x: 2420, depth: 0.62, collected: false },
      { id: 5, x: 420, depth: 0.34, collected: false },
      { id: 6, x: 2780, depth: 0.42, collected: false }
    ];

    this.parts = [
      { id: 1, name: '무전 안테나', x: 340, depth: 0.72, collected: false },
      { id: 2, name: '저온 배터리', x: 2860, depth: 0.74, collected: false },
      { id: 3, name: '열선 회로', x: 2640, depth: 0.24, collected: false },
      { id: 4, name: '조난 신호탄', x: 1180, depth: 0.22, collected: false },
      { id: 5, name: '풍력 발전기', x: 1580, depth: 0.84, collected: false }
    ];

    this.caches = [
      { x: 920, depth: 0.26, cooldown: 0 },
      { x: 2220, depth: 0.28, cooldown: 0 },
      { x: 520, depth: 0.64, cooldown: 0 },
      { x: 2560, depth: 0.66, cooldown: 0 },
      { x: 1420, depth: 0.78, cooldown: 0 },
      { x: 220, depth: 0.28, cooldown: 0 },
      { x: 1840, depth: 0.70, cooldown: 0 },
      { x: 2920, depth: 0.30, cooldown: 0 },
      { x: 1040, depth: 0.84, cooldown: 0 },
      { x: 2120, depth: 0.44, cooldown: 0 }
    ];

    this.iceZones = [
      { x: 680, depth: 0.56, radiusX: 88 },
      { x: 2280, depth: 0.58, radiusX: 90 },
      { x: 1240, depth: 0.76, radiusX: 84 },
      { x: 1960, depth: 0.76, radiusX: 86 },
      { x: 2740, depth: 0.44, radiusX: 82 },
      { x: 380, depth: 0.68, radiusX: 80 },
      { x: 960, depth: 0.40, radiusX: 78 }
    ];

    this.pines = [
      { x: 300, depth: 0.22 }, { x: 890, depth: 0.66 }, { x: 1020, depth: 0.24 },
      { x: 1980, depth: 0.26 }, { x: 2360, depth: 0.28 }, { x: 3020, depth: 0.58 },
      { x: 240, depth: 0.48 }, { x: 1740, depth: 0.78 }, { x: 1460, depth: 0.28 },
      { x: 160, depth: 0.78 }, { x: 580, depth: 0.42 }, { x: 640, depth: 0.88 },
      { x: 1060, depth: 0.60 }, { x: 1320, depth: 0.52 }, { x: 1740, depth: 0.66 },
      { x: 1920, depth: 0.46 }, { x: 2180, depth: 0.22 }, { x: 2290, depth: 0.76 },
      { x: 2540, depth: 0.44 }, { x: 2700, depth: 0.86 }
    ];

    this.bears = [
      { x: 540, depth: 0.66, homeX: 540, homeDepth: 0.66, angle: 0, facing: 1, speed: 120, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 2580, depth: 0.64, homeX: 2580, homeDepth: 0.64, angle: 2, facing: -1, speed: 124, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 2240, depth: 0.32, homeX: 2240, homeDepth: 0.32, angle: 4, facing: 1, speed: 120, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 960, depth: 0.76, homeX: 960, homeDepth: 0.76, angle: 1.2, facing: 1, speed: 118, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 },
      { x: 1940, depth: 0.40, homeX: 1940, homeDepth: 0.40, angle: 3.5, facing: -1, speed: 122, aiState: 'patrol', aiTimer: 0, lungeVX: 0, lungeVD: 0 }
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
    this.sound.setBlizzardLevel(0);
    this.sound.setBgmDucking(false);
    this.guide.reset();
    this.guide.update(0, this._getGuideInfo());
    this._render();
  }

  pauseGame() {
    this.state = 'paused';
    this.sound.setBlizzardLevel(0);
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
    this.sound.setBlizzardLevel(0);
    this.sound.setBgmDucking(true);

    this.ui.quizProgress.textContent = `한대 기후 퀴즈 ${this.quizIndex + 1} / ${this.quizDeck.length}`;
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
          this.sound.playWarm();
          this.quizIndex += 1;
          if (!hadWrongAttempt) {
            this.quizCombo += 1;
            this.firstTryCount += 1;
            this.player.hp = Math.min(100, this.player.hp + 8);
            this.player.warmth = Math.min(100, this.player.warmth + 10);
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
              this._showToast(`🔥 ${this.quizCombo}연속 원샷 정답! 보너스 체력·체온 회복!`);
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
    this.sound.setBlizzardLevel(0);
    this.sound.setBgmDucking(true);

    if (victory) {
      this.sound.playVictory();
      this.ui.endHeroMedia.style.backgroundImage = "url('assets/ui-victory.jpg')";
      this.ui.endTag.textContent = 'MISSION COMPLETE';
      this.ui.endTitle.textContent = '극지 탈출 성공!';
      this.ui.endDesc.textContent = '거센 극지 눈보라를 버텨내고 구조 헬기 호출에 성공했습니다!';
    } else {
      this.sound.playGameOver();
      this.ui.endHeroMedia.style.backgroundImage = "url('assets/ui-defeat.jpg')";
      this.ui.endTag.textContent = 'MISSION FAILED';
      this.ui.endTitle.textContent = '생존 실패';
      this.ui.endDesc.textContent = reason || '혹한과 저체온증으로 쓰러졌습니다.';
    }

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    let grade = 'C';
    let titleText = '재도전 필요';
    if (victory) {
      if (this.firstTryCount >= 5 && this.player.hp >= 80 && this.elapsedTime <= 180) {
        grade = 'S+';
        titleText = '🏆 전설의 극지 마스터';
      } else if (this.firstTryCount >= 4 && this.player.hp >= 65) {
        grade = 'S';
        titleText = '🌟 일급 생존 전문가';
      } else if (this.player.hp >= 40) {
        grade = 'A';
        titleText = '🎖️ 우수 극지 탐험가';
      } else {
        grade = 'B';
        titleText = '🧭 설원 생존 완주자';
      }
    }

    this.ui.endStats.innerHTML = `
      <div class="end-stat-box"><div class="label">생존 등급</div><div class="val">${grade} · ${titleText}</div></div>
      <div class="end-stat-box"><div class="label">생존 시간</div><div class="val">${mins}:${secs}</div></div>
      <div class="end-stat-box"><div class="label">원샷 퀴즈</div><div class="val">${this.firstTryCount}/${this.quizIndex}</div></div>
    `;

    submitSurvivalResult({
      episode: 'EP.3 설원 생존',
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
    if (this.player.rations <= 0) {
      this._showToast('남은 비상식량이 없습니다! 보온·식량 보급함을 찾으세요.');
      return;
    }
    this.player.rations -= 1;
    this.player.food = Math.min(100, this.player.food + 40);
    this.player.hp = Math.min(100, this.player.hp + 8);
    this.sound.playEat();
    this._showToast('🍖 비상식량을 먹어 식량(+40)과 체력(+8)을 회복했습니다!');
    this._updateHud();
  }

  handleHeat() {
    if (this.state !== 'playing') return;
    if (this.player.heatPacks <= 0) {
      this._showToast('남은 손난로(보온팩)가 없습니다! 보급함을 찾으세요.');
      return;
    }
    this.player.heatPacks -= 1;
    this.player.warmth = Math.min(100, this.player.warmth + 45);
    this.player.hp = Math.min(100, this.player.hp + 10);
    this.sound.playWarm();
    this._showToast('🔥 보온팩으로 체온(+45)을 빠르게 회복했습니다!');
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
      return { type: 'build_shelter', label: '이글루 건설' };
    }
    if (this.missions.stage === 4 && this._dist25D(p.x, p.depth, this.commBase.x, this.commBase.depth) < 115) {
      return { type: 'activate_base', label: '기지 가동' };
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
          return { type: 'locked', label: '🔒 이글루 먼저', msg: '🔒 부품은 STEP 3에서 모아요! 먼저 재료 5개로 이글루를 세우세요.' };
        }
        return { type: 'part', obj: part, label: '퀴즈 · 부품' };
      }
    }

    for (const c of this.caches) {
      if (c.cooldown <= 0 && this._dist25D(p.x, p.depth, c.x, c.depth) < 90) {
        return { type: 'cache', obj: c, label: '보급함 열기' };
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
      this._openQuiz('🪵 방한 재료 +1 & 체온 +10', () => {
        target.obj.collected = true;
        this.player.wood += 1;
        this.player.warmth = Math.min(100, this.player.warmth + 10);
        this.missions.onCollectWood();
        this.sound.playCollect();
        this._showToast(
          this.missions.stage === 2
            ? '재료 5개 확보 완료! 캠프 중앙에 이글루를 세우세요!'
            : `🪵 퀴즈 정답! 재료 확보 (${this.missions.woodCollected}/${this.missions.woodRequired})`
        );
      });
    } else if (target.type === 'build_shelter') {
      this.missions.onBuildShelter();
      this.sound.playBuild();
      this._showToast('🛖 이글루 & 모닥불 완성! 눈보라와 한파를 피할 수 있습니다.');
    } else if (target.type === 'part') {
      this._openQuiz(`📡 ${target.obj.name} & 체력 +10`, () => {
        target.obj.collected = true;
        this.player.parts += 1;
        this.player.hp = Math.min(100, this.player.hp + 10);
        this.missions.onCollectPart();
        this.sound.playCollect();
        this._showToast(
          this.missions.stage === 4
            ? `📡 ${target.obj.name} 회수! 북쪽 무전 기지로 이동하세요!`
            : `📡 퀴즈 정답! ${target.obj.name} 회수 (${this.missions.partsCollected}/5)`
        );
      });
    } else if (target.type === 'activate_base') {
      this.commBase.active = true;
      this.missions.onActivateBase();
      this.sound.playBuild();
      this._showToast('📡 구조 신호 발신 시작! 최종 눈보라를 10초 버티면 헬기가 도착합니다!');
    } else if (target.type === 'cache') {
      target.obj.cooldown = 26;
      this.player.rations += 1;
      this.player.heatPacks += 1;
      this.sound.playCollect();
      this._showToast('🍖🔥 비상식량 +1 & 손난로 +1 획득!');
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

    for (const c of this.caches) c.cooldown = Math.max(0, c.cooldown - dt);
    for (let i = this.footsteps.length - 1; i >= 0; i--) {
      this.footsteps[i].life -= dt * 1.3;
      if (this.footsteps[i].life <= 0) this.footsteps.splice(i, 1);
    }

    const event = this.missions.updateDisaster(dt);
    if (event === 'victory') {
      this._endGame(true);
      return;
    } else if (event === 'blizzard_warning') {
      this.sound.playAlert();
      this._showToast('🌨️ 극지 눈보라가 다가옵니다! 이글루로 대피하세요!');
    } else if (event === 'freeze_warning') {
      this.sound.playAlert();
      this._showToast('🥶 극한 한파 경보! 모닥불(이글루) 옆에서 체온을 유지하세요!');
    }

    const blizzardActive = this.missions.disasterType === 'blizzard' && this.missions.disasterState === 'active';
    const freezeActive = this.missions.disasterType === 'freeze' && this.missions.disasterState === 'active';

    this.blizzardIntensity += ((blizzardActive ? 1 : 0) - this.blizzardIntensity) * Math.min(1, dt * 2.5);
    this.freezeIntensity += ((freezeActive ? 1 : 0) - this.freezeIntensity) * Math.min(1, dt * 2.5);

    this.sound.setBlizzardLevel(Math.max(this.blizzardIntensity, this.freezeIntensity * 0.55));
    this.sound.setBgmDucking(this.blizzardIntensity > 0.35 || this.freezeIntensity > 0.35);

    let onIce = false;
    for (const ice of this.iceZones) {
      if (this._dist25D(p.x, p.depth, ice.x, ice.depth) < ice.radiusX) {
        onIce = true;
        break;
      }
    }

    const inShelter = this.missions.shelterBuilt &&
      this._dist25D(p.x, p.depth, this.shelterZone.x, this.shelterZone.depth) < 105;

    const vec = this.input.getVector();
    let spd = p.speed;
    if (onIce) spd *= 0.6;
    if (blizzardActive && !inShelter) spd *= 0.76;
    if (p.food < 15) spd *= 0.75;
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

    for (const tree of this.pines) {
      const dx = p.x - tree.x;
      const dy = (p.depth - tree.depth) * 320;
      const dist = Math.hypot(dx, dy);
      if (dist < 56 && dist > 0.001) {
        const push = 56 - dist;
        p.x += (dx / dist) * push;
        p.depth = Math.max(0.05, Math.min(0.94, p.depth + ((dy / dist) * push) / 320));
      }
    }

    p.food = Math.max(0, p.food - (p.moving ? 1.35 : 0.55) * dt);

    if (inShelter) {
      p.warmth = Math.min(100, p.warmth + 10.5 * dt);
      p.hp = Math.min(100, p.hp + 1.8 * dt);
    } else {
      let coldLoss = 0.85;
      if (blizzardActive) coldLoss += 5.4;
      if (freezeActive) coldLoss += 6.6;
      if (onIce) coldLoss += 4.2;
      p.warmth = Math.max(0, p.warmth - coldLoss * dt);
    }

    if (p.warmth <= 15) p.hp -= 4.2 * dt;
    if (p.food <= 0) p.hp -= 3.2 * dt;

    for (const b of this.bears) {
      const dPlayer = this._dist25D(p.x, p.depth, b.x, b.depth);
      const prevX = b.x;

      if (b.aiState === 'telegraph') {
        b.aiTimer -= dt;
        b.facing = p.x >= b.x ? 1 : -1;
        if (b.aiTimer <= 0) {
          const dx = p.x - b.x;
          const dy = (p.depth - b.depth) * 320;
          const len = Math.max(1, Math.hypot(dx, dy));
          b.lungeVX = (dx / len) * 430;
          b.lungeVD = ((dy / len) * 430) / 320;
          b.aiState = 'lunge';
          b.aiTimer = 0.42;
        }
      } else if (b.aiState === 'lunge') {
        b.aiTimer -= dt;
        b.x = Math.max(55, Math.min(WORLD_W - 55, b.x + b.lungeVX * dt));
        b.depth = Math.max(0.08, Math.min(0.92, b.depth + b.lungeVD * dt));
        if (b.aiTimer <= 0) {
          b.aiState = 'recover';
          b.aiTimer = 1.0;
        }
      } else if (b.aiState === 'recover') {
        b.aiTimer -= dt;
        if (b.aiTimer <= 0) b.aiState = 'patrol';
      } else {
        if (dPlayer < 240 && !inShelter) {
          b.aiState = 'telegraph';
          b.aiTimer = 0.72;
          this.sound.playAlert();
        } else {
          b.angle += dt * 0.85;
          const tx = b.homeX + Math.cos(b.angle) * 150;
          const td = b.homeDepth + Math.sin(b.angle) * 0.14;
          b.x += (tx - b.x) * Math.min(1, dt * 1.6);
          b.depth += (td - b.depth) * Math.min(1, dt * 1.6);
        }
      }

      if (Math.abs(b.x - prevX) > 0.2) b.facing = b.x >= prevX ? 1 : -1;

      if (dPlayer < 52 && p.hitCooldown <= 0 && p.dashTimer <= 0 && !inShelter) {
        p.hp -= 20;
        p.warmth = Math.max(0, p.warmth - 8);
        p.hitCooldown = 1.4;
        this.damageFlash = 0.85;
        this.sound.playHit();
        this._showToast('🐻‍❄️ 북극곰에게 공격당했습니다! (체력 -20)');
      }
    }

    if (p.hp <= 0) {
      p.hp = 0;
      this._updateHud();
      this._endGame(false, p.warmth <= 15 ? '저체온증으로 쓰러졌습니다.' : '체력이 모두 소진되었습니다.');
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
      case 1: return { target: nearest(this.woods), label: '🪵 재료', text: `🪵 방한 재료 상자에서 퀴즈 풀기 (${m.woodCollected}/${m.woodRequired})` };
      case 2: return { target: this.shelterZone, label: '⛺ 이글루', text: '🛖 캠프 가운데 점선 구역에서 화면 터치 → 이글루 세우기' };
      case 3: {
        const t = nearest(this.parts);
        return { target: t, label: t ? `📡 ${t.name}` : '📡 부품', text: `📡 노란 원이 빛나는 부품 상자 찾기 (${m.partsCollected}/${m.partsRequired})` };
      }
      case 4: return { target: this.commBase, label: '📡 무전 기지', text: '📡 맵 맨 위 \'극지 무전 기지\'에서 화면 터치 → 기지 가동' };
      case 5: return { target: this.shelterZone, label: '⛺ 이글루', text: `🛖 이글루 안에서 ${Math.ceil(m.finalHoldTimer)}초만 버티기!` };
      default: return { target: null, label: '', text: '🚁 구조 성공!' };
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
    const warmth = Math.max(0, Math.round(p.warmth));
    const food = Math.max(0, Math.round(p.food));

    this._setText('hpVal', this.ui.hpVal, hp);
    this._setWidth('hpBar', this.ui.hpBar, hp);
    this._setText('warmthVal', this.ui.warmthVal, warmth);
    this._setWidth('warmthBar', this.ui.warmthBar, warmth);
    this._setText('foodVal', this.ui.foodVal, food);
    this._setWidth('foodBar', this.ui.foodBar, food);

    this._setText('invFood', this.ui.invFood, p.rations);
    this._setText('btnFoodCount', this.ui.btnFoodCount, p.rations);
    this._setText('invHeat', this.ui.invHeat, p.heatPacks);
    this._setText('btnHeatCount', this.ui.btnHeatCount, p.heatPacks);
    this._setText('invWood', this.ui.invWood, p.wood);
    this._setText('invParts', this.ui.invParts, `${p.parts}/5`);

    const hud = this.missions.getHudInfo();
    this._setText('missionStage', this.ui.missionStage, hud.badge);
    this._setText('missionDesc', this.ui.missionDesc, hud.text);

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    this._setText('timer', this.ui.surviveTimer, `${mins}:${secs}`);

    const nearest = this._getNearestInteractable();
    this._setText('interactLabel', this.ui.interactLabel, nearest ? nearest.label : '탐색 / 채집');

    const danger = hp <= 32 || warmth <= 25 || this.blizzardIntensity > 0.4 || this.freezeIntensity > 0.4;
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
      const isFreeze = dType === 'freeze';
      if (this._hudCache.freezeMode !== isFreeze) {
        this._hudCache.freezeMode = isFreeze;
        this.ui.alertBanner.classList.toggle('freeze-mode', isFreeze);
      }
      this._setText('alertIcon', this.ui.alertIcon, dType === 'blizzard' ? '🌨️' : '🥶');
      let alertMsg;
      if (dType === 'blizzard') {
        alertMsg = dState === 'warning'
          ? '극지 눈보라 접근 중! 이글루로 대피하세요!'
          : '거센 눈보라 강타 중! 이글루 밖은 급속 냉각!';
      } else {
        alertMsg = dState === 'warning'
          ? '극한 한파 경보! 모닥불 옆으로 피하세요!'
          : '혹한파 진행 중! 체온이 급격히 떨어집니다!';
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
    if (!this.groundTile && this.assets.snowBg) {
      this.groundTile = this._buildGroundTile(this.assets.snowBg);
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

        // 중경 빙하 수평선 안개를 원경 스트립 하단에 사전 베이킹
        const iceTopInStrip = Math.max(0, Math.floor(horizonY - 40));
        const iceHorizonGrad = g.createLinearGradient(0, iceTopInStrip, 0, stripH);
        iceHorizonGrad.addColorStop(0, 'rgba(186, 230, 253, 0.1)');
        iceHorizonGrad.addColorStop(0.6, 'rgba(125, 211, 252, 0.45)');
        iceHorizonGrad.addColorStop(1, 'rgba(226, 232, 240, 0.85)');
        g.fillStyle = iceHorizonGrad;
        g.fillRect(0, iceTopInStrip, c.width, stripH - iceTopInStrip);

        this.parallaxStrip = c;
      }
    }

    const mistGrad = this.ctx.createLinearGradient(0, horizonY, 0, horizonY + 75);
    mistGrad.addColorStop(0, 'rgba(203, 213, 225, 0.72)');
    mistGrad.addColorStop(1, 'rgba(203, 213, 225, 0)');
    this._mistGrad = mistGrad;

    if (!this._shelterGlow) {
      const gc = document.createElement('canvas');
      gc.width = 128;
      gc.height = 128;
      const gg = gc.getContext('2d');
      const glow = gg.createRadialGradient(64, 64, 4, 64, 64, 64);
      glow.addColorStop(0, 'rgba(251, 146, 60, 0.45)');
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

  _drawWorldBadge(text, x, y, color = '#f0f9ff') {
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
      g.fillStyle = 'rgba(7, 17, 30, 0.85)';
      g.strokeStyle = 'rgba(125, 211, 252, 0.25)';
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
  }

  _render() {
    const ctx = this.ctx;
    const camX = Math.max(0, Math.min(WORLD_W - this.viewW, this.player.x - this.viewW / 2));
    const horizonY = this.viewH * GROUND_TOP_RATIO;
    const horizonYi = Math.floor(horizonY);
    const inViewX = (x, pad = 200) => x + pad >= camX && x - pad <= camX + this.viewW;

    // 1. 원경 극지 설산 + 오로라 패럴랙스 + 빙하 수평선 안개 (사전 베이킹)
    this._drawParallaxMirrored(camX * 0.22, 0);

    // 2. 근경 2.5D 설원 바닥 (사전 축소 정수 좌표 타일링)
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
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(0, horizonYi, this.viewW, this.viewH - horizonYi);
    }

    ctx.fillStyle = this._mistGrad || 'rgba(203, 213, 225, 0.36)';
    ctx.fillRect(0, horizonYi, this.viewW, 75);

    // 눈 위 발자국
    for (const fs of this.footsteps) {
      if (!inViewX(fs.x, 40)) continue;
      const sx = fs.x - camX;
      const sy = this._depthToScreenY(fs.depth);
      const sc = this._depthScale(fs.depth);
      ctx.fillStyle = `rgba(71, 85, 105, ${0.38 * fs.life})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 10 * sc, 4 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. 2.5D 깊이 정렬 엔티티
    const renderList = [];

    for (const ice of this.iceZones) {
      if (!inViewX(ice.x)) continue;
      renderList.push({
        depth: ice.depth - 0.02,
        draw: (sc) => {
          const sx = ice.x - camX;
          const sy = this._depthToScreenY(ice.depth);
          ctx.save();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 68 * sc, 24 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          this._drawWorldBadge('🧊 살얼음 주의', sx, sy - 24 * sc, '#7dd3fc');
        }
      });
    }

    if (inViewX(this.commBase.x)) {
      renderList.push({
        depth: this.commBase.depth,
        draw: (sc) => {
          const sx = this.commBase.x - camX;
          const sy = this._depthToScreenY(this.commBase.depth);
          if (this.assets.commBase) ctx.drawImage(this.assets.commBase, sx - 85 * sc, sy - 135 * sc, 170 * sc, 150 * sc);
          this._drawWorldBadge('📡 극지 무전 기지', sx, sy - 138 * sc, '#7dd3fc');
          if (this.missions.stage === 4) drawGuideMarker(ctx, sx, sy - 158 * sc, this.elapsedTime, '#facc15', '여기를 터치!');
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
              const r = 145 * sc;
              ctx.drawImage(this._shelterGlow, sx - r, sy - 20 * sc - r, r * 2, r * 2);
            }
            if (this.assets.shelter) ctx.drawImage(this.assets.shelter, sx - 92 * sc, sy - 125 * sc, 184 * sc, 150 * sc);
            this._drawWorldBadge('🔥 이글루 대피소', sx, sy - 128 * sc, '#fed7aa');
            if (this.missions.stage === 5) drawGuideMarker(ctx, sx, sy - 148 * sc, this.elapsedTime, '#fb923c', '여기로 대피!');
          } else {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 3;
            ctx.setLineDash([10, 8]);
            ctx.beginPath();
            ctx.ellipse(sx, sy, 80 * sc, 30 * sc, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
            ctx.fill();
            ctx.restore();
            this._drawWorldBadge('⛺ 이글루 설치 구역', sx, sy - 34 * sc, '#bae6fd');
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
          this._drawWorldBadge('🪵 방한 재료', sx, sy - 58 * sc, '#fde68a');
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
            this._drawWorldBadge(`📡 ${part.name}`, sx, sy - 64 * sc, '#facc15');
            drawGuideMarker(ctx, sx, sy - 84 * sc, this.elapsedTime);
          } else {
            this._drawWorldBadge(`🔒 ${part.name} (STEP 3)`, sx, sy - 64 * sc, '#94a3b8');
          }
        }
      });
    }

    for (const c of this.caches) {
      if (!inViewX(c.x)) continue;
      renderList.push({
        depth: c.depth,
        draw: (sc) => {
          const sx = c.x - camX;
          const sy = this._depthToScreenY(c.depth);
          ctx.globalAlpha = c.cooldown > 0 ? 0.45 : 1;
          if (this.assets.foodCrate) ctx.drawImage(this.assets.foodCrate, sx - 34 * sc, sy - 52 * sc, 68 * sc, 60 * sc);
          ctx.globalAlpha = 1;
          if (c.cooldown <= 0) this._drawWorldBadge('🍖 보온·식량함', sx, sy - 55 * sc, '#fdba74');
        }
      });
    }

    for (const tree of this.pines) {
      if (!inViewX(tree.x)) continue;
      renderList.push({
        depth: tree.depth,
        draw: (sc) => {
          const sx = tree.x - camX;
          const sy = this._depthToScreenY(tree.depth);
          if (this.assets.pineTree) ctx.drawImage(this.assets.pineTree, sx - 68 * sc, sy - 135 * sc, 136 * sc, 145 * sc);
        }
      });
    }

    for (const b of this.bears) {
      if (!inViewX(b.x)) continue;
      renderList.push({
        depth: b.depth,
        draw: (sc) => {
          const sx = b.x - camX;
          const sy = this._depthToScreenY(b.depth);
          ctx.save();
          ctx.translate(sx, sy);
          ctx.scale(b.facing, 1);
          if (this.assets.polarBear) ctx.drawImage(this.assets.polarBear, -56 * sc, -84 * sc, 112 * sc, 94 * sc);
          ctx.restore();
          if (b.aiState === 'telegraph' || b.aiState === 'lunge') {
            ctx.save();
            ctx.fillStyle = '#ef4444';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sx, sy - 98 * sc, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 16px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('!', sx, sy - 97 * sc);
            ctx.restore();
          }
        }
      });
    }

    renderList.push({
      depth: this.player.depth,
      draw: (sc) => {
        const p = this.player;
        const sx = p.x - camX;
        const sy = this._depthToScreenY(p.depth);
        const breath = 1 + Math.sin(this.elapsedTime * 2.6) * 0.014;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 24 * sc, 8 * sc, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(sx, sy);
        this._drawAnimatedExplorer(ctx, this.assets.player, 88 * sc, 94 * sc, p.moving, p.walkPhase, p.facing, breath);
        ctx.restore();

        const near = this._getNearestInteractable();
        if (near && this.state === 'playing') {
          const isGoal = ['wood', 'build_shelter', 'part', 'activate_base'].includes(near.type);
          drawInteractPrompt(ctx, sx, sy - 112 * sc, near.label, isGoal);
        }
      }
    });

    renderList.sort((a, b) => a.depth - b.depth);
    for (const item of renderList) {
      item.draw(this._depthScale(item.depth));
    }

    // 5. 눈발 / 블리자드 이펙트 (배치 사각형 렌더링)
    const snowPower = 0.25 + this.blizzardIntensity * 0.75;
    ctx.fillStyle = `rgba(241, 245, 249, ${0.75 * snowPower})`;
    for (const sf of this.snowFlakes) {
      const windPush = this.blizzardIntensity * 1.3;
      const fx = ((sf.x + this.elapsedTime * (0.06 + windPush) * sf.spd) % 1) * this.viewW;
      const fy = ((sf.y + this.elapsedTime * (0.22 + this.blizzardIntensity * 0.5) * sf.spd) % 1) * this.viewH;
      const sz = sf.r * 1.7;
      ctx.fillRect(fx, fy, sz, sz);
    }

    if (this.blizzardIntensity > 0.02) {
      ctx.fillStyle = `rgba(203, 213, 225, ${0.38 * this.blizzardIntensity})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    if (this.freezeIntensity > 0.02) {
      ctx.fillStyle = `rgba(14, 116, 144, ${0.24 * this.freezeIntensity})`;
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
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#07111e';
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
    this._drawWorldBadge(label, 0, -20, '#7dd3fc');
    ctx.restore();
  }

  _renderMinimap() {
    const m = this.mctx;
    const w = this.minimap.width;
    const h = this.minimap.height;
    const sx = w / WORLD_W;
    const mapY = (d) => 20 + d * (h - 24);

    m.clearRect(0, 0, w, h);
    m.fillStyle = '#0f172a';
    m.fillRect(0, 0, w, h);

    m.fillStyle = '#38bdf8';
    m.fillRect(0, 0, w, 16);

    m.fillStyle = 'rgba(125, 211, 252, 0.45)';
    for (const ice of this.iceZones) {
      m.beginPath();
      m.arc(ice.x * sx, mapY(ice.depth), 3.2, 0, Math.PI * 2);
      m.fill();
    }

    m.fillStyle = '#1e3a8a';
    for (const tree of this.pines) {
      m.fillRect(tree.x * sx - 1.5, mapY(tree.depth) - 1.5, 3, 3);
    }

    m.fillStyle = '#fb923c';
    for (const c of this.caches) {
      if (c.cooldown <= 0) m.fillRect(c.x * sx - 1.5, mapY(c.depth) - 1.5, 3, 3);
    }

    if (this.missions.stage === 1) {
      m.fillStyle = '#facc15';
      for (const wd of this.woods) {
        if (!wd.collected) m.fillRect(wd.x * sx - 2.5, mapY(wd.depth) - 2.5, 5, 5);
      }
    }

    m.fillStyle = this.missions.shelterBuilt ? '#f97316' : '#38bdf8';
    m.beginPath();
    m.arc(this.shelterZone.x * sx, mapY(this.shelterZone.depth), 4.2, 0, Math.PI * 2);
    m.fill();

    m.fillStyle = '#7dd3fc';
    m.fillRect(this.commBase.x * sx - 4, 14, 8, 6);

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

    m.fillStyle = '#ef4444';
    for (const b of this.bears) {
      m.beginPath();
      m.arc(b.x * sx, mapY(b.depth), 2.6, 0, Math.PI * 2);
      m.fill();
    }

    m.fillStyle = '#ffffff';
    m.beginPath();
    m.arc(this.player.x * sx, mapY(this.player.depth), 4, 0, Math.PI * 2);
    m.fill();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SnowSurvivalGame();
});
