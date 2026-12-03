import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LanguageCode, SUPPORTED_LANGUAGES } from '../types';
import { splitIntoSentences } from '../utils/accessibility';

export interface SpeechPosition {
  paragraphIndex: number;
  sentenceIndex: number;
}

export function useSpeechSynthesis(options: {
  paragraphs: string[];
  language: LanguageCode;
  voiceName: string;
  rate: number;
  onDocumentFinished?: () => void;
  onSpeakingStart?: () => void;
  onSpeakingEnd?: () => void;
}) {
  const {
    paragraphs,
    language,
    voiceName,
    rate,
    onDocumentFinished,
    onSpeakingStart,
    onSpeakingEnd,
  } = options;

  const isSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [position, setPosition] = useState<SpeechPosition>({
    paragraphIndex: 0,
    sentenceIndex: 0,
  });

  const sessionIdRef = useRef(0);
  const activeParagraphRef = useRef(0);
  const activeSentenceRef = useRef(0);
  const onFinishedRef = useRef(onDocumentFinished);
  const onSpeakingStartRef = useRef(onSpeakingStart);
  const onSpeakingEndRef = useRef(onSpeakingEnd);

  useEffect(() => {
    onFinishedRef.current = onDocumentFinished;
  }, [onDocumentFinished]);

  useEffect(() => {
    onSpeakingStartRef.current = onSpeakingStart;
  }, [onSpeakingStart]);

  useEffect(() => {
    onSpeakingEndRef.current = onSpeakingEnd;
  }, [onSpeakingEnd]);

  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [isSupported]);

  useEffect(() => {
    return () => {
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSupported]);

  const langMeta = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.code === language) ?? SUPPORTED_LANGUAGES[0],
    [language],
  );

  const matchingVoices = useMemo(() => {
    const prefix = language.toLowerCase();
    return voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  }, [voices, language]);

  const languageVoiceAvailable = useMemo(() => {
    if (voices.length === 0) return true;
    return matchingVoices.length > 0;
  }, [voices.length, matchingVoices.length]);

  const selectedVoice = useMemo(() => {
    if (voiceName) {
      const exact = voices.find((v) => v.name === voiceName);
      if (exact) return exact;
    }
    if (matchingVoices.length > 0) {
      return matchingVoices[0];
    }
    return voices[0] ?? null;
  }, [voiceName, voices, matchingVoices]);

  const speakSentenceAt = useCallback(
    (pIdx: number, sIdx: number, sessionId: number, currentParagraphs: string[]) => {
      if (!isSupported) return;
      if (sessionId !== sessionIdRef.current) return;

      if (pIdx >= currentParagraphs.length) {
        setIsSpeaking(false);
        setIsPaused(false);
        setPosition({ paragraphIndex: 0, sentenceIndex: 0 });
        onSpeakingEndRef.current?.();
        onFinishedRef.current?.();
        return;
      }

      const sentences = splitIntoSentences(currentParagraphs[pIdx]);
      if (sentences.length === 0 || sIdx >= sentences.length) {
        speakSentenceAt(pIdx + 1, 0, sessionId, currentParagraphs);
        return;
      }

      activeParagraphRef.current = pIdx;
      activeSentenceRef.current = sIdx;
      setPosition({ paragraphIndex: pIdx, sentenceIndex: sIdx });

      const utterance = new SpeechSynthesisUtterance(sentences[sIdx]);
      utterance.rate = Math.min(2.0, Math.max(0.5, rate));
      utterance.lang = selectedVoice?.lang || langMeta.bcp47;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }

      utterance.onend = () => {
        if (sessionId !== sessionIdRef.current) return;
        speakSentenceAt(pIdx, sIdx + 1, sessionId, currentParagraphs);
      };

      utterance.onerror = (event) => {
        if (sessionId !== sessionIdRef.current) return;
        if (event.error === 'interrupted' || event.error === 'canceled') return;
        setIsSpeaking(false);
        setIsPaused(false);
        onSpeakingEndRef.current?.();
      };

      window.speechSynthesis.speak(utterance);
    },
    [isSupported, langMeta.bcp47, rate, selectedVoice],
  );

  const playFrom = useCallback(
    (pIdx = 0, sIdx = 0, overrideParagraphs?: string[]) => {
      const targetParagraphs = overrideParagraphs ?? paragraphs;
      if (!isSupported || targetParagraphs.length === 0) return;
      const safeP = Math.max(0, Math.min(pIdx, targetParagraphs.length - 1));
      sessionIdRef.current += 1;
      const newSession = sessionIdRef.current;

      onSpeakingStartRef.current?.();
      window.speechSynthesis.cancel();
      setIsSpeaking(true);
      setIsPaused(false);
      speakSentenceAt(safeP, sIdx, newSession, targetParagraphs);
    },
    [isSupported, paragraphs, speakSentenceAt],
  );

  const playArbitraryText = useCallback(
    (text: string, onDone?: () => void) => {
      if (!isSupported || !text.trim()) {
        onDone?.();
        return;
      }
      sessionIdRef.current += 1;
      const newSession = sessionIdRef.current;
      onSpeakingStartRef.current?.();
      window.speechSynthesis.cancel();
      setIsSpeaking(true);
      setIsPaused(false);

      const sentences = splitIntoSentences(text);
      const speakSnippet = (idx: number) => {
        if (newSession !== sessionIdRef.current) return;
        if (idx >= sentences.length) {
          setIsSpeaking(false);
          setIsPaused(false);
          onSpeakingEndRef.current?.();
          onDone?.();
          return;
        }
        const utterance = new SpeechSynthesisUtterance(sentences[idx]);
        utterance.rate = Math.min(2.0, Math.max(0.5, rate));
        utterance.lang = selectedVoice?.lang || langMeta.bcp47;
        if (selectedVoice) utterance.voice = selectedVoice;
        utterance.onend = () => speakSnippet(idx + 1);
        utterance.onerror = () => {
          if (newSession === sessionIdRef.current) {
            setIsSpeaking(false);
            setIsPaused(false);
            onSpeakingEndRef.current?.();
            onDone?.();
          }
        };
        window.speechSynthesis.speak(utterance);
      };
      speakSnippet(0);
    },
    [isSupported, langMeta.bcp47, rate, selectedVoice],
  );

  const pause = useCallback(() => {
    if (!isSupported || !isSpeaking) return;
    window.speechSynthesis.pause();
    setIsPaused(true);
    onSpeakingEndRef.current?.();
  }, [isSupported, isSpeaking]);

  const resume = useCallback(() => {
    if (!isSupported || !isSpeaking) return;
    onSpeakingStartRef.current?.();
    window.speechSynthesis.resume();
    setIsPaused(false);
  }, [isSupported, isSpeaking]);

  const stop = useCallback(() => {
    if (!isSupported) return;
    sessionIdRef.current += 1;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setIsPaused(false);
    activeParagraphRef.current = 0;
    activeSentenceRef.current = 0;
    setPosition({ paragraphIndex: 0, sentenceIndex: 0 });
    onSpeakingEndRef.current?.();
  }, [isSupported]);

  const repeatCurrentParagraph = useCallback(() => {
    if (paragraphs.length === 0) return;
    playFrom(activeParagraphRef.current, 0);
  }, [paragraphs.length, playFrom]);

  const nextParagraph = useCallback(() => {
    if (paragraphs.length === 0) return;
    const nextIdx = Math.min(paragraphs.length - 1, activeParagraphRef.current + 1);
    playFrom(nextIdx, 0);
  }, [paragraphs.length, playFrom]);

  const previousParagraph = useCallback(() => {
    if (paragraphs.length === 0) return;
    const prevIdx = Math.max(0, activeParagraphRef.current - 1);
    playFrom(prevIdx, 0);
  }, [paragraphs.length, playFrom]);

  return {
    isSupported,
    voices,
    matchingVoices,
    languageVoiceAvailable,
    selectedVoice,
    isSpeaking,
    isPaused,
    position,
    playFrom,
    playArbitraryText,
    pause,
    resume,
    stop,
    repeatCurrentParagraph,
    nextParagraph,
    previousParagraph,
  };
}
