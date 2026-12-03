import { FormEvent, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  FileText,
  HelpCircle,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { AiMode, DocumentState, LanguageCode, SUPPORTED_LANGUAGES } from '../types';
import { analyzeDocumentAi } from '../services/api';

interface AIAssistantPageProps {
  highContrast: boolean;
  documentState: DocumentState;
  language: LanguageCode;
  aiConfigured: boolean | null;
  isSpeaking: boolean;
  onSpeakText: (text: string) => void;
  onStopSpeaking: () => void;
  onGoToReader: () => void;
  onLoadSample: () => void;
}

export function AIAssistantPage({
  highContrast,
  documentState,
  language,
  aiConfigured,
  isSpeaking,
  onSpeakText,
  onStopSpeaking,
  onGoToReader,
  onLoadSample,
}: AIAssistantPageProps) {
  const [question, setQuestion] = useState('');
  const [activeMode, setActiveMode] = useState<AiMode | null>(null);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cardCls = highContrast
    ? 'bg-[#0b1528] border-2 border-[#60a5fa] text-white'
    : 'bg-white border border-slate-200 text-[#0b192c]';
  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-600';

  const hasDoc = Boolean(documentState.rawText.trim());
  const langLabel =
    SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label ?? 'English';

  const runAction = async (mode: AiMode, customQuestion?: string) => {
    if (!hasDoc) {
      setError('No document text is loaded yet. Scan or upload a document first.');
      return;
    }
    if (mode === 'ask' && !customQuestion?.trim()) {
      setError('Please enter a question about your document.');
      return;
    }

    setLoading(true);
    setActiveMode(mode);
    setError(null);

    try {
      const res = await analyzeDocumentAi({
        mode,
        documentText: documentState.rawText,
        question: customQuestion?.trim(),
        languageLabel: langLabel,
        consent: true,
      });
      setAnswer(res.answer);
      onSpeakText(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Document Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuestionSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runAction('ask', question);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">AI Document Assistant</h1>
        <p className={`mt-2 text-base ${mutedCls}`}>
          Optional AI assistance to summarize long documents, explain complex terms in plain
          language, extract dates and names, or answer your specific questions.
        </p>
      </div>

      {/* Privacy & External AI Disclosure */}
      <div
        role="note"
        className={`flex items-start gap-3 rounded-xl p-4 ${
          highContrast
            ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white'
            : 'border border-sky-200 bg-sky-50 text-sky-950'
        }`}
      >
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <p className="text-sm leading-relaxed">
          <strong>Privacy Notice:</strong> When you click any AI action below, the extracted text
          of your currently loaded document is sent securely through the VisionVoice server to the
          Gemini AI service for analysis. Basic OCR scanning, PDF reading, speech playback, and
          voice commands work completely without using this AI feature.
        </p>
      </div>

      {aiConfigured === false && (
        <div
          role="status"
          className={`flex items-start gap-3 rounded-xl p-4 ${
            highContrast
              ? 'border-2 border-[#facc15] bg-[#111f38] text-[#facc15]'
              : 'border border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="text-sm leading-relaxed">
            <p className="font-bold">Optional AI Assistant is currently not configured.</p>
            <p className="mt-1">
              No Gemini API key was detected on the server. All core document scanning, Tesseract
              OCR, PDF extraction, speech playback, and voice commands remain 100% functional.
            </p>
          </div>
        </div>
      )}

      {/* Active Document Status */}
      <section aria-labelledby="active-doc-status" className={`rounded-xl p-6 ${cardCls}`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="active-doc-status" className="font-display text-lg font-bold">
              {hasDoc ? `Active Document: ${documentState.title}` : 'No Document Loaded'}
            </h2>
            <p className={`mt-1 text-sm ${mutedCls}`}>
              {hasDoc ? (
                <>
                  <span className="font-mono-tabular">{documentState.wordCount} words</span>
                  <span aria-hidden="true"> · </span>
                  <span>Response Language: {langLabel}</span>
                </>
              ) : (
                'Scan a page, upload an image/PDF, or load the sample notice to begin.'
              )}
            </p>
          </div>

          {!hasDoc && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onGoToReader}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold min-h-[44px] ${
                  highContrast
                    ? 'bg-[#facc15] text-[#050a14]'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Open Document Reader</span>
              </button>
              <button
                type="button"
                onClick={onLoadSample}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold min-h-[44px] ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                    : 'border border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Load Sample Notice</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Quick AI Action Buttons */}
      <section aria-label="Document AI Actions" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          disabled={!hasDoc || loading}
          onClick={() => runAction('summarize')}
          className={`flex flex-col items-start gap-2 rounded-xl p-5 text-left min-h-[116px] transition-colors disabled:opacity-50 ${cardCls} ${
            highContrast ? 'hover:bg-[#172554]' : 'hover:border-blue-500 hover:bg-sky-50/40'
          }`}
        >
          <Sparkles
            className={`h-6 w-6 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
            aria-hidden="true"
          />
          <span className="font-display text-lg font-bold">Summarize Document</span>
          <span className={`text-sm ${mutedCls}`}>
            Get a clear 4–6 sentence spoken overview
          </span>
        </button>

        <button
          type="button"
          disabled={!hasDoc || loading}
          onClick={() => runAction('explain')}
          className={`flex flex-col items-start gap-2 rounded-xl p-5 text-left min-h-[116px] transition-colors disabled:opacity-50 ${cardCls} ${
            highContrast ? 'hover:bg-[#172554]' : 'hover:border-blue-500 hover:bg-sky-50/40'
          }`}
        >
          <HelpCircle
            className={`h-6 w-6 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
            aria-hidden="true"
          />
          <span className="font-display text-lg font-bold">Explain Difficult Words</span>
          <span className={`text-sm ${mutedCls}`}>
            Translate medical, legal, or formal jargon into plain terms
          </span>
        </button>

        <button
          type="button"
          disabled={!hasDoc || loading}
          onClick={() => runAction('keypoints')}
          className={`flex flex-col items-start gap-2 rounded-xl p-5 text-left min-h-[116px] transition-colors disabled:opacity-50 ${cardCls} ${
            highContrast ? 'hover:bg-[#172554]' : 'hover:border-blue-500 hover:bg-sky-50/40'
          }`}
        >
          <CalendarClock
            className={`h-6 w-6 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
            aria-hidden="true"
          />
          <span className="font-display text-lg font-bold">Extract Dates & Key Points</span>
          <span className={`text-sm ${mutedCls}`}>
            Pull out deadlines, names, amounts, and phone numbers
          </span>
        </button>
      </section>

      {/* Ask a Question Form */}
      <form onSubmit={handleQuestionSubmit} className={`rounded-xl p-6 space-y-4 ${cardCls}`}>
        <label htmlFor="ai-question-input" className="block font-display text-lg font-bold">
          Ask a Question About This Document
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="ai-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Example: What time is the follow-up appointment?"
            disabled={!hasDoc || loading}
            className={`flex-1 rounded-xl px-4 py-3 text-base min-h-[50px] ${
              highContrast
                ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white placeholder:text-slate-400'
                : 'border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
            }`}
          />
          <button
            type="submit"
            disabled={!hasDoc || loading || !question.trim()}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-base font-bold min-h-[50px] whitespace-nowrap disabled:opacity-50 ${
              highContrast
                ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                : 'bg-blue-700 text-white hover:bg-blue-800'
            }`}
          >
            {loading && activeMode === 'ask' ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-5 w-5" aria-hidden="true" />
            )}
            <span>Ask AI</span>
          </button>
        </div>
      </form>

      {/* Loading, Error, or Answer Output */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center gap-3 rounded-xl p-6 ${cardCls}`}
        >
          <Loader2 className="h-6 w-6 animate-spin shrink-0" aria-hidden="true" />
          <span className="text-base font-semibold">
            Analyzing your document with VisionVoice AI...
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className={`flex items-start gap-3 rounded-xl p-5 ${
            highContrast
              ? 'border-2 border-red-400 bg-[#111f38] text-red-300'
              : 'border border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="text-base font-medium">{error}</p>
        </div>
      )}

      {answer && !loading && (
        <section
          aria-labelledby="ai-answer-heading"
          aria-live="polite"
          className={`rounded-xl p-6 space-y-4 ${cardCls}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="ai-answer-heading" className="font-display text-xl font-bold">
              AI Assistant Response
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSpeakText(answer)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold min-h-[44px] ${
                  highContrast
                    ? 'bg-[#facc15] text-[#050a14]'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Read Aloud</span>
              </button>
              {isSpeaking && (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-400 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 min-h-[44px]"
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </div>

          <div className="whitespace-pre-wrap text-lg leading-relaxed">{answer}</div>
        </section>
      )}
    </div>
  );
}
