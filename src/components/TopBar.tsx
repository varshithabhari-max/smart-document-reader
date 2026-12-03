import { Mic, MicOff } from 'lucide-react';
import { PageId } from '../types';

interface TopBarProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  isListening: boolean;
  onToggleMic: () => void;
  highContrast: boolean;
}

const NAV_ITEMS: Array<{ id: PageId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'reader', label: 'Reader' },
  { id: 'voice', label: 'Voice' },
  { id: 'assistant', label: 'Assistant' },
  { id: 'settings', label: 'Settings' },
];

export function TopBar({
  currentPage,
  onNavigate,
  isListening,
  onToggleMic,
  highContrast,
}: TopBarProps) {
  return (
    <header
      className={`sticky top-0 z-40 border-b transition-colors ${
        highContrast
          ? 'bg-[#050a14] border-[#60a5fa] text-white'
          : 'bg-[#0b192c] border-slate-800 text-white'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Single-line Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 rounded-md px-1 py-1 hover:text-sky-300 transition-colors"
          aria-label="VisionVoice Home"
        >
          VisionVoice
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`whitespace-nowrap shrink-0 py-1.5 text-base font-medium transition-colors border-b-2 ${
                  active
                    ? highContrast
                      ? 'border-[#facc15] text-[#facc15]'
                      : 'border-sky-400 text-white'
                    : 'border-transparent text-slate-300 hover:text-white hover:border-slate-500'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleMic}
            aria-pressed={isListening}
            aria-label={
              isListening
                ? 'Stop voice command listening (Shortcut Alt+M)'
                : 'Start voice command listening (Shortcut Alt+M)'
            }
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[44px] ${
              isListening
                ? 'bg-red-600 text-white hover:bg-red-700'
                : highContrast
                  ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
            }`}
          >
            {isListening ? (
              <>
                <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Stop Mic</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Voice Mic</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Compact single-row mobile navigation */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-slate-800 px-2 py-1.5"
      >
        {NAV_ITEMS.map((item) => {
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-2 text-sm font-medium min-h-[40px] ${
                active
                  ? highContrast
                    ? 'text-[#facc15] underline underline-offset-4'
                    : 'text-sky-300 underline underline-offset-4'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
