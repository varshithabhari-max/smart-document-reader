import { Camera, Check, Mic, MicOff, Volume2, X } from 'lucide-react';
import { PendingConfirmation } from '../types';
import { formatReadableFileName } from '../services/documentLibraryService';

interface VoiceActivationBarProps {
  highContrast: boolean;
  assistantActivated: boolean;
  isListening: boolean;
  isVoiceSupported: boolean;
  micPermissionState: 'unknown' | 'granted' | 'denied' | 'unavailable';
  cameraActive: boolean;
  assistantMessage: string;
  interimTranscript: string;
  lastTranscript: string;
  pendingConfirmation: PendingConfirmation | null;
  onStartVoiceAssistant: () => void;
  onStopVoiceAssistant: () => void;
  onConfirmYes: () => void;
  onConfirmNo: () => void;
  onSelectMatchIndex: (idx: number) => void;
  onDismissPrompt: () => void;
}

export function VoiceActivationBar({
  highContrast,
  assistantActivated,
  isListening,
  isVoiceSupported,
  micPermissionState,
  cameraActive,
  assistantMessage,
  interimTranscript,
  lastTranscript,
  pendingConfirmation,
  onStartVoiceAssistant,
  onStopVoiceAssistant,
  onConfirmYes,
  onConfirmNo,
  onSelectMatchIndex,
  onDismissPrompt,
}: VoiceActivationBarProps) {
  const containerCls = highContrast
    ? 'bg-[#0b1528] border-b-2 border-[#60a5fa] text-white'
    : 'bg-sky-50 border-b border-sky-200 text-[#0b192c]';

  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-700';

  if (!assistantActivated) {
    return (
      <section
        aria-label="Voice Assistant Activation"
        className={`px-4 py-5 sm:px-6 ${containerCls}`}
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2.5">
              <Volume2
                className={`h-6 w-6 shrink-0 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
                aria-hidden="true"
              />
              <h2 className="font-display text-xl font-extrabold">
                Welcome to VisionVoice — Voice-First Document Assistant
              </h2>
            </div>
            <p className={`text-base ${mutedCls}`}>
              Press <strong>Start Voice Assistant</strong> (or press <kbd className="font-mono-tabular rounded border border-current px-1.5 py-0.5 text-xs font-bold">Enter</kbd> / <kbd className="font-mono-tabular rounded border border-current px-1.5 py-0.5 text-xs font-bold">Alt + M</kbd>) to hear spoken guidance and enable hands-free voice commands.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              autoFocus
              onClick={onStartVoiceAssistant}
              className={`inline-flex items-center justify-center gap-3 rounded-xl px-7 py-4 text-lg font-extrabold min-h-[58px] whitespace-nowrap transition-colors ${
                highContrast
                  ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              <Mic className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>Start Voice Assistant</span>
            </button>

            <button
              type="button"
              onClick={onDismissPrompt}
              className={`rounded-xl px-4 py-3 text-sm font-semibold min-h-[48px] ${
                highContrast
                  ? 'border border-[#60a5fa] text-white hover:bg-[#172554]'
                  : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
              }`}
            >
              Use Touch / Keyboard Only
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Active Voice Assistant Status"
      className={`px-4 py-3.5 sm:px-6 ${containerCls}`}
    >
      <div className="mx-auto max-w-7xl space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Accessible Mic & Camera Status Indicators (Text + Icon, never hue-only) */}
          <div className="flex flex-wrap items-center gap-4 text-sm font-bold">
            <span className="inline-flex items-center gap-2">
              {isListening ? (
                <Mic className="h-4 w-4 text-red-600 dark:text-[#facc15]" aria-hidden="true" />
              ) : (
                <MicOff className="h-4 w-4 opacity-75" aria-hidden="true" />
              )}
              <span>
                Microphone:{' '}
                {!isVoiceSupported
                  ? 'Browser Unsupported (Use Buttons)'
                  : micPermissionState === 'denied'
                    ? 'Permission Denied'
                    : isListening
                      ? 'Listening Continuously'
                      : 'Ready / Paused'}
              </span>
            </span>

            <span aria-hidden="true">·</span>

            <span className="inline-flex items-center gap-2">
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>Camera: {cameraActive ? 'Active & Detecting' : 'Off'}</span>
            </span>

            {interimTranscript && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-normal">Heard: &ldquo;{interimTranscript}&rdquo;</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isListening ? (
              <button
                type="button"
                onClick={onStopVoiceAssistant}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 min-h-[42px]"
              >
                <MicOff className="h-4 w-4" aria-hidden="true" />
                <span>Pause Voice Assistant</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartVoiceAssistant}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold min-h-[42px] ${
                  highContrast
                    ? 'bg-[#facc15] text-[#050a14]'
                    : 'bg-blue-700 text-white hover:bg-blue-800'
                }`}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>Resume Voice Assistant</span>
              </button>
            )}
          </div>
        </div>

        {/* Text alternative for spoken assistant messages */}
        {(assistantMessage || lastTranscript) && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-lg px-4 py-2.5 text-sm ${
              highContrast
                ? 'bg-[#111f38] border border-[#60a5fa] text-white'
                : 'bg-white border border-sky-200 text-slate-900'
            }`}
          >
            {assistantMessage && (
              <p className="font-semibold">
                <span className="sr-only">Assistant says: </span>
                {assistantMessage}
              </p>
            )}
            {lastTranscript && (
              <p className={`mt-0.5 text-xs ${mutedCls}`}>
                Last heard command: &ldquo;{lastTranscript}&rdquo;
              </p>
            )}
          </div>
        )}

        {/* Interactive Fallback Confirmation Controls */}
        {pendingConfirmation && (
          <div
            role="region"
            aria-label="Confirmation required"
            className={`flex flex-col gap-3 rounded-lg p-3.5 sm:flex-row sm:items-center sm:justify-between ${
              highContrast
                ? 'bg-[#172554] border-2 border-[#facc15] text-white'
                : 'bg-white border-2 border-blue-600 text-slate-900'
            }`}
          >
            <p className="font-display text-sm font-bold">{pendingConfirmation.prompt}</p>
            <div className="flex flex-wrap items-center gap-2">
              {pendingConfirmation.type === 'PICK_FROM_MATCHES' &&
              pendingConfirmation.matches ? (
                pendingConfirmation.matches.slice(0, 4).map((m, idx) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatchIndex(idx)}
                    className={`rounded-lg px-3.5 py-2 text-sm font-bold min-h-[42px] ${
                      highContrast
                        ? 'bg-[#facc15] text-[#050a14]'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    {idx + 1}. {formatReadableFileName(m)}
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={onConfirmYes}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold min-h-[42px] ${
                    highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white hover:bg-blue-800'
                  }`}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Yes</span>
                </button>
              )}

              <button
                type="button"
                onClick={onConfirmNo}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-400 px-4 py-2 text-sm font-bold text-red-600 hover:bg-red-50 min-h-[42px]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
