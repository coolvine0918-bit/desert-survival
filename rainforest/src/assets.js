/**
 * 열대우림 생존 작전 실사 이미지(나노바나나 생성) 로더 & 자동 배경 투명화
 */
const ASSET_MANIFEST = {
  bgFar: { src: 'assets/bg-far.jpg', cutout: false },
  jungleBg: { src: 'assets/jungle-bg.jpg', cutout: false },
  player: { src: 'assets/player.jpg', cutout: true },
  shelter: { src: 'assets/shelter.jpg', cutout: true, maxSize: 320 },
  raftDock: { src: 'assets/raft-dock.jpg', cutout: true, maxSize: 320 },
  bamboo: { src: 'assets/bamboo.jpg', cutout: true },
  fruitTree: { src: 'assets/fruit-tree.jpg', cutout: true },
  herb: { src: 'assets/herb.jpg', cutout: true },
  crate: { src: 'assets/crate.jpg', cutout: true },
  swamp: { src: 'assets/swamp.jpg', cutout: true },
  jaguar: { src: 'assets/jaguar.jpg', cutout: true }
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
    const x = idx % w;
    const y = (idx - x) / w;
    data[idx * 4 + 3] = 0;

    if (x > 0) pushIfWhite(x - 1, y);
    if (x < w - 1) pushIfWhite(x + 1, y);
    if (y > 0) pushIfWhite(x, y - 1);
    if (y < h - 1) pushIfWhite(x, y + 1);
  }

  // 경계 안티앨리어싱 페더링
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (data[p + 3] === 0) continue;

      const hasTransparentNeighbor =
        data[((idx - 1) * 4) + 3] === 0 ||
        data[((idx + 1) * 4) + 3] === 0 ||
        data[((idx - w) * 4) + 3] === 0 ||
        data[((idx + w) * 4) + 3] === 0;

      if (hasTransparentNeighbor && isNearWhite(data[p], data[p + 1], data[p + 2], 185, 50)) {
        data[p + 3] = Math.round(data[p + 3] * 0.25);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  out.getContext('2d').drawImage(canvas, 0, 0);
  return out;
}

export function loadAssets() {
  const entries = Object.entries(ASSET_MANIFEST);
  const assets = {};

  const promises = entries.map(([key, cfg]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      assets[key] = cfg.cutout ? cutoutWhiteBackground(img, cfg.maxSize) : img;
      resolve();
    };
    img.onerror = () => {
      console.warn(`에셋 로드 실패: ${cfg.src}`);
      assets[key] = null;
      resolve();
    };
    img.src = cfg.src;
  }));

  return Promise.all(promises).then(() => assets);
}
