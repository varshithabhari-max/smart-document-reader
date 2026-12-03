import { useState } from 'react';
import { BookOpen, Camera, FileText, Globe, Mic, Sparkles, Volume2 } from 'lucide-react';
import { PageId } from '../types';
import { EmergencyHelpSection } from '../components/EmergencyHelpSection';

interface HomePageProps {
  highContrast: boolean;
  hasDocument: boolean;
  onStartReading: () => void;
  onScanDocument: () => void;
  onOpenVoiceAssistant: () => void;
  onNavigate: (page: PageId) => void;
  onLoadSampleAndRead: () => void;
}

const HERO_IMAGE_SRC = '/src/assets/images/hero_assistive_reader_1796220771925.jpg';

export function HomePage({
  highContrast,
  hasDocument,
  onStartReading,
  onScanDocument,
  onOpenVoiceAssistant,
  onNavigate,
  onLoadSampleAndRead,
}: HomePageProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const surfaceCls = highContrast
    ? 'bg-[#0b1528] border-2 border-[#60a5fa] text-white'
    : 'bg-white border border-slate-200 text-[#0b192c]';
  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-600';

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero Split Section */}
      <section
        aria-labelledby="home-hero-heading"
        className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12"
      >
        <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
          <div className="space-y-4">
            <p
              className={`text-sm font-semibold tracking-wide ${
                highContrast ? 'text-[#facc15]' : 'text-blue-700'
              }`}
            >
              Accessible Assistive Document Platform
            </p>
            <h1
              id="home-hero-heading"
              className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl"
            >
              Read any printed page or PDF aloud with your voice
            </h1>
            <p className={`max-w-2xl text-lg leading-relaxed ${mutedCls}`}>
              VisionVoice turns printed letters, prescriptions, books, and PDFs into clear spoken
              audio. Scan with your camera, upload a file, or operate every control hands-free with
              natural voice commands.
            </p>
          </div>

          {/* Primary Action Buttons */}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={onStartReading}
              className={`inline-flex items-center justify-center gap-3 rounded-xl px-6 py-4 text-lg font-bold min-h-[56px] whitespace-nowrap transition-colors ${
                highContrast
                  ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              <Volume2 className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>{hasDocument ? 'Start Reading Document' : 'Start Reading'}</span>
            </button>

            <button
              type="button"
              onClick={onScanDocument}
              className={`inline-flex items-center justify-center gap-3 rounded-xl px-6 py-4 text-lg font-bold min-h-[56px] whitespace-nowrap transition-colors ${
                highContrast
                  ? 'border-2 border-white bg-[#111f38] text-white hover:bg-[#172554]'
                  : 'border border-slate-300 bg-[#0b192c] text-white hover:bg-slate-800'
              }`}
            >
              <Camera className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>Scan Document</span>
            </button>

            <button
              type="button"
              onClick={onOpenVoiceAssistant}
              className={`inline-flex items-center justify-center gap-3 rounded-xl px-6 py-4 text-lg font-bold min-h-[56px] whitespace-nowrap transition-colors ${
                highContrast
                  ? 'border-2 border-[#facc15] bg-transparent text-[#facc15] hover:bg-[#172554]'
                  : 'border-2 border-blue-700 bg-sky-50 text-blue-900 hover:bg-sky-100'
              }`}
            >
              <Mic className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>Voice Assistant</span>
            </button>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={onLoadSampleAndRead}
              className={`inline-flex items-center gap-2 text-base font-semibold underline underline-offset-4 transition-colors ${
                highContrast
                  ? 'text-[#facc15] hover:text-yellow-200'
                  : 'text-blue-700 hover:text-blue-900'
              }`}
            >
              <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Try an accessible sample document right now</span>
            </button>
          </div>
        </div>

        {/* Hero Visual */}
        <div className="lg:col-span-5">
          <div
            className={`relative h-full min-h-[280px] overflow-hidden rounded-xl ${
              highContrast ? 'border-2 border-[#60a5fa]' : 'border border-slate-200'
            }`}
          >
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_SRC}
                alt="An open printed book, medical notice, wireless headphones, and a high-contrast tablet on a dark navy desk"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover lg:h-full"
              />
            ) : (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-[#0b192c] p-8 text-center text-white">
                <BookOpen className="mb-3 h-12 w-12 text-sky-300" aria-hidden="true" />
                <p className="font-display text-xl font-bold">VisionVoice Smart Reader</p>
                <p className="mt-2 text-sm text-slate-300">
                  Camera OCR, PDF extraction, and multilingual speech synthesis
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Core Capabilities Grid */}
      <section aria-labelledby="features-heading" className="space-y-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 id="features-heading" className="font-display text-2xl font-bold">
              Built for Independent, Hands-Free Reading
            </h2>
            <p className={`mt-1 text-base ${mutedCls}`}>
              Every action works with keyboard shortcuts, screen readers, clickable large buttons,
              and spoken commands.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('reader')}
            className={`flex flex-col items-start justify-between rounded-xl p-6 text-left transition-colors ${surfaceCls} ${
              highContrast ? 'hover:bg-[#111f38]' : 'hover:border-blue-400 hover:bg-sky-50/40'
            }`}
          >
            <div className="space-y-3">
              <FileText
                className={`h-7 w-7 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
                aria-hidden="true"
              />
              <h3 className="font-display text-lg font-bold">Camera, Image & PDF OCR</h3>
              <p className={`text-sm leading-relaxed ${mutedCls}`}>
                Capture printed pages via webcam or upload JPG, PNG, and PDF files. Automatic
                contrast enhancement sharpens text before Tesseract OCR extraction.
              </p>
            </div>
            <span
              className={`mt-5 text-sm font-bold ${
                highContrast ? 'text-[#facc15]' : 'text-blue-700'
              }`}
            >
              Open Reader →
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('voice')}
            className={`flex flex-col items-start justify-between rounded-xl p-6 text-left transition-colors ${surfaceCls} ${
              highContrast ? 'hover:bg-[#111f38]' : 'hover:border-blue-400 hover:bg-sky-50/40'
            }`}
          >
            <div className="space-y-3">
              <Mic
                className={`h-7 w-7 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
                aria-hidden="true"
              />
              <h3 className="font-display text-lg font-bold">Full Voice Control</h3>
              <p className={`text-sm leading-relaxed ${mutedCls}`}>
                Say commands like &ldquo;Read document&rdquo;, &ldquo;Pause reading&rdquo;,
                &ldquo;Next paragraph&rdquo;, or &ldquo;Increase speed&rdquo; with spoken audio
                confirmation.
              </p>
            </div>
            <span
              className={`mt-5 text-sm font-bold ${
                highContrast ? 'text-[#facc15]' : 'text-blue-700'
              }`}
            >
              Open Voice Assistant →
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={`flex flex-col items-start justify-between rounded-xl p-6 text-left transition-colors ${surfaceCls} ${
              highContrast ? 'hover:bg-[#111f38]' : 'hover:border-blue-400 hover:bg-sky-50/40'
            }`}
          >
            <div className="space-y-3">
              <Globe
                className={`h-7 w-7 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
                aria-hidden="true"
              />
              <h3 className="font-display text-lg font-bold">Multilingual Voices</h3>
              <p className={`text-sm leading-relaxed ${mutedCls}`}>
                Supports English, Kannada, Hindi, Telugu, and Tamil reading using your device&apos;s
                installed SpeechSynthesis voices with clear availability checks.
              </p>
            </div>
            <span
              className={`mt-5 text-sm font-bold ${
                highContrast ? 'text-[#facc15]' : 'text-blue-700'
              }`}
            >
              Configure Languages →
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className={`flex flex-col items-start justify-between rounded-xl p-6 text-left transition-colors ${surfaceCls} ${
              highContrast ? 'hover:bg-[#111f38]' : 'hover:border-blue-400 hover:bg-sky-50/40'
            }`}
          >
            <div className="space-y-3">
              <Sparkles
                className={`h-7 w-7 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
                aria-hidden="true"
              />
              <h3 className="font-display text-lg font-bold">Optional AI Assistant</h3>
              <p className={`text-sm leading-relaxed ${mutedCls}`}>
                Summarize long letters, explain difficult legal or medical terms, extract dates and
                names, and ask questions about the active document.
              </p>
            </div>
            <span
              className={`mt-5 text-sm font-bold ${
                highContrast ? 'text-[#facc15]' : 'text-blue-700'
              }`}
            >
              Open AI Assistant →
            </span>
          </button>
        </div>
      </section>

      <EmergencyHelpSection
        highContrast={highContrast}
        onOpenVoicePage={() => onNavigate('voice')}
      />
    </div>
  );
}
