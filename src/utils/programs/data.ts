import rawDataset from '../../../data/studienatlas_masters.json';
import type { ApplicationDeadline, Program, UniversityRank } from '../../types';

export const universityRanks: Record<string, UniversityRank> =
  (rawDataset as { universityRanks: Record<string, UniversityRank> }).universityRanks || {};

export const basePrograms: Program[] = (
  rawDataset as { programs: Array<Record<string, unknown>> }
).programs.map((raw) => {
  const uni = String(raw.university ?? '');
  const ur = universityRanks[uni] || { qs: null, the: null };
  const intakeMonths = Array.isArray(raw.intakeMonths)
    ? (raw.intakeMonths as number[])
    : raw.intakeMonth
      ? [Number(raw.intakeMonth)]
      : [];

  return {
    id: String(raw.id),
    slug: raw.slug ? String(raw.slug) : undefined,
    name: String(raw.name ?? ''),
    verify_with_university: raw.verify_with_university === true,
    track: raw.track ? String(raw.track) : null,
    university: uni,
    city: String(raw.city ?? ''),
    mark: raw.mark ? String(raw.mark) : uni.slice(0, 2).toUpperCase(),
    degree: String(raw.degree ?? 'Master of Science'),
    is_masters: true,
    intakeMonth: raw.intakeMonth != null ? Number(raw.intakeMonth) : null,
    intakeMonths,
    duration: raw.duration != null ? Number(raw.duration) : null,
    ects: raw.ects != null ? Number(raw.ects) : null,
    deadline: raw.deadline ? String(raw.deadline) : null,
    application_deadlines: Array.isArray(raw.application_deadlines)
      ? raw.application_deadlines as ApplicationDeadline[]
      : undefined,
    deadline_status: raw.deadline_status as Program['deadline_status'],
    deadline_detail: raw.deadline_detail ? String(raw.deadline_detail) : null,
    tuition_semester:
      raw.tuition_semester != null
        ? Number(raw.tuition_semester)
        : raw.tuition != null
          ? Number(raw.tuition) / 2
          : null,
    tuition: raw.tuition != null ? Number(raw.tuition) : null,
    tuition_min_annual: raw.tuition_min_annual == null ? null : Number(raw.tuition_min_annual),
    tuition_label: raw.tuition_label ? String(raw.tuition_label) : null,
    semester_contribution: raw.semester_contribution
      ? String(raw.semester_contribution)
      : null,
    ielts: raw.ielts != null ? Number(raw.ielts) : null,
    english_requirement_detail: raw.english_requirement_detail
      ? String(raw.english_requirement_detail)
      : null,
    gre: (raw.gre as Program['gre']) || 'Not required',
    fee: raw.fee != null ? Number(raw.fee) : null,
    application_route:
      (raw.application_route as Program['application_route']) || 'Uni portal without VPD',
    portal_name: String(raw.portal_name ?? 'University Portal'),
    portal_url: String(raw.portal_url ?? raw.url ?? ''),
    vpd_required: (raw.vpd_required as Program['vpd_required']) || 'No',
    vpd_detail: raw.vpd_detail ? String(raw.vpd_detail) : null,
    restricted: (raw.restricted as Program['restricted']) || 'No-NC',
    restriction_detail: raw.restriction_detail ? String(raw.restriction_detail) : null,
    exam_interview: (raw.exam_interview as Program['exam_interview']) || 'None',
    exam_interview_detail: raw.exam_interview_detail
      ? String(raw.exam_interview_detail)
      : null,
    min_gpa: raw.min_gpa != null ? Number(raw.min_gpa) : null,
    min_gpa_direct: raw.min_gpa_direct != null ? Number(raw.min_gpa_direct) : null,
    gpa_type: (raw.gpa_type as Program['gpa_type']) || 'No fixed min',
    gpa_flexibility: (raw.gpa_flexibility as Program['gpa_flexibility']) || 'strict',
    gpa_detail: raw.gpa_detail ? String(raw.gpa_detail) : null,
    subject_ects: raw.subject_ects ? String(raw.subject_ects) : null,
    academic_requirements: raw.academic_requirements
      ? String(raw.academic_requirements)
      : null,
    qs_rank: raw.qs_rank ? String(raw.qs_rank) : ur.qs,
    the_rank: raw.the_rank ? String(raw.the_rank) : ur.the,
    url: String(raw.url ?? ''),
    daad_url: raw.daad_url ? String(raw.daad_url) : null,
    contact_email: raw.contact_email ? String(raw.contact_email) : null,
  };
});

export const programById = new Map(basePrograms.map((p) => [p.id, p]));

export const cities = [...new Set(basePrograms.map((p) => p.city).filter(Boolean))].sort((a, b) =>
  a.localeCompare(b)
);
