import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { VoiceActivationBar } from './components/VoiceActivationBar';
import { HomePage } from './pages/HomePage';
import { AcquisitionTab, ReaderPage } from './pages/ReaderPage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { AIAssistantPage } from './pages/AIAssistantPage';
import { SettingsPage } from './pages/SettingsPage';
import {
  AccessibilitySettings,
  AccessibleFileEntry,
  DocumentState,
  LanguageCode,
  PageId,
  ParsedVoiceCommand,
  PendingConfirmation,
  SavedDocument,
  SUPPORTED_LANGUAGES,
  VisionFrameAnalysis,
} from './types';
import {
  extractPdfDocument,
  fetchHealth,
  fetchSavedDocuments,
  fetchSettings,
  interpretVoiceIntent,
  runImageOcr,
  saveSettings,
} from './services/api';
import { renderPdfPagesAsImages, renderPdfPreviewDataUrl } from './services/pdfClient';
import { useSpeechSynthesis } from './hooks/useSpeechSynthesis';
import { useVoiceRecognition } from './hooks/useVoiceRecognition';
import {
  SAMPLE_ACCESSIBLE_DOCUMENT,
  splitIntoParagraphs,
} from './utils/accessibility';
import { parseVoiceCommand } from './utils/voiceCommands';
import { speechOutputManager } from './services/speechOutputManager';
import {
  filesToAccessibleEntries,
  formatReadableFileName,
  pickDocumentFolder,
  resolveEntryToFile,
  savedDocsToAccessibleEntries,
  searchAccessibleDocuments,
} from './services/documentLibraryService';

const EMPTY_DOCUMENT: DocumentState = {
  title: '',
  sourceType: null,
  rawText: '',
  paragraphs: [],
  pages: [],
  currentPageNumber: 1,
  previewUrl: null,
  confidence: null,
  pageCount: null,
  wordCount: 0,
  warnings: [],
  preprocessingSteps: [],
  scannedAt: null,
};

const DEFAULT_SETTINGS: AccessibilitySettings = {
  language: 'en',
  voiceName: '',
  speechRate: 1.0,
  fontSize: 18,
  highContrast: false,
  autoReadOnScan: false,
  audioConfirmations: true,
};

const WELCOME_MESSAGE =
  'Welcome to VisionVoice, your smart document reading assistant. You can control this application using your voice. You can say scan document, open document, read document, or help. What would you like to do?';

