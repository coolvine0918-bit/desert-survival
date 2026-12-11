import { loadAssets } from './assets.js';
import { InputManager } from './input.js';
import { MissionManager } from './missions.js';

const WORLD_W = 2400;
const WORLD_H = 1800;

class DesertSurvivalGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.minimap = document.getElementById('minimap-canvas');
    this.mctx = this.minimap.getContext('2d');

    this.assets = {};
    this.missions = new MissionManager();

    this.state = 'loading'; // 'loading' | 'menu' | 'playing' | 'paused' | 'ended'
    this.lastTime = 0;
    this.elapsedTime = 0;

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
      invScrap: document.getElementById('inv-scrap').querySelector('b'),
      invParts: document.getElementById('inv-parts').querySelector('b'),
      surviveTimer: document.getElementById('survive-timer'),
      alertBanner: document.getElementById('alert-banner'),
      alertText: document.getElementById('alert-text'),
      alertCountdown: document.getElementById('alert-countdown'),
      toastMsg: document.getElementById('toast-msg'),
      btnInteract: document.getElementById('btn-interact'),
      interactLabel: document.getElementById('interact-label'),
      btnDrink: document.getElementById('btn-drink'),
      btnWaterCount: document.getElementById('btn-water-count'),
      overlay: document.getElementById('overlay-screen'),
      startCard: document.getElementById('start-card'),
      endCard: document.getElementById('end-card'),
      pauseCard: document.getElementById('pause-card'),
      endTag: document.getElementById('end-tag'),
      endTitle: document.getElementById('end-title'),
      endDesc: document.getElementById('end-desc'),
      endStats: document.getElementById('end-stats')
    };

    this.input = new InputManager({
      joystickZone: document.getElementById('joystick-zone'),
      joystickBase: document.getElementById('joystick-base'),
      joystickKnob: document.getElementById('joystick-knob'),
      onInteract: () => this.handleInteract(),
      onDrink: () => this.handleDrink()
    });

    this._bindButtons();
    this._resize();
    window.addEventListener('resize', () => this._resize());

    this._init();
  }

  async _init() {
    this.assets = await loadAssets();
    this.resetWorld();
    this.state = 'menu';
    requestAnimationFrame((t) => this._loop(t));
  }

  _bindButtons() {
    document.getElementById('btn-start').addEventListener('click', () => {
      this.resetWorld();
      this.state = 'playing';
      this.ui.overlay.classList.add('hidden');
      this.ui.startCard.classList.add('hidden');
    });

    document.getElementById('btn-restart').addEventListener('click', () => {
      this.resetWorld();
      this.state = 'playing';
      this.ui.overlay.classList.add('hidden');
      this.ui.endCard.classList.add('hidden');
    });

    document.getElementById('btn-pause').addEventListener('click', () => {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      this.ui.overlay.classList.remove('hidden');
      this.ui.pauseCard.classList.remove('hidden');
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.ui.overlay.classList.add('hidden');
      this.ui.pauseCard.classList.add('hidden');
    });

    document.getElementById('btn-quit').addEventListener('click', () => {
      this.state = 'menu';
      this.ui.pauseCard.classList.add('hidden');
      this.ui.startCard.classList.remove('hidden');
    });

    this.ui.btnInteract.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.handleInteract();
    }, { passive: false });
    this.ui.btnInteract.addEventListener('click', () => this.handleInteract());

    this.ui.btnDrink.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.handleDrink();
    }, { passive: false });
    this.ui.btnDrink.addEventListener('click', () => this.handleDrink());
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resetWorld() {
    this.missions.reset();
    this.elapsedTime = 0;
    this.toastTimer = 0;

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
      scrap: 0,
      parts: 0,
      inShade: false
    };

    this.footprints = [];
    this.stepAccum = 0;

    // 배경 모래 입자 & 모래폭풍 파티클
    this.sandParticles = Array.from({ length: 160 }, () => ({
      x: Math.random() * this.viewW,
      y: Math.random() * this.viewH,
      len: 12 + Math.random() * 28,
      speed: 550 + Math.random() * 650,
      alpha: 0.15 + Math.random() * 0.45
    }));

    this.ambientDust = Array.from({ length: 45 }, () => ({
      x: Math.random() * WORLD_W,
      y: Math.random() * WORLD_H,
      r: 1.5 + Math.random() * 3,
      vx: 15 + Math.random() * 25,
      vy: 4 + Math.random() * 12,
      alpha: 0.12 + Math.random() * 0.2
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

    // 그늘막 재료 상자 (Mission 1)
    this.scrapCrates = [
      { x: this.campSpot.x - 190, y: this.campSpot.y - 120, size: 72, collected: false, label: '천막 천 & 폴대' },
      { x: this.campSpot.x + 210, y: this.campSpot.y + 160, size: 72, collected: false, label: '고정 로프 & 말뚝' }
    ];

    // 통신 부품 3종 (Mission 2)
    this.commParts = [
      { x: 360, y: 340, size: 78, collected: false, name: '배터리 팩', color: '#38bdf8' },
      { x: 2040, y: 360, size: 78, collected: false, name: '안테나 모듈', color: '#fbbf24' },
      { x: 1760, y: 1520, size: 78, collected: false, name: '태양광 패널', color: '#34d399' }
    ];

    this.nearbyTarget = null;
    this._updateHUD();
  }

  showToast(msg, duration = 2.4) {
    this.ui.toastMsg.textContent = msg;
    this.ui.toastMsg.classList.remove('hidden');
    this.toastTimer = duration;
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
    this.showToast('💧 시원한 물을 마셨습니다! (수분 +45, 열기 -28)');
  }

  handleInteract() {
    if (this.state !== 'playing' || !this.nearbyTarget) return;
    const t = this.nearbyTarget;

    if (t.type === 'scrap') {
      t.obj.collected = true;
      this.player.scrap += 1;
      this.missions.onCollectScrap();
      this.showToast(`🔩 ${t.obj.label} 획득! (${this.missions.scrapCollected}/${this.missions.scrapRequired})`);
    } else if (t.type === 'buildShelter') {
      this.missions.onBuildShelter();
      this.showToast('⛺ 그늘막 설치 완료! 이제 열기와 모래폭풍을 피할 수 있습니다.');
    } else if (t.type === 'part') {
      t.obj.collected = true;
      this.player.parts += 1;
      this.missions.onCollectPart();
      this.showToast(`📡 ${t.obj.name} 회수! (${this.missions.partsCollected}/${this.missions.partsRequired})`);
    } else if (t.type === 'tower') {
      this.commTower.active = true;
      this.missions.onActivateTower();
      this.showToast('🚨 구조 신호 송신 시작! 30초간 모래폭풍을 버티세요!');
    } else if (t.type === 'oasis') {
      this.player.water = 100;
      this.player.heat = Math.max(0, this.player.heat - 35);
      this.player.bottles = this.player.maxBottles;
      this.showToast('💧 오아시스에서 수분을 완전히 채우고 물통을 가득 채웠습니다!');
    } else if (t.type === 'cactus') {
      t.obj.cooldown = 25;
      this.player.water = Math.min(100, this.player.water + 22);
      if (this.player.bottles < this.player.maxBottles) {
        this.player.bottles += 1;
        this.showToast('🌵 선인장 수액으로 수분 +22 & 물통 1개 보충!');
      } else {
        this.showToast('🌵 선인장 수액으로 수분 +22 회복!');
      }
    }
  }

  _loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0.016);
    this.lastTime = timestamp;

    if (this.state === 'playing') {
      this._update(dt);
    }
    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _update(dt) {
    this.elapsedTime += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.ui.toastMsg.classList.add('hidden');
      }
    }

    // 선인장 쿨다운
    for (const c of this.cacti) {
      if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);
    }

    // 플레이어 이동
    const vec = this.input.getVector();
    const moveMag = Math.hypot(vec.x, vec.y);
    const stormSlow = this.missions.stormState === 'active' && !this.player.inShade ? 0.72 : 1;

    if (moveMag > 0.05) {
      const spd = this.player.speed * stormSlow;
      this.player.x += vec.x * spd * dt;
      this.player.y += vec.y * spd * dt;
      this.player.angle = Math.atan2(vec.y, vec.x);

      // 바위 충돌 밀어내기 (부드러운 원형 충돌)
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

      // 모래 위 발자국 생성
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

    // 발자국 페이드
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      this.footprints[i].life -= dt;
      if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
    }

    // 그늘 여부 판정 (바위 그늘 + 설치된 그늘막 + 오아시스 야자수 그늘)
    let inShade = false;
    if (this.missions.shelterBuilt && Math.hypot(this.player.x - this.campSpot.x, this.player.y - this.campSpot.y) < this.campSpot.radius) {
      inShade = true;
    }
    for (const r of this.rocks) {
      if (Math.hypot(this.player.x - r.x, this.player.y - r.y) < r.shadeRadius) {
        inShade = true;
        break;
      }
    }
    for (const o of this.oases) {
      if (Math.hypot(this.player.x - o.x, this.player.y - o.y) < o.shadeRadius) {
        inShade = true;
        break;
      }
    }
    this.player.inShade = inShade;

    // 모래폭풍 & 미션 타이머
    const missionOutcome = this.missions.updateStorm(dt);
    if (missionOutcome === 'victory') {
      this._endGame(true);
      return;
    }

    // 생존 게이지 계산
    const stormActive = this.missions.stormState === 'active';
    const waterDrain = (1.35 + (moveMag > 0.1 ? 0.65 : 0) + (stormActive && !inShade ? 1.4 : 0)) * dt;
    this.player.water = Math.max(0, this.player.water - waterDrain);

    if (inShade) {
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
    if (hpDelta === 0 && this.player.water > 45 && this.player.heat < 65) {
      hpDelta += 2.2;
    }
    this.player.hp = Math.max(0, Math.min(100, this.player.hp + hpDelta * dt));

    if (this.player.hp <= 0) {
      this._endGame(false);
      return;
    }

    // 모래 입자 업데이트
    for (const p of this.sandParticles) {
      p.x -= p.speed * dt;
      p.y += p.speed * 0.25 * dt;
      if (p.x < -40 || p.y > this.viewH + 40) {
        p.x = this.viewW + Math.random() * 80;
        p.y = Math.random() * this.viewH - 80;
      }
    }
    for (const d of this.ambientDust) {
      d.x = (d.x + d.vx * dt) % WORLD_W;
      d.y = (d.y + d.vy * dt) % WORLD_H;
    }

    this._findNearbyTarget();
    this._updateHUD();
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

    // 그늘막 재료
    if (this.missions.stage === 1) {
      for (const s of this.scrapCrates) {
        if (!s.collected) check('scrap', s, s.x, s.y, 75, '재료 줍기');
      }
    }
    // 그늘막 설치
    if (this.missions.stage === 2) {
      check('buildShelter', this.campSpot, this.campSpot.x, this.campSpot.y, 90, '그늘막 설치');
    }
    // 통신 부품 3종
    if (this.missions.stage === 3) {
      for (const p of this.commParts) {
        if (!p.collected) check('part', p, p.x, p.y, 78, '부품 회수');
      }
    }
    // 통신탑 가동
    if (this.missions.stage === 4) {
      check('tower', this.commTower, this.commTower.x, this.commTower.y, 95, '통신탑 가동');
    }
    // 오아시스 물 보충
    for (const o of this.oases) {
      check('oasis', o, o.x, o.y, 105, '물 보충');
    }
    // 선인장
    for (const c of this.cacti) {
      if (c.cooldown <= 0) check('cactus', c, c.x, c.y, 72, '선인장 채집');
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

  _updateHUD() {
    const p = this.player;
    this.ui.hpVal.textContent = Math.ceil(p.hp);
    this.ui.hpBar.style.width = `${p.hp}%`;

    this.ui.waterVal.textContent = Math.ceil(p.water);
    this.ui.waterBar.style.width = `${p.water}%`;

    this.ui.heatVal.textContent = Math.ceil(p.heat);
    this.ui.heatBar.style.width = `${p.heat}%`;

    const m = this.missions.getHudInfo();
    this.ui.missionStage.textContent = m.badge;
    this.ui.missionDesc.textContent = m.text;

    this.ui.invWater.textContent = p.bottles;
    this.ui.btnWaterCount.textContent = p.bottles;
    this.ui.invScrap.textContent = `${this.missions.scrapCollected}/${this.missions.scrapRequired}`;
    this.ui.invParts.textContent = `${this.missions.partsCollected}/${this.missions.partsRequired}`;

    const mins = String(Math.floor(this.elapsedTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsedTime % 60)).padStart(2, '0');
    this.ui.surviveTimer.textContent = `${mins}:${secs}`;

    // 모래폭풍 경보 배너
    if (this.missions.stormState === 'warning') {
      this.ui.alertBanner.classList.remove('hidden');
      this.ui.alertText.textContent = '모래폭풍 접근 중! 그늘막이나 바위 뒤로 대피하세요!';
      this.ui.alertCountdown.textContent = `${Math.ceil(this.missions.stormTimer)}s`;
    } else if (this.missions.stormState === 'active') {
      this.ui.alertBanner.classList.remove('hidden');
      if (this.missions.stage === 5) {
        this.ui.alertText.textContent = '최종 모래폭풍! 그늘에서 구조 헬기를 기다리세요!';
        this.ui.alertCountdown.textContent = `${Math.ceil(this.missions.finalHoldTimer)}s`;
      } else {
        this.ui.alertText.textContent = '모래폭풍 강타 중! 그늘에 머무르세요!';
        this.ui.alertCountdown.textContent = `${Math.ceil(this.missions.stormTimer)}s`;
      }
    } else {
      this.ui.alertBanner.classList.add('hidden');
    }
  }

  _endGame(victory) {
    this.state = 'ended';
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
          : '열기와 모래폭풍으로 체력이 소진되었습니다. 바위와 그늘막으로 대피하세요!';
    }

    this.ui.endStats.innerHTML = `
      <div class="result-stat-box"><small>생존 시간</small><b>${mins}:${secs}</b></div>
      <div class="result-stat-box"><small>수집 부품</small><b>${this.missions.partsCollected}/3</b></div>
      <div class="result-stat-box"><small>남은 체력</small><b>${Math.ceil(this.player.hp)}</b></div>
    `;
  }

  _render() {
    const ctx = this.ctx;
    const vw = this.viewW;
    const vh = this.viewH;

    // 카메라 중심 (플레이어 추적 + 월드 클램프)
    const camX = Math.max(0, Math.min(WORLD_W - vw, this.player.x - vw / 2));
    const camY = Math.max(0, Math.min(WORLD_H - vh, this.player.y - vh / 2));

    ctx.clearRect(0, 0, vw, vh);
    ctx.save();
    ctx.translate(-camX, -camY);

    // 1. 실사 사막 모래 배경 (미러 타일링으로 경계선 없는 자연스러운 사구)
    this._drawDesertBackground(ctx, camX, camY, vw, vh);

    // 2. 모래 위 발자국
    for (const fp of this.footprints) {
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

    // 3. 오아시스
    for (const o of this.oases) {
      this._drawSpriteWithShadow(ctx, this.assets.oasis, o.x, o.y, o.size, o.size, false);
    }

    // 4. 캠프 그늘막 (설치 전엔 점선 가이드, 설치 후엔 실사 천막 + 그늘 영역)
    if (this.missions.shelterBuilt) {
      this._drawShadeZone(ctx, this.campSpot.x, this.campSpot.y, this.campSpot.radius);
      this._drawSpriteWithShadow(ctx, this.assets.shelter, this.campSpot.x, this.campSpot.y, 175, 175, true);
    } else {
      ctx.save();
      ctx.strokeStyle = this.missions.stage === 2 ? '#fbbf24' : 'rgba(255, 240, 200, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(this.campSpot.x, this.campSpot.y, 58, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⛺ 그늘막 설치 구역', this.campSpot.x, this.campSpot.y + 4);
      ctx.restore();
    }

    // 5. 바위 & 그늘 영역
    for (const r of this.rocks) {
      this._drawShadeZone(ctx, r.x, r.y, r.shadeRadius);
      this._drawSpriteWithShadow(ctx, this.assets.rock, r.x, r.y, r.size, r.size, true);
    }

    // 6. 선인장
    for (const c of this.cacti) {
      ctx.save();
      if (c.cooldown > 0) ctx.globalAlpha = 0.5;
      this._drawSpriteWithShadow(ctx, this.assets.cactus, c.x, c.y, c.size, c.size, true);
      ctx.restore();
    }

    // 7. 그늘막 재료 상자 (Mission 1)
    for (const s of this.scrapCrates) {
      if (s.collected) continue;
      this._drawHighlightRing(ctx, s.x, s.y, 42, '#fbbf24');
      this._drawSpriteWithShadow(ctx, this.assets.crate, s.x, s.y, s.size, s.size, true);
    }

    // 8. 통신 부품 3종 (Mission 2)
    for (const p of this.commParts) {
      if (p.collected) continue;
      this._drawHighlightRing(ctx, p.x, p.y, 46, p.color);
      this._drawSpriteWithShadow(ctx, this.assets.crate, p.x, p.y, p.size, p.size, true);
      ctx.save();
      ctx.fillStyle = 'rgba(15, 10, 5, 0.78)';
      ctx.beginPath();
      ctx.roundRect(p.x - 46, p.y - 54, 92, 22, 11);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.name, p.x, p.y - 39);
      ctx.restore();
    }

    // 9. 통신탑
    if (this.missions.stage === 4) {
      this._drawHighlightRing(ctx, this.commTower.x, this.commTower.y, 68, '#fbbf24');
    } else if (this.missions.stage === 5) {
      this._drawHighlightRing(ctx, this.commTower.x, this.commTower.y, 74, '#34d399');
    }
    this._drawSpriteWithShadow(ctx, this.assets.commTower, this.commTower.x, this.commTower.y, this.commTower.size, this.commTower.size, true);

    // 10. 플레이어 (이동 방향 회전 + 그림자 + 그늘 상태 표시)
    this._drawPlayer(ctx);

    // 11. 목표 방향 가이드 화살표
    this._drawObjectiveArrow(ctx);

    // 12. 부유 모래 먼지
    ctx.fillStyle = 'rgba(255, 236, 195, 0.35)';
    for (const d of this.ambientDust) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 13. 화면 전체 환경 필터 (열기 비네팅 + 모래폭풍)
    this._drawEnvironmentOverlays(ctx, vw, vh);

    // 14. 미니맵 렌더링
    this._renderMinimap();
  }

  _drawDesertBackground(ctx, camX, camY, vw, vh) {
    const bg = this.assets.desertBg;
    if (!bg) {
      ctx.fillStyle = '#d4a36a';
      ctx.fillRect(camX, camY, vw, vh);
      return;
    }

    const tileW = 800;
    const tileH = 800;
    const startCol = Math.floor(camX / tileW);
    const endCol = Math.ceil((camX + vw) / tileW);
    const startRow = Math.floor(camY / tileH);
    const endRow = Math.ceil((camY + vh) / tileH);

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        ctx.save();
        const x = col * tileW;
        const y = row * tileH;
        const flipX = Math.abs(col) % 2 === 1 ? -1 : 1;
        const flipY = Math.abs(row) % 2 === 1 ? -1 : 1;
        ctx.translate(x + (flipX === -1 ? tileW : 0), y + (flipY === -1 ? tileH : 0));
        ctx.scale(flipX, flipY);
        ctx.drawImage(bg, 0, 0, tileW, tileH);
        ctx.restore();
      }
    }
  }

  _drawShadeZone(ctx, x, y, radius) {
    const grad = ctx.createRadialGradient(x + 12, y + 14, radius * 0.25, x + 12, y + 14, radius);
    grad.addColorStop(0, 'rgba(18, 28, 48, 0.32)');
    grad.addColorStop(0.75, 'rgba(18, 28, 48, 0.16)');
    grad.addColorStop(1, 'rgba(18, 28, 48, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x + 12, y + 14, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawSpriteWithShadow(ctx, img, x, y, w, h, shadow = true) {
    if (!img) return;
    ctx.save();
    if (shadow) {
      ctx.shadowColor = 'rgba(28, 16, 6, 0.45)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 8;
      ctx.shadowOffsetY = 12;
    }
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  _drawHighlightRing(ctx, x, y, radius, color) {
    const pulse = 0.75 + Math.sin(this.elapsedTime * 5) * 0.25;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = pulse;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawPlayer(ctx) {
    const p = this.player;
    ctx.save();
    ctx.translate(p.x, p.y);

    // 그늘 보호 중일 때 발밑 푸른 링
    if (p.inShade) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.rotate(p.angle + Math.PI / 2);
    ctx.shadowColor = 'rgba(20, 10, 4, 0.5)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 10;

    if (this.assets.player) {
      ctx.drawImage(this.assets.player, -38, -38, 76, 76);
    } else {
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawObjectiveArrow(ctx) {
    let target = null;
    if (this.missions.stage === 1) {
      target = this.scrapCrates.find((s) => !s.collected);
    } else if (this.missions.stage === 2) {
      target = this.campSpot;
    } else if (this.missions.stage === 3) {
      target = this.commParts.find((p) => !p.collected);
    } else if (this.missions.stage === 4 || this.missions.stage === 5) {
      target = this.commTower;
    }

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
  }

  _drawEnvironmentOverlays(ctx, vw, vh) {
    // 열기 상승 시 붉은-주황 비네팅
    if (this.player.heat > 60) {
      const intensity = ((this.player.heat - 60) / 40) * 0.42;
      const grad = ctx.createRadialGradient(vw / 2, vh / 2, vw * 0.25, vw / 2, vh / 2, vw * 0.72);
      grad.addColorStop(0, 'rgba(234, 88, 12, 0)');
      grad.addColorStop(1, `rgba(220, 38, 38, ${intensity})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, vw, vh);
    }

    // 모래폭풍 시 모래 안개 + 고속 모래 줄기
    if (this.missions.stormState === 'active') {
      ctx.fillStyle = this.player.inShade ? 'rgba(180, 120, 55, 0.22)' : 'rgba(194, 128, 58, 0.42)';
      ctx.fillRect(0, 0, vw, vh);

      ctx.strokeStyle = 'rgba(255, 232, 185, 0.6)';
      ctx.lineWidth = 2;
      for (const p of this.sandParticles) {
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.len, p.y - p.len * 0.25);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  _renderMinimap() {
    const mctx = this.mctx;
    const mw = this.minimap.width;
    const mh = this.minimap.height;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    mctx.clearRect(0, 0, mw, mh);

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
