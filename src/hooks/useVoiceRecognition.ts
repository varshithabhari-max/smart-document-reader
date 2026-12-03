import { useCallback, useEffect, useRef, useState } from 'react';
import { LanguageCode, SUPPORTED_LANGUAGES } from '../types';
import { playEarcon } from '../utils/accessibility';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function useVoiceRecognition(options: {
  recognitionLang: LanguageCode;
  continuousMode: boolean;
  onFinalTranscript: (transcript: string) => void;
  onBeforeStart?: () => void;
}) {
  const { recognitionLang, continuousMode, onFinalTranscript, onBeforeStart } = options;

  const isSupported = Boolean(getSpeechRecognitionCtor());
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<
    'unknown' | 'granted' | 'denied' | 'unavailable'
  >(isSupported ? 'unknown' : 'unavailable');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const wantListeningRef = useRef(false);
  const suspendedForSpeechRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  const onBeforeStartRef = useRef(onBeforeStart);
  const continuousModeRef = useRef(continuousMode);
  const restartTimerRef = useRef<number | null>(null);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    onBeforeStartRef.current = onBeforeStart;
  }, [onBeforeStart]);

  useEffect(() => {
    continuousModeRef.current = continuousMode;
  }, [continuousMode]);

  const clearRestartTimer = () => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearRestartTimer();
      wantListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const beginRecognitionInstance = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const recognition = new Ctor();
    const langMeta =
      SUPPORTED_LANGUAGES.find((l) => l.code === recognitionLang) ?? SUPPORTED_LANGUAGES[0];

    recognition.lang = langMeta.speechRecognitionLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      setIsProcessing(false);
      setInterimTranscript('');
      setMicPermissionState('granted');
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalText += text;
        } else {
          interim += text;
        }
      }

      if (interim) {
        setInterimTranscript(interim.trim());
      }

      if (finalText.trim()) {
        setIsProcessing(true);
        setInterimTranscript(finalText.trim());
        onFinalRef.current(finalText.trim());
        setTimeout(() => setIsProcessing(false), 250);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setIsListening(false);
      setIsProcessing(false);

      switch (event.error) {
        case 'not-allowed':
        case 'service-not-allowed':
          wantListeningRef.current = false;
          setMicPermissionState('denied');
          playEarcon('error');
          setErrorMessage(
            'Microphone permission was denied. Please enable microphone access in your browser address bar, or use the clickable buttons below.',
          );
          break;
        case 'audio-capture':
          wantListeningRef.current = false;
          setMicPermissionState('unavailable');
          playEarcon('error');
          setErrorMessage(
            'No working microphone was detected on this device. You can still operate VisionVoice using the accessible buttons.',
          );
          break;
        case 'no-speech':
          // In continuous mode, silently keep listening instead of scolding the user
          if (!continuousModeRef.current) {
            setErrorMessage(
              'No speech was detected. Tap the microphone button and speak clearly.',
            );
          }
          break;
        case 'aborted':
          break;
        case 'language-not-supported':
          wantListeningRef.current = false;
          playEarcon('error');
          setErrorMessage(
            `Speech recognition for ${langMeta.label} is not supported by this browser. Try switching voice recognition to English.`,
          );
          break;
        case 'network':
          wantListeningRef.current = false;
          playEarcon('error');
          setErrorMessage(
            'Speech recognition requires an active internet connection in this browser. Use the clickable command buttons anytime.',
          );
          break;
        default:
          setErrorMessage(`Voice recognition error (${event.error}).`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (
        wantListeningRef.current &&
        continuousModeRef.current &&
        !suspendedForSpeechRef.current
      ) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          if (
            wantListeningRef.current &&
            continuousModeRef.current &&
            !suspendedForSpeechRef.current
          ) {
            beginRecognitionInstance();
          }
        }, 320);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }, [recognitionLang]);

  const stopListening = useCallback(() => {
    clearRestartTimer();
    wantListeningRef.current = false;
    suspendedForSpeechRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    playEarcon('listen-stop');
  }, []);

  const suspendForSpeech = useCallback(() => {
    clearRestartTimer();
    suspendedForSpeechRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const resumeAfterSpeech = useCallback(() => {
    suspendedForSpeechRef.current = false;
    if (wantListeningRef.current && continuousModeRef.current) {
      clearRestartTimer();
      restartTimerRef.current = window.setTimeout(() => {
        if (wantListeningRef.current && !suspendedForSpeechRef.current) {
          beginRecognitionInstance();
        }
      }, 280);
    }
  }, [beginRecognitionInstance]);

  const startListening = useCallback(
    (forceStart = false) => {
      setErrorMessage(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setMicPermissionState('unavailable');
        setErrorMessage(
          'Voice recognition is unavailable in this browser. Use Chrome or Edge for microphone commands, or click any visible command button.',
        );
        return false;
      }

      if ((isListening || wantListeningRef.current) && !forceStart) {
        stopListening();
        return false;
      }

      onBeforeStartRef.current?.();
      wantListeningRef.current = true;
      suspendedForSpeechRef.current = false;
      playEarcon('listen-start');
      beginRecognitionInstance();
      return true;
    },
    [beginRecognitionInstance, isListening, stopListening],
  );

  const requestMicrophonePermission = useCallback(async (): Promise<boolean> => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return isSupported;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermissionState('granted');
      setErrorMessage(null);
      return true;
    } catch {
      setMicPermissionState('denied');
      setErrorMessage(
        'Microphone permission is required for voice commands. Allow microphone access in your browser settings, or use the large on-screen buttons.',
      );
      return false;
    }
  }, [isSupported]);

  return {
    isSupported,
    isListening,
    isProcessing,
    micPermissionState,
    interimTranscript,
    errorMessage,
    clearError: () => setErrorMessage(null),
    startListening,
    stopListening,
    suspendForSpeech,
    resumeAfterSpeech,
    requestMicrophonePermission,
  };
}
