import path from 'node:path';

export const SERVER_CONFIG = {
  port: Number(process.env.PORT || 3000),
  maxFileSizeBytes: 15 * 1024 * 1024, // 15 MB
  allowedImageMimeTypes: new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ]),
  allowedPdfMimeTypes: new Set(['application/pdf']),
  sqliteDbPath: path.resolve(process.cwd(), 'visionvoice.db'),
  ocrLanguages: {
    en: { tessCode: 'eng', label: 'English' },
    kn: { tessCode: 'kan+eng', label: 'Kannada' },
    hi: { tessCode: 'hin+eng', label: 'Hindi' },
    te: { tessCode: 'tel+eng', label: 'Telugu' },
    ta: { tessCode: 'tam+eng', label: 'Tamil' },
  } as const,
};

export type SupportedLangKey = keyof typeof SERVER_CONFIG.ocrLanguages;
