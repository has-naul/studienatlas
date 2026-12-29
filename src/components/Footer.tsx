interface FooterProps {
  programCount: number;
  onClearData: () => void;
}

export function Footer({ programCount, onClearData }: FooterProps) {
  return (
    <footer className="no-print mt-10 border-t border-[#E7E4F5] bg-white/80 dark:border-[#262442] dark:bg-[#16152B]/80">
      <div className="mx-auto flex w-full flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[#545270] dark:text-[#9D9BB8] sm:px-6 lg:px-8">
        <p className="max-w-4xl leading-relaxed">
          <strong className="font-semibold text-[#17162E] dark:text-[#F1F0FB]">Disclaimer:</strong>{' '}
          Information on Studienatlas is gathered from DAAD and public university websites to help you discover and shortlist German CS &amp; Tech Master’s programs faster. We cannot guarantee that every deadline, fee, GPA cutoff, VPD rule, or NC status is 100% accurate or up to date — always verify directly on the university’s official webpage before submitting an application.
        </p>
        <p className="w-full leading-relaxed">
          <strong aria-hidden="true">*</strong>{' '}
          For programs marked with an asterisk, check directly with the university for the latest information.
        </p>
        <p className="w-full leading-relaxed">
          Your shortlist, notes and profile are saved only in this browser.{' '}
          <button
            type="button"
            onClick={onClearData}
            className="font-semibold text-[#6F5CEB] underline dark:text-[#A99BFF]"
          >
            Clear my data
          </button>
        </p>
        <span className="font-semibold text-[#6F5CEB] dark:text-[#A99BFF]">
          Studienatlas · {programCount} Master’s Programs
        </span>
      </div>
    </footer>
  );
}
