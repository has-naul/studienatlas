import { NEEDS_CHECKING, openingText, summarize, termText } from '../rules/text';
import type { CheckedField, Program, UniversityRank } from '../types';
import { intakeSeason } from './programs';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What a spreadsheet reader must know about the date. */
function deadlineNote({ next, group }: Program): string {
  const { deadline } = next;
  const { detail, conflict } = summarize(next, group);
  if (!deadline) return detail ?? '';
  return [
    deadline.expected && 'Expected, year not published',
    deadline.opensOn && openingText(deadline),
    conflict && 'Official pages disagree, earliest day shown',
  ].filter(Boolean).join('; ');
}

export function exportProgramsCSV(
  programs: Program[],
  notes: Record<string, string>,
  filename: string
) {
  const headers = [
    'University',
    'City',
    'Course',
    'Degree',
    'ECTS',
    'Duration (sem)',
    'Intake',
    'Applicant Group',
    'Deadline',
    'Deadline Status',
    'Deadline Note',
    'Start of Studies',
    'Application Route',
    'Portal Name',
    'Portal URL',
    'VPD Required',
    'Restricted',
    'IELTS',
    'GRE',
    'Exam / Interview',
    'Exam Details',
    'Tuition / Sem (EUR)',
    'Annual Tuition (EUR)',
    'Application Fee (EUR)',
    'QS Rank',
    'THE Rank',
    'Course URL',
    'DAAD URL',
    'Personal Notes',
  ];

  /** The value, "Unknown", or the value with the words "not confirmed". */
  const known = (p: Program, field: CheckedField, value: string | number | null, missing = 'Unknown') =>
    value === null ? missing : p.unconfirmed.has(field) ? `${value} (not confirmed)` : value;

  const rows = programs.map((p) => [
    p.university,
    p.city,
    p.name,
    p.degree,
    known(p, 'ects', p.ects),
    known(p, 'duration', p.duration),
    intakeSeason(p),
    p.group === 'eu' ? 'EU' : 'Non-EU',
    p.deadline ?? '',
    summarize(p.next, p.group).status,
    deadlineNote(p),
    p.next.deadline?.term ? termText(p.next.deadline.term) : '',
    known(p, 'route', p.application_route, NEEDS_CHECKING),
    p.portal_name,
    p.portal_url,
    known(p, 'vpd', p.vpd_required, NEEDS_CHECKING),
    known(p, 'restricted', p.restricted),
    known(p, 'ielts', p.ielts),
    known(p, 'gre', p.gre),
    known(p, 'exam', p.exam_interview),
    p.exam_interview_detail ?? '',
    known(p, 'tuition', p.tuition_semester),
    known(p, 'tuition', p.tuition),
    known(p, 'fee', p.fee),
    p.qs_rank ?? '',
    p.the_rank ?? '',
    p.url,
    p.daad_url ?? '',
    notes[p.id] ?? '',
  ]);

  const csv = [headers, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(','))
    .join('\r\n');

  triggerDownload(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
    filename
  );
}

export function exportBackupJSON(payload: {
  shortlist: string[];
  notes: Record<string, string>;
  customPrograms: Program[];
  editedPrograms: Record<string, Program>;
}) {
  const json = JSON.stringify(
    {
      app: 'Studienatlas',
      exportedAt: new Date().toISOString(),
      ...payload,
    },
    null,
    2
  );
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
    'studienatlas-backup.json'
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
