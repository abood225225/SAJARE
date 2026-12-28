/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type PortraitEnhancePreset = 'natural';

export interface EnhancedPortraitResult {
  originalUrl: string;
  enhancedUrl: string;
  originalWidth: number;
  originalHeight: number;
  enhancedWidth: number;
  enhancedHeight: number;
  wasLowQuality: boolean;
  usedPixelEnhancement: boolean;
  preset: PortraitEnhancePreset;
}

const MAX_CACHE_ENTRIES = 48;
const portraitCache = new Map<string, EnhancedPortraitResult>();

function setCacheEntry(key: string, value: EnhancedPortraitResult) {
  if (portraitCache.has(key)) {
    portraitCache.delete(key);
  } else if (portraitCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = portraitCache.keys().next().value;
    if (oldestKey !== undefined) {
      portraitCache.delete(oldestKey);
    }
  }
  portraitCache.set(key, value);
}

function loadImageElement(src: string, useAnonymousCors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useAnonymousCors && !src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function sinc(x: number): number {
  if (Math.abs(x) < 1e-6) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function lanczos3Kernel(x: number): number {
  const ax = Math.abs(x);
  if (ax >= 3) return 0;
  return sinc(ax) * sinc(ax / 3);
}

/**
 * Separable Anti-Ringing Clamped Lanczos-3 Resampler for Float32 planar channels.
 * Produces crisp diagonal contours and fine facial edges without halo ringing.
 */
function resampleLanczos3AR(
  src: Float32Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  ringingSlack: number
): Float32Array {
  if (srcW === dstW && srcH === dstH) {
    return new Float32Array(src);
  }

  // Pass 1: Horizontal (srcW x srcH -> dstW x srcH)
  const temp = new Float32Array(dstW * srcH);
  const scaleX = srcW / dstW;

  const tapOffsetsX = new Int32Array(dstW * 6);
  const tapWeightsX = new Float32Array(dstW * 6);
  const minNeighborX = new Int32Array(dstW * 2);

  for (let dx = 0; dx < dstW; dx++) {
    const center = (dx + 0.5) * scaleX - 0.5;
    const base = Math.floor(center);
    minNeighborX[dx * 2] = clampVal(base, 0, srcW - 1);
    minNeighborX[dx * 2 + 1] = clampVal(base + 1, 0, srcW - 1);

    let sumW = 0;
    for (let k = -2; k <= 3; k++) {
      const sx = clampVal(base + k, 0, srcW - 1);
      const w = lanczos3Kernel(center - (base + k));
      const idx = dx * 6 + (k + 2);
      tapOffsetsX[idx] = sx;
      tapWeightsX[idx] = w;
      sumW += w;
    }
    const invW = sumW !== 0 ? 1 / sumW : 1;
    for (let k = 0; k < 6; k++) {
      tapWeightsX[dx * 6 + k] *= invW;
    }
  }

  for (let y = 0; y < srcH; y++) {
    const srcRow = y * srcW;
    const dstRow = y * dstW;
    for (let dx = 0; dx < dstW; dx++) {
      const pBase = dx * 6;
      let acc = 0;
      for (let k = 0; k < 6; k++) {
        acc += src[srcRow + tapOffsetsX[pBase + k]] * tapWeightsX[pBase + k];
      }
      const n0 = src[srcRow + minNeighborX[dx * 2]];
      const n1 = src[srcRow + minNeighborX[dx * 2 + 1]];
      const lo = (n0 < n1 ? n0 : n1) - ringingSlack;
      const hi = (n0 > n1 ? n0 : n1) + ringingSlack;
      temp[dstRow + dx] = acc < lo ? lo : acc > hi ? hi : acc;
    }
  }

  // Pass 2: Vertical (dstW x srcH -> dstW x dstH)
  const out = new Float32Array(dstW * dstH);
  const scaleY = srcH / dstH;

  const tapOffsetsY = new Int32Array(dstH * 6);
  const tapWeightsY = new Float32Array(dstH * 6);
  const minNeighborY = new Int32Array(dstH * 2);

  for (let dy = 0; dy < dstH; dy++) {
    const center = (dy + 0.5) * scaleY - 0.5;
    const base = Math.floor(center);
    minNeighborY[dy * 2] = clampVal(base, 0, srcH - 1);
    minNeighborY[dy * 2 + 1] = clampVal(base + 1, 0, srcH - 1);

    let sumW = 0;
    for (let k = -2; k <= 3; k++) {
      const sy = clampVal(base + k, 0, srcH - 1);
      const w = lanczos3Kernel(center - (base + k));
      const idx = dy * 6 + (k + 2);
      tapOffsetsY[idx] = sy;
      tapWeightsY[idx] = w;
      sumW += w;
    }
    const invW = sumW !== 0 ? 1 / sumW : 1;
    for (let k = 0; k < 6; k++) {
      tapWeightsY[dy * 6 + k] *= invW;
    }
  }

  for (let dy = 0; dy < dstH; dy++) {
    const pBase = dy * 6;
    const o0 = tapOffsetsY[pBase] * dstW;
    const o1 = tapOffsetsY[pBase + 1] * dstW;
    const o2 = tapOffsetsY[pBase + 2] * dstW;
    const o3 = tapOffsetsY[pBase + 3] * dstW;
    const o4 = tapOffsetsY[pBase + 4] * dstW;
    const o5 = tapOffsetsY[pBase + 5] * dstW;
    const w0 = tapWeightsY[pBase];
    const w1 = tapWeightsY[pBase + 1];
    const w2 = tapWeightsY[pBase + 2];
    const w3 = tapWeightsY[pBase + 3];
    const w4 = tapWeightsY[pBase + 4];
    const w5 = tapWeightsY[pBase + 5];

    const ny0 = minNeighborY[dy * 2] * dstW;
    const ny1 = minNeighborY[dy * 2 + 1] * dstW;
    const dstRow = dy * dstW;

    for (let x = 0; x < dstW; x++) {
      const acc =
        temp[o0 + x] * w0 +
        temp[o1 + x] * w1 +
        temp[o2 + x] * w2 +
        temp[o3 + x] * w3 +
        temp[o4 + x] * w4 +
        temp[o5 + x] * w5;

      const n0 = temp[ny0 + x];
      const n1 = temp[ny1 + x];
      const lo = (n0 < n1 ? n0 : n1) - ringingSlack;
      const hi = (n0 > n1 ? n0 : n1) + ringingSlack;
      out[dstRow + x] = acc < lo ? lo : acc > hi ? hi : acc;
    }
  }

  return out;
}

/**
 * Separable 3x3 Gaussian convolution for PSF blur inside Richardson-Lucy deconvolution.
 */
function convolveGaussian3x3(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const k1 = Math.exp(-0.5 / (sigma * sigma));
  const norm = 1 + 2 * k1;
  const wc = 1 / norm;
  const wn = k1 / norm;

  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const xl = x > 0 ? x - 1 : 0;
      const xr = x < w - 1 ? x + 1 : w - 1;
      tmp[row + x] = src[row + xl] * wn + src[row + x] * wc + src[row + xr] * wn;
    }
  }

  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const yt = (y > 0 ? y - 1 : 0) * w;
    const yc = y * w;
    const yb = (y < h - 1 ? y + 1 : h - 1) * w;
    for (let x = 0; x < w; x++) {
      out[yc + x] = tmp[yt + x] * wn + tmp[yc + x] * wc + tmp[yb + x] * wn;
    }
  }
  return out;
}

