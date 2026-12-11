/**
 * 실사 이미지(나노바나나 생성) 로더 & 자동 배경 투명화(Flood-fill Alpha Cutout)
 */
const ASSET_MANIFEST = {
  desertBg: { src: 'assets/desert-bg.jpg', cutout: false },
  player: { src: 'assets/player.jpg', cutout: true },
  oasis: { src: 'assets/oasis.jpg', cutout: true },
  rock: { src: 'assets/rock.jpg', cutout: true },
  shelter: { src: 'assets/shelter.jpg', cutout: true },
  commTower: { src: 'assets/comm-tower.jpg', cutout: true },
  cactus: { src: 'assets/cactus.jpg', cutout: true },
  crate: { src: 'assets/crate.jpg', cutout: true },
  snake: { src: 'assets/snake.jpg', cutout: true },
  quicksand: { src: 'assets/quicksand.jpg', cutout: true }
};

function isNearWhite(r, g, b, threshold = 220, maxDiff = 34) {
  const min = Math.min(r, g, b);
  const max = Math.max(r, g, b);
  return min >= threshold && (max - min) <= maxDiff;
}

function cutoutWhiteBackground(img) {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);

  const w = canvas.width;
  const h = canvas.height;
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
      const neighbors = [
        cx > 0 ? curr - 1 : -1,
        cx < w - 1 ? curr + 1 : -1,
        cy > 0 ? curr - w : -1,
        cy < h - 1 ? curr + w : -1
      ];
      for (const n of neighbors) {
        if (n < 0 || visited[n] || innerChecked[n]) continue;
        const np = n * 4;
        if (isNearWhite(data[np], data[np + 1], data[np + 2], 232, 22)) {
          innerChecked[n] = 1;
          comp.push(n);
        }
      }
    }

    // 25픽셀 이상인 흰색 덩어리는 갇힌 배경으로 간주해 투명화
    if (comp.length >= 25) {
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
  return canvas;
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
            loaded[key] = meta.cutout ? cutoutWhiteBackground(img) : img;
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

  return loaded;
}
