/**
 * 실사 이미지(나노바나나 생성) 로더 & 자동 배경 투명화(Flood-fill Alpha Cutout)
 */
const ASSET_MANIFEST = {
  desertBg: { src: 'assets/desert-bg.jpg', cutout: false },
  player: { src: 'assets/player.jpg', cutout: true },
  oasis: { src: 'assets/oasis.jpg', cutout: true, maxSize: 320 },
  rock: { src: 'assets/rock.jpg', cutout: true },
  shelter: { src: 'assets/shelter.jpg', cutout: true, maxSize: 320 },
  commTower: { src: 'assets/comm-tower.jpg', cutout: true, maxSize: 320 },
  cactus: { src: 'assets/cactus.jpg', cutout: true },
  crate: { src: 'assets/crate.jpg', cutout: true },
  snake: { src: 'assets/snake.jpg', cutout: true },
  quicksand: { src: 'assets/quicksand.jpg', cutout: true }
};

const IS_TOUCH = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);

function isNearWhite(r, g, b, threshold = 220, maxDiff = 34) {
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  return min >= threshold && (max - min) <= maxDiff;
}

function cutoutWhiteBackground(img, maxSize = 256) {
  const effectiveMax = IS_TOUCH ? Math.round(maxSize * 0.65) : maxSize;
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const scale = Math.min(1, effectiveMax / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const pushIfWhite = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    if (isNearWhite(data[p], data[p + 1], data[p + 2], 218, 36)) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // 1) 테두리 픽셀에서 시작해 외부 흰색 배경 제거
  for (let x = 0; x < w; x++) {
    pushIfWhite(x, 0);
    pushIfWhite(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    pushIfWhite(0, y);
    pushIfWhite(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const p = idx * 4;
    data[p + 3] = 0;

    const x = idx % w;
    const y = (idx - x) / w;

    if (x > 0) pushIfWhite(x - 1, y);
    if (x < w - 1) pushIfWhite(x + 1, y);
    if (y > 0) pushIfWhite(x, y - 1);
    if (y < h - 1) pushIfWhite(x, y + 1);
  }

  // 2) 오브젝트 내부에 갇힌 순수 흰색 배경 덩어리(예: 통신탑 삼각대/케이블 사이)도 제거
  const innerChecked = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (visited[i] || innerChecked[i]) continue;
    const p = i * 4;
    if (!isNearWhite(data[p], data[p + 1], data[p + 2], 236, 20)) continue;

    const comp = [];
    let cHead = 0;
    comp.push(i);
    innerChecked[i] = 1;

    while (cHead < comp.length) {
      const curr = comp[cHead++];
      const cx = curr % w;
      const cy = (curr - cx) / w;
      const checkNeighbor = (n) => {
        if (visited[n] || innerChecked[n]) return;
        const np = n * 4;
        if (isNearWhite(data[np], data[np + 1], data[np + 2], 232, 22)) {
          innerChecked[n] = 1;
          comp.push(n);
        }
      };
      if (cx > 0) checkNeighbor(curr - 1);
      if (cx < w - 1) checkNeighbor(curr + 1);
      if (cy > 0) checkNeighbor(curr - w);
      if (cy < h - 1) checkNeighbor(curr + w);
    }

    // 4픽셀 이상인 흰색 덩어리는 갇힌 배경으로 간주해 투명화
    if (comp.length >= 4) {
      for (const idx of comp) {
        visited[idx] = 1;
        data[idx * 4 + 3] = 0;
      }
    }
  }

  // 3) 경계선 안티앨리어싱 + 사막 햇빛 색감 보정(현장감 통일)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (visited[idx]) continue;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;

      if (isNearWhite(data[p], data[p + 1], data[p + 2], 195, 38)) {
        const hasTransparentNeighbor =
          visited[idx - 1] || visited[idx + 1] || visited[idx - w] || visited[idx + w];
        if (hasTransparentNeighbor) {
          data[p + 3] = 75;
        }
      }

      // 따뜻한 사막 직사광선 색온도 보정
      data[p] = Math.min(255, data[p] * 1.05);
      data[p + 1] = Math.min(255, data[p + 1] * 1.01);
      data[p + 2] = Math.max(0, data[p + 2] * 0.91);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d').drawImage(canvas, 0, 0);
  return out;
}

function createLifeRaftSprite() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.82);

  // 외부 고무 튜브 (실사 3D 그라디언트 + 빛 반사)
  const outerR = 86;
  const innerR = 44;

  // 기본 입체 튜브 몸체
  const bodyGrad = ctx.createRadialGradient(-18, -22, innerR * 0.6, 0, 0, outerR + 10);
  bodyGrad.addColorStop(0, '#fb923c');
  bodyGrad.addColorStop(0.55, '#ea580c');
  bodyGrad.addColorStop(0.85, '#c2410c');
  bodyGrad.addColorStop(1, '#7c2d12');

  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.arc(0, 0, innerR, 0, Math.PI * 2, true);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // 상단 하이라이트 림 (광택감)
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, outerR - 4, 0, Math.PI * 2);
  ctx.arc(0, 0, innerR + 4, 0, Math.PI * 2, true);
  ctx.clip();

  const gloss = ctx.createLinearGradient(-outerR, -outerR, outerR * 0.5, outerR * 0.5);
  gloss.addColorStop(0, 'rgba(255, 245, 220, 0.48)');
  gloss.addColorStop(0.35, 'rgba(255, 220, 180, 0.12)');
  gloss.addColorStop(0.7, 'rgba(0, 0, 0, 0)');
  gloss.addColorStop(1, 'rgba(40, 12, 0, 0.45)');
  ctx.fillStyle = gloss;
  ctx.fillRect(-outerR, -outerR, outerR * 2, outerR * 2);
  ctx.restore();

  // SOLAS 고휘도 반사 안전 띠 (4방향)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.save();
    ctx.rotate(a);
    const stripeGrad = ctx.createLinearGradient(innerR, -12, outerR, 12);
    stripeGrad.addColorStop(0, '#fef08a');
    stripeGrad.addColorStop(0.5, '#facc15');
    stripeGrad.addColorStop(1, '#ca8a04');
    ctx.fillStyle = stripeGrad;
    ctx.beginPath();
    ctx.roundRect(innerR + 2, -11, outerR - innerR - 4, 22, 5);
    ctx.fill();

    // 중앙 은색 반사 테이프
    ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
    ctx.fillRect(innerR + 10, -5, outerR - innerR - 20, 10);
    ctx.restore();
  }

  // 외곽 테두리 및 내부 림 음영
  ctx.strokeStyle = 'rgba(67, 20, 7, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 237, 213, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, innerR + 1, 0, Math.PI * 2);
  ctx.stroke();

  // 구조용 로프 (밧줄)
  ctx.strokeStyle = '#e7e5e4';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, outerR + 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 로프 고정 고리 4개
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const rx = Math.cos(a) * (outerR + 3);
    const ry = Math.sin(a) * (outerR + 3);
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return c;
}

export async function loadAssets() {
  const entries = Object.entries(ASSET_MANIFEST);
  const loaded = {};

  await Promise.all(
    entries.map(
      ([key, meta]) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            loaded[key] = meta.cutout ? cutoutWhiteBackground(img, meta.maxSize) : img;
            resolve();
          };
          img.onerror = () => {
            console.warn(`Failed to load asset: ${meta.src}`);
            loaded[key] = null;
            resolve();
          };
          img.src = meta.src;
        })
    )
  );

  loaded.liferaft = createLifeRaftSprite();
  return loaded;
}
