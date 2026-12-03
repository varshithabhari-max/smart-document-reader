import { createWorker, PSM } from 'tesseract.js';
import { SERVER_CONFIG, SupportedLangKey } from './config.ts';
import { DocumentCorners, preprocessImageForOcr } from './imageService.ts';

export interface OcrResult {
  text: string;
  confidence: number;
  wordCount: number;
  languageCode: string;
  warnings: string[];
  preprocessing: {
    originalWidth: number;
    originalHeight: number;
    processedWidth: number;
    processedHeight: number;
    meanLuminance: number;
    blurScore: number;
    perspectiveCorrected: boolean;
    appliedSteps: string[];
  };
}

export async function runOcrOnImageBuffer(
  imageBuffer: Buffer,
  langKey: SupportedLangKey = 'en',
  applyThreshold = false,
  corners: DocumentCorners | null = null,
): Promise<OcrResult> {
  const langConfig = SERVER_CONFIG.ocrLanguages[langKey] ?? SERVER_CONFIG.ocrLanguages.en;
  const preprocessed = await preprocessImageForOcr(imageBuffer, {
    applyThreshold,
    corners,
  });
  const warnings = [...preprocessed.warnings];

  const worker = await createWorker(langConfig.tessCode);
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
    });

    const {
      data: { text, confidence },
    } = await worker.recognize(preprocessed.buffer);

    const cleanedText = text
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const wordCount = cleanedText ? cleanedText.split(/\s+/).filter(Boolean).length : 0;
    const roundedConfidence = Math.round(confidence || 0);

    if (!cleanedText || wordCount === 0) {
      warnings.push(
        'No readable text could be detected in this image. Ensure the page is flat, well-lit, and in focus, or try enabling High-Contrast Thresholding.',
      );
    } else if (roundedConfidence < 45) {
      warnings.push(
        `OCR confidence is low (${roundedConfidence}%). Some words may be inaccurate due to glare, blur, or angle.`,
      );
    }

    return {
      text: cleanedText,
      confidence: roundedConfidence,
      wordCount,
      languageCode: langConfig.tessCode,
      warnings,
      preprocessing: {
        originalWidth: preprocessed.originalWidth,
        originalHeight: preprocessed.originalHeight,
        processedWidth: preprocessed.width,
        processedHeight: preprocessed.height,
        meanLuminance: preprocessed.meanLuminance,
        blurScore: preprocessed.blurScore,
        perspectiveCorrected: preprocessed.perspectiveCorrected,
        appliedSteps: preprocessed.appliedSteps,
      },
    };
  } finally {
    await worker.terminate();
  }
}