/**
 * Edge-preserving bilateral filter on planar Float32 channel.
 * Used in YCbCr domain: smooths chroma blotches strongly and cleans compression blocks cleanly.
 */
function bilateralClean(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  rangeSigma: number
): Float32Array {
  const out = new Float32Array(w * h);
  const twoRangeSq = 2 * rangeSigma * rangeSigma;
  const twoSpatialSq = 2 * Math.max(1, radius * 0.75) * Math.max(1, radius * 0.75);

  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(w - 1, x + radius);
      const cIdx = y * w + x;
      const cVal = src[cIdx];

      let sumW = 0;
      let sumV = 0;

      for (let ny = y0; ny <= y1; ny++) {
        const dy = ny - y;
        const nRow = ny * w;
        for (let nx = x0; nx <= x1; nx++) {
          const dx = nx - x;
          const v = src[nRow + nx];
          const dVal = v - cVal;
          const wSpatial = Math.exp(-(dx * dx + dy * dy) / twoSpatialSq);
          const wRange = Math.exp(-(dVal * dVal) / twoRangeSq);
          const wt = wSpatial * wRange;
          sumW += wt;
          sumV += v * wt;
        }
      }

      out[cIdx] = sumW > 0 ? sumV / sumW : cVal;
    }
  }
  return out;
}

