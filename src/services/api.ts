import {
  AccessibilitySettings,
  AiMode,
  DocumentCorners,
  LanguageCode,
  ParsedVoiceCommand,
  SavedDocument,
  VisionFrameAnalysis,
  VoiceCommandType,
} from '../types';

export interface OcrApiResponse {
  success: boolean;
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

export interface PdfApiResponse {
  success: boolean;
  fileName: string;
  text: string;
  pageCount: number;
  wordCount: number;
  needsOcr: boolean;
  pages: Array<{ pageNumber: number; text: string }>;
  warnings: string[];
}

export interface HealthApiResponse {
  status: string;
  ocrEngine: string;
  pdfEngine: string;
  database: string;
  aiConfigured: boolean;
}

async function handleJsonResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(payload.error || `Request failed with status ${response.status}.`);
  }
  return payload;
}

export async function fetchHealth(): Promise<HealthApiResponse> {
  const res = await fetch('/api/health');
  return handleJsonResponse<HealthApiResponse>(res);
}

export async function analyzeVisionFrame(frameBlob: Blob): Promise<VisionFrameAnalysis> {
  const formData = new FormData();
  formData.append('file', frameBlob, 'frame.jpg');
  const res = await fetch('/api/vision/analyze-frame', {
    method: 'POST',
    body: formData,
  });
  return handleJsonResponse<VisionFrameAnalysis>(res);
}

export async function runImageOcr(
  file: Blob,
  fileName: string,
  language: LanguageCode,
  applyThreshold = false,
  corners: DocumentCorners | null = null,
): Promise<OcrApiResponse> {
  const formData = new FormData();
  formData.append('file', file, fileName);
  formData.append('language', language);
  formData.append('threshold', String(applyThreshold));
  if (corners) {
    formData.append('corners', JSON.stringify(corners));
  }

  const res = await fetch('/api/ocr', {
    method: 'POST',
    body: formData,
  });
  return handleJsonResponse<OcrApiResponse>(res);
}

export async function extractPdfDocument(file: File): Promise<PdfApiResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch('/api/pdf', {
    method: 'POST',
    body: formData,
  });
  return handleJsonResponse<PdfApiResponse>(res);
}

export async function analyzeDocumentAi(params: {
  mode: AiMode;
  documentText: string;
  question?: string;
  languageLabel?: string;
  consent: boolean;
}): Promise<{ answer: string; model: string; mode: AiMode }> {
  const res = await fetch('/api/ai/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJsonResponse<{ answer: string; model: string; mode: AiMode }>(res);
}

export async function interpretVoiceIntent(params: {
  transcript: string;
  hasPendingConfirmation: boolean;
  hasLoadedDocument: boolean;
  availableFileNames: string[];
}): Promise<ParsedVoiceCommand> {
  const res = await fetch('/api/voice/interpret', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await handleJsonResponse<{
    type: VoiceCommandType;
    language?: LanguageCode;
    query?: string;
    ordinalIndex?: number;
    spokenConfirmation: string;
  }>(res);
  return {
    type: data.type,
    language: data.language,
    query: data.query,
    ordinalIndex: data.ordinalIndex,
    spokenConfirmation: data.spokenConfirmation,
    rawTranscript: params.transcript,
  };
}

export async function fetchSettings(): Promise<AccessibilitySettings> {
  const res = await fetch('/api/settings');
  return handleJsonResponse<AccessibilitySettings>(res);
}

export async function saveSettings(
  partial: Partial<AccessibilitySettings>,
): Promise<AccessibilitySettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial),
  });
  return handleJsonResponse<AccessibilitySettings>(res);
}

export async function fetchSavedDocuments(): Promise<SavedDocument[]> {
  const res = await fetch('/api/library');
  const data = await handleJsonResponse<{ documents: SavedDocument[] }>(res);
  return data.documents;
}

export async function saveDocumentToLibrary(params: {
  title: string;
  sourceType: 'camera' | 'image' | 'pdf' | 'sample' | 'text';
  language: string;
  content: string;
  consent: boolean;
}): Promise<SavedDocument> {
  const res = await fetch('/api/library', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJsonResponse<SavedDocument>(res);
}

export async function deleteLibraryDocument(id: number): Promise<void> {
  const res = await fetch(`/api/library/${id}`, { method: 'DELETE' });
  await handleJsonResponse<{ deleted: boolean }>(res);
}

export async function clearLibraryDocuments(): Promise<void> {
  const res = await fetch('/api/library', { method: 'DELETE' });
  await handleJsonResponse<{ cleared: boolean }>(res);
}
