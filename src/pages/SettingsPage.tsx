import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FolderOpen,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AccessibilitySettings,
  LanguageCode,
  SavedDocument,
  SUPPORTED_LANGUAGES,
} from '../types';
import {
  clearLibraryDocuments,
  deleteLibraryDocument,
  fetchSavedDocuments,
} from '../services/api';

interface SettingsPageProps {
  settings: AccessibilitySettings;
  onUpdateSettings: (partial: Partial<AccessibilitySettings>) => void;
  voices: SpeechSynthesisVoice[];
  onTestVoice: (sampleText: string) => void;
  onLoadSavedDocument: (doc: SavedDocument) => void;
  onAnnounce: (msg: string) => void;
}

const FONT_SIZE_OPTIONS = [
  { value: 16, label: 'Standard (16px)' },
  { value: 18, label: 'Large (18px)' },
  { value: 21, label: 'Extra Large (21px)' },
  { value: 24, label: 'Maximum (24px)' },
];

const SPEED_PRESETS = [0.75, 1.0, 1.25, 1.5, 1.75];

export function SettingsPage({
  settings,
  onUpdateSettings,
  voices,
  onTestVoice,
  onLoadSavedDocument,
  onAnnounce,
}: SettingsPageProps) {
  const [libraryDocs, setLibraryDocs] = useState<SavedDocument[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);

  const highContrast = settings.highContrast;
  const cardCls = highContrast
    ? 'bg-[#0b1528] border-2 border-[#60a5fa] text-white'
    : 'bg-white border border-slate-200 text-[#0b192c]';
  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-600';

  const loadLibrary = async () => {
    setLibraryLoading(true);
    setLibraryError(null);
    try {
      const docs = await fetchSavedDocuments();
      setLibraryDocs(docs);
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Unable to load saved documents.');
    } finally {
      setLibraryLoading(false);
    }
  };

  useEffect(() => {
    void loadLibrary();
  }, []);

  const currentLangVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(settings.language.toLowerCase()),
  );

  const handleDeleteDoc = async (id: number) => {
    try {
      await deleteLibraryDocument(id);
      setLibraryDocs((prev) => prev.filter((d) => d.id !== id));
      onAnnounce('Saved document removed.');
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const handleClearLibrary = async () => {
    try {
      await clearLibraryDocuments();
      setLibraryDocs([]);
      onAnnounce('All saved documents have been deleted.');
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Failed to clear library.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">
          Accessibility & Speech Settings
        </h1>
        <p className={`mt-2 text-base ${mutedCls}`}>
          Customize reading language, system voices, speaking speed, font size, and high-contrast
          visibility. Changes are saved automatically in your local SQLite preferences.
        </p>
      </div>

      {/* Language & Voice */}
      <section aria-labelledby="lang-voice-heading" className={`rounded-xl p-6 space-y-6 ${cardCls}`}>
        <h2 id="lang-voice-heading" className="font-display text-xl font-bold">
          1. Reading Language & Voice
        </h2>

        <div className="space-y-3">
          <label className="block text-base font-semibold">Primary Document Language</label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const selected = settings.language === lang.code;
              const availableCount = voices.filter((v) =>
                v.lang.toLowerCase().startsWith(lang.code),
              ).length;
              return (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      language: lang.code as LanguageCode,
                      voiceName: '',
                    })
                  }
                  aria-pressed={selected}
                  className={`flex flex-col items-start rounded-xl p-4 text-left min-h-[72px] transition-colors ${
                    selected
                      ? highContrast
                        ? 'bg-[#facc15] text-[#050a14] font-bold'
                        : 'bg-blue-700 text-white font-bold'
                      : highContrast
                        ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white hover:bg-[#172554]'
                        : 'border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <span className="text-base font-bold">{lang.label}</span>
                  <span className="text-sm opacity-90">{lang.nativeLabel}</span>
                  <span className="mt-1.5 text-xs opacity-80">
                    {voices.length === 0
                      ? 'Checking voices...'
                      : availableCount > 0
                        ? `${availableCount} system ${availableCount === 1 ? 'voice' : 'voices'}`
                        : 'No OS voice installed'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {voices.length > 0 && currentLangVoices.length === 0 && (
          <div
            role="status"
            className={`flex items-start gap-3 rounded-lg p-4 ${
              highContrast
                ? 'border-2 border-[#facc15] bg-[#111f38] text-[#facc15]'
                : 'border border-amber-300 bg-amber-50 text-amber-950'
            }`}
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="text-sm leading-relaxed">
              <p className="font-bold">
                No {SUPPORTED_LANGUAGES.find((l) => l.code === settings.language)?.label} speech
                voice was detected in this browser.
              </p>
              <p className="mt-1">
                Speech output depends on voices installed by your operating system (Windows, macOS,
                Android, or ChromeOS). OCR text extraction and screen display still work for this
                language, and you can install the language pack in your OS Text-to-Speech settings.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:items-end">
          <div className="sm:col-span-2 space-y-2">
            <label htmlFor="voice-select" className="block text-base font-semibold">
              System SpeechSynthesis Voice
            </label>
            <select
              id="voice-select"
              value={settings.voiceName}
              onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
              className={`w-full rounded-lg px-4 py-3 text-base min-h-[48px] ${
                highContrast
                  ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white'
                  : 'border border-slate-300 bg-white text-slate-900'
              }`}
            >
              <option value="">
                Automatic best match (
                {currentLangVoices[0]?.name || voices[0]?.name || 'Browser Default'})
              </option>
              {voices.map((voice) => (
                <option key={`${voice.name}-${voice.lang}`} value={voice.name}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              onTestVoice(
                'Hello. This is VisionVoice testing your selected reading speed and voice.',
              )
            }
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-base font-bold min-h-[48px] whitespace-nowrap transition-colors ${
              highContrast
                ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                : 'bg-[#0b192c] text-white hover:bg-slate-800'
            }`}
          >
            <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Test Voice</span>
          </button>
        </div>
      </section>

      {/* Speed & Display */}
      <section aria-labelledby="display-speed-heading" className={`rounded-xl p-6 space-y-6 ${cardCls}`}>
        <h2 id="display-speed-heading" className="font-display text-xl font-bold">
          2. Reading Speed & Visual Display
        </h2>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="speech-rate-range" className="text-base font-semibold">
              Speaking Speed
            </label>
            <span className="font-mono-tabular text-lg font-bold">
              {settings.speechRate.toFixed(2)}x
            </span>
          </div>
          <input
            id="speech-rate-range"
            type="range"
            min={0.6}
            max={2.0}
            step={0.05}
            value={settings.speechRate}
            onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
            className="h-3 w-full cursor-pointer accent-blue-700"
          />
          <div className="flex flex-wrap gap-2">
            {SPEED_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onUpdateSettings({ speechRate: preset })}
                className={`font-mono-tabular rounded-lg px-4 py-2 text-sm font-semibold min-h-[42px] transition-colors ${
                  Math.abs(settings.speechRate - preset) < 0.03
                    ? highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white'
                    : highContrast
                      ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                      : 'border border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                {preset.toFixed(2)}x
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <label className="block text-base font-semibold">Typography Size</label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FONT_SIZE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateSettings({ fontSize: opt.value })}
                aria-pressed={settings.fontSize === opt.value}
                className={`rounded-lg px-4 py-3 text-base font-semibold min-h-[48px] transition-colors ${
                  settings.fontSize === opt.value
                    ? highContrast
                      ? 'bg-[#facc15] text-[#050a14]'
                      : 'bg-blue-700 text-white'
                    : highContrast
                      ? 'border border-[#60a5fa] bg-[#111f38] text-white'
                      : 'border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-3">
          <button
            type="button"
            role="switch"
            aria-checked={settings.highContrast}
            onClick={() => onUpdateSettings({ highContrast: !settings.highContrast })}
            className={`flex items-center justify-between rounded-xl p-4 text-left min-h-[64px] transition-colors ${
              settings.highContrast
                ? 'border-2 border-[#facc15] bg-[#172554] text-white'
                : 'border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div className="pr-3">
              <div className="flex items-center gap-2 font-bold">
                <Eye className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>High Contrast Mode</span>
              </div>
              <p className={`mt-1 text-xs ${mutedCls}`}>Dark navy-black with yellow accents</p>
            </div>
            <span className="font-mono-tabular text-sm font-bold shrink-0">
              {settings.highContrast ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.autoReadOnScan}
            onClick={() => onUpdateSettings({ autoReadOnScan: !settings.autoReadOnScan })}
            className={`flex items-center justify-between rounded-xl p-4 text-left min-h-[64px] transition-colors ${
              highContrast
                ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white'
                : 'border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div className="pr-3">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Auto-Read After Scan</span>
              </div>
              <p className={`mt-1 text-xs ${mutedCls}`}>Begin speaking immediately after OCR</p>
            </div>
            <span className="font-mono-tabular text-sm font-bold shrink-0">
              {settings.autoReadOnScan ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={settings.audioConfirmations}
            onClick={() =>
              onUpdateSettings({ audioConfirmations: !settings.audioConfirmations })
            }
            className={`flex items-center justify-between rounded-xl p-4 text-left min-h-[64px] transition-colors ${
              highContrast
                ? 'border-2 border-[#60a5fa] bg-[#111f38] text-white'
                : 'border border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
            }`}
          >
            <div className="pr-3">
              <div className="flex items-center gap-2 font-bold">
                <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Voice Confirmations</span>
              </div>
              <p className={`mt-1 text-xs ${mutedCls}`}>Speak action confirmations aloud</p>
            </div>
            <span className="font-mono-tabular text-sm font-bold shrink-0">
              {settings.audioConfirmations ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </section>

      {/* Opt-In Saved Documents Library */}
      <section aria-labelledby="saved-library-heading" className={`rounded-xl p-6 space-y-4 ${cardCls}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="saved-library-heading" className="font-display text-xl font-bold">
              3. Saved Document Library (Opt-In Only)
            </h2>
            <p className={`mt-1 text-sm ${mutedCls}`}>
              Documents are only saved here when you explicitly press &ldquo;Save to Library&rdquo;
              in the Reader.
            </p>
          </div>
          {libraryDocs.length > 0 && (
            <button
              type="button"
              onClick={handleClearLibrary}
              className="inline-flex items-center gap-2 rounded-lg border border-red-400 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 min-h-[44px]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Delete All Saved</span>
            </button>
          )}
        </div>

        {libraryError && (
          <p role="alert" className="text-sm font-semibold text-red-500">
            {libraryError}
          </p>
        )}

        {libraryLoading ? (
          <p className={`text-sm ${mutedCls}`}>Loading saved documents...</p>
        ) : libraryDocs.length === 0 ? (
          <div
            className={`rounded-lg p-6 text-center ${
              highContrast ? 'bg-[#111f38]' : 'bg-slate-50'
            }`}
          >
            <p className={`text-base font-medium ${mutedCls}`}>
              No documents saved yet. Scanned documents remain private in active session memory
              unless you choose to save them.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-slate-700">
            {libraryDocs.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <p className="font-display text-base font-bold">{doc.title}</p>
                  <p className={`text-sm ${mutedCls}`}>
                    <span className="capitalize">{doc.sourceType}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">{doc.wordCount} words</span>
                    <span aria-hidden="true"> · </span>
                    <span>{new Date(doc.createdAt).toLocaleDateString()}</span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onLoadSavedDocument(doc)}
                    className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold min-h-[42px] ${
                      highContrast
                        ? 'bg-[#facc15] text-[#050a14]'
                        : 'bg-blue-700 text-white hover:bg-blue-800'
                    }`}
                  >
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    <span>Open in Reader</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(doc.id)}
                    aria-label={`Delete ${doc.title}`}
                    className="inline-flex items-center justify-center rounded-lg border border-red-300 p-2.5 text-red-600 hover:bg-red-50 min-h-[42px] min-w-[42px]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