/**
 * Structure-Guided Damped Richardson-Lucy Optical Deblurring on luminance.
 * Evaluates 8-neighborhood gradient coherence so real facial contours (eyes, eyelashes,
 * eyebrows, beard, hair, glasses) get crisp optical refocusing while flat cheeks stay smooth.
 */
function richardsonLucyDeblur(
  observed: Float32Array,
  w: number,
  h: number,
  iterations: number,
  psfSigma: number,
  maxDrift: number
): Float32Array {
  const n = w * h;
  const estimate = new Float32Array(observed);
  const ratio = new Float32Array(n);

  const activity = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const yt = (y > 0 ? y - 1 : 0) * w;
    const yc = y * w;
    const yb = (y < h - 1 ? y + 1 : h - 1) * w;
    for (let x = 0; x < w; x++) {
      const xl = x > 0 ? x - 1 : 0;
      const xr = x < w - 1 ? x + 1 : w - 1;
      const center = observed[yc + x];
      const dN = Math.abs(observed[yt + x] - center);
      const dS = Math.abs(observed[yb + x] - center);
      const dW = Math.abs(observed[yc + xl] - center);
      const dE = Math.abs(observed[yc + xr] - center);
      const dNW = Math.abs(observed[yt + xl] - center);
      const dNE = Math.abs(observed[yt + xr] - center);
      const dSW = Math.abs(observed[yb + xl] - center);
      const dSE = Math.abs(observed[yb + xr] - center);
      const maxDiff = Math.max(dN, dS, dW, dE, dNW * 0.88, dNE * 0.88, dSW * 0.88, dSE * 0.88);
      // Smooth ramp from 0.14 in completely flat background/cheek zones up to 1.0 along real edges
      activity[yc + x] = clampVal((maxDiff - 1.4) / 8.5, 0.14, 1.0);
    }
  }

  for (let iter = 0; iter < iterations; iter++) {
    const blurred = convolveGaussian3x3(estimate, w, h, psfSigma);
    for (let i = 0; i < n; i++) {
      const obs = observed[i] + 1.0;
      const blr = blurred[i] + 1.0;
      ratio[i] = obs / blr;
    }
    const correction = convolveGaussian3x3(ratio, w, h, psfSigma);
    for (let i = 0; i < n; i++) {
      const c = clampVal(correction[i], 0.77, 1.27);
      const dampedC = 1 + (c - 1) * activity[i];
      const nextVal = estimate[i] * dampedC;
      const orig = observed[i];
      estimate[i] = clampVal(nextVal, Math.max(0, orig - maxDrift), Math.min(255, orig + maxDrift));
    }
  }

  return estimate;
}

/**
 * O(N) Summed-Area-Table (Integral Image) fast two-pass quasi-Gaussian box blur.
 */
function fastBoxBlurSAT(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  if (radius < 1) return new Float32Array(src);
  const sat = new Float64Array((w + 1) * (h + 1));
  const out = new Float32Array(w * h);
  const stride = w + 1;

  for (let y = 1; y <= h; y++) {
    let rowSum = 0;
    const srcRow = (y - 1) * w;
    const satRow = y * stride;
    const satPrev = (y - 1) * stride;
    for (let x = 1; x <= w; x++) {
      rowSum += src[srcRow + (x - 1)];
      sat[satRow + x] = sat[satPrev + x] + rowSum;
    }
  }

  for (let y = 0; y < h; y++) {
    const yTop = Math.max(0, y - radius);
    const yBot = Math.min(h - 1, y + radius);
    const sTop = yTop * stride;
    const sBot = (yBot + 1) * stride;
    const dy = yBot - yTop + 1;
    const outRow = y * w;

    for (let x = 0; x < w; x++) {
      const xLeft = Math.max(0, x - radius);
      const xRight = Math.min(w - 1, x + radius);
      const area = (xRight - xLeft + 1) * dy;
      const sum =
        sat[sBot + (xRight + 1)] -
        sat[sBot + xLeft] -
        sat[sTop + (xRight + 1)] +
        sat[sTop + xLeft];
      out[outRow + x] = sum / area;
    }
  }

  return out;
}

