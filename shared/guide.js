/**
 * 게임 속 단계 안내(인게임 가이드) 공용 모듈
 *  - 하단 "작전 진행 트래커": 전체 단계 중 지금 어디인지 + 지금 할 일 + 목표까지 거리
 *  - 단계 전환 배너: 새 미션이 시작되면 화면 가운데에 크게 무엇을 해야 하는지 안내
 *  - 막힘 감지: 일정 시간 진행이 없으면 트래커를 흔들고 힌트를 다시 띄움
 *
 * 사용법:
 *   const guide = createGuide({ accent: '#7dd3fc', steps: [{ icon, short, title, desc }, ...] });
 *   guide.update(dt, { stage, text, distance, progressKey });  // 매 프레임
 *   guide.reset();                                              // 새 게임 시작 시
 */

const STYLE_ID = 'ingame-guide-style';

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
  #guide-tracker {
    position: absolute;
    left: 50%;
    bottom: calc(14px + env(safe-area-inset-bottom, 0px));
    transform: translateX(-50%);
    width: min(460px, calc(100vw - 540px));
    min-width: 260px;
    background: rgba(5, 12, 22, 0.88);
    border: 1px solid var(--guide-accent, #7dd3fc);
    border-radius: 16px;
    padding: 8px 12px 9px;
    color: #f8fafc;
    font-family: inherit;
    z-index: 11;
    pointer-events: none;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
    transition: box-shadow 0.25s;
  }
  #guide-tracker.hidden { display: none !important; }
  #guide-tracker .gt-steps {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-bottom: 6px;
  }
  #guide-tracker .gt-step {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 11px;
    font-weight: 800;
    padding: 3px 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.06);
    color: rgba(226, 232, 240, 0.55);
    white-space: nowrap;
    overflow: hidden;
  }
  #guide-tracker .gt-step.done { color: #86efac; background: rgba(34, 197, 94, 0.14); }
  #guide-tracker .gt-step.done .gt-ico::after { content: '✔'; margin-left: 2px; font-size: 10px; }
  #guide-tracker .gt-step.now {
    color: #0b1220;
    background: var(--guide-accent, #7dd3fc);
    box-shadow: 0 0 12px var(--guide-accent, #7dd3fc);
  }
  #guide-tracker .gt-arrow { color: rgba(226, 232, 240, 0.35); font-size: 10px; }
  #guide-tracker .gt-now {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 800;
    line-height: 1.3;
  }
  #guide-tracker .gt-tag {
    flex-shrink: 0;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(250, 204, 21, 0.18);
    color: #fde047;
    border: 1px solid rgba(250, 204, 21, 0.5);
  }
  #guide-tracker .gt-text { flex: 1; min-width: 0; }
  #guide-tracker .gt-dist {
    flex-shrink: 0;
    font-size: 12px;
    color: #fde047;
    font-variant-numeric: tabular-nums;
  }
  #guide-tracker.nudge { animation: guideNudge 0.9s ease-in-out 3; box-shadow: 0 0 0 3px rgba(250, 204, 21, 0.85), 0 10px 28px rgba(0,0,0,0.5); }
  @keyframes guideNudge {
    0%, 100% { transform: translateX(-50%) scale(1); }
    50% { transform: translateX(-50%) scale(1.05); }
  }

  #guide-banner {
    position: absolute;
    left: 50%;
    top: 44%;
    transform: translate(-50%, -50%) scale(0.9);
    width: min(520px, calc(100vw - 32px));
    background: linear-gradient(160deg, rgba(8, 18, 32, 0.96), rgba(3, 8, 16, 0.96));
    border: 2px solid var(--guide-accent, #7dd3fc);
    border-radius: 22px;
    padding: 18px 22px 20px;
    text-align: center;
    color: #f8fafc;
    z-index: 25;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.3s, transform 0.3s;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.7), 0 0 30px rgba(0,0,0,0.3);
  }
  #guide-banner.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  #guide-banner .gb-badge {
    display: inline-block;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: 0.08em;
    padding: 3px 12px;
    border-radius: 999px;
    background: var(--guide-accent, #7dd3fc);
    color: #0b1220;
    margin-bottom: 8px;
  }
  #guide-banner .gb-icon { font-size: 46px; line-height: 1.1; }
  #guide-banner .gb-title { font-size: 24px; font-weight: 900; margin: 4px 0 8px; }
  #guide-banner .gb-desc { font-size: 15px; font-weight: 600; line-height: 1.55; color: #e2e8f0; }
  #guide-banner .gb-desc b { color: #fde047; }

  @media (max-width: 900px) {
    #guide-tracker { width: calc(100vw - 32px); bottom: auto; top: calc(156px + env(safe-area-inset-top, 0px)); }
    #guide-tracker .gt-step .gt-label { display: none; }
    #guide-tracker .gt-now { font-size: 13px; }
    #guide-banner .gb-title { font-size: 20px; }
    #guide-banner .gb-desc { font-size: 14px; }
  }
  `;
  document.head.appendChild(style);
}

export function createGuide({ accent = '#7dd3fc', steps, container, idleSeconds = 22, onIdle } = {}) {
  injectStyle();
  const host = container || document.getElementById('game-container') || document.body;

  const tracker = document.createElement('div');
  tracker.id = 'guide-tracker';
  tracker.className = 'hidden';
  tracker.style.setProperty('--guide-accent', accent);

  const stepsRow = document.createElement('div');
  stepsRow.className = 'gt-steps';
  const stepEls = steps.map((s, i) => {
    if (i > 0) {
      const arrow = document.createElement('span');
      arrow.className = 'gt-arrow';
      arrow.textContent = '▶';
      stepsRow.appendChild(arrow);
    }
    const el = document.createElement('div');
    el.className = 'gt-step';
    el.innerHTML = `<span class="gt-ico">${s.icon}</span><span class="gt-label">${s.short}</span>`;
    stepsRow.appendChild(el);
    return el;
  });

  const nowRow = document.createElement('div');
  nowRow.className = 'gt-now';
  nowRow.innerHTML = '<span class="gt-tag">🎯 지금 할 일</span><span class="gt-text"></span><span class="gt-dist"></span>';
  const textEl = nowRow.querySelector('.gt-text');
  const distEl = nowRow.querySelector('.gt-dist');

  tracker.appendChild(stepsRow);
  tracker.appendChild(nowRow);
  host.appendChild(tracker);

  const banner = document.createElement('div');
  banner.id = 'guide-banner';
  banner.style.setProperty('--guide-accent', accent);
  banner.innerHTML = '<div class="gb-badge"></div><div class="gb-icon"></div><div class="gb-title"></div><div class="gb-desc"></div>';
  host.appendChild(banner);

  let lastStage = null;
  let lastText = '';
  let lastDist = '';
  let bannerTimer = 0;
  let idleTimer = 0;
  let lastProgressKey = null;
  let nudgeTimer = 0;

  function showBanner(stage) {
    const s = steps[stage - 1];
    if (!s) return;
    banner.querySelector('.gb-badge').textContent = `STEP ${stage} / ${steps.length}`;
    banner.querySelector('.gb-icon').textContent = s.icon;
    banner.querySelector('.gb-title').textContent = s.title;
    banner.querySelector('.gb-desc').innerHTML = s.desc;
    banner.classList.add('show');
    bannerTimer = 4.2;
  }

  function renderSteps(stage) {
    stepEls.forEach((el, i) => {
      el.classList.toggle('done', i + 1 < stage);
      el.classList.toggle('now', i + 1 === stage);
    });
  }

  function nudge() {
    tracker.classList.remove('nudge');
    void tracker.offsetWidth;
    tracker.classList.add('nudge');
    nudgeTimer = 2.8;
  }

  return {
    /** 매 프레임 호출. stage: 1부터 시작하는 현재 단계 번호 */
    update(dt, { stage, text, distance = null, progressKey = '' }) {
      tracker.classList.remove('hidden');

      if (stage !== lastStage) {
        lastStage = stage;
        renderSteps(stage);
        if (stage <= steps.length) showBanner(stage);
        idleTimer = 0;
      }

      if (text !== lastText) {
        lastText = text;
        textEl.textContent = text;
      }
      const distStr = distance == null ? '' : `📍 ${Math.max(0, Math.round(distance))}m`;
      if (distStr !== lastDist) {
        lastDist = distStr;
        distEl.textContent = distStr;
      }

      if (bannerTimer > 0) {
        bannerTimer -= dt;
        if (bannerTimer <= 0) banner.classList.remove('show');
      }
      if (nudgeTimer > 0) {
        nudgeTimer -= dt;
        if (nudgeTimer <= 0) tracker.classList.remove('nudge');
      }

      // 막힘 감지: 진행 상황(progressKey)이 오래 그대로면 힌트
      const key = `${stage}|${progressKey}`;
      if (key !== lastProgressKey) {
        lastProgressKey = key;
        idleTimer = 0;
      } else {
        idleTimer += dt;
        if (idleTimer >= idleSeconds) {
          idleTimer = 0;
          nudge();
          const s = steps[stage - 1];
          if (s && onIdle) onIdle(s);
        }
      }
    },

    /** 현재 단계 안내 배너를 다시 띄움 (예: 엉뚱한 곳에서 Space를 눌렀을 때) */
    remind() {
      if (lastStage != null) showBanner(lastStage);
      nudge();
    },

    hide() {
      tracker.classList.add('hidden');
      banner.classList.remove('show');
      bannerTimer = 0;
    },

    reset() {
      lastStage = null;
      lastText = '';
      lastDist = '';
      lastProgressKey = null;
      idleTimer = 0;
      bannerTimer = 0;
      banner.classList.remove('show');
    }
  };
}

/**
 * 캔버스 위 "여기!" 바운스 마커 (현재 단계 목표물 위에 표시)
 * ctx는 이미 해당 좌표계로 변환된 상태여야 함.
 */
export function drawGuideMarker(ctx, x, y, time, color = '#facc15', text = '여기!') {
  const bob = Math.sin(time * 6) * 6;
  const yy = y - 18 + bob;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, yy + 14);
  ctx.lineTo(x - 13, yy - 2);
  ctx.lineTo(x - 5, yy - 2);
  ctx.lineTo(x - 5, yy - 14);
  ctx.lineTo(x + 5, yy - 14);
  ctx.lineTo(x + 5, yy - 2);
  ctx.lineTo(x + 13, yy - 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w / 2, yy - 36, w, 20, 10);
  else ctx.rect(x - w / 2, yy - 36, w, 20);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, yy - 26);
  ctx.restore();
}

/** 플레이어 머리 위 "[Space] ○○" 상호작용 안내 */
export function drawInteractPrompt(ctx, x, y, label, highlight = false) {
  ctx.save();
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const keyText = '👆 터치';
  const keyW = ctx.measureText(keyText).width + 12;
  const labelW = ctx.measureText(label).width;
  const total = keyW + 8 + labelW + 16;
  const left = x - total / 2;

  ctx.fillStyle = highlight ? 'rgba(250, 204, 21, 0.95)' : 'rgba(5, 12, 22, 0.85)';
  ctx.strokeStyle = highlight ? '#000' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(left, y - 13, total, 26, 13);
  else ctx.rect(left, y - 13, total, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = highlight ? '#111827' : '#f8fafc';
  ctx.strokeStyle = highlight ? '#111827' : '#f8fafc';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(left + 6, y - 9, keyW, 18, 5);
  else ctx.rect(left + 6, y - 9, keyW, 18);
  ctx.stroke();
  ctx.fillText(keyText, left + 6 + keyW / 2, y + 1);
  ctx.textAlign = 'left';
  ctx.fillText(label, left + 6 + keyW + 8, y + 1);
  ctx.restore();
}
