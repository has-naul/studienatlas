import type { ResolvedDeadline } from '../rules/deadlines';
import type { FeeResult } from '../rules/fees';
import {
  closingText, confidenceText, conflictText, dayText, feeWarning, limitedToText, NEEDS_CHECKING, NOT_STATED, noteText,
  openingText, passedText, statusOf, summarize, termText, UNKNOWN,
} from '../rules/text';
import type { Program, UniversityRank } from '../types';
import { triggerDownload } from './download';
import { programLink } from './programLink';
import { creditsText, gradeText, intakeSeason, known } from './programs';

/** What a spreadsheet reader must know about the date. */
function deadlineNote({ next, group }: Program): string {
  const { deadline } = next;
  const { detail, conflict } = summarize(next, group);
  if (!deadline) return detail ?? '';
  return [
    // For open programs the columns beside this one already say it.
    next.label === 'closed' && detail,
    deadline.expected && 'Expected, year not published',
    deadline.opensOn && openingText(deadline),
    conflict && 'Official pages disagree, earliest day shown',
  ].filter(Boolean).join('; ');
}

/** One deadline with everything that belongs to it, on one line. */
export function roundText(deadline: ResolvedDeadline): string {
  const { record, term, opensOn, closesTime, conflicts } = deadline;
  return [
    `${record.intake === 'winter' ? 'Winter' : 'Summer'} intake`,
    term ? `${termText(term)} start` : 'start year not clear',
    opensOn && openingText(deadline),
    `Closes: ${closingText(deadline)}, ${closesTime} in Germany`,
    statusOf(deadline),
    limitedToText(record),
    ...conflicts.map((c) => [conflictText(c), c.others.map(({ day }) => dayText(day)).join(', ')].filter(Boolean).join(' ')),
    noteText(deadline),
  ].filter(Boolean).join('; ');
}

const roundsText = (deadlines: ResolvedDeadline[]) => deadlines.map(roundText).join(' | ');

const feeCell = ({ amount, confidence }: FeeResult) =>
  amount === null ? UNKNOWN : confidence === 'not_confirmed' ? `${amount} (not confirmed)` : amount;

const COLUMNS: [name: string, value: (p: Program, note: string) => string | number | null | undefined][] = [
  ['University', (p) => p.university],
  ['City', (p) => p.city],
  ['Course', (p) => p.name],
  ['Degree', (p) => p.degree],
  ['ECTS', (p) => known(p, 'ects', p.ects)],
  ['Duration (sem)', (p) => known(p, 'duration', p.duration)],
  ['Intake', intakeSeason],
  ['Applicant Group', (p) => (p.group === 'eu' ? 'EU' : 'Non-EU')],
  ['Deadline', (p) => p.deadline],
  ['Deadline Time (Germany)', (p) => p.next.deadline?.closesTime],
  ['Deadline Status', (p) => summarize(p.next, p.group).status],
  ['Deadline Year', ({ next: { deadline } }) => deadline && (deadline.expected ? 'Expected' : 'Given by the university')],
  ['Deadline Disputed', (p) => p.next.deadline && (summarize(p.next, p.group).conflict ? 'Yes' : 'No')],
  ['Deadline Confidence', ({ next: { deadline } }) => deadline && confidenceText[deadline.record.confidence]],
  ['Deadline Note', deadlineNote],
  ['Applications Open', (p) => p.next.deadline?.opensOn],
  ['Start of Studies', (p) => p.next.deadline?.term && termText(p.next.deadline.term)],
  ['All Deadlines', (p) => [roundsText(p.deadlines), ...p.passedDeadlines.map(passedText)].filter(Boolean).join(' | ')],
  ['Deadlines for Some Applicants', (p) => roundsText(p.extraDeadlines)],
  ['Application Route', (p) => known(p, 'route', p.application_route, NEEDS_CHECKING)],
  ['Portal Name', (p) => p.portal_name],
  ['Portal URL', (p) => p.portal_url],
  ['VPD Required', (p) => known(p, 'vpd', p.vpd_required, p.vpd_missing)],
  ['Restricted', (p) => known(p, 'restricted', p.restricted, NOT_STATED)],
  ['Minimum Grade', gradeText],
  ['Subject Credits', creditsText],
  ['IELTS', (p) => known(p, 'ielts', p.ielts)],
  ['GRE', (p) => known(p, 'gre', p.gre, NOT_STATED)],
  ['Exam / Interview', (p) => known(p, 'exam', p.exam_interview, NOT_STATED)],
  ['Exam Details', (p) => known(p, 'exam', p.exam_interview_detail ?? null, '')],
  ['Tuition / Sem (EUR)', (p) => known(p, 'tuition', p.tuition_semester)],
  ['Annual Tuition (EUR)', (p) => known(p, 'tuition', p.tuition)],
  ['Tuition for Start', (p) => termText(p.tuitionFee.term)],
  ['Tuition Note', (p) => feeWarning(p.tuitionFee)],
  ['Semester Contribution (EUR)', (p) => feeCell(p.contribution)],
  ['Semester Contribution Note', (p) => feeWarning(p.contribution)],
  ['Application Fee (EUR)', (p) => known(p, 'fee', p.fee)],
  ['QS Rank', (p) => p.qs_rank],
  ['THE Rank', (p) => p.the_rank],
  ['Course URL', (p) => p.url],
  ['DAAD URL', (p) => p.daad_url],
  ['Sources', (p) => p.record.sources.join(' ')],
  ['Last Checked', (p) => p.record.last_checked],
  ['Studienatlas Link', (p) => programLink(p.id)],
  ['Personal Notes', (_, note) => note],
];

/** Excel runs text that starts like this as a formula. The apostrophe stops that. Plain negative numbers stay. */
function safeCell(value: string): string {
  const isFormula = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(value) && !/^-\d+([.,]\d+)?$/.test(value);
  return isFormula ? `'${value}` : value;
}

const csvCell = (value: unknown) => `"${safeCell(String(value ?? '')).replaceAll('"', '""')}"`;

export function exportProgramsCSV(
  programs: Program[],
  notes: Record<string, string>,
  filename: string
) {
  const csv = [
    COLUMNS.map(([name]) => name),
    ...programs.map((p) => COLUMNS.map(([, value]) => value(p, notes[p.id] ?? ''))),
  ].map((row) => row.map(csvCell).join(',')).join('\r\n');

  triggerDownload(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
    filename
  );
}

export function exportUpdatedDatasetJSON(
  programs: Program[],
  universityRanks: Record<string, UniversityRank>
) {
  const json = JSON.stringify(
    {
      metadata: {
        generated_at_utc: new Date().toISOString(),
        schema_version: 2,
        total_programs: programs.length,
        total_universities: Object.keys(universityRanks).length,
      },
      programs,
      universityRanks,
    },
    null,
    2
  );
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
    'studienatlas_masters.json'
  );
}