export default function App() {
  const [currentPage, setCurrentPage] = useState<PageId>('home');
  const [settings, setSettings] = useState<AccessibilitySettings>(DEFAULT_SETTINGS);
  const [documentState, setDocumentState] = useState<DocumentState>(EMPTY_DOCUMENT);
  const [readerTab, setReaderTab] = useState<AcquisitionTab>('camera');
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Voice-first assistant manager state
  const [assistantActivated, setAssistantActivated] = useState(false);
  const [showActivationBanner, setShowActivationBanner] = useState(true);
  const [assistantMessage, setAssistantMessage] = useState('');
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [lastActionFeedback, setLastActionFeedback] = useState('');
  const [recognitionLang, setRecognitionLang] = useState<LanguageCode>('en');
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);

  // Camera controller signals
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStartSignal, setCameraStartSignal] = useState(0);
  const [cameraStopSignal, setCameraStopSignal] = useState(0);
  const [cameraCaptureSignal, setCameraCaptureSignal] = useState(0);
  const [cameraScanAgainSignal, setCameraScanAgainSignal] = useState(0);

  // User-selected file library + SQLite saved documents
  const [userSelectedEntries, setUserSelectedEntries] = useState<AccessibleFileEntry[]>([]);
  const [savedLibraryDocs, setSavedLibraryDocs] = useState<SavedDocument[]>([]);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);

  const accessibleFiles = useMemo(() => {
    const savedEntries = savedDocsToAccessibleEntries(savedLibraryDocs);
    const seenIds = new Set<string>();
    const combined: AccessibleFileEntry[] = [];
    for (const item of [...userSelectedEntries, ...savedEntries]) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        combined.push(item);
      }
    }
    return combined;
  }, [savedLibraryDocs, userSelectedEntries]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--vv-font-size', `${settings.fontSize}px`);
    if (settings.highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
  }, [settings.fontSize, settings.highContrast]);

  useEffect(() => {
    fetchSettings()
      .then((loaded) => {
        setSettings(loaded);
        setRecognitionLang(
          loaded.language === 'kn' || loaded.language === 'hi' ? loaded.language : 'en',
        );
      })
      .catch(() => {});

    fetchHealth()
      .then((h) => setAiConfigured(h.aiConfigured))
      .catch(() => setAiConfigured(false));

    fetchSavedDocuments()
      .then((docs) => setSavedLibraryDocs(docs))
      .catch(() => {});
  }, []);

  const announce = useCallback((message: string) => {
    setSrAnnouncement(message);
    setAssistantMessage(message);
  }, []);

  const updateSettings = useCallback((partial: Partial<AccessibilitySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      void saveSettings(partial).catch(() => {});
      return next;
    });
  }, []);

  // Forward ref to break circular dependency between speech and voice recognition
  const voiceRecRef = useRef<ReturnType<typeof useVoiceRecognition> | null>(null);
  const isDocumentSpeakingRef = useRef(false);
  const isAssistantPromptSpeakingRef = useRef(false);
  const documentStateRef = useRef(documentState);
  useEffect(() => {
    documentStateRef.current = documentState;
  }, [documentState]);

  const speakAssistantPrompt = useCallback(
    (
      message: string,
      options: { earcon?: 'listen-start' | 'listen-stop' | 'success' | 'error'; onDone?: () => void } = {},
    ) => {
      setAssistantMessage(message);
      setLastActionFeedback(message);
      setSrAnnouncement(message);

      if (!settings.audioConfirmations && !options.earcon) {
        options.onDone?.();
        return;
      }

      isAssistantPromptSpeakingRef.current = true;
      voiceRecRef.current?.suspendForSpeech();
      speechOutputManager.speak(message, {
        rate: settings.speechRate,
        earcon: options.earcon,
        onEnd: () => {
          isAssistantPromptSpeakingRef.current = false;
          options.onDone?.();
          if (!isDocumentSpeakingRef.current) {
            voiceRecRef.current?.resumeAfterSpeech();
          }
        },
      });
    },
    [settings.audioConfirmations, settings.speechRate],
  );

  const handleSwitchPdfPage = useCallback(
    (pageNumber: number, autoSpeak = false) => {
      const doc = documentStateRef.current;
      if (doc.pages.length === 0) return;
      const clamped = Math.max(1, Math.min(pageNumber, doc.pages.length));
      const target = doc.pages.find((p) => p.pageNumber === clamped);
      if (!target) return;

      const paragraphs = splitIntoParagraphs(
        target.text || `Page ${clamped} appears to be blank.`,
      );
      setDocumentState((prev) => ({
        ...prev,
        currentPageNumber: clamped,
        paragraphs,
      }));
      announce(`Reading page ${clamped} of ${doc.pages.length}.`);
      if (autoSpeak) {
        setTimeout(() => {
          speech.playFrom(0, 0, paragraphs);
        }, 120);
      }
    },
    [announce], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const handleDocumentFinished = useCallback(() => {
    const doc = documentStateRef.current;
    if (doc.pages.length > 1 && doc.currentPageNumber < doc.pages.length) {
      const nextNum = doc.currentPageNumber + 1;
      const prompt = `End of page ${doc.currentPageNumber}. Would you like me to continue to the next page?`;
      setPendingConfirmation({
        type: 'NEXT_PAGE',
        prompt,
        nextPageNumber: nextNum,
      });
      speakAssistantPrompt(prompt, { earcon: 'success' });
    } else {
      voiceRecRef.current?.resumeAfterSpeech();
    }
  }, [speakAssistantPrompt]);

  const handleSpeakingStart = useCallback(() => {
    isDocumentSpeakingRef.current = true;
    voiceRecRef.current?.suspendForSpeech();
  }, []);

  const handleSpeakingEnd = useCallback(() => {
    isDocumentSpeakingRef.current = false;
    if (!isAssistantPromptSpeakingRef.current) {
      voiceRecRef.current?.resumeAfterSpeech();
    }
  }, []);

  const speech = useSpeechSynthesis({
    paragraphs: documentState.paragraphs,
    language: settings.language,
    voiceName: settings.voiceName,
    rate: settings.speechRate,
    onDocumentFinished: handleDocumentFinished,
    onSpeakingStart: handleSpeakingStart,
    onSpeakingEnd: handleSpeakingEnd,
  });

  const handleSetDocument = useCallback(
    (doc: DocumentState, opts: { autoSpeakText?: boolean } = {}) => {
      speech.stop();
      setDocumentState(doc);
      if ((opts.autoSpeakText || settings.autoReadOnScan) && doc.paragraphs.length > 0) {
        setTimeout(() => {
          speech.playFrom(0, 0, doc.paragraphs);
        }, 180);
      }
    },
    [settings.autoReadOnScan, speech],
  );

  const handleClearDocument = useCallback(() => {
    speech.stop();
    setDocumentState(EMPTY_DOCUMENT);
    setPendingConfirmation(null);
    speakAssistantPrompt('Document cleared.', { earcon: 'success' });
  }, [speakAssistantPrompt, speech]);

  const openAccessibleEntry = useCallback(
    async (entry: AccessibleFileEntry, autoRead = false) => {
      setPendingConfirmation(null);
      setCurrentPage('reader');
      const readableName = formatReadableFileName(entry);

      if (entry.savedDoc) {
        const paragraphs = splitIntoParagraphs(entry.savedDoc.content);
        handleSetDocument(
          {
            title: entry.savedDoc.title,
            sourceType: entry.savedDoc.sourceType,
            rawText: entry.savedDoc.content,
            paragraphs,
            pages: [{ pageNumber: 1, text: entry.savedDoc.content }],
            currentPageNumber: 1,
            previewUrl: null,
            confidence: null,
            pageCount: 1,
            wordCount: entry.savedDoc.wordCount,
            warnings: [],
            preprocessingSteps: [],
            scannedAt: entry.savedDoc.createdAt,
          },
          { autoSpeakText: autoRead },
        );
        if (!autoRead) {
          speakAssistantPrompt(
            `Opening ${readableName}. Say Read document to start listening.`,
            { earcon: 'success' },
          );
        }
        return;
      }

      try {
        const file = await resolveEntryToFile(entry);
        if (!file) {
          speakAssistantPrompt('Unable to access that file. Please select it again.', {
            earcon: 'error',
          });
          return;
        }

        if (entry.fileType === 'pdf') {
          setReaderTab('pdf');
          speakAssistantPrompt(`Opening ${readableName}. Extracting text.`);
          const [previewUrl, pdfResult] = await Promise.all([
            renderPdfPreviewDataUrl(file),
            extractPdfDocument(file),
          ]);

          let finalPages = pdfResult.pages;
          let finalText = pdfResult.text;
          let finalWordCount = pdfResult.wordCount;
          let confidence: number | null = null;
          const warnings = [...pdfResult.warnings];

          if (pdfResult.needsOcr) {
            const rendered = await renderPdfPagesAsImages(file, 5);
            finalPages = [];
            let confSum = 0;
            for (const pg of rendered) {
              const ocr = await runImageOcr(pg.blob, `${file.name}-p${pg.pageNumber}.png`, settings.language);
              finalPages.push({ pageNumber: pg.pageNumber, text: ocr.text });
              confSum += ocr.confidence;
            }
            finalText = finalPages
              .map((p) => (p.text ? `Page ${p.pageNumber}\n${p.text}` : ''))
              .filter(Boolean)
              .join('\n\n');
            finalWordCount = finalText ? finalText.split(/\s+/).filter(Boolean).length : 0;
            confidence = rendered.length > 0 ? Math.round(confSum / rendered.length) : null;
          }

          const firstPage = finalPages.length > 1 && finalPages[0]?.text ? finalPages[0].text : finalText;
          const paragraphs = splitIntoParagraphs(firstPage || finalText);

          handleSetDocument(
            {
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
              warnings,
              preprocessingSteps: ['PDF extraction'],
              scannedAt: new Date().toISOString(),
            },
            { autoSpeakText: autoRead },
          );

          if (!autoRead) {
            const msg =
              pdfResult.pageCount > 1
                ? `Opened ${readableName}. I found ${pdfResult.pageCount} pages. Say Read document to start reading page one.`
                : `Opened ${readableName}. Text extraction is complete. Say Read document to listen.`;
            speakAssistantPrompt(msg, { earcon: 'success' });
          }
        } else if (entry.fileType === 'image') {
          setReaderTab('image');
          speakAssistantPrompt(`Opening ${readableName}. Running OCR.`);
          const previewUrl = URL.createObjectURL(file);
          const ocr = await runImageOcr(file, file.name, settings.language);
          const paragraphs = splitIntoParagraphs(ocr.text);
          handleSetDocument(
            {
              title: file.name,
              sourceType: 'image',
              rawText: ocr.text,
              paragraphs,
              pages: ocr.text ? [{ pageNumber: 1, text: ocr.text }] : [],
              currentPageNumber: 1,
              previewUrl,
              confidence: ocr.confidence,
              pageCount: 1,
              wordCount: ocr.wordCount,
              warnings: ocr.warnings,
              preprocessingSteps: ocr.preprocessing.appliedSteps,
              scannedAt: new Date().toISOString(),
            },
            { autoSpeakText: autoRead },
          );
          if (!autoRead) {
            speakAssistantPrompt(
              `Opened ${readableName}. Extracted ${ocr.wordCount} words. Say Read document to listen.`,
              { earcon: 'success' },
            );
          }
        } else if (entry.fileType === 'text') {
          const text = await file.text();
          const paragraphs = splitIntoParagraphs(text);
          const wordCount = text ? text.trim().split(/\s+/).length : 0;
          handleSetDocument(
            {
              title: file.name,
              sourceType: 'text',
              rawText: text,
              paragraphs,
              pages: [{ pageNumber: 1, text }],
              currentPageNumber: 1,
              previewUrl: null,
              confidence: null,
              pageCount: 1,
              wordCount,
              warnings: [],
              preprocessingSteps: [],
              scannedAt: new Date().toISOString(),
            },
            { autoSpeakText: autoRead },
          );
          if (!autoRead) {
            speakAssistantPrompt(
              `Opened ${readableName}. Say Read document to listen.`,
              { earcon: 'success' },
            );
          }
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.message === 'FILE_PERMISSION_DENIED'
            ? 'Folder permission expired or was denied. Please grant folder access again to open this file.'
            : err instanceof Error
              ? err.message
              : 'Unable to open document.';
        speakAssistantPrompt(msg, { earcon: 'error' });
      }
    },
    [handleSetDocument, settings.language, speakAssistantPrompt],
  );

  const handleSelectFolder = useCallback(async () => {
    try {
      const { folderName, entries } = await pickDocumentFolder();
      setUserSelectedEntries((prev) => {
        const nonFolder = prev.filter((e) => e.source !== 'folder');
        return [...entries, ...nonFolder];
      });
      speakAssistantPrompt(
        entries.length > 0
          ? `Granted access to folder ${folderName}. Found ${entries.length} readable ${entries.length === 1 ? 'document' : 'documents'}. Say List my documents or Open followed by a filename.`
          : `Folder ${folderName} had no PDF, image, or text files.`,
        { earcon: 'success' },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Folder selection cancelled.';
      if (!msg.toLowerCase().includes('abort')) {
        speakAssistantPrompt(msg, { earcon: 'error' });
      }
    }
  }, [speakAssistantPrompt]);

  const handleAddMultipleFiles = useCallback(
    (files: FileList) => {
      const newEntries = filesToAccessibleEntries(files);
      if (newEntries.length === 0) {
        speakAssistantPrompt(
          'No supported PDF, JPG, PNG, or text files were selected.',
          { earcon: 'error' },
        );
        return;
      }
      setUserSelectedEntries((prev) => [...newEntries, ...prev]);
      speakAssistantPrompt(
        `Added ${newEntries.length} ${newEntries.length === 1 ? 'document' : 'documents'} to your list. Say List my documents or Open followed by the filename.`,
        { earcon: 'success' },
      );
    },
    [speakAssistantPrompt],
  );

  const handleConfirmYes = useCallback(() => {
    if (!pendingConfirmation) return;
    if (pendingConfirmation.type === 'OPEN_SINGLE_FILE' && pendingConfirmation.targetFile) {
      void openAccessibleEntry(pendingConfirmation.targetFile, true);
    } else if (
      pendingConfirmation.type === 'NEXT_PAGE' &&
      pendingConfirmation.nextPageNumber
    ) {
      const nextPg = pendingConfirmation.nextPageNumber;
      setPendingConfirmation(null);
      handleSwitchPdfPage(nextPg, true);
    } else if (pendingConfirmation.type === 'READ_LOADED_DOC') {
      setPendingConfirmation(null);
      speech.playFrom(0, 0);
    }
  }, [handleSwitchPdfPage, openAccessibleEntry, pendingConfirmation, speech]);

  const handleConfirmNo = useCallback(() => {
    setPendingConfirmation(null);
    speakAssistantPrompt('Cancelled.', { earcon: 'listen-stop' });
  }, [speakAssistantPrompt]);

  const handleSelectMatchIndex = useCallback(
    (idx: number) => {
      if (!pendingConfirmation) return;
      const list = pendingConfirmation.matches ?? accessibleFiles;
      const target = list[idx];
      if (!target) {
        speakAssistantPrompt(
          `There is no document number ${idx + 1}. Please choose a number between 1 and ${list.length}.`,
          { earcon: 'error' },
        );
        return;
      }
      void openAccessibleEntry(target, true);
    },
    [accessibleFiles, openAccessibleEntry, pendingConfirmation, speakAssistantPrompt],
  );

  const loadSampleDocument = useCallback(() => {
    const paragraphs = splitIntoParagraphs(SAMPLE_ACCESSIBLE_DOCUMENT);
    const wordCount = SAMPLE_ACCESSIBLE_DOCUMENT.split(/\s+/).filter(Boolean).length;
    handleSetDocument({
      title: 'Community Health & Pharmacy Notice (Sample)',
      sourceType: 'sample',
      rawText: SAMPLE_ACCESSIBLE_DOCUMENT,
      paragraphs,
      pages: [{ pageNumber: 1, text: SAMPLE_ACCESSIBLE_DOCUMENT }],
      currentPageNumber: 1,
      previewUrl: null,
      confidence: null,
      pageCount: 1,
      wordCount,
      warnings: [],
      preprocessingSteps: [],
      scannedAt: new Date().toISOString(),
    });
    setCurrentPage('reader');
    announce('Sample medical notice loaded in Document Reader.');
  }, [announce, handleSetDocument]);

  const handleLoadSampleAndRead = useCallback(() => {
    const paragraphs = splitIntoParagraphs(SAMPLE_ACCESSIBLE_DOCUMENT);
    const wordCount = SAMPLE_ACCESSIBLE_DOCUMENT.split(/\s+/).filter(Boolean).length;
    handleSetDocument(
      {
        title: 'Community Health & Pharmacy Notice (Sample)',
        sourceType: 'sample',
        rawText: SAMPLE_ACCESSIBLE_DOCUMENT,
        paragraphs,
        pages: [{ pageNumber: 1, text: SAMPLE_ACCESSIBLE_DOCUMENT }],
        currentPageNumber: 1,
        previewUrl: null,
        confidence: null,
        pageCount: 1,
        wordCount,
        warnings: [],
        preprocessingSteps: [],
        scannedAt: new Date().toISOString(),
      },
      { autoSpeakText: true },
    );
    setCurrentPage('reader');
    announce('Sample medical notice loaded and reading aloud.');
  }, [announce, handleSetDocument]);

  const executeParsedCommand = useCallback(
    (cmd: ParsedVoiceCommand) => {
      switch (cmd.type) {
        case 'CONFIRM_YES':
          handleConfirmYes();
          break;

        case 'CONFIRM_NO':
          handleConfirmNo();
          break;

        case 'SELECT_ORDINAL':
          if (typeof cmd.ordinalIndex === 'number') {
            handleSelectMatchIndex(cmd.ordinalIndex);
          }
          break;

        case 'EXIT_ASSISTANT':
          setPendingConfirmation(null);
          voiceRecRef.current?.stopListening();
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'listen-stop' });
          break;

        case 'GO_HOME':
          setCurrentPage('home');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'OPEN_DOCUMENT':
          setCurrentPage('reader');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'GO_VOICE':
          setCurrentPage('voice');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'GO_ASSISTANT':
          setCurrentPage('assistant');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'GO_SETTINGS':
          setCurrentPage('settings');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'SCAN_DOCUMENT':
        case 'START_CAMERA':
          setCurrentPage('reader');
          setReaderTab('camera');
          speechOutputManager.resetGuidanceThrottle();
          setCameraStartSignal((s) => s + 1);
          break;

        case 'SCAN_AGAIN':
          setCurrentPage('reader');
          setReaderTab('camera');
          speechOutputManager.resetGuidanceThrottle();
          setCameraScanAgainSignal((s) => s + 1);
          break;

        case 'CAPTURE_NOW':
          if (!cameraActive) {
            speakAssistantPrompt('Camera is not running. Say Scan a document to open the camera.', {
              earcon: 'error',
            });
          } else {
            setCameraCaptureSignal((s) => s + 1);
          }
          break;

        case 'STOP_CAMERA':
        case 'CANCEL_SCANNING':
          setCameraStopSignal((s) => s + 1);
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'listen-stop' });
          break;

        case 'SELECT_ANOTHER_FILE':
        case 'UPLOAD_IMAGE':
          setCurrentPage('reader');
          setReaderTab('image');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          setTimeout(() => libraryInputRef.current?.click(), 300);
          break;

        case 'UPLOAD_PDF':
          setCurrentPage('reader');
          setReaderTab('pdf');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          setTimeout(() => pdfInputRef.current?.click(), 300);
          break;

        case 'OPEN_MY_PDF': {
          const pdfMatches = accessibleFiles.filter((f) => f.fileType === 'pdf');
          if (pdfMatches.length === 1) {
            const readable = formatReadableFileName(pdfMatches[0]);
            const prompt = `I found ${readable}. Do you want me to open it?`;
            setPendingConfirmation({
              type: 'OPEN_SINGLE_FILE',
              prompt,
              targetFile: pdfMatches[0],
            });
            speakAssistantPrompt(prompt, { earcon: 'success' });
          } else if (pdfMatches.length > 1) {
            const topMatches = pdfMatches.slice(0, 4);
            const names = topMatches
              .map((m, i) => `${i + 1}, ${formatReadableFileName(m)}`)
              .join('; ');
            const prompt = `I found ${pdfMatches.length} PDF documents: ${names}. Which one would you like to open?`;
            setPendingConfirmation({
              type: 'PICK_FROM_MATCHES',
              prompt,
              matches: topMatches,
            });
            speakAssistantPrompt(prompt, { earcon: 'success' });
          } else {
            setCurrentPage('reader');
            setReaderTab('pdf');
            speakAssistantPrompt('No PDFs are in your list yet. Opening the PDF file picker.', {
              earcon: 'success',
            });
            setTimeout(() => pdfInputRef.current?.click(), 300);
          }
          break;
        }

        case 'SELECT_FOLDER':
          setCurrentPage('reader');
          void handleSelectFolder();
          break;

        case 'LIST_DOCUMENTS': {
          if (accessibleFiles.length === 0) {
            setCurrentPage('reader');
            speakAssistantPrompt(
              'You do not have any documents in your list yet. Say Select another file or Select folder to grant access to your files.',
              { earcon: 'error' },
            );
          } else {
            const topNames = accessibleFiles
              .slice(0, 6)
              .map((f, i) => `${i + 1}, ${formatReadableFileName(f)}`)
              .join('; ');
            setPendingConfirmation({
              type: 'PICK_FROM_MATCHES',
              prompt: `Found ${accessibleFiles.length} documents. Say the number or filename to open.`,
              matches: accessibleFiles.slice(0, 6),
            });
            speakAssistantPrompt(
              `I found ${accessibleFiles.length} ${accessibleFiles.length === 1 ? 'document' : 'documents'}: ${topNames}. Say a number or filename to open one.`,
              { earcon: 'success' },
            );
          }
          break;
        }

        case 'OPEN_FILE_BY_QUERY': {
          const query = cmd.query ?? '';
          if (accessibleFiles.length === 0) {
            setCurrentPage('reader');
            speakAssistantPrompt(
              'You have not granted access to any local files yet. Say Select folder or Select another file to choose documents first.',
              { earcon: 'error' },
            );
            break;
          }

          const matches = searchAccessibleDocuments(query, accessibleFiles);
          if (matches.length === 0) {
            speakAssistantPrompt(
              'I could not find that document. Please try another filename.',
              { earcon: 'error' },
            );
          } else if (matches.length === 1) {
            const readable = formatReadableFileName(matches[0]);
            const prompt = `I found ${readable}. Do you want me to open it?`;
            setPendingConfirmation({
              type: 'OPEN_SINGLE_FILE',
              prompt,
              targetFile: matches[0],
            });
            speakAssistantPrompt(prompt, { earcon: 'success' });
          } else {
            const topMatches = matches.slice(0, 4);
            const names = topMatches
              .map((m, i) => `${i + 1}, ${formatReadableFileName(m)}`)
              .join('; ');
            const prompt = `I found ${matches.length} matching documents: ${names}. Which one would you like to open?`;
            setPendingConfirmation({
              type: 'PICK_FROM_MATCHES',
              prompt,
              matches: topMatches,
            });
            speakAssistantPrompt(prompt, { earcon: 'success' });
          }
          break;
        }

        case 'READ_SCANNED_DOCUMENT':
        case 'READ_DOCUMENT':
          if (documentState.paragraphs.length === 0) {
            setCurrentPage('reader');
            speakAssistantPrompt(
              'No document is loaded yet. Say Scan a document or Open followed by a filename.',
              { earcon: 'error' },
            );
          } else {
            setPendingConfirmation(null);
            setCurrentPage('reader');
            speakAssistantPrompt(cmd.spokenConfirmation, {
              earcon: 'success',
              onDone: () => {
                speech.playFrom(0, 0);
              },
            });
          }
          break;

        case 'READ_NEXT_PAGE':
          if (documentState.pages.length <= 1) {
            speakAssistantPrompt('This document only has one page.', { earcon: 'error' });
          } else if (documentState.currentPageNumber >= documentState.pages.length) {
            speakAssistantPrompt('You are already on the last page.', { earcon: 'error' });
          } else {
            handleSwitchPdfPage(documentState.currentPageNumber + 1, true);
          }
          break;

        case 'READ_PREVIOUS_PAGE':
          if (documentState.pages.length <= 1 || documentState.currentPageNumber <= 1) {
            speakAssistantPrompt('You are on the first page.', { earcon: 'error' });
          } else {
            handleSwitchPdfPage(documentState.currentPageNumber - 1, true);
          }
          break;

        case 'PAUSE_READING':
          speech.pause();
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'RESUME_READING':
          speakAssistantPrompt(cmd.spokenConfirmation, {
            earcon: 'success',
            onDone: () => speech.resume(),
          });
          break;

        case 'STOP_READING':
          speech.stop();
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'REPEAT_READING':
          if (documentState.paragraphs.length === 0) {
            speakAssistantPrompt('No document is loaded to repeat.', { earcon: 'error' });
          } else {
            speakAssistantPrompt(cmd.spokenConfirmation, {
              earcon: 'success',
              onDone: () => speech.repeatCurrentParagraph(),
            });
          }
          break;

        case 'NEXT_PARAGRAPH':
          if (documentState.paragraphs.length === 0) {
            speakAssistantPrompt('No document is loaded.', { earcon: 'error' });
          } else {
            speakAssistantPrompt(cmd.spokenConfirmation, {
              earcon: 'success',
              onDone: () => speech.nextParagraph(),
            });
          }
          break;

        case 'PREVIOUS_PARAGRAPH':
          if (documentState.paragraphs.length === 0) {
            speakAssistantPrompt('No document is loaded.', { earcon: 'error' });
          } else {
            speakAssistantPrompt(cmd.spokenConfirmation, {
              earcon: 'success',
              onDone: () => speech.previousParagraph(),
            });
          }
          break;

        case 'READ_SELECTED': {
          const selection = window.getSelection()?.toString().trim() ?? '';
          if (!selection) {
            speakAssistantPrompt('No text is currently highlighted. Please select text first.', {
              earcon: 'error',
            });
          } else {
            speakAssistantPrompt(cmd.spokenConfirmation, {
              earcon: 'success',
              onDone: () => speech.playArbitraryText(selection),
            });
          }
          break;
        }

        case 'INCREASE_SPEED': {
          const faster = Math.min(2.0, Number((settings.speechRate + 0.2).toFixed(2)));
          updateSettings({ speechRate: faster });
          speakAssistantPrompt(`Speaking speed increased to ${faster.toFixed(1)} times.`, {
            earcon: 'success',
          });
          break;
        }

        case 'DECREASE_SPEED': {
          const slower = Math.max(0.6, Number((settings.speechRate - 0.2).toFixed(2)));
          updateSettings({ speechRate: slower });
          speakAssistantPrompt(`Speaking speed decreased to ${slower.toFixed(1)} times.`, {
            earcon: 'success',
          });
          break;
        }

        case 'SET_LANGUAGE': {
          const targetLang = cmd.language ?? 'en';
          const langLabel =
            SUPPORTED_LANGUAGES.find((l) => l.code === targetLang)?.label ?? 'English';
          updateSettings({ language: targetLang, voiceName: '' });
          if (targetLang === 'en' || targetLang === 'kn' || targetLang === 'hi') {
            setRecognitionLang(targetLang);
          }
          speakAssistantPrompt(`Language changed to ${langLabel}.`, { earcon: 'success' });
          break;
        }

        case 'CLEAR_DOCUMENT':
          handleClearDocument();
          break;

        case 'SUMMARIZE_DOCUMENT':
          setCurrentPage('assistant');
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        case 'TOGGLE_HIGH_CONTRAST':
          updateSettings({ highContrast: !settings.highContrast });
          speakAssistantPrompt(
            !settings.highContrast ? 'High contrast mode enabled.' : 'Standard contrast mode enabled.',
            { earcon: 'success' },
          );
          break;

        case 'HELP':
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'success' });
          break;

        default:
          speakAssistantPrompt(cmd.spokenConfirmation, { earcon: 'error' });
      }
    },
    [
      accessibleFiles,
      cameraActive,
      documentState.currentPageNumber,
      documentState.pages.length,
      documentState.paragraphs.length,
      handleClearDocument,
      handleConfirmNo,
      handleConfirmYes,
      handleSelectFolder,
      handleSelectMatchIndex,
      handleSwitchPdfPage,
      settings.highContrast,
      settings.speechRate,
      speakAssistantPrompt,
      speech,
      updateSettings,
    ],
  );

  const executeVoiceTranscript = useCallback(
    async (transcript: string) => {
      setLastTranscript(transcript);
      const localCmd = parseVoiceCommand(transcript, Boolean(pendingConfirmation));
      if (localCmd.type !== 'UNKNOWN') {
        executeParsedCommand(localCmd);
        return;
      }

      if (aiConfigured) {
        try {
          const aiCmd = await interpretVoiceIntent({
            transcript,
            hasPendingConfirmation: Boolean(pendingConfirmation),
            hasLoadedDocument: documentState.paragraphs.length > 0,
            availableFileNames: accessibleFiles.map((f) => f.name),
          });
          executeParsedCommand(aiCmd);
          return;
        } catch {
          // Fall through cleanly to repeat prompt
        }
      }

      executeParsedCommand(localCmd);
    },
    [
      accessibleFiles,
      aiConfigured,
      documentState.paragraphs.length,
      executeParsedCommand,
      pendingConfirmation,
    ],
  );

  const voiceRec = useVoiceRecognition({
    recognitionLang,
    continuousMode: assistantActivated,
    onFinalTranscript: executeVoiceTranscript,
    onBeforeStart: () => {
      if (speech.isSpeaking && !speech.isPaused) {
        speech.pause();
      }
    },
  });

  useEffect(() => {
    voiceRecRef.current = voiceRec;
  }, [voiceRec]);

  const handleStartVoiceAssistant = useCallback(async () => {
    setAssistantActivated(true);
    setShowActivationBanner(true);

    if (!voiceRec.isSupported) {
      const msg =
        'Welcome to VisionVoice. Continuous speech recognition is not supported in this browser. Please use Chrome or Microsoft Edge for hands-free voice control, or press any accessible button on screen.';
      setAssistantMessage(msg);
      setSrAnnouncement(msg);
      speechOutputManager.speak(msg, { rate: settings.speechRate, earcon: 'error' });
      return;
    }

    const micGranted = await voiceRec.requestMicrophonePermission();
    if (!micGranted) {
      const msg =
        'Microphone permission is required for hands-free voice commands. Please allow microphone access in your browser address bar, or use the large accessible buttons on screen.';
      setAssistantMessage(msg);
      setSrAnnouncement(msg);
      speechOutputManager.speak(msg, { rate: settings.speechRate, earcon: 'error' });
      return;
    }

    voiceRec.suspendForSpeech();
    setAssistantMessage(WELCOME_MESSAGE);
    setSrAnnouncement(WELCOME_MESSAGE);

    speechOutputManager.speak(WELCOME_MESSAGE, {
      rate: settings.speechRate,
      earcon: 'listen-start',
      onEnd: () => {
        if (voiceRec.isSupported) {
          voiceRec.startListening(true);
        }
      },
    });
  }, [settings.speechRate, voiceRec]);

  const handleStopVoiceAssistant = useCallback(() => {
    speechOutputManager.cancel();
    voiceRec.stopListening();
    setAssistantMessage('Voice assistant paused. Tap Resume Voice Assistant to continue.');
  }, [voiceRec]);

  // Throttled spoken camera guidance handler
  const handleCameraGuidance = useCallback(
    (analysis: VisionFrameAnalysis, spokenText?: string) => {
      const textToSpeak = spokenText || analysis.guidance;
      if (!textToSpeak) return;

      setAssistantMessage(textToSpeak);
      const spoke = speechOutputManager.speakThrottledGuidance(
        `${analysis.status}:${textToSpeak}`,
        textToSpeak,
        {
          rate: Math.max(1.0, settings.speechRate),
          onStart: () => {
            isAssistantPromptSpeakingRef.current = true;
            voiceRecRef.current?.suspendForSpeech();
          },
          onEnd: () => {
            isAssistantPromptSpeakingRef.current = false;
            if (!isDocumentSpeakingRef.current) {
              voiceRecRef.current?.resumeAfterSpeech();
            }
          },
        },
      );
      if (spoke) {
        setSrAnnouncement(textToSpeak);
      }
    },
    [settings.speechRate],
  );

  const handleCameraSpeak = useCallback(
    (text: string) => {
      speakAssistantPrompt(text);
    },
    [speakAssistantPrompt],
  );

  const handleAskReadScannedDocument = useCallback(
    (wordCount: number) => {
      const prompt = `Text extraction is complete. I found ${wordCount} ${wordCount === 1 ? 'word' : 'words'}. Would you like me to read the document aloud?`;
      setPendingConfirmation({
        type: 'READ_LOADED_DOC',
        prompt,
      });
      speakAssistantPrompt(prompt, { earcon: 'success' });
    },
    [speakAssistantPrompt],
  );

  // Global keyboard shortcuts (Alt+M Mic, Alt+R Read/Pause, Alt+S Stop, Alt+H High Contrast)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'm') {
        e.preventDefault();
        if (!assistantActivated) {
          void handleStartVoiceAssistant();
        } else {
          voiceRec.startListening();
        }
      } else if (key === 'r') {
        e.preventDefault();
        if (speech.isSpeaking && !speech.isPaused) {
          speech.pause();
          announce('Reading paused.');
        } else if (speech.isSpeaking && speech.isPaused) {
          speech.resume();
          announce('Reading resumed.');
        } else if (documentState.paragraphs.length > 0) {
          speech.playFrom(0, 0);
          announce('Reading document.');
        }
      } else if (key === 's') {
        e.preventDefault();
        speech.stop();
        announce('Reading stopped.');
      } else if (key === 'h') {
        e.preventDefault();
        updateSettings({ highContrast: !settings.highContrast });
        announce(!settings.highContrast ? 'High contrast mode on.' : 'High contrast mode off.');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    announce,
    assistantActivated,
    documentState.paragraphs.length,
    handleStartVoiceAssistant,
    settings.highContrast,
    speech,
    updateSettings,
    voiceRec,
  ]);

  const handleLoadSavedDocument = (saved: SavedDocument) => {
    const paragraphs = splitIntoParagraphs(saved.content);
    handleSetDocument({
      title: saved.title,
      sourceType: saved.sourceType,
      rawText: saved.content,
      paragraphs,
      pages: [{ pageNumber: 1, text: saved.content }],
      currentPageNumber: 1,
      previewUrl: null,
      confidence: null,
      pageCount: 1,
      wordCount: saved.wordCount,
      warnings: [],
      preprocessingSteps: [],
      scannedAt: saved.createdAt,
    });
    setCurrentPage('reader');
    announce(`Loaded ${saved.title} in Document Reader.`);
  };

  return (
    <div
      className="min-h-screen flex flex-col transition-colors"
      style={{ backgroundColor: 'var(--vv-bg)', color: 'var(--vv-text)' }}
    >
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      <TopBar
        currentPage={currentPage}
        onNavigate={(page) => setCurrentPage(page)}
        isListening={voiceRec.isListening}
        onToggleMic={() => {
          if (!assistantActivated) {
            void handleStartVoiceAssistant();
          } else {
            voiceRec.startListening();
          }
        }}
        highContrast={settings.highContrast}
      />

      {showActivationBanner && (
        <VoiceActivationBar
          highContrast={settings.highContrast}
          assistantActivated={assistantActivated}
          isListening={voiceRec.isListening}
          isVoiceSupported={voiceRec.isSupported}
          micPermissionState={voiceRec.micPermissionState}
          cameraActive={cameraActive}
          assistantMessage={assistantMessage}
          interimTranscript={voiceRec.interimTranscript}
          lastTranscript={lastTranscript}
          pendingConfirmation={pendingConfirmation}
          onStartVoiceAssistant={() => void handleStartVoiceAssistant()}
          onStopVoiceAssistant={handleStopVoiceAssistant}
          onConfirmYes={handleConfirmYes}
          onConfirmNo={handleConfirmNo}
          onSelectMatchIndex={handleSelectMatchIndex}
          onDismissPrompt={() => setShowActivationBanner(false)}
        />
      )}

      {voiceRec.errorMessage && (
        <div
          role="alert"
          className="border-b border-red-300 bg-red-50 px-4 py-2.5 text-center text-sm font-semibold text-red-900"
        >
          <div className="mx-auto flex max-w-5xl items-center justify-center gap-3">
            <span>{voiceRec.errorMessage}</span>
            <button type="button" onClick={voiceRec.clearError} className="underline font-bold">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            highContrast={settings.highContrast}
            hasDocument={documentState.paragraphs.length > 0}
            onStartReading={() => {
              setCurrentPage('reader');
              if (documentState.paragraphs.length > 0) {
                setTimeout(() => speech.playFrom(0, 0), 100);
              }
            }}
            onScanDocument={() => {
              setReaderTab('camera');
              setCurrentPage('reader');
              setCameraStartSignal((s) => s + 1);
            }}
            onOpenVoiceAssistant={() => setCurrentPage('voice')}
            onNavigate={setCurrentPage}
            onLoadSampleAndRead={handleLoadSampleAndRead}
          />
        )}

        {currentPage === 'reader' && (
          <ReaderPage
            settings={settings}
            onUpdateSettings={updateSettings}
            documentState={documentState}
            onSetDocument={handleSetDocument}
            onClearDocument={handleClearDocument}
            activeTab={readerTab}
            onTabChange={setReaderTab}
            imageInputRef={imageInputRef}
            pdfInputRef={pdfInputRef}
            libraryInputRef={libraryInputRef}
            cameraStartSignal={cameraStartSignal}
            cameraStopSignal={cameraStopSignal}
            cameraCaptureSignal={cameraCaptureSignal}
            cameraScanAgainSignal={cameraScanAgainSignal}
            onCameraActiveChange={setCameraActive}
            onCameraGuidance={handleCameraGuidance}
            onCameraSpeak={handleCameraSpeak}
            onAskReadScannedDocument={handleAskReadScannedDocument}
            accessibleFiles={accessibleFiles}
            onSelectFolder={() => void handleSelectFolder()}
            onAddMultipleFiles={handleAddMultipleFiles}
            onOpenAccessibleEntry={(entry) => void openAccessibleEntry(entry, false)}
            onSwitchPdfPage={(pageNum) => handleSwitchPdfPage(pageNum, true)}
            isSpeechSupported={speech.isSupported}
            languageVoiceAvailable={speech.languageVoiceAvailable}
            isSpeaking={speech.isSpeaking}
            isPaused={speech.isPaused}
            speechPosition={speech.position}
            onPlayFrom={speech.playFrom}
            onPause={speech.pause}
            onResume={speech.resume}
            onStop={speech.stop}
            onRepeat={speech.repeatCurrentParagraph}
            onPrevParagraph={speech.previousParagraph}
            onNextParagraph={speech.nextParagraph}
            onReadSelectedText={(txt) => speech.playArbitraryText(txt)}
            onLoadSample={loadSampleDocument}
            onGoToAssistant={() => setCurrentPage('assistant')}
            onAnnounce={announce}
          />
        )}

        {currentPage === 'voice' && (
          <VoiceAssistantPage
            highContrast={settings.highContrast}
            isSupported={voiceRec.isSupported}
            isListening={voiceRec.isListening}
            isProcessing={voiceRec.isProcessing}
            interimTranscript={voiceRec.interimTranscript}
            lastTranscript={lastTranscript}
            lastActionFeedback={lastActionFeedback}
            recognitionError={voiceRec.errorMessage}
            recognitionLang={recognitionLang}
            onChangeRecognitionLang={setRecognitionLang}
            onToggleListening={() => {
              if (!assistantActivated) {
                void handleStartVoiceAssistant();
              } else {
                voiceRec.startListening();
              }
            }}
            onExecuteCommandText={executeVoiceTranscript}
          />
        )}

        {currentPage === 'assistant' && (
          <AIAssistantPage
            highContrast={settings.highContrast}
            documentState={documentState}
            language={settings.language}
            aiConfigured={aiConfigured}
            isSpeaking={speech.isSpeaking}
            onSpeakText={(txt) => speech.playArbitraryText(txt)}
            onStopSpeaking={speech.stop}
            onGoToReader={() => setCurrentPage('reader')}
            onLoadSample={loadSampleDocument}
          />
        )}

        {currentPage === 'settings' && (
          <SettingsPage
            settings={settings}
            onUpdateSettings={updateSettings}
            voices={speech.voices}
            onTestVoice={(sampleText) => speech.playArbitraryText(sampleText)}
            onLoadSavedDocument={handleLoadSavedDocument}
            onAnnounce={announce}
          />
        )}
      </main>

      <footer
        className={`border-t py-6 text-sm ${
          settings.highContrast
            ? 'border-[#60a5fa] bg-[#050a14] text-slate-200'
            : 'border-slate-200 bg-white text-slate-600'
        }`}
      >
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <p className="font-medium">
            VisionVoice – Voice-First Smart Document Reader for Independent Accessible Reading
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => updateSettings({ highContrast: !settings.highContrast })}
              className="font-semibold underline underline-offset-4"
            >
              {settings.highContrast ? 'Switch to Standard Contrast' : 'Switch to High Contrast'}
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('voice')}
              className="font-semibold underline underline-offset-4"
            >
              Voice Commands
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('settings')}
              className="font-semibold underline underline-offset-4"
            >
              Accessibility Settings
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
