/**
 * 게임 속 단계 안내(인게임 가이드) 공용 모듈
 *  - 화면 가장 위 기존 미션 위젯(.mission-panel) 안에만 현재 단계·할 일·거리를 표시
 *  - 화면 중앙이나 하단을 가리는 별도 배너/트래커를 띄우지 않음
 *  - 캔버스 위 목표 마커(▼ 여기!) 및 캐릭터 머리 위 터치 안내 제공
 */

const STYLE_ID = 'ingame-guide-style';

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
  .mission-panel.guide-nudge {
    animation: guidePanelNudge 0.65s ease-in-out 2;
    box-shadow: 0 0 0 2px var(--guide-accent, #facc15), 0 8px 24px rgba(0, 0, 0, 0.45);
  }
  @keyframes guidePanelNudge {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.03); }
  }
  `;
  document.head.appendChild(style);
}

export function createGuide({ accent = '#7dd3fc', steps, idleSeconds = 22, onIdle } = {}) {
  injectStyle();
  const panel = document.querySelector('.mission-panel');
  const stageEl = document.getElementById('mission-stage');
  const descEl = document.getElementById('mission-desc');
  if (panel) panel.style.setProperty('--guide-accent', accent);

  let lastStage = null;
  let lastStageText = '';
  let lastDescText = '';
  let idleTimer = 0;
  let lastProgressKey = null;
  let nudgeTimer = 0;

  function nudge() {
    if (!panel) return;
    panel.classList.remove('guide-nudge');
    void panel.offsetWidth;
    panel.classList.add('guide-nudge');
    nudgeTimer = 1.4;
  }

  return {
    /** 매 프레임 호출 (_updateHud 이후). 상단 .mission-panel 위젯에만 안내 표시 */
    update(dt, { stage, text, distance = null, progressKey = '' }) {
      const step = steps[stage - 1];

      if (stage !== lastStage) {
        lastStage = stage;
        idleTimer = 0;
        nudge();
      }

      const stageText = step ? `STEP ${stage}/${steps.length} · ${step.short}` : `STEP ${stage}`;
      if (stageEl && stageText !== lastStageText) {
        lastStageText = stageText;
        stageEl.textContent = stageText;
      }

      const descText = distance != null ? `${text} · 📍 ${Math.max(0, Math.round(distance))}m` : text;
      if (descEl && descText !== lastDescText) {
        lastDescText = descText;
        descEl.textContent = descText;
      }

      if (nudgeTimer > 0) {
        nudgeTimer -= dt;
        if (nudgeTimer <= 0 && panel) panel.classList.remove('guide-nudge');
      }

      const key = `${stage}|${progressKey}`;
      if (key !== lastProgressKey) {
        lastProgressKey = key;
        idleTimer = 0;
      } else {
        idleTimer += dt;
        if (idleTimer >= idleSeconds) {
          idleTimer = 0;
          nudge();
          if (step && onIdle) onIdle(step);
        }
      }
    },

    /** 상단 안내 위젯만 살짝 강조 */
    remind() {
      nudge();
    },

    hide() {
      if (panel) panel.classList.remove('guide-nudge');
      nudgeTimer = 0;
    },

    reset() {
      lastStage = null;
      lastStageText = '';
      lastDescText = '';
      lastProgressKey = null;
      idleTimer = 0;
      nudgeTimer = 0;
      if (panel) panel.classList.remove('guide-nudge');
    }
  };
}

/**
 * 캔버스 위 "여기!" 바운스 마커 (현재 단계 목표물 위에 표시)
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

/** 플레이어 머리 위 "[👆 터치] ○○" 상호작용 안내 */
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
