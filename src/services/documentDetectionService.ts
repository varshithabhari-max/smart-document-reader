import { DocumentCorners, VisionFrameAnalysis } from '../types';

/**
 * Real-time computer vision document detector running on live camera VideoFrames.
 * Performs grayscale conversion, Laplacian blur variance measurement, Sobel gradient
 * edge detection, paper/document contour bounding, 4-corner estimation, tilt calculation,
 * and deterministic spoken alignment guidance.
 */
export function analyzeVideoFrameCV(
  video: HTMLVideoElement,
  scratchCanvas: HTMLCanvasElement,
): VisionFrameAnalysis {
  const w = 240;
  const aspect = video.videoHeight > 0 && video.videoWidth > 0 ? video.videoHeight / video.videoWidth : 0.75;
  const h = Math.max(90, Math.round(w * aspect));

  if (scratchCanvas.width !== w || scratchCanvas.height !== h) {
    scratchCanvas.width = w;
    scratchCanvas.height = h;
  }

  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || video.readyState < 2) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'IDLE',
      guidance: 'Waiting for camera video stream.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore: 0, meanLuminance: 0 },
    };
  }

  ctx.drawImage(video, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const gray = new Float32Array(w * h);
  let lumSum = 0;
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    gray[i] = lum;
    lumSum += lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const meanLuminance = Math.round(lumSum / (w * h));

  // Laplacian variance blur metric
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const lap =
        4 * gray[idx] -
        gray[idx - 1] -
        gray[idx + 1] -
        gray[idx - w] -
        gray[idx + w];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const blurScore = Math.round(lapCount > 0 ? lapSqSum / lapCount - lapMean * lapMean : 0);

  if (meanLuminance < 46 && maxLum < 115) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'TOO_DARK',
      guidance: 'Improve the lighting. Turn on a light or move to a brighter area.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  if (meanLuminance > 245 && maxLum - minLum < 18) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'TOO_BRIGHT',
      guidance: 'Camera sees a blank bright surface. Place your printed document in view.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  // Adaptive foreground detection: bright paper OR high-gradient printed text blocks
  const paperThreshold = Math.min(220, Math.max(95, meanLuminance * 1.06));
  const fgMask = new Uint8Array(w * h);
  let fgCount = 0;

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      const gx =
        -gray[idx - w - 1] +
        gray[idx - w + 1] -
        2 * gray[idx - 1] +
        2 * gray[idx + 1] -
        gray[idx + w - 1] +
        gray[idx + w + 1];
      const gy =
        -gray[idx - w - 1] -
        2 * gray[idx - w] -
        gray[idx - w + 1] +
        gray[idx + w - 1] +
        2 * gray[idx + w] +
        gray[idx + w + 1];
      const edge = Math.hypot(gx, gy);

      if (gray[idx] > paperThreshold || edge > 48) {
        fgMask[idx] = 1;
        fgCount++;
      }
    }
  }

  if (fgCount < w * h * 0.03 || (maxLum - minLum < 28 && blurScore < 20)) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'NO_DOCUMENT',
      guidance: 'No document detected. Hold a printed page in front of the camera.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  // 4-corner estimation from dense foreground region
  let minSum = Infinity;
  let maxSum = -Infinity;
  let minDiff = Infinity;
  let maxDiff = -Infinity;
  let tl = { x: 0, y: 0 };
  let br = { x: w - 1, y: h - 1 };
  let tr = { x: w - 1, y: 0 };
  let bl = { x: 0, y: h - 1 };

  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  let denseCount = 0;

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      if (!fgMask[idx]) continue;
      const neighbors =
        fgMask[idx - 1] + fgMask[idx + 1] + fgMask[idx - w] + fgMask[idx + w];
      if (neighbors < 3) continue;

      denseCount++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      const s = x + y;
      const d = x - y;
      if (s < minSum) {
        minSum = s;
        tl = { x, y };
      }
      if (s > maxSum) {
        maxSum = s;
        br = { x, y };
      }
      if (d > maxDiff) {
        maxDiff = d;
        tr = { x, y };
      }
      if (d < minDiff) {
        minDiff = d;
        bl = { x, y };
      }
    }
  }

  if (denseCount < w * h * 0.025 || maxX <= minX || maxY <= minY) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'NO_DOCUMENT',
      guidance: 'Document edges are unclear. Hold the full page clearly inside the camera view.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  const coverage = ((maxX - minX) * (maxY - minY)) / (w * h);
  const centerX = (minX + maxX) / 2 / w;
  const centerY = (minY + maxY) / 2 / h;
  const tiltDegrees = Math.round(
    (Math.atan2(tr.y - tl.y, Math.max(1, tr.x - tl.x)) * 180) / Math.PI,
  );

  const corners: DocumentCorners = {
    topLeft: { x: tl.x / w, y: tl.y / h },
    topRight: { x: tr.x / w, y: tr.y / h },
    bottomRight: { x: br.x / w, y: br.y / h },
    bottomLeft: { x: bl.x / w, y: bl.y / h },
  };

  if (coverage < 0.22) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'TOO_FAR',
      guidance: 'Move closer.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (coverage > 0.93 && (minX <= 3 || maxX >= w - 4) && (minY <= 3 || maxY >= h - 4)) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'TOO_CLOSE',
      guidance: 'Move farther away.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerX < 0.37 || (minX <= 3 && maxX < w - 12)) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly right.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerX > 0.63 || (maxX >= w - 4 && minX > 12)) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly left.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerY < 0.37 || (minY <= 3 && maxY < h - 12)) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly downward.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerY > 0.63 || (maxY >= h - 4 && minY > 12)) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly upward.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (Math.abs(tiltDegrees) > 12) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'TILTED',
      guidance: 'Tilt the document slightly to straighten it.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (blurScore < 42) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'BLURRY',
      guidance: 'Image is blurry. Hold steady.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  return {
    documentDetected: true,
    isAligned: true,
    status: 'ALIGNED',
    guidance: 'Document positioned correctly.',
    corners,
    metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
  };
}

export function areCornersStable(
  prev: DocumentCorners | null,
  curr: DocumentCorners | null,
  maxDelta = 0.035,
): boolean {
  if (!prev || !curr) return false;
  const pts: Array<[keyof DocumentCorners]> = [
    ['topLeft'],
    ['topRight'],
    ['bottomRight'],
    ['bottomLeft'],
  ];
  return pts.every(([key]) => {
    const dx = Math.abs(prev[key].x - curr[key].x);
    const dy = Math.abs(prev[key].y - curr[key].y);
    return dx <= maxDelta && dy <= maxDelta;
  });
}
