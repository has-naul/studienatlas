import { ProgramName } from '../../components/ProgramName';
import { ExternalLink, X } from 'lucide-react';
import type { CheckedField, Program } from '../../types';
import { feeWarning, NEEDS_CHECKING, summaryLine, termText } from '../../rules/text';
import { formatEuro, intakeSeason, shortDegree } from '../../utils/programs';

/** The value, with the words "not confirmed" if no recent check confirms it. */
const known = (p: Program, field: CheckedField, value: string | 0 | null, missing = 'Unknown') =>
  !value ? missing : p.unconfirmed.has(field) ? `${value} (not confirmed)` : value;

interface CompareModalProps {
  programs: Program[];
  onClose: () => void;
}

export function CompareModal({ programs, onClose }: CompareModalProps) {
  if (programs.length < 2) return null;

  const rows: Array<{ label: string; render: (p: Program) => string }> = [
    { label: 'City', render: (p) => p.city },
    { label: 'Degree & ECTS', render: (p) => `${shortDegree(p.degree)} · ${known(p, 'ects', p.ects && `${p.ects} ECTS`)} · ${known(p, 'duration', p.duration && `${p.duration} semesters`)}` },
    { label: 'Intake', render: intakeSeason },
    { label: 'Deadline', render: (p) => summaryLine(p.next, p.group) },
    { label: 'Application route', render: (p) => known(p, 'route', p.application_route, NEEDS_CHECKING) },
    { label: 'Portal', render: (p) => p.portal_name },
    { label: 'VPD required', render: (p) => known(p, 'vpd', p.vpd_required, NEEDS_CHECKING) },
    { label: 'Restricted', render: (p) => known(p, 'restricted', p.restricted) },
    { label: 'IELTS', render: (p) => known(p, 'ielts', p.ielts?.toFixed(1) ?? null) },
    { label: 'GRE', render: (p) => known(p, 'gre', p.gre) },
    { label: 'Exam / interview', render: (p) => `${known(p, 'exam', p.exam_interview)}${p.exam_interview_detail ? ` — ${p.exam_interview_detail}` : ''}` },
    {
      label: 'Tuition per semester',
      render: (p) => [
        known(p, 'tuition', formatEuro(p.tuition_semester)), `${termText(p.tuitionFee.term)} start`, feeWarning(p.tuitionFee),
      ].filter(Boolean).join(' · '),
    },
    { label: 'Application fee', render: (p) => known(p, 'fee', formatEuro(p.fee)) },
    { label: 'QS / THE Rank', render: (p) => `QS ${p.qs_rank || '—'} / THE ${p.the_rank || '—'}` },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="max-h-[88vh] w-full max-w-6xl overflow-auto rounded-2xl border border-[#E2E7F0] bg-white p-6 shadow-2xl dark:border-[#263549] dark:bg-[#151F2E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-editorial text-2xl font-semibold">
            Side-by-side comparison ({programs.length} programs)
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="rounded-lg border border-[#E2E7F0] p-1.5 text-[#526075] hover:bg-[#F1F4F9] dark:border-[#263549] dark:text-[#96A5BA]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E2E7F0] dark:border-[#263549]">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-[#E2E7F0] bg-[#F1F4F9] dark:border-[#263549] dark:bg-[#1B2738]">
                <th className="sticky left-0 z-10 min-w-[140px] bg-[#F1F4F9] px-3 py-3 font-semibold text-[#526075] dark:bg-[#1B2738] dark:text-[#96A5BA]">
                  Criteria
                </th>
                {programs.map((p) => (
                  <th key={p.id} className="min-w-[210px] px-3 py-3 align-top">
                    <div className="font-semibold text-[#101828] dark:text-[#EEF2F7]"><ProgramName program={p} /></div>
                    <div className="mt-0.5 font-normal text-[#526075] dark:text-[#96A5BA]">
                      {p.university}
                    </div>
                    <div className="mt-1.5 flex gap-3 font-semibold">
                      <a
                        href={p.portal_url || p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
                      >
                        Portal <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
                      >
                        Webpage <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E7F0] dark:divide-[#263549]">
              {rows.map((row) => (
                <tr key={row.label}>
                  <th className="sticky left-0 bg-[#F8F9FC] px-3 py-2.5 font-semibold text-[#526075] dark:bg-[#111927] dark:text-[#96A5BA]">
                    {row.label}
                  </th>
                  {programs.map((p) => (
                    <td key={p.id} className="px-3 py-2.5 align-top text-[#101828] dark:text-[#EEF2F7]">
                      {row.render(p)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
