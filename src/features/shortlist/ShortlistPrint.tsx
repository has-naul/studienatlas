import type { ReactNode } from 'react';
import type { Situation } from '../../rules/deadlines';
import { germanMoment } from '../../rules/germanTime';
import { dateText, feeWarning, groupName, NEEDS_CHECKING, NOT_STATED, passedText, summaryLine, termText } from '../../rules/text';
import type { Program } from '../../types';
import { roundText } from '../../utils/export';
import { creditsText, formatEuro, gradeText, intakeSeason, known, shortDegree } from '../../utils/programs';
import { removedText } from './removed';

function Line({ label, children }: { label: string; children: ReactNode }) {
  return <p><strong>{label}:</strong> {children}</p>;
}

function PrintedProgram({ program: p, note }: { program: Program; note?: string }) {
  const { amount, confidence } = p.contribution;
  const contribution = formatEuro(amount) + (amount !== null && confidence === 'not_confirmed' ? ' (not confirmed)' : '');
  const rounds = [...[...p.deadlines, ...p.extraDeadlines].map(roundText), ...p.passedDeadlines.map(passedText)];
  return (
    <li className="print-break-inside-avoid border-t border-black py-2">
      <p className="text-sm font-bold">{p.name}{p.verify_with_university && ' (check with the university for updates)'}</p>
      <p>
        {p.university}, {p.city} · {shortDegree(p.degree)} · {intakeSeason(p)} ·{' '}
        ECTS: {known(p, 'ects', p.ects)} · Semesters: {known(p, 'duration', p.duration)}
      </p>
      <Line label="Deadline">{summaryLine(p.next, p.group)}</Line>
      {rounds.length > 0 && (
        <div>
          <strong>All dates:</strong>
          <ul className="ml-4 list-disc">
            {rounds.map((round, i) => <li key={i}>{round}</li>)}
          </ul>
        </div>
      )}
      <Line label="How to apply">
        {known(p, 'route', p.application_route, NEEDS_CHECKING)} · {p.portal_name} · VPD:{' '}
        {known(p, 'vpd', p.vpd_required, p.vpd_missing)}
      </Line>
      <Line label="Costs">
        Tuition per semester {known(p, 'tuition', formatEuro(p.tuition_semester))} ({termText(p.tuitionFee.term)} start)
        {feeWarning(p.tuitionFee) && ` · ${feeWarning(p.tuitionFee)}`} · Semester contribution {contribution} ·{' '}
        Application fee {known(p, 'fee', formatEuro(p.fee))}
      </Line>
      <Line label="Requirements">
        Minimum grade {gradeText(p)} · IELTS {known(p, 'ielts', p.ielts)} · GRE {known(p, 'gre', p.gre, NOT_STATED)} ·{' '}
        Restricted {known(p, 'restricted', p.restricted, NOT_STATED)} · Exam / interview {known(p, 'exam', p.exam_interview, NOT_STATED)}
      </Line>
      <Line label="Subject credits">{creditsText(p)}</Line>
      <p className="break-all">{p.url}</p>
      {note && <p className="whitespace-pre-wrap break-words"><strong>My note:</strong> {note}</p>}
    </li>
  );
}

interface ShortlistPrintProps {
  programs: Program[];
  missingIds: string[];
  noteOf: (id: string) => string;
  situation: Situation;
  now: Date;
}

/** The whole shortlist on paper. Never on the screen. */
export function ShortlistPrint({ programs, missingIds, noteOf, situation: { group, intake }, now }: ShortlistPrintProps) {
  return (
    <section aria-label="Shortlist for printing" className="hidden bg-white text-[11px] leading-snug text-black print:block">
      <p className="text-xl font-bold">
        My Studienatlas shortlist: {programs.length} {programs.length === 1 ? 'program' : 'programs'}
      </p>
      <p className="mb-2">
        Printed on {dateText(germanMoment(now).date)} for {groupName(group)} applicants,{' '}
        {intake === 'all' ? 'winter and summer starts' : `${intake} start`}.
        Check every date and fee on the university page before you apply.
      </p>
      <ol>
        {programs.map((p) => <PrintedProgram key={p.id} program={p} note={noteOf(p.id)} />)}
      </ol>
      {missingIds.length > 0 && (
        <>
          <p className="border-t border-black pt-2 text-sm font-bold">Saved, but no longer on Studienatlas</p>
          <ul>
            {missingIds.map((id) => (
              <li key={id} className="print-break-inside-avoid py-1">
                {removedText(id)}
                {noteOf(id) && <p className="whitespace-pre-wrap break-words"><strong>My note:</strong> {noteOf(id)}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
