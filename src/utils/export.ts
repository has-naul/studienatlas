import type { Program, UniversityRank } from '../types';
import { triggerDownload } from './download';
import { intakeSeason } from './programs';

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
