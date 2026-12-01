import type { Program, UniversityRank } from '../types';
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
    'Deadline',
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

  const rows = programs.map((p) => [
    p.university,
    p.city,
    p.name,
    p.degree,
    p.ects ?? '',
    p.duration ?? '',
    intakeSeason(p),
    p.deadline ?? '',
    p.application_route,
    p.portal_name,
    p.portal_url,
    p.vpd_required,
    p.restricted,
    p.ielts ?? '',
    p.gre,
    p.exam_interview,
    p.exam_interview_detail ?? '',
    p.tuition_semester ?? '',
    p.tuition ?? '',
    p.fee ?? '',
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
