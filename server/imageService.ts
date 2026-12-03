import { Jimp, JimpMime } from 'jimp';

export interface NormalizedPoint {
  x: number; // 0..1
  y: number; // 0..1
}

export interface DocumentCorners {
  topLeft: NormalizedPoint;
  topRight: NormalizedPoint;
  bottomRight: NormalizedPoint;
  bottomLeft: NormalizedPoint;
}

export interface FrameVisionAnalysis {
  documentDetected: boolean;
  isAligned: boolean;
  status:
    | 'NO_DOCUMENT'
    | 'TOO_DARK'
    | 'TOO_BRIGHT'
    | 'BLURRY'
    | 'TOO_CLOSE'
    | 'TOO_FAR'
    | 'OFF_CENTER'
    | 'TILTED'
    | 'ALIGNED';
  guidance: string;
  corners: DocumentCorners | null;
  metrics: {
    coverage: number;
    centerX: number;
    centerY: number;
    tiltDegrees: number;
    blurScore: number;
    meanLuminance: number;
  };
}

export interface PreprocessedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  meanLuminance: number;
  blurScore: number;
  perspectiveCorrected: boolean;
  warnings: string[];
  appliedSteps: string[];
}

/**
 * Solves an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting
 * to compute a 3x3 planar homography mapping destination (0..W, 0..H) -> source (x, y).
 */
function solveHomography(
  srcPts: Array<{ x: number; y: number }>,
  dstPts: Array<{ x: number; y: number }>,
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x: u, y: v } = dstPts[i];
    const { x: X, y: Y } = srcPts[i];
    A.push([u, v, 1, 0, 0, 0, -X * u, -X * v]);
    b.push(X);
    A.push([0, 0, 0, u, v, 1, -Y * u, -Y * v]);
    b.push(Y);
  }

  const n = 8;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(A[row][col]) > Math.abs(A[maxRow][col])) {
        maxRow = row;
      }
    }
    if (Math.abs(A[maxRow][col]) < 1e-9) return null;

    [A[col], A[maxRow]] = [A[maxRow], A[col]];
    [b[col], b[maxRow]] = [b[maxRow], b[col]];

    const pivot = A[col][col];
    for (let j = col; j < n; j++) A[col][j] /= pivot;
    b[col] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j++) {
        A[row][j] -= factor * A[col][j];
      }
      b[row] -= factor * b[col];
    }
  }

  return [...b, 1];
}

/**
 * Applies real bilinear inverse-homography perspective correction given 4 normalized corners.
 */
export function applyPerspectiveCorrection(
  source: InstanceType<typeof Jimp>,
  corners: DocumentCorners,
): InstanceType<typeof Jimp> | null {
  const w = source.width;
  const h = source.height;

  const srcPts = [
    { x: corners.topLeft.x * w, y: corners.topLeft.y * h },
    { x: corners.topRight.x * w, y: corners.topRight.y * h },
    { x: corners.bottomRight.x * w, y: corners.bottomRight.y * h },
    { x: corners.bottomLeft.x * w, y: corners.bottomLeft.y * h },
  ];

  const topWidth = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
  const bottomWidth = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
  const leftHeight = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
  const rightHeight = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);

  const outW = Math.round(Math.max(topWidth, bottomWidth));
  const outH = Math.round(Math.max(leftHeight, rightHeight));

  if (outW < 120 || outH < 120 || outW > 3200 || outH > 3200) {
    return null;
  }

  const dstPts = [
    { x: 0, y: 0 },
    { x: outW - 1, y: 0 },
    { x: outW - 1, y: outH - 1 },
    { x: 0, y: outH - 1 },
  ];

  const H = solveHomography(srcPts, dstPts);
  if (!H) return null;

  const dest = new Jimp({ width: outW, height: outH, color: 0xffffffff });
  const srcData = source.bitmap.data;
  const dstData = dest.bitmap.data;

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const denom = H[6] * x + H[7] * y + H[8];
      if (Math.abs(denom) < 1e-6) continue;
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;

      const fx = sx - x0;
      const fy = sy - y0;
      const idx00 = (y0 * w + x0) * 4;
      const idx10 = (y0 * w + (x0 + 1)) * 4;
      const idx01 = ((y0 + 1) * w + x0) * 4;
      const idx11 = ((y0 + 1) * w + (x0 + 1)) * 4;
      const dstIdx = (y * outW + x) * 4;

      for (let c = 0; c < 3; c++) {
        const v =
          srcData[idx00 + c] * (1 - fx) * (1 - fy) +
          srcData[idx10 + c] * fx * (1 - fy) +
          srcData[idx01 + c] * (1 - fx) * fy +
          srcData[idx11 + c] * fx * fy;
        dstData[dstIdx + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
      dstData[dstIdx + 3] = 255;
    }
  }

  return dest;
}