function fastSmoothBand(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const pass1 = fastBoxBlurSAT(src, w, h, radius);
  const pass2Radius = Math.max(1, Math.round(radius * 0.72));
  return fastBoxBlurSAT(pass1, w, h, pass2Radius);
}

/**
 * Deterministic fast spatial hash in [-1, 1] for subtle organic micro-grain on heavy upscales.
 */
function deterministicMicroNoise(x: number, y: number): number {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return ((n & 0xffff) / 32767.5) - 1.0;
}

/**
 * Full photographic portrait super-resolution & upgraded natural clarity pipeline:
 * 1. Working resolution normalization (up to 1360px source)
 * 2. YCbCr conversion + Chroma JPEG blotch cleanup + gentle block-aware Luma pre-clean
 * 3. Structure-guided Richardson-Lucy optical deconvolution (refocuses eyes/lashes/hair/beard)
 * 4. Multi-stage Anti-Ringing Clamped Lanczos-3 upscaling with intermediate polish from 1.65x+
 * 5. Scale-matched 3-band SAT clarity with asymmetric bright-halo suppression + velvety skin protection
 * 6. Adaptive tonal dynamic-range recovery + natural chroma preservation
 */
function runPortraitSuperResolution(
  img: HTMLImageElement,
  _preset: PortraitEnhancePreset
): { canvas: HTMLCanvasElement; origW: number; origH: number } | null {
  const origW = Math.max(1, img.naturalWidth || img.width || 1);
  const origH = Math.max(1, img.naturalHeight || img.height || 1);

  // Step 1: Extract pixels cleanly at native resolution (capped at 1360px if huge)
  let workW = origW;
  let workH = origH;
  const maxOrig = Math.max(origW, origH);
  if (maxOrig > 1360) {
    const s = 1360 / maxOrig;
    workW = Math.max(1, Math.round(origW * s));
    workH = Math.max(1, Math.round(origH * s));
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = workW;
  srcCanvas.height = workH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) return null;
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = 'high';
  srcCtx.drawImage(img, 0, 0, workW, workH);

  let imageData: ImageData;
  try {
    imageData = srcCtx.getImageData(0, 0, workW, workH);
  } catch {
    return null;
  }

  const rgba = imageData.data;
  const workCount = workW * workH;
  const Y = new Float32Array(workCount);
  const Cb = new Float32Array(workCount);
  const Cr = new Float32Array(workCount);

  let chromaEnergySum = 0;
  for (let i = 0; i < workCount; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    Y[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const cbVal = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const crVal = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    Cb[i] = cbVal;
    Cr[i] = crVal;
    chromaEnergySum += Math.abs(cbVal - 128) + Math.abs(crVal - 128);
  }
  const avgChroma = chromaEnergySum / Math.max(1, workCount);

  const minWork = Math.min(workW, workH);
  const isVerySmall = minWork < 260;
  const isSmall = minWork < 520;
  const isMedium = minWork < 760;

  // Step 2: YCbCr bilateral noise & compression block cleanup before sharpening
  const cleanCb = bilateralClean(Cb, workW, workH, isSmall ? 2 : 1, 14);
  const cleanCr = bilateralClean(Cr, workW, workH, isSmall ? 2 : 1, 14);
  const preCleanedY = isMedium
    ? bilateralClean(Y, workW, workH, 1, isVerySmall ? 12 : isSmall ? 9 : 6.5)
    : Y;

  // Step 3: Structure-guided optical deblurring at native resolution before enlargement
  const deconvIters = isSmall ? 5 : isMedium ? 4 : 3;
  const psfSigma = isVerySmall ? 0.86 : isSmall ? 0.74 : 0.60;
  const maxDrift = isSmall ? 34 : 28;
  const deblurredY = richardsonLucyDeblur(preCleanedY, workW, workH, deconvIters, psfSigma, maxDrift);

  // Step 4: High-resolution Lanczos-3 upscaling with intermediate polish from 1.65x+
  const targetMaxDim =
    maxOrig < 960
      ? Math.min(1260, Math.max(1060, Math.round(maxOrig * 2.8)))
      : Math.min(maxOrig, 1360);

  const totalScale = targetMaxDim / Math.max(workW, workH);
  const dstW = Math.max(workW, Math.round(workW * totalScale));
  const dstH = Math.max(workH, Math.round(workH * totalScale));

  let upY: Float32Array;
  let upCb: Float32Array;
  let upCr: Float32Array;

  if (totalScale > 1.65) {
    // 2-stage progressive Lanczos-3 with intermediate focus polish (sharpens 512–640px portraits at 2x cleanly)
    const midScale = Math.sqrt(totalScale);
    const midW = Math.max(workW, Math.round(workW * midScale));
    const midH = Math.max(workH, Math.round(workH * midScale));

    const midY = resampleLanczos3AR(deblurredY, workW, workH, midW, midH, 5.2);
    const polishedMidY = richardsonLucyDeblur(midY, midW, midH, 2, 0.64, 20);

    upY = resampleLanczos3AR(polishedMidY, midW, midH, dstW, dstH, 4.5);
    upCb = resampleLanczos3AR(cleanCb, workW, workH, dstW, dstH, 2.0);
    upCr = resampleLanczos3AR(cleanCr, workW, workH, dstW, dstH, 2.0);
  } else {
    upY = resampleLanczos3AR(deblurredY, workW, workH, dstW, dstH, 4.8);
    upCb = resampleLanczos3AR(cleanCb, workW, workH, dstW, dstH, 2.0);
    upCr = resampleLanczos3AR(cleanCr, workW, workH, dstW, dstH, 2.0);
  }

  // Step 5: Scale-matched 3-band SAT clarity with asymmetric halo guard & skin smoothness protection
  const dstCount = dstW * dstH;
  const upscaleRatio = dstW / workW;

  const rFine = clampVal(Math.round(upscaleRatio * 0.92), 2, 7);
  const rMid = clampVal(Math.round(upscaleRatio * 2.25), 5, 16);
  const rCoarse = clampVal(Math.round(Math.max(dstW, dstH) * 0.055), 24, 68);

  const blurFine = fastSmoothBand(upY, dstW, dstH, rFine);
  const blurMid = fastSmoothBand(upY, dstW, dstH, rMid);
  const blurCoarse = fastSmoothBand(upY, dstW, dstH, rCoarse);

  // Measure tonal histogram for gentle archival contrast recovery
  const hist = new Uint32Array(256);
  for (let i = 0; i < dstCount; i++) {
    hist[clampByte(upY[i])]++;
  }
  const lowTarget = Math.floor(dstCount * 0.015);
  const highTarget = Math.floor(dstCount * 0.985);
  const medTarget = Math.floor(dstCount * 0.5);
  let acc = 0;
  let lumLow = 0;
  let lumHigh = 255;
  let lumMed = 128;
  let gotLow = false;
  let gotMed = false;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (!gotLow && acc >= lowTarget) {
      lumLow = b;
      gotLow = true;
    }
    if (!gotMed && acc >= medTarget) {
      lumMed = b;
      gotMed = true;
    }
    if (acc >= highTarget) {
      lumHigh = b;
      break;
    }
  }

  const spread = Math.max(28, lumHigh - lumLow);
  const stretchScale = (247 - 9) / spread;
  const contrastBlend =
    spread < 135 ? 0.36 : spread < 185 ? 0.24 : lumLow > 24 || lumHigh < 226 ? 0.15 : 0.06;
  const gammaLift = lumMed < 92 ? 0.91 : lumMed < 110 ? 0.96 : 1.0;

  // Upgraded natural clarity gains: deeper micro-feature definition, zero plastic look
  const fineGain = isSmall ? 1.24 : isMedium ? 1.06 : 0.94;
  const midGain = isSmall ? 0.54 : 0.42;
  const coarseGain = 0.16;
  const softLimitFine = 24;
  const softLimitMid = 17;

  // Keep skin colors faithful: boost vibrancy very subtly only on washed-out archival photos
  const satBoost = avgChroma < 12 ? 1.035 : avgChroma < 22 ? 1.022 : 1.01;
  const grainAmp = upscaleRatio >= 2.35 ? 0.65 : 0.0;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = dstW;
  outCanvas.height = dstH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return null;

  const outImgData = outCtx.createImageData(dstW, dstH);
  const outBytes = outImgData.data;

  for (let y = 0; y < dstH; y++) {
    const row = y * dstW;
    for (let x = 0; x < dstW; x++) {
      const i = row + x;
      const yBase = upY[i];
      const cb = upCb[i] - 128;
      const cr = upCr[i] - 128;

      const dFine = yBase - blurFine[i];
      const dMid = blurFine[i] - blurMid[i];
      const dCoarse = blurMid[i] - blurCoarse[i];

      // Protect smooth facial skin while letting eyes, eyelashes, brows, beard & hair gain crisp detail
      const isWarmSkinChroma = cr > 6 && cr < 44 && cb > -34 && cb < 8;
      const edgeEnergy = Math.abs(dFine) + Math.abs(dMid);
      const featureWeight =
        isWarmSkinChroma && edgeEnergy < 12
          ? 0.28 + (edgeEnergy / 12) * 0.42
          : clampVal(0.42 + edgeEnergy / 11, 0.42, 1.15);

      // Asymmetric halo protection: slightly damp bright edge overshoots while keeping dark contours (pupils, lashes, hairline) sharp
      const brightHaloDamp = dFine > 0 ? 0.86 : 1.04;
      const fineContrib = softLimitFine * Math.tanh((dFine * fineGain * featureWeight * brightHaloDamp) / softLimitFine);
      const midContrib = softLimitMid * Math.tanh((dMid * midGain * (0.55 + 0.45 * featureWeight)) / softLimitMid);
      const coarseContrib = 13 * Math.tanh((dCoarse * coarseGain) / 13);

      // Protect bright highlights & deep shadows from clipping
      const shoulderGuard =
        yBase > 228
          ? clampVal((255 - yBase) / 27, 0.14, 1)
          : yBase < 20
          ? clampVal(yBase / 20, 0.25, 1)
          : 1.0;

      let yFinal = yBase + (fineContrib + midContrib + coarseContrib) * shoulderGuard;

      if (grainAmp > 0) {
        const flatFactor = clampVal(1.0 - edgeEnergy / 14, 0.12, 1.0);
        yFinal += deterministicMicroNoise(x, y) * grainAmp * flatFactor;
      }

      yFinal = clampVal(yFinal, 0, 255);

      if (gammaLift !== 1.0 && yFinal > 0) {
        yFinal = 255 * Math.pow(yFinal / 255, gammaLift);
      }
      if (contrastBlend > 0) {
        const stretched = clampVal((yFinal - lumLow) * stretchScale + 9, 0, 255);
        yFinal = yFinal * (1 - contrastBlend) + stretched * contrastBlend;
      }

      const cbAdj = cb * satBoost;
      const crAdj = cr * satBoost;

      // ITU-R BT.601 YCbCr -> RGB
      const rOut = yFinal + 1.402 * crAdj;
      const gOut = yFinal - 0.344136 * cbAdj - 0.714136 * crAdj;
      const bOut = yFinal + 1.772 * cbAdj;

      const p = i * 4;
      outBytes[p] = clampByte(rOut);
      outBytes[p + 1] = clampByte(gOut);
      outBytes[p + 2] = clampByte(bOut);
      outBytes[p + 3] = 255;
    }
  }

  outCtx.putImageData(outImgData, 0, 0);
  return { canvas: outCanvas, origW, origH };
}

