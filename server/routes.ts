import express, { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { SERVER_CONFIG, SupportedLangKey } from './config.ts';
import {
  clearAllSavedDocuments,
  deleteSavedDocument,
  getSettings,
  listSavedDocuments,
  saveDocumentWithConsent,
  updateSettings,
} from './dbService.ts';
import { runOcrOnImageBuffer } from './ocrService.ts';
import { analyzeCameraFrameBuffer, DocumentCorners } from './imageService.ts';
import { extractTextFromPdfBuffer } from './pdfService.ts';
import {
  AiAssistantMode,
  analyzeDocumentWithGemini,
  interpretVoiceIntentWithGemini,
  isGeminiConfigured,
} from './aiService.ts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: SERVER_CONFIG.maxFileSizeBytes,
    files: 1,
  },
});

function isValidLang(val: unknown): val is SupportedLangKey {
  return typeof val === 'string' && val in SERVER_CONFIG.ocrLanguages;
}

function parseDocumentCorners(raw: unknown): DocumentCorners | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DocumentCorners>;
    const pts = [parsed.topLeft, parsed.topRight, parsed.bottomRight, parsed.bottomLeft];
    for (const p of pts) {
      if (
        !p ||
        typeof p.x !== 'number' ||
        typeof p.y !== 'number' ||
        p.x < 0 ||
        p.x > 1 ||
        p.y < 0 ||
        p.y > 1
      ) {
        return null;
      }
    }
    return parsed as DocumentCorners;
  } catch {
    return null;
  }
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      ocrEngine: 'tesseract.js',
      pdfEngine: 'pdfjs-dist',
      database: 'sqlite',
      aiConfigured: isGeminiConfigured(),
      supportedLanguages: Object.entries(SERVER_CONFIG.ocrLanguages).map(([code, meta]) => ({
        code,
        tessCode: meta.tessCode,
        label: meta.label,
      })),
    });
  });

  router.post(
    '/vision/analyze-frame',
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'No camera frame image was provided.' });
          return;
        }
        if (!SERVER_CONFIG.allowedImageMimeTypes.has(req.file.mimetype.toLowerCase())) {
          res.status(400).json({ error: 'Unsupported frame format.' });
          return;
        }
        const analysis = await analyzeCameraFrameBuffer(req.file.buffer);
        res.json(analysis);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/ocr',
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.file) {
          res.status(400).json({
            error: 'No image file was received. Please select a JPG, JPEG, or PNG image or capture a camera frame.',
          });
          return;
        }

        if (!SERVER_CONFIG.allowedImageMimeTypes.has(req.file.mimetype.toLowerCase())) {
          res.status(400).json({
            error: `Unsupported image format (${req.file.mimetype}). Please upload a JPG, JPEG, PNG, or WebP image.`,
          });
          return;
        }

        const lang: SupportedLangKey = isValidLang(req.body?.language) ? req.body.language : 'en';
        const applyThreshold = req.body?.threshold === 'true' || req.body?.threshold === true;
        const corners = parseDocumentCorners(req.body?.corners);

        const result = await runOcrOnImageBuffer(req.file.buffer, lang, applyThreshold, corners);
        res.json({
          success: true,
          ...result,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/pdf',
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.file) {
          res.status(400).json({
            error: 'No PDF file was received. Please choose a valid PDF document.',
          });
          return;
        }

        const isPdfMime = SERVER_CONFIG.allowedPdfMimeTypes.has(req.file.mimetype.toLowerCase());
        const isPdfExt = req.file.originalname.toLowerCase().endsWith('.pdf');
        if (!isPdfMime && !isPdfExt) {
          res.status(400).json({
            error: `Invalid file format (${req.file.mimetype}). Please upload a PDF (.pdf) document.`,
          });
          return;
        }

        const result = await extractTextFromPdfBuffer(req.file.buffer);
        res.json({
          success: true,
          fileName: req.file.originalname,
          ...result,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/ai/analyze', async (req: Request, res: Response) => {
    try {
      const { mode, documentText, question, languageLabel, consent } = req.body ?? {};

      if (consent !== true) {
        res.status(400).json({
          error: 'Explicit user consent is required before sending document text to the AI assistant.',
        });
        return;
      }

      const validModes = new Set<AiAssistantMode>(['summarize', 'explain', 'keypoints', 'ask']);
      if (!validModes.has(mode)) {
        res.status(400).json({ error: 'Invalid AI assistant action mode.' });
        return;
      }

      if (typeof documentText !== 'string' || documentText.trim().length < 5) {
        res.status(400).json({
          error: 'No document text is loaded. Scan or upload a document before asking the AI assistant.',
        });
        return;
      }

      if (mode === 'ask' && (typeof question !== 'string' || !question.trim())) {
        res.status(400).json({ error: 'Please enter or speak a question about the document.' });
        return;
      }

      if (!isGeminiConfigured()) {
        res.status(503).json({
          error:
            'The optional AI Document Assistant is not configured because GEMINI_API_KEY is not set on the server. All OCR scanning, PDF reading, speech playback, and voice commands remain fully available.',
          code: 'GEMINI_NOT_CONFIGURED',
        });
        return;
      }

      const result = await analyzeDocumentWithGemini({
        mode,
        documentText,
        question: typeof question === 'string' ? question : undefined,
        languageLabel: typeof languageLabel === 'string' ? languageLabel : undefined,
      });

      res.json({
        success: true,
        ...result,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected AI service error.';
      if (message.includes('403') || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'The configured Gemini API key appears invalid or lacks permission. Check Settings > Secrets.',
        });
        return;
      }
      if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'AI service rate limit reached. Please wait a moment and try again.',
        });
        return;
      }
      res.status(500).json({
        error: `Unable to reach the AI assistant right now: ${message}`,
      });
    }
  });

  router.post('/voice/interpret', async (req: Request, res: Response) => {
    try {
      const { transcript, hasPendingConfirmation, hasLoadedDocument, availableFileNames } =
        req.body ?? {};
      if (typeof transcript !== 'string' || !transcript.trim()) {
        res.status(400).json({ error: 'Transcript is required.' });
        return;
      }
      if (!isGeminiConfigured()) {
        res.json({
          type: 'UNKNOWN',
          spokenConfirmation: "Sorry, I didn't understand that command. Please repeat.",
        });
        return;
      }
      const result = await interpretVoiceIntentWithGemini({
        transcript: transcript.slice(0, 300),
        hasPendingConfirmation: Boolean(hasPendingConfirmation),
        hasLoadedDocument: Boolean(hasLoadedDocument),
        availableFileNames: Array.isArray(availableFileNames)
          ? availableFileNames.filter((n): n is string => typeof n === 'string')
          : [],
      });
      res.json(result);
    } catch {
      res.json({
        type: 'UNKNOWN',
        spokenConfirmation: "Sorry, I didn't understand that command. Please repeat.",
      });
    }
  });

  router.get('/settings', (_req: Request, res: Response) => {
    res.json(getSettings());
  });

  router.put('/settings', (req: Request, res: Response) => {
    const updated = updateSettings(req.body ?? {});
    res.json(updated);
  });

  router.get('/library', (_req: Request, res: Response) => {
    res.json({ documents: listSavedDocuments() });
  });

  router.post('/library', (req: Request, res: Response) => {
    const { title, sourceType, language, content, consent } = req.body ?? {};
    if (consent !== true) {
      res.status(400).json({
        error: 'Explicit consent is required before saving a document locally.',
      });
      return;
    }
    if (typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Cannot save an empty document.' });
      return;
    }
    const validSourceTypes = new Set(['camera', 'image', 'pdf', 'sample', 'text']);
    const safeSourceType = validSourceTypes.has(sourceType) ? sourceType : 'image';

    const saved = saveDocumentWithConsent({
      title: typeof title === 'string' ? title : 'Scanned Document',
      sourceType: safeSourceType,
      language: typeof language === 'string' ? language : 'en',
      content,
    });
    res.status(201).json(saved);
  });

  router.delete('/library/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid document ID.' });
      return;
    }
    const deleted = deleteSavedDocument(id);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  router.delete('/library', (_req: Request, res: Response) => {
    clearAllSavedDocuments();
    res.json({ cleared: true });
  });

  // Multer & general API error handler
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({
          error: 'File is too large. Please upload an image or PDF smaller than 15 MB.',
        });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    const message = err instanceof Error ? err.message : 'An unexpected server error occurred.';
    res.status(500).json({ error: message });
  });

  return router;
}