/**
 * Computes Laplacian variance as an objective sharpness / blur metric.
 */
function computeLaplacianVariance(data: Uint8Array, width: number, height: number): number {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const lap =
        4 * gray[idx] -
        gray[idx - 1] -
        gray[idx + 1] -
        gray[idx - width] -
        gray[idx + width];
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  return sumSq / count - mean * mean;
}

/**
 * Server-side computer vision analysis of a camera frame:
 * detects document region, 4 corners, blur, lighting, tilt, and alignment guidance.
 */
export async function analyzeCameraFrameBuffer(inputBuffer: Buffer): Promise<FrameVisionAnalysis> {
  const image = await Jimp.read(inputBuffer);
  const targetW = 240;
  const scale = targetW / Math.max(1, image.width);
  const targetH = Math.max(80, Math.round(image.height * scale));
  image.resize({ w: targetW, h: targetH });

  const w = image.width;
  const h = image.height;
  const data = new Uint8Array(image.bitmap.data);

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
  const blurScore = Math.round(computeLaplacianVariance(data, w, h));

  if (meanLuminance < 48 && maxLum < 115) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'TOO_DARK',
      guidance: 'Improve the lighting. Turn on a light or move to a brighter area.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  if (meanLuminance > 245 && maxLum - minLum < 20) {
    return {
      documentDetected: false,
      isAligned: false,
      status: 'TOO_BRIGHT',
      guidance: 'Camera sees a blank bright surface. Place your printed document in front of the camera.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  // Sobel edge + bright-paper foreground mask
  const threshold = Math.min(220, Math.max(95, meanLuminance * 1.06));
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

      if (gray[idx] > threshold || edge > 42) {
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
      guidance: 'No document detected. Hold your printed page in front of the camera.',
      corners: null,
      metrics: { coverage: 0, centerX: 0.5, centerY: 0.5, tiltDegrees: 0, blurScore, meanLuminance },
    };
  }

  // Find bounding quad corners via diagonal projections on dense foreground cells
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

  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      if (!fgMask[idx]) continue;
      // 3x3 density filter to reject isolated noise pixels
      const neighbors =
        fgMask[idx - 1] +
        fgMask[idx + 1] +
        fgMask[idx - w] +
        fgMask[idx + w];
      if (neighbors < 3) continue;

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

  const coverage = ((maxX - minX) * (maxY - minY)) / (w * h);
  const centerX = (minX + maxX) / 2 / w;
  const centerY = (minY + maxY) / 2 / h;
  const tiltDegrees = Math.round((Math.atan2(tr.y - tl.y, Math.max(1, tr.x - tl.x)) * 180) / Math.PI);

  const corners: DocumentCorners = {
    topLeft: { x: tl.x / w, y: tl.y / h },
    topRight: { x: tr.x / w, y: tr.y / h },
    bottomRight: { x: br.x / w, y: br.y / h },
    bottomLeft: { x: bl.x / w, y: bl.y / h },
  };

  if (coverage < 0.2) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'TOO_FAR',
      guidance: 'Move closer.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (coverage > 0.92 && (minX <= 3 || maxX >= w - 4) && (minY <= 3 || maxY >= h - 4)) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'TOO_CLOSE',
      guidance: 'Move farther away.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerX < 0.38 || minX <= 3) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly right.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerX > 0.62 || maxX >= w - 4) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly left.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerY < 0.38 || minY <= 3) {
    return {
      documentDetected: true,
      isAligned: false,
      status: 'OFF_CENTER',
      guidance: 'Move slightly downward.',
      corners,
      metrics: { coverage, centerX, centerY, tiltDegrees, blurScore, meanLuminance },
    };
  }

  if (centerY > 0.62 || maxY >= h - 4) {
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

  if (blurScore < 45) {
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

/**
 * Preprocesses document photos/scans before Tesseract OCR:
 * - Applies perspective correction if 4 document corners are provided
 * - Resizes small images up for clearer glyph edges (or caps giant camera frames)
 * - Converts to grayscale
 * - Normalizes dynamic range and boosts contrast
 * - Estimates mean luminance & Laplacian blur score
 */
export async function preprocessImageForOcr(
  inputBuffer: Buffer,
  options: { applyThreshold?: boolean; corners?: DocumentCorners | null } = {},
): Promise<PreprocessedImageResult> {
  let image = await Jimp.read(inputBuffer);
  const originalWidth = image.width;
  const originalHeight = image.height;
  const warnings: string[] = [];
  const appliedSteps: string[] = [];
  let perspectiveCorrected = false;

  if (originalWidth < 250 || originalHeight < 150) {
    warnings.push(
      'Image resolution is quite low. Hold the camera closer or upload a higher-resolution scan for best accuracy.',
    );
  }

  if (options.corners) {
    const warped = applyPerspectiveCorrection(image, options.corners);
    if (warped) {
      image = warped;
      perspectiveCorrected = true;
      appliedSteps.push('Applied 4-corner perspective correction');
    }
  }

  const blurScore = Math.round(
    computeLaplacianVariance(new Uint8Array(image.bitmap.data), image.width, image.height),
  );
  if (blurScore < 35) {
    warnings.push(
      'The image appears slightly blurry. Hold the camera steady for sharper character recognition.',
    );
  }

  // Upscale smaller text captures so Tesseract sees taller character strokes
  if (image.width < 1200 && image.width > 0) {
    const scaleFactor = Math.min(2.0, 1400 / image.width);
    if (scaleFactor > 1.1) {
      image.scale(scaleFactor);
      appliedSteps.push(`Upscaled ${scaleFactor.toFixed(1)}x for OCR clarity`);
    }
  } else if (image.width > 2600) {
    const scaleFactor = 2400 / image.width;
    image.scale(scaleFactor);
    appliedSteps.push('Downscaled oversized camera frame');
  }

  // Convert to grayscale and enhance contrast
  image.greyscale();
  appliedSteps.push('Converted to grayscale');

  image.normalize();
  appliedSteps.push('Normalized lighting & contrast');

  image.contrast(0.28);
  appliedSteps.push('Boosted text-to-paper contrast');

  // Sample average luminance to detect very dark or washed-out captures
  let luminanceSum = 0;
  let sampleCount = 0;
  const stepX = Math.max(1, Math.floor(image.width / 40));
  const stepY = Math.max(1, Math.floor(image.height / 40));
  for (let y = 0; y < image.height; y += stepY) {
    for (let x = 0; x < image.width; x += stepX) {
      const hex = image.getPixelColor(x, y);
      const r = (hex >>> 24) & 0xff;
      luminanceSum += r;
      sampleCount += 1;
    }
  }
  const meanLuminance = sampleCount > 0 ? Math.round(luminanceSum / sampleCount) : 128;

  if (meanLuminance < 55) {
    warnings.push(
      'The captured image appears very dark. Try turning on room lighting or moving nearer to a light source.',
    );
  } else if (meanLuminance > 245) {
    warnings.push(
      'The image appears overly bright or blank. Ensure the printed text fills the camera frame.',
    );
  }

  if (options.applyThreshold) {
    image.threshold({ max: 145 });
    appliedSteps.push('Applied adaptive binarization threshold');
  }

  const outputBuffer = await image.getBuffer(JimpMime.png);

  return {
    buffer: outputBuffer,
    width: image.width,
    height: image.height,
    originalWidth,
    originalHeight,
    meanLuminance,
    blurScore,
    perspectiveCorrected,
    warnings,
    appliedSteps,
  };
}
