export type PageId = 'home' | 'reader' | 'voice' | 'assistant' | 'settings';

export type LanguageCode = 'en' | 'kn' | 'hi' | 'te' | 'ta';

export interface LanguageOption {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  bcp47: string;
  ocrCode: string;
  speechRecognitionLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    bcp47: 'en-IN',
    ocrCode: 'eng',
    speechRecognitionLang: 'en-US',
  },
  {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    bcp47: 'kn-IN',
    ocrCode: 'kan+eng',
    speechRecognitionLang: 'kn-IN',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    bcp47: 'hi-IN',
    ocrCode: 'hin+eng',
    speechRecognitionLang: 'hi-IN',
  },
  {
    code: 'te',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    bcp47: 'te-IN',
    ocrCode: 'tel+eng',
    speechRecognitionLang: 'te-IN',
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    bcp47: 'ta-IN',
    ocrCode: 'tam+eng',
    speechRecognitionLang: 'ta-IN',
  },
];

export interface AccessibilitySettings {
  language: LanguageCode;
  voiceName: string;
  speechRate: number;
  fontSize: number;
  highContrast: boolean;
  autoReadOnScan: boolean;
  audioConfirmations: boolean;
}

export interface DocumentPage {
  pageNumber: number;
  text: string;
}

export interface DocumentState {
  title: string;
  sourceType: 'camera' | 'image' | 'pdf' | 'sample' | 'text' | null;
  rawText: string;
  paragraphs: string[];
  pages: DocumentPage[];
  currentPageNumber: number;
  previewUrl: string | null;
  confidence: number | null;
  pageCount: number | null;
  wordCount: number;
  warnings: string[];
  preprocessingSteps: string[];
  scannedAt: string | null;
}

export interface SavedDocument {
  id: number;
  title: string;
  sourceType: 'camera' | 'image' | 'pdf' | 'sample' | 'text';
  language: string;
  content: string;
  wordCount: number;
  createdAt: string;
}

export interface NormalizedPoint {
  x: number;
  y: number;
}

export interface DocumentCorners {
  topLeft: NormalizedPoint;
  topRight: NormalizedPoint;
  bottomRight: NormalizedPoint;
  bottomLeft: NormalizedPoint;
}

export type VisionAlignmentStatus =
  | 'IDLE'
  | 'NO_DOCUMENT'
  | 'TOO_DARK'
  | 'TOO_BRIGHT'
  | 'BLURRY'
  | 'TOO_CLOSE'
  | 'TOO_FAR'
  | 'OFF_CENTER'
  | 'TILTED'
  | 'ALIGNED';

export interface VisionFrameAnalysis {
  documentDetected: boolean;
  isAligned: boolean;
  status: VisionAlignmentStatus;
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

export interface AccessibleFileEntry {
  id: string;
  name: string;
  cleanName: string;
  fileType: 'pdf' | 'image' | 'text' | 'saved';
  source: 'folder' | 'selected' | 'library';
  file?: File;
  handle?: FileSystemFileHandle;
  savedDoc?: SavedDocument;
}

export interface PendingConfirmation {
  type: 'OPEN_SINGLE_FILE' | 'PICK_FROM_MATCHES' | 'NEXT_PAGE' | 'READ_LOADED_DOC';
  prompt: string;
  targetFile?: AccessibleFileEntry;
  matches?: AccessibleFileEntry[];
  nextPageNumber?: number;
}

export type AiMode = 'summarize' | 'explain' | 'keypoints' | 'ask';

export type VoiceCommandType =
  | 'GO_HOME'
  | 'OPEN_DOCUMENT'
  | 'GO_VOICE'
  | 'GO_ASSISTANT'
  | 'GO_SETTINGS'
  | 'SCAN_DOCUMENT'
  | 'START_CAMERA'
  | 'STOP_CAMERA'
  | 'CAPTURE_NOW'
  | 'SCAN_AGAIN'
  | 'CANCEL_SCANNING'
  | 'READ_SCANNED_DOCUMENT'
  | 'UPLOAD_IMAGE'
  | 'UPLOAD_PDF'
  | 'OPEN_MY_PDF'
  | 'SELECT_ANOTHER_FILE'
  | 'SELECT_FOLDER'
  | 'LIST_DOCUMENTS'
  | 'OPEN_FILE_BY_QUERY'
  | 'SELECT_ORDINAL'
  | 'READ_DOCUMENT'
  | 'READ_NEXT_PAGE'
  | 'READ_PREVIOUS_PAGE'
  | 'PAUSE_READING'
  | 'RESUME_READING'
  | 'STOP_READING'
  | 'REPEAT_READING'
  | 'NEXT_PARAGRAPH'
  | 'PREVIOUS_PARAGRAPH'
  | 'INCREASE_SPEED'
  | 'DECREASE_SPEED'
  | 'SET_LANGUAGE'
  | 'READ_SELECTED'
  | 'CLEAR_DOCUMENT'
  | 'SUMMARIZE_DOCUMENT'
  | 'TOGGLE_HIGH_CONTRAST'
  | 'CONFIRM_YES'
  | 'CONFIRM_NO'
  | 'EXIT_ASSISTANT'
  | 'HELP'
  | 'UNKNOWN';

export interface ParsedVoiceCommand {
  type: VoiceCommandType;
  language?: LanguageCode;
  query?: string;
  ordinalIndex?: number;
  spokenConfirmation: string;
  rawTranscript: string;
}
