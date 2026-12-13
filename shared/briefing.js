/**
 * 3단계 작전 브리핑 슬라이드 공통 모듈 (사막 · 열대우림 · 설원 공용)
 */
let styleInjected = false;

function injectBriefingStyles() {
  if (styleInjected) return;
  styleInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    #briefing-overlay {
      position: fixed;
      inset: 0;
      z-index: 60;
      background: rgba(3, 7, 12, 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      display: grid;
      place-items: center;
      padding: 16px;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      touch-action: pan-y;
    }
    #briefing-overlay.hidden {
      display: none !important;
    }
    .briefing-card {
      width: 100%;
      max-width: 680px;
      margin: auto;
      border-radius: 24px;
      overflow: hidden;
      background: #0a141d;
      border: 1px solid var(--bf-border, rgba(56, 189, 248, 0.45));
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.85);
      color: #f8fafc;
      font-family: 'Pretendard', 'Noto Sans KR', system-ui, sans-serif;
    }
    .briefing-banner {
      position: relative;
      height: 150px;
      background-size: cover;
      background-position: center;
      padding: 16px 22px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .briefing-scrim {
      position: absolute;
      inset: 0;
      background: linear-gradient(to bottom, rgba(4, 9, 14, 0.45), rgba(10, 20, 29, 0.96));
    }
    .briefing-top {
      position: relative;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .briefing-pill {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.14em;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid var(--bf-border, rgba(56, 189, 248, 0.5));
      color: var(--bf-accent, #7dd3fc);
    }
    .briefing-skip {
      font-size: 12px;
      font-weight: 700;
      color: #cbd5e1;
      background: rgba(0, 0, 0, 0.55);
      border: 1px solid rgba(255, 255, 255, 0.22);
      border-radius: 999px;
      padding: 5px 12px;
      cursor: pointer;
    }
    .briefing-heading {
      position: relative;
      z-index: 2;
      font-size: 23px;
      font-weight: 900;
      color: #ffffff;
      text-shadow: 0 3px 12px rgba(0, 0, 0, 0.75);
    }
    .briefing-body {
      padding: 18px 22px 22px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .briefing-lead {
      font-size: 14px;
      line-height: 1.55;
      color: #cbd5e1;
    }
    .bf-steps {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }
    .bf-step-box {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 12px 10px;
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .bf-step-num {
      font-size: 11px;
      font-weight: 800;
      color: var(--bf-accent, #7dd3fc);
    }
    .bf-step-icon { font-size: 24px; }
    .bf-step-title { font-size: 13px; font-weight: 800; color: #ffffff; }
    .bf-step-desc { font-size: 11.5px; color: #94a3b8; line-height: 1.4; }
    .bf-tips {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .bf-tip-box {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      padding: 11px 13px;
      font-size: 12.5px;
      line-height: 1.45;
      color: #e2e8f0;
    }
    .bf-tip-box strong {
      display: block;
      margin-bottom: 4px;
      color: var(--bf-accent, #7dd3fc);
      font-size: 13px;
    }
    .bf-ranks {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 9px;
    }
    .bf-rank-row {
      display: flex;
      align-items: center;
      gap: 10px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 12px;
      padding: 10px 12px;
      font-size: 12.5px;
      color: #e2e8f0;
    }
    .bf-rank-badge {
      min-width: 36px;
      height: 36px;
      border-radius: 10px;
      display: grid;
      place-items: center;
      font-weight: 900;
      font-size: 15px;
      background: rgba(250, 204, 21, 0.18);
      border: 1px solid rgba(250, 204, 21, 0.55);
      color: #fde047;
    }
    .briefing-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 4px;
    }
    .bf-dots {
      display: flex;
      gap: 7px;
    }
    .bf-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
    }
    .bf-dot.active {
      width: 24px;
      background: var(--bf-btn, #0ea5e9);
    }
    .bf-nav-btns {
      display: flex;
      gap: 8px;
    }
    .bf-btn-prev {
      padding: 11px 16px;
      border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.06);
      color: #e2e8f0;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .bf-btn-next {
      padding: 11px 22px;
      border-radius: 12px;
      border: none;
      background: var(--bf-btn, linear-gradient(135deg, #0284c7, #0369a1));
      color: #ffffff;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
    }
    @media (max-height: 700px) {
      .briefing-banner { height: 112px; padding: 12px 18px; }
      .briefing-heading { font-size: 20px; }
      .briefing-body { padding: 14px 18px 16px; gap: 12px; }
    }
    @media (max-width: 640px) {
      .bf-steps { grid-template-columns: repeat(2, 1fr); }
      .bf-tips, .bf-ranks { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(style);
}

export function openBriefing({
  episodeLabel,
  heroImg,
  accentColor,
  borderColor,
  buttonGradient,
  slides,
  onComplete
}) {
  injectBriefingStyles();

  let overlay = document.getElementById('briefing-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'briefing-overlay';
    document.body.appendChild(overlay);
  }

  let current = 0;

  const finish = () => {
    overlay.classList.add('hidden');
    onComplete?.();
  };

  const render = () => {
    const s = slides[current];
    overlay.classList.remove('hidden');
    overlay.innerHTML = `
      <div class="briefing-card" style="--bf-accent:${accentColor}; --bf-border:${borderColor}; --bf-btn:${buttonGradient};">
        <div class="briefing-banner" style="background-image:url('${heroImg}');">
          <div class="briefing-scrim"></div>
          <div class="briefing-top">
            <span class="briefing-pill">${episodeLabel} · 브리핑 ${current + 1} / ${slides.length}</span>
            <button type="button" class="briefing-skip" id="bf-skip">건너뛰기 ✕</button>
          </div>
          <div class="briefing-heading">${s.title}</div>
        </div>
        <div class="briefing-body">
          <p class="briefing-lead">${s.lead}</p>
          ${s.html}
          <div class="briefing-footer">
            <div class="bf-dots">
              ${slides.map((_, i) => `<span class="bf-dot ${i === current ? 'active' : ''}"></span>`).join('')}
            </div>
            <div class="bf-nav-btns">
              ${current > 0 ? '<button type="button" class="bf-btn-prev" id="bf-prev">← 이전</button>' : ''}
              <button type="button" class="bf-btn-next" id="bf-next">${current === slides.length - 1 ? '작전 개시! →' : '다음 →'}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    overlay.querySelector('#bf-skip').addEventListener('click', finish);
    overlay.querySelector('#bf-prev')?.addEventListener('click', () => {
      current = Math.max(0, current - 1);
      render();
    });
    overlay.querySelector('#bf-next').addEventListener('click', () => {
      if (current < slides.length - 1) {
        current += 1;
        render();
      } else {
        finish();
      }
    });
  };

  render();
}
