import { ChangeEvent, DragEvent, RefObject, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  AccessibilitySettings,
  AccessibleFileEntry,
  DocumentCorners,
  DocumentState,
  LanguageCode,
  SUPPORTED_LANGUAGES,
  VisionFrameAnalysis,
} from '../types';
import { extractPdfDocument, runImageOcr, saveDocumentToLibrary } from '../services/api';
import { renderPdfPagesAsImages, renderPdfPreviewDataUrl } from '../services/pdfClient';
import { SpeechPosition } from '../hooks/useSpeechSynthesis';
import { splitIntoParagraphs, splitIntoSentences } from '../utils/accessibility';
import { CameraScanningController } from '../components/CameraScanningController';
import {
  formatReadableFileName,
  isFolderPickerSupported,
} from '../services/documentLibraryService';

export type AcquisitionTab = 'camera' | 'image' | 'pdf';

interface ReaderPageProps {
  settings: AccessibilitySettings;
  onUpdateSettings: (partial: Partial<AccessibilitySettings>) => void;
  documentState: DocumentState;
  onSetDocument: (doc: DocumentState, options?: { autoSpeakText?: boolean }) => void;
  onClearDocument: () => void;
  activeTab: AcquisitionTab;
  onTabChange: (tab: AcquisitionTab) => void;
  imageInputRef: RefObject<HTMLInputElement | null>;
  pdfInputRef: RefObject<HTMLInputElement | null>;
  libraryInputRef: RefObject<HTMLInputElement | null>;
  // Camera signals from voice commands
  cameraStartSignal: number;
  cameraStopSignal: number;
  cameraCaptureSignal: number;
  cameraScanAgainSignal: number;
  onCameraActiveChange: (active: boolean) => void;
  onCameraGuidance: (analysis: VisionFrameAnalysis, spokenText?: string) => void;
  onCameraSpeak: (text: string) => void;
  onAskReadScannedDocument: (wordCount: number) => void;
  // User-selected file library
  accessibleFiles: AccessibleFileEntry[];
  onSelectFolder: () => void;
  onAddMultipleFiles: (files: FileList) => void;
  onOpenAccessibleEntry: (entry: AccessibleFileEntry) => void;
  // Multi-page PDF switching
  onSwitchPdfPage: (pageNumber: number) => void;
  // Speech state & controls
  isSpeechSupported: boolean;
  languageVoiceAvailable: boolean;
  isSpeaking: boolean;
  isPaused: boolean;
  speechPosition: SpeechPosition;
  onPlayFrom: (paragraphIndex?: number, sentenceIndex?: number) => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onRepeat: () => void;
  onPrevParagraph: () => void;
  onNextParagraph: () => void;
  onReadSelectedText: (selectedText: string) => void;
  onLoadSample: () => void;
  onGoToAssistant: () => void;
  onAnnounce: (msg: string) => void;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024;

export function ReaderPage({
  settings,
  onUpdateSettings,
  documentState,
  onSetDocument,
  onClearDocument,
  activeTab,
  onTabChange,
  imageInputRef,
  pdfInputRef,
  libraryInputRef,
  cameraStartSignal,
  cameraStopSignal,
  cameraCaptureSignal,
  cameraScanAgainSignal,
  onCameraActiveChange,
  onCameraGuidance,
  onCameraSpeak,
  onAskReadScannedDocument,
  accessibleFiles,
  onSelectFolder,
  onAddMultipleFiles,
  onOpenAccessibleEntry,
  onSwitchPdfPage,
  isSpeechSupported,
  languageVoiceAvailable,
  isSpeaking,
  isPaused,
  speechPosition,
  onPlayFrom,
  onPause,
  onResume,
  onStop,
  onRepeat,
  onPrevParagraph,
  onNextParagraph,
  onReadSelectedText,
  onLoadSample,
  onGoToAssistant,
  onAnnounce,
}: ReaderPageProps) {
  const highContrast = settings.highContrast;
  const cardCls = highContrast
    ? 'bg-[#0b1528] border-2 border-[#60a5fa] text-white'
    : 'bg-white border border-slate-200 text-[#0b192c]';
  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-600';

  const [pendingImageBlob, setPendingImageBlob] = useState<Blob | null>(null);
  const [pendingImageName, setPendingImageName] = useState<string>('document.png');
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [applyThreshold, setApplyThreshold] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const runOcrPipeline = async (
    blob: Blob,
    fileName: string,
    sourceType: 'camera' | 'image',
    previewUrl: string | null,
    corners: DocumentCorners | null = null,
    autoSpeakAfterScan = false,
    askToReadAfterScan = false,
  ) => {
    setIsProcessing(true);
    setErrorBanner(null);
    setSaveFeedback(null);
    setProgressLabel(
      corners
        ? 'Applying perspective correction, enhancing contrast, and running Tesseract OCR...'
        : 'Enhancing contrast and running Tesseract OCR...',
    );
    onCameraSpeak('Processing document with OCR. Please wait.');

    try {
      const result = await runImageOcr(
        blob,
        fileName,
        settings.language,
        applyThreshold,
        corners,
      );
      const paragraphs = splitIntoParagraphs(result.text);

      const nextDoc: DocumentState = {
        title: fileName,
        sourceType,
        rawText: result.text,
        paragraphs,
        pages: result.text ? [{ pageNumber: 1, text: result.text }] : [],
        currentPageNumber: 1,
        previewUrl,
        confidence: result.confidence,
        pageCount: 1,
        wordCount: result.wordCount,
        warnings: result.warnings,
        preprocessingSteps: result.preprocessing.appliedSteps,
        scannedAt: new Date().toISOString(),
      };

      const shouldAutoSpeak = autoSpeakAfterScan || settings.autoReadOnScan;
      onSetDocument(nextDoc, { autoSpeakText: shouldAutoSpeak });

      if (result.wordCount === 0) {
        onCameraSpeak(
          'No readable text was detected. Say scan again to retry, or try better lighting.',
        );
      } else if (!shouldAutoSpeak) {
        if (askToReadAfterScan) {
          onAskReadScannedDocument(result.wordCount);
        } else {
          onCameraSpeak(
            `Text extraction is complete. Found ${result.wordCount} words. Say Read document to listen.`,
          );
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'OCR processing failed.';
      setErrorBanner(message);
      onCameraSpeak(`Error: ${message}`);
    } finally {
      setIsProcessing(false);
      setProgressLabel('');
    }
  };

  const handleCameraCaptureReady = async (
    blob: Blob,
    previewUrl: string,
    corners: DocumentCorners | null,
  ) => {
    setPendingImageBlob(blob);
    setPendingImageName('Camera Scan');
    setPendingPreviewUrl(previewUrl);
    await runOcrPipeline(
      blob,
      'Camera Scan',
      'camera',
      previewUrl,
      corners,
      settings.autoReadOnScan,
      true,
    );
  };

  const handleImageFile = (file: File) => {
    setErrorBanner(null);
    setSaveFeedback(null);

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const lowerName = file.name.toLowerCase();
    const hasValidExt =
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.webp');

    if (!validTypes.includes(file.type.toLowerCase()) && !hasValidExt) {
      setErrorBanner(
        `Invalid image format (${file.name}). Please select a JPG, JPEG, or PNG image.`,
      );
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrorBanner('Image file exceeds the 15 MB size limit. Please choose a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      setPendingImageBlob(file);
      setPendingImageName(file.name);
      setPendingPreviewUrl(dataUrl);
      onAnnounce(`Loaded image ${file.name}. Press Scan Document to extract text.`);
    };
    reader.readAsDataURL(file);
  };

  const handleImageInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleImageFile(file);
    }
    e.target.value = '';
  };

  const handleImageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        onTabChange('pdf');
        void handlePdfFile(file);
      } else {
        onTabChange('image');
        handleImageFile(file);
      }
    }
  };

  const handlePdfFile = async (file: File) => {
    setErrorBanner(null);
    setSaveFeedback(null);

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorBanner(`Invalid file format (${file.name}). Please upload a valid PDF (.pdf) file.`);
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setErrorBanner('PDF file exceeds the 15 MB size limit. Please upload a smaller PDF.');
      return;
    }

    setIsProcessing(true);
    setProgressLabel('Extracting text from PDF...');
    onAnnounce(`Processing PDF ${file.name}. Please wait.`);

    try {
      const [previewUrl, pdfResult] = await Promise.all([
        renderPdfPreviewDataUrl(file),
        extractPdfDocument(file),
      ]);

      setPendingPreviewUrl(previewUrl);

      let finalPages = pdfResult.pages;
      let finalText = pdfResult.text;
      let finalWordCount = pdfResult.wordCount;
      const finalWarnings = [...pdfResult.warnings];
      let confidence: number | null = null;
      let preprocessingSteps: string[] = ['PDF text layer extraction'];

      if (pdfResult.needsOcr) {
        setProgressLabel('Scanned PDF detected. Rendering pages for Tesseract OCR...');
        const renderedPages = await renderPdfPagesAsImages(file, 5);
        finalPages = [];
        let confSum = 0;

        for (let i = 0; i < renderedPages.length; i++) {
          const pg = renderedPages[i];
          setProgressLabel(`Running OCR on scanned PDF page ${i + 1} of ${renderedPages.length}...`);
          const ocr = await runImageOcr(
            pg.blob,
            `${file.name}-page-${pg.pageNumber}.png`,
            settings.language,
            applyThreshold,
          );
          finalPages.push({ pageNumber: pg.pageNumber, text: ocr.text });
          confSum += ocr.confidence;
        }

        finalText = finalPages
          .map((p) => (p.text ? `Page ${p.pageNumber}\n${p.text}` : ''))
          .filter(Boolean)
          .join('\n\n')
          .trim();
        finalWordCount = finalText ? finalText.split(/\s+/).filter(Boolean).length : 0;
        confidence = renderedPages.length > 0 ? Math.round(confSum / renderedPages.length) : null;
        preprocessingSteps = ['Rendered scanned PDF pages', 'Grayscale & contrast boost', 'Tesseract OCR'];

        if (pdfResult.pageCount > 5) {
          finalWarnings.push(
            `This scanned PDF has ${pdfResult.pageCount} pages. The first 5 pages were processed with OCR.`,
          );
        }
        if (finalWordCount === 0) {
          finalWarnings.push('No readable text could be extracted from the scanned PDF pages.');
        }
      }

      const firstPageText =
        finalPages.length > 1 && finalPages[0]?.text ? finalPages[0].text : finalText;
      const paragraphs = splitIntoParagraphs(firstPageText || finalText);

      onSetDocument({
        title: file.name,
        sourceType: 'pdf',
        rawText: finalText,
        paragraphs,
        pages: finalPages,
        currentPageNumber: 1,
        previewUrl,
        confidence,
        pageCount: pdfResult.pageCount,
        wordCount: finalWordCount,
        warnings: finalWarnings,
        preprocessingSteps,
        scannedAt: new Date().toISOString(),
      });

      if (finalWordCount > 0) {
        onCameraSpeak(
          pdfResult.pageCount > 1
            ? `Text extraction is complete. I found ${pdfResult.pageCount} pages in your document. Say Read document to begin.`
            : `Text extraction is complete. Found ${finalWordCount} words. Say Read document to listen.`,
        );
      } else {
        onCameraSpeak('PDF processed, but no readable text was found.');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'PDF extraction failed.';
      setErrorBanner(message);
      onCameraSpeak(`Error: ${message}`);
    } finally {
      setIsProcessing(false);
      setProgressLabel('');
    }
  };

  const handlePdfInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handlePdfFile(file);
    }
    e.target.value = '';
  };

  const handleLibraryInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddMultipleFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleReadSelectionClick = () => {
    const selection = window.getSelection()?.toString().trim() ?? '';
    if (!selection) {
      setErrorBanner('Highlight any sentence or phrase in the document text first, then press Read Selected Text.');
      onAnnounce('No text is currently selected. Highlight text first.');
      return;
    }
    setErrorBanner(null);
    onReadSelectedText(selection);
  };

  const handleSaveToLibrary = async () => {
    if (!documentState.rawText.trim() || !documentState.sourceType) return;
    try {
      await saveDocumentToLibrary({
        title: documentState.title || 'Scanned Document',
        sourceType: documentState.sourceType,
        language: settings.language,
        content: documentState.rawText,
        consent: true,
      });
      setSaveFeedback('Saved to your local SQLite library.');
      onAnnounce('Document saved to your local library.');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to save document.');
    }
  };

  const handleClearAll = () => {
    setPendingImageBlob(null);
    setPendingPreviewUrl(null);
    setErrorBanner(null);
    setSaveFeedback(null);
    onClearDocument();
  };

  const hasText = documentState.paragraphs.length > 0;
  const totalPages = documentState.pages.length;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-extrabold">Document Reader & Scanner</h1>
          <p className={`mt-1 text-base ${mutedCls}`}>
            Scan with spoken camera alignment guidance, open files by voice, or upload images and
            PDFs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onLoadSample}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold min-h-[44px] ${
              highContrast
                ? 'border border-[#60a5fa] bg-[#111f38] text-white hover:bg-[#172554]'
                : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Load Sample Text</span>
          </button>

          {(hasText || pendingPreviewUrl) && (
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-2 rounded-lg border border-red-400 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 min-h-[44px]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Clear Document</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Acquisition & My Documents (5 cols) */}
        <section aria-label="Document Input and Preview" className={`rounded-xl p-6 space-y-5 lg:col-span-5 ${cardCls}`}>
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Document capture method"
            className={`grid grid-cols-3 gap-1.5 rounded-xl p-1 ${
              highContrast ? 'bg-[#111f38]' : 'bg-slate-100'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'camera'}
              onClick={() => onTabChange('camera')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                activeTab === 'camera'
                  ? highContrast
                    ? 'bg-[#facc15] text-[#050a14]'
                    : 'bg-white text-[#0b192c] shadow-sm'
                  : highContrast
                    ? 'text-slate-200 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Camera</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'image'}
              onClick={() => onTabChange('image')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                activeTab === 'image'
                  ? highContrast
                    ? 'bg-[#facc15] text-[#050a14]'
                    : 'bg-white text-[#0b192c] shadow-sm'
                  : highContrast
                    ? 'text-slate-200 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Image</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'pdf'}
              onClick={() => onTabChange('pdf')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-bold min-h-[44px] whitespace-nowrap transition-colors ${
                activeTab === 'pdf'
                  ? highContrast
                    ? 'bg-[#facc15] text-[#050a14]'
                    : 'bg-white text-[#0b192c] shadow-sm'
                  : highContrast
                    ? 'text-slate-200 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>

          {/* OCR Language & Contrast Preprocessing Option */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ocr-lang-select" className="block text-xs font-bold mb-1">
                Document Language (OCR & Speech)
              </label>
              <select
                id="ocr-lang-select"
                value={settings.language}
                onChange={(e) =>
                  onUpdateSettings({
                    language: e.target.value as LanguageCode,
                    voiceName: '',
                  })
                }
                className={`w-full rounded-lg px-3 py-2.5 text-sm min-h-[44px] ${
                  highContrast
                    ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white'
                    : 'border border-slate-300 bg-white text-slate-900'
                }`}
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                role="switch"
                aria-checked={applyThreshold}
                onClick={() => setApplyThreshold((v) => !v)}
                className={`w-full rounded-lg px-3 py-2.5 text-xs font-bold min-h-[44px] text-left transition-colors ${
                  applyThreshold
                    ? highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white'
                    : highContrast
                      ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
                }`}
              >
                Binarize Faint Print: {applyThreshold ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Tab 1: Guided Camera Scan */}
          {activeTab === 'camera' && (
            <CameraScanningController
              highContrast={highContrast}
              isProcessingOcr={isProcessing}
              startSignal={cameraStartSignal}
              stopSignal={cameraStopSignal}
              captureNowSignal={cameraCaptureSignal}
              scanAgainSignal={cameraScanAgainSignal}
              onCameraActiveChange={onCameraActiveChange}
              onGuidanceUpdate={onCameraGuidance}
              onCountdownSpeak={onCameraSpeak}
              onCaptureReady={handleCameraCaptureReady}
              onCameraErrorSpeak={onCameraSpeak}
            />
          )}

          {/* Tab 2: Image Upload */}
          {activeTab === 'image' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleImageDrop}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center ${
                  highContrast
                    ? 'border-[#60a5fa] bg-[#111f38]'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <Upload className="mb-2 h-8 w-8 text-blue-600" aria-hidden="true" />
                <p className="font-display text-base font-bold">Upload Document Image</p>
                <p className={`mt-1 text-xs ${mutedCls}`}>
                  JPG, JPEG, or PNG up to 15 MB. Drag & drop or choose a file.
                </p>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleImageInputChange}
                  className="sr-only"
                  aria-label="Choose document image file"
                />
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className={`mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold min-h-[46px] ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-[#0b192c] text-white hover:bg-slate-800'
                  }`}
                >
                  <ImageIcon className="h-4 w-4" aria-hidden="true" />
                  <span>Choose Image File</span>
                </button>
              </div>

              {pendingImageBlob && (
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() =>
                    void runOcrPipeline(
                      pendingImageBlob,
                      pendingImageName,
                      'image',
                      pendingPreviewUrl,
                      null,
                      true,
                    )
                  }
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-6 py-4 text-base font-bold min-h-[54px] disabled:opacity-50 ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  {isProcessing ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>Scan Document (Extract Text)</span>
                </button>
              )}
            </div>
          )}

          {/* Tab 3: PDF Upload */}
          {activeTab === 'pdf' && (
            <div className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleImageDrop}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center ${
                  highContrast
                    ? 'border-[#60a5fa] bg-[#111f38]'
                    : 'border-slate-300 bg-slate-50'
                }`}
              >
                <FileText className="mb-2 h-8 w-8 text-blue-600" aria-hidden="true" />
                <p className="font-display text-base font-bold">Upload PDF Document</p>
                <p className={`mt-1 text-xs ${mutedCls}`}>
                  Supports both digital text PDFs and scanned image PDFs (up to 15 MB).
                </p>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handlePdfInputChange}
                  className="sr-only"
                  aria-label="Choose PDF document file"
                />
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => pdfInputRef.current?.click()}
                  className={`mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold min-h-[46px] disabled:opacity-50 ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Choose PDF & Extract Text</span>
                </button>
              </div>
            </div>
          )}

          {/* Voice-Searchable Document Folder / Multi-File Library */}
          <div
            className={`space-y-3 rounded-xl p-4 ${
              highContrast ? 'border border-[#60a5fa] bg-[#111f38]' : 'border border-slate-200 bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold">
                Voice-Accessible Files ({accessibleFiles.length})
              </h2>
              <span className={`text-xs ${mutedCls}`}>Say &ldquo;Open [filename]&rdquo;</span>
            </div>

            <input
              ref={libraryInputRef}
              type="file"
              multiple
              accept=".pdf,.jpg,.jpeg,.png,.webp,.txt"
              onChange={handleLibraryInputChange}
              className="sr-only"
              aria-label="Add multiple files to your voice-searchable document list"
            />

            <div className="flex flex-wrap gap-2">
              {isFolderPickerSupported() && (
                <button
                  type="button"
                  onClick={onSelectFolder}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold min-h-[40px] ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-[#0b192c] text-white hover:bg-slate-800'
                  }`}
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Grant Folder Access</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => libraryInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold min-h-[40px] ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Add Files to List</span>
              </button>
            </div>

            {accessibleFiles.length > 0 ? (
              <ul className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                {accessibleFiles.map((entry, idx) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => onOpenAccessibleEntry(entry)}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold min-h-[38px] transition-colors ${
                        highContrast
                          ? 'bg-[#0b1528] text-white hover:bg-[#172554]'
                          : 'bg-white text-slate-900 hover:bg-sky-50 border border-slate-200'
                      }`}
                    >
                      <span className="truncate pr-2">
                        <span className="font-mono-tabular opacity-75">{idx + 1}.</span>{' '}
                        {formatReadableFileName(entry)}
                      </span>
                      <span className="uppercase opacity-70 shrink-0">{entry.fileType}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={`text-xs ${mutedCls}`}>
                Grant access to a folder or select files above so you can open them anytime by
                saying their filename (for example, &ldquo;Open biology notes&rdquo;).
              </p>
            )}
          </div>

          {/* Document Preview Thumbnail */}
          {(pendingPreviewUrl || documentState.previewUrl) && (
            <div className="space-y-2 pt-1">
              <p className={`text-xs font-bold ${mutedCls}`}>Document Preview</p>
              <div
                className={`overflow-hidden rounded-lg ${
                  highContrast ? 'border border-[#60a5fa]' : 'border border-slate-200'
                }`}
              >
                <img
                  src={pendingPreviewUrl || documentState.previewUrl || ''}
                  alt={`Preview of ${documentState.title || pendingImageName}`}
                  className="max-h-64 w-full object-contain bg-slate-100"
                />
              </div>
            </div>
          )}
        </section>

        {/* Right Column: Extracted Text & Speech Controls (7 cols) */}
        <section aria-label="Extracted Text and Speech Playback" className={`rounded-xl p-6 space-y-6 lg:col-span-7 ${cardCls}`}>
          {isProcessing && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center gap-3 rounded-xl p-4 ${
                highContrast ? 'bg-[#172554] text-[#facc15]' : 'bg-sky-50 text-sky-950'
              }`}
            >
              <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
              <span className="text-base font-semibold">{progressLabel || 'Processing...'}</span>
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className={`flex items-start gap-3 rounded-xl p-4 ${
                highContrast
                  ? 'border-2 border-red-400 bg-[#111f38] text-red-300'
                  : 'border border-red-300 bg-red-50 text-red-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-medium">{errorBanner}</p>
            </div>
          )}

          {!languageVoiceAvailable && (
            <div
              role="status"
              className={`flex items-start gap-3 rounded-xl p-4 ${
                highContrast
                  ? 'border-2 border-[#facc15] bg-[#111f38] text-[#facc15]'
                  : 'border border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-sm">
                Your device/browser does not have a{' '}
                <strong>
                  {SUPPORTED_LANGUAGES.find((l) => l.code === settings.language)?.label}
                </strong>{' '}
                voice installed for SpeechSynthesis. OCR text extraction works, and playback will
                fall back to your default system voice.
              </p>
            </div>
          )}

          {!isSpeechSupported && (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
              SpeechSynthesis audio playback is not supported in this browser. You can still read
              and copy the extracted text below.
            </div>
          )}

          {/* Speech Control Bar */}
          <div
            className={`rounded-xl p-4 space-y-4 ${
              highContrast ? 'bg-[#111f38] border border-[#60a5fa]' : 'bg-slate-50 border border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              {!isSpeaking ? (
                <button
                  type="button"
                  disabled={!hasText || !isSpeechSupported}
                  onClick={() => onPlayFrom(0, 0)}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-base font-bold min-h-[48px] disabled:opacity-45 ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  <Play className="h-5 w-5" aria-hidden="true" />
                  <span>Read Document</span>
                </button>
              ) : isPaused ? (
                <button
                  type="button"
                  onClick={onResume}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-base font-bold min-h-[48px] ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  <Play className="h-5 w-5" aria-hidden="true" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPause}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-base font-bold min-h-[48px] ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-amber-600 text-white hover:bg-amber-700'
                  }`}
                >
                  <Pause className="h-5 w-5" aria-hidden="true" />
                  <span>Pause</span>
                </button>
              )}

              <button
                type="button"
                disabled={!isSpeaking}
                onClick={onStop}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold min-h-[48px] disabled:opacity-45 ${
                  highContrast
                    ? 'border border-red-400 text-red-300'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Square className="h-4 w-4" aria-hidden="true" />
                <span>Stop</span>
              </button>

              <button
                type="button"
                disabled={!hasText}
                onClick={onRepeat}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold min-h-[48px] disabled:opacity-45 ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                disabled={!hasText}
                onClick={onPrevParagraph}
                aria-label="Previous paragraph"
                className={`inline-flex items-center justify-center rounded-xl px-3.5 py-3 min-h-[48px] disabled:opacity-45 ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <SkipBack className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={!hasText}
                onClick={onNextParagraph}
                aria-label="Next paragraph"
                className={`inline-flex items-center justify-center rounded-xl px-3.5 py-3 min-h-[48px] disabled:opacity-45 ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={!hasText}
                onClick={handleReadSelectionClick}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-bold min-h-[48px] disabled:opacity-45 ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Read Selected</span>
              </button>
            </div>

            {/* Multi-page PDF Navigation */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-3">
                <span className="font-mono-tabular text-sm font-bold">
                  Page {documentState.currentPageNumber} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={documentState.currentPageNumber <= 1}
                    onClick={() => onSwitchPdfPage(documentState.currentPageNumber - 1)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold min-h-[38px] disabled:opacity-45 ${
                      highContrast
                        ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                        : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Previous Page</span>
                  </button>
                  <button
                    type="button"
                    disabled={documentState.currentPageNumber >= totalPages}
                    onClick={() => onSwitchPdfPage(documentState.currentPageNumber + 1)}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold min-h-[38px] disabled:opacity-45 ${
                      highContrast
                        ? 'bg-[#facc15] text-[#050a14]'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    <span>Next Page</span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Speed Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-1 items-center gap-3 min-w-[220px]">
                <label htmlFor="reader-speed-slider" className="text-sm font-bold whitespace-nowrap">
                  Speed: <span className="font-mono-tabular">{settings.speechRate.toFixed(2)}x</span>
                </label>
                <input
                  id="reader-speed-slider"
                  type="range"
                  min={0.6}
                  max={2.0}
                  step={0.05}
                  value={settings.speechRate}
                  onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
                  className="h-2.5 flex-1 cursor-pointer accent-blue-700"
                />
              </div>

              {hasText && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveToLibrary}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold min-h-[38px] ${
                      highContrast
                        ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                    <span>Save to Library</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGoToAssistant}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold min-h-[38px] ${
                      highContrast
                        ? 'bg-[#facc15] text-[#050a14]'
                        : 'bg-[#0b192c] text-white hover:bg-slate-800'
                    }`}
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Ask AI Assistant</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {saveFeedback && (
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-[#facc15]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>{saveFeedback}</span>
            </p>
          )}

          {documentState.warnings.length > 0 && (
            <div
              role="status"
              className={`space-y-1.5 rounded-xl p-4 ${
                highContrast
                  ? 'border border-[#facc15] bg-[#111f38] text-[#facc15]'
                  : 'border border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              {documentState.warnings.map((w, idx) => (
                <p key={idx} className="flex items-start gap-2 text-sm">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          {/* Extracted Text Display */}
          {hasText ? (
            <div className="space-y-4">
              <div className={`flex flex-wrap items-center gap-2 text-xs font-medium ${mutedCls}`}>
                <span className="font-bold">{documentState.title}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{documentState.wordCount} words</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {documentState.paragraphs.length}{' '}
                  {documentState.paragraphs.length === 1 ? 'section' : 'sections'}
                </span>
                {documentState.confidence !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      OCR confidence {documentState.confidence}%
                    </span>
                  </>
                )}
              </div>

              <div className="space-y-4" aria-label="Extracted document text">
                {documentState.paragraphs.map((paragraph, pIdx) => {
                  const sentences = splitIntoSentences(paragraph);
                  const isActivePara = isSpeaking && speechPosition.paragraphIndex === pIdx;

                  return (
                    <div
                      key={pIdx}
                      onClick={() => onPlayFrom(pIdx, 0)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onPlayFrom(pIdx, 0);
                        }
                      }}
                      aria-label={`Paragraph ${pIdx + 1}. Click or press Enter to read from here.`}
                      className={`cursor-pointer rounded-xl p-4 leading-relaxed transition-colors ${
                        isActivePara
                          ? highContrast
                            ? 'border-2 border-[#facc15] bg-[#172554]'
                            : 'border border-blue-300 bg-sky-50/70'
                          : highContrast
                            ? 'border border-[#60a5fa]/40 hover:bg-[#111f38]'
                            : 'border border-transparent hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-lg leading-relaxed">
                        {sentences.map((sentence, sIdx) => {
                          const isHighlighted =
                            isSpeaking &&
                            speechPosition.paragraphIndex === pIdx &&
                            speechPosition.sentenceIndex === sIdx;

                          return (
                            <span
                              key={sIdx}
                              style={
                                isHighlighted
                                  ? {
                                      backgroundColor: 'var(--vv-highlight-bg)',
                                      color: 'var(--vv-highlight-text)',
                                    }
                                  : undefined
                              }
                              className={
                                isHighlighted ? 'rounded px-1 py-0.5 font-semibold' : undefined
                              }
                            >
                              {sentence}{' '}
                            </span>
                          );
                        })}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              className={`rounded-xl p-8 text-center ${
                highContrast ? 'bg-[#111f38]' : 'bg-slate-50'
              }`}
            >
              <FileText className="mx-auto mb-3 h-10 w-10 opacity-50" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold">No Document Text Loaded Yet</h2>
              <p className={`mx-auto mt-2 max-w-md text-sm ${mutedCls}`}>
                Say &ldquo;Scan document&rdquo; for guided camera capture, grant access to your
                documents folder, or upload an image or PDF on the left.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
