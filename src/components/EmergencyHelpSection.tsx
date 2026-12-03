import { Keyboard, PhoneCall, ShieldCheck } from 'lucide-react';

interface EmergencyHelpSectionProps {
  highContrast: boolean;
  onOpenVoicePage?: () => void;
}

export function EmergencyHelpSection({
  highContrast,
  onOpenVoicePage,
}: EmergencyHelpSectionProps) {
  const cardCls = highContrast
    ? 'bg-[#0b1528] border-2 border-[#60a5fa] text-white'
    : 'bg-white border border-slate-200 text-slate-900';

  const mutedCls = highContrast ? 'text-slate-200' : 'text-slate-600';

  return (
    <section
      aria-labelledby="emergency-help-heading"
      className={`rounded-xl p-6 sm:p-8 ${cardCls}`}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-2xl space-y-3">
          <div className="flex items-center gap-2.5">
            <PhoneCall
              className={`h-5 w-5 shrink-0 ${highContrast ? 'text-[#facc15]' : 'text-blue-700'}`}
              aria-hidden="true"
            />
            <h2 id="emergency-help-heading" className="font-display text-xl font-bold">
              Accessibility Help & Emergency Guidance
            </h2>
          </div>
          <p className={`text-base ${mutedCls}`}>
            If you need immediate assistance reading an urgent medical label, legal notice, or
            prescription, activate voice control with{' '}
            <kbd className="font-mono-tabular rounded border border-current px-1.5 py-0.5 text-sm font-semibold">
              Alt + M
            </kbd>{' '}
            and say <strong className="font-semibold">&ldquo;Read document&rdquo;</strong>, or reach
            out to a trusted caregiver or local accessibility helpline.
          </p>
          <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 text-sm ${mutedCls}`}>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              Uploaded documents are processed in memory and cleared anytime with one click.
            </span>
          </div>
        </div>

        <div
          className={`rounded-lg p-4 sm:min-w-[320px] ${
            highContrast
              ? 'bg-[#111f38] border border-[#60a5fa]'
              : 'bg-slate-50 border border-slate-200'
          }`}
        >
          <div className="mb-3 flex items-center gap-2 font-display text-sm font-bold">
            <Keyboard className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Keyboard Shortcuts</span>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="font-mono-tabular font-semibold">Alt + M</dt>
            <dd className={mutedCls}>Toggle Voice Mic</dd>
            <dt className="font-mono-tabular font-semibold">Alt + R</dt>
            <dd className={mutedCls}>Read / Pause</dd>
            <dt className="font-mono-tabular font-semibold">Alt + S</dt>
            <dd className={mutedCls}>Stop Reading</dd>
            <dt className="font-mono-tabular font-semibold">Alt + H</dt>
            <dd className={mutedCls}>High Contrast</dd>
          </dl>
          {onOpenVoicePage && (
            <button
              type="button"
              onClick={onOpenVoicePage}
              className={`mt-4 w-full rounded-lg px-4 py-2.5 text-sm font-semibold min-h-[44px] transition-colors ${
                highContrast
                  ? 'bg-[#facc15] text-[#050a14] hover:bg-[#fde047]'
                  : 'bg-[#0b192c] text-white hover:bg-slate-800'
              }`}
            >
              Open Full Voice Command List
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
