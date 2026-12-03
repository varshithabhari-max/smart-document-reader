import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Mic, MicOff, Volume2 } from 'lucide-react';
import { LanguageCode, SUPPORTED_LANGUAGES } from '../types';
import { VOICE_COMMAND_EXAMPLES, VoiceCommandExample } from '../utils/voiceCommands';

interface VoiceAssistantPageProps {
  highContrast: boolean;
  isSupported: boolean;
  isListening: boolean;
  isProcessing: boolean;
  interimTranscript: string;
  lastTranscript: string;
  lastActionFeedback: string;
  recognitionError: string | null;
  recognitionLang: LanguageCode;
  onChangeRecognitionLang: (lang: LanguageCode) => void;
  onToggleListening: () => void;
  onExecuteCommandText: (transcript: string) => void;
}

const CATEGORIES: Array<VoiceCommandExample['category']> = [
  'Camera & Scanning',
  'Document & Files',
  'Reading & Playback',
  'Navigation & Language',
];

export function VoiceAssistantPage({
  highContrast,
  isSupported,
  isListening,
  isProcessing,
  interimTranscript,
  lastTranscript,
  lastActionFeedback,
  recognitionError,
  recognitionLang,
  onChangeRecognitionLang,
  onToggleListening,
  onExecuteCommandText,
}: VoiceAssistantPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | VoiceCommandExample['category']>(
    'All',
  );

  const cardCls = highContrast
    ? 'bg-[#0b1528] border-2 border-[#60a5fa] text-white'
    : 'bg-white border border-slate-200 text-[#0b192c]';
  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-600';

  const filteredCommands =
    selectedCategory === 'All'
      ? VOICE_COMMAND_EXAMPLES
      : VOICE_COMMAND_EXAMPLES.filter((c) => c.category === selectedCategory);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Voice Command Assistant</h1>
        <p className={`mt-2 text-base ${mutedCls}`}>
          Control guided camera scanning, voice file opening, speech playback, reading speed, and
          language hands-free. Every command also works by tapping its accessible button below.
        </p>
      </div>

      {/* Main Microphone Control Panel */}
      <section aria-labelledby="mic-control-heading" className={`rounded-xl p-6 sm:p-8 ${cardCls}`}>
        <div className="flex flex-col items-center gap-6 text-center">
          <h2 id="mic-control-heading" className="sr-only">
            Voice Microphone Control
          </h2>

          {/* Recognition Language Selector */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className={`text-sm font-semibold ${mutedCls}`}>Speech Recognition Language:</span>
            {SUPPORTED_LANGUAGES.slice(0, 3).map((lang) => {
              const active = recognitionLang === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => onChangeRecognitionLang(lang.code)}
                  className={`rounded-lg px-3.5 py-2 text-sm font-semibold min-h-[40px] transition-colors ${
                    active
                      ? highContrast
                        ? 'bg-[#facc15] text-[#050a14]'
                        : 'bg-blue-700 text-white'
                      : highContrast
                        ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                        : 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  {lang.label}
                </button>
              );
            })}
          </div>

          {/* Giant Accessible Microphone Button */}
          <button
            type="button"
            onClick={onToggleListening}
            aria-pressed={isListening}
            aria-label={
              isListening ? 'Stop listening for voice command' : 'Start listening for voice command'
            }
            className={`flex h-36 w-36 flex-col items-center justify-center gap-2 rounded-full font-display text-lg font-extrabold shadow-md transition-transform active:scale-95 sm:h-44 sm:w-44 ${
              isListening
                ? 'bg-red-600 text-white ring-8 ring-red-400/40 hover:bg-red-700'
                : highContrast
                  ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="h-12 w-12" aria-hidden="true" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Mic className="h-12 w-12" aria-hidden="true" />
                <span>Speak</span>
              </>
            )}
          </button>

          {/* Live Status Readout */}
          <div role="status" aria-live="polite" className="w-full max-w-2xl space-y-3">
            <p className="font-display text-xl font-bold">
              {isListening
                ? 'Listening continuously... Speak any command'
                : isProcessing
                  ? 'Processing command...'
                  : 'Tap Speak or press Alt + M to start continuous voice control'}
            </p>

            {interimTranscript && (
              <div
                className={`rounded-lg px-4 py-3 text-base ${
                  highContrast ? 'bg-[#111f38] text-sky-300' : 'bg-slate-100 text-slate-800'
                }`}
              >
                Heard: &ldquo;{interimTranscript}&rdquo;
              </div>
            )}

            {lastTranscript && (
              <div
                className={`rounded-lg p-4 text-left ${
                  highContrast
                    ? 'border border-[#60a5fa] bg-[#111f38]'
                    : 'border border-slate-200 bg-slate-50'
                }`}
              >
                <p className={`text-xs font-semibold ${mutedCls}`}>Last Recognized Speech</p>
                <p className="mt-1 text-base font-bold">&ldquo;{lastTranscript}&rdquo;</p>
                {lastActionFeedback && (
                  <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-[#facc15]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{lastActionFeedback}</span>
                  </p>
                )}
              </div>
            )}
          </div>

          {!isSupported && (
            <div
              role="alert"
              className={`flex max-w-2xl items-start gap-3 rounded-lg p-4 text-left ${
                highContrast
                  ? 'border-2 border-[#facc15] bg-[#111f38] text-[#facc15]'
                  : 'border border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div className="text-sm leading-relaxed">
                <p className="font-bold">Web Speech Recognition is unavailable in this browser.</p>
                <p className="mt-1">
                  Chrome and Microsoft Edge support built-in browser voice recognition. In this
                  browser, you can trigger every single voice command immediately using the large
                  clickable buttons below.
                </p>
              </div>
            </div>
          )}

          {recognitionError && (
            <div
              role="alert"
              className={`flex max-w-2xl items-start gap-3 rounded-lg p-4 text-left ${
                highContrast
                  ? 'border-2 border-red-400 bg-[#111f38] text-red-300'
                  : 'border border-red-300 bg-red-50 text-red-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-medium">{recognitionError}</p>
            </div>
          )}
        </div>
      </section>

      {/* Clickable Voice Command Alternatives */}
      <section aria-labelledby="command-directory-heading" className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="command-directory-heading" className="font-display text-2xl font-bold">
              Supported Commands & Visible Alternatives
            </h2>
            <p className={`text-sm ${mutedCls}`}>
              Tap any card below to execute the command immediately with audio confirmation.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold min-h-[38px] whitespace-nowrap transition-colors ${
                  selectedCategory === cat
                    ? highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-[#0b192c] text-white'
                    : highContrast
                      ? 'border border-[#60a5fa] bg-[#0b1528] text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCommands.map((cmd) => (
            <button
              key={cmd.phrase}
              type="button"
              onClick={() => onExecuteCommandText(cmd.testTranscript)}
              className={`flex flex-col justify-between rounded-xl p-5 text-left min-h-[110px] transition-colors ${cardCls} ${
                highContrast ? 'hover:bg-[#172554]' : 'hover:border-blue-500 hover:bg-sky-50/40'
              }`}
            >
              <div className="space-y-1.5">
                <p className={`text-xs font-semibold ${mutedCls}`}>{cmd.category}</p>
                <p className="font-display text-lg font-bold">{cmd.phrase}</p>
                <p className={`text-sm ${mutedCls}`}>{cmd.description}</p>
              </div>
              <span
                className={`mt-4 inline-flex items-center gap-1.5 text-xs font-bold ${
                  highContrast ? 'text-[#facc15]' : 'text-blue-700'
                }`}
              >
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Run Command</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