/**
 * Produces a sharp, upscaled, naturally restored viewing version of any member portrait.
 * Uses structure-guided Richardson-Lucy deblurring + Clamped Lanczos-3 upscaling + Skin-guarded clarity.
 */
export async function enhancePortraitForViewing(
  src: string,
  preset: PortraitEnhancePreset = 'natural'
): Promise<EnhancedPortraitResult> {
  if (!src) {
    return {
      originalUrl: src,
      enhancedUrl: src,
      originalWidth: 0,
      originalHeight: 0,
      enhancedWidth: 0,
      enhancedHeight: 0,
      wasLowQuality: false,
      usedPixelEnhancement: false,
      preset,
    };
  }

  const cacheKey = `${src}__${preset}`;
  const cached = portraitCache.get(cacheKey);
  if (cached) return cached;

  if (src.startsWith('data:image/svg+xml')) {
    const svgResult: EnhancedPortraitResult = {
      originalUrl: src,
      enhancedUrl: src,
      originalWidth: 512,
      originalHeight: 512,
      enhancedWidth: 1024,
      enhancedHeight: 1024,
      wasLowQuality: false,
      usedPixelEnhancement: false,
      preset,
    };
    setCacheEntry(cacheKey, svgResult);
    return svgResult;
  }

  let img: HTMLImageElement;
  let corsAllowed = true;
  try {
    img = await loadImageElement(src, true);
  } catch {
    corsAllowed = false;
    try {
      img = await loadImageElement(src, false);
    } catch {
      return {
        originalUrl: src,
        enhancedUrl: src,
        originalWidth: 0,
        originalHeight: 0,
        enhancedWidth: 0,
        enhancedHeight: 0,
        wasLowQuality: false,
        usedPixelEnhancement: false,
        preset,
      };
    }
  }

  const origW = img.naturalWidth || img.width || 0;
  const origH = img.naturalHeight || img.height || 0;
  if (origW === 0 || origH === 0) {
    return {
      originalUrl: src,
      enhancedUrl: src,
      originalWidth: origW,
      originalHeight: origH,
      enhancedWidth: origW,
      enhancedHeight: origH,
      wasLowQuality: false,
      usedPixelEnhancement: false,
      preset,
    };
  }

  const maxOrigDim = Math.max(origW, origH);
  const minOrigDim = Math.min(origW, origH);
  const wasLowQuality = minOrigDim < 560 || maxOrigDim < 720;

  if (!corsAllowed) {
    const targetMax =
      maxOrigDim < 960
        ? Math.min(1220, Math.max(1024, Math.round(maxOrigDim * 2.8)))
        : Math.min(maxOrigDim, 1360);
    const scale = targetMax / maxOrigDim;
    const result: EnhancedPortraitResult = {
      originalUrl: src,
      enhancedUrl: src,
      originalWidth: origW,
      originalHeight: origH,
      enhancedWidth: Math.round(origW * scale),
      enhancedHeight: Math.round(origH * scale),
      wasLowQuality,
      usedPixelEnhancement: false,
      preset,
    };
    setCacheEntry(cacheKey, result);
    return result;
  }

  // Yield briefly before heavy pixel math so the lightbox opens immediately with zero lag
  await new Promise((r) => setTimeout(r, 12));

  const processed = runPortraitSuperResolution(img, preset);
  if (!processed) {
    const fallback: EnhancedPortraitResult = {
      originalUrl: src,
      enhancedUrl: src,
      originalWidth: origW,
      originalHeight: origH,
      enhancedWidth: origW,
      enhancedHeight: origH,
      wasLowQuality,
      usedPixelEnhancement: false,
      preset,
    };
    setCacheEntry(cacheKey, fallback);
    return fallback;
  }

  let enhancedUrl = src;
  try {
    const preferPng = src.startsWith('data:image/png');
    enhancedUrl = preferPng
      ? processed.canvas.toDataURL('image/png')
      : processed.canvas.toDataURL('image/jpeg', 0.94);
  } catch {
    enhancedUrl = src;
  }

  const result: EnhancedPortraitResult = {
    originalUrl: src,
    enhancedUrl,
    originalWidth: origW,
    originalHeight: origH,
    enhancedWidth: processed.canvas.width,
    enhancedHeight: processed.canvas.height,
    wasLowQuality,
    usedPixelEnhancement: enhancedUrl !== src,
    preset,
  };

  setCacheEntry(cacheKey, result);
  return result;
}
