import { AlertTriangle, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ActiveTab } from '../types';

interface HeroProps {
  tab: ActiveTab;
  programCount: number;
  /** Shown to the right of the title. */
  children?: ReactNode;
}

/** Title banner with the accuracy disclaimer. */
export function Hero({ tab, programCount, children }: HeroProps) {
  return (
    <section className="relative mb-4 overflow-hidden rounded-3xl border-2 border-[#17162E] bg-[#6D5CE7] px-4 py-4 sm:mb-5 sm:py-6 text-white shadow-[6px_6px_0px_#17162E] dark:border-[#4E46A8] dark:bg-[#2B2273] dark:shadow-xl dark:shadow-black/40 sm:px-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-14 -top-14 h-24 w-24 rounded-full sm:-right-10 sm:-top-10 sm:h-52 sm:w-52 border-2 border-[#17162E]/20 bg-[#FFD426]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-14 right-36 hidden h-36 w-36 sm:block rounded-full border-2 border-[#17162E]/20 bg-[#2EE5B0]"
      />

      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <div className="hidden items-center gap-1.5 rounded-full border-2 border-[#17162E] bg-[#FFD426] px-3 py-1 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] sm:inline-flex">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{programCount} German CS &amp; Tech Master’s · All in one view</span>
          </div>
          <h1 className="font-editorial text-2xl font-extrabold tracking-tight text-white sm:mt-3 sm:text-5xl lg:text-[3.2rem] lg:leading-[1.03]">
            {tab === 'explorer' ? (
              <>
                Which German Master’s is{' '}
                <span className="inline-block -rotate-1 rounded-xl border-2 border-[#17162E] bg-[#FFD426] px-2.5 py-0.5 text-[#17162E] shadow-[3px_3px_0px_#17162E]">
                  right for you?
                </span>
              </>
            ) : tab === 'shortlist' ? (
              'Your Shortlisted Programs'
            ) : (
              'Application Deadline Calendar'
            )}
          </h1>
          <p className="mt-2.5 hidden max-w-2xl text-base font-medium text-white/95 sm:block">
            {tab === 'explorer'
              ? 'Deadlines, portals, VPD, NC status, minimum GPA, subject ECTS, exam/interviews, fees, and 2027 QS/THE rankings — side by side on a single screen.'
              : tab === 'shortlist'
                ? 'Compare your shortlisted programs side by side, keep personal notes, and export to CSV, PDF, or JSON.'
                : 'Every application cutoff in chronological order so you know what is still open.'}
          </p>
        </div>

        {children}
      </div>

      {/* Built-in Accuracy Disclaimer Bar */}
      <div className="relative mt-3 flex items-start gap-2.5 rounded-xl border-2 border-[#17162E]/30 bg-[#17162E]/30 px-3 py-2 sm:mt-4 sm:px-4 sm:py-2.5 text-xs text-white backdrop-blur-xs sm:items-center">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FFD426] sm:mt-0" />
        <p className="leading-snug">
          <strong className="font-extrabold text-[#FFD426]">Please double-check before applying:</strong>{' '}
          <span className="hidden sm:inline">
            Admissions data (deadlines, VPD, NC status, minimum GPA, ECTS, and tuition) is compiled from DAAD and university pages for quick shortlisting, but universities update rules every semester.
          </span>{' '}
          Always verify final details on the official university webpage.
        </p>
      </div>
    </section>
  );
}
