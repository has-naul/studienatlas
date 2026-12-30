import file from '../../../data/programs.json';
import type { Fact, Program as ProgramRecord, ProgramsFile } from '../../data/schema';
import { deadlinesFor, nextDeadline, type Situation } from '../../rules/deadlines';
import { feeFor, feeTerm } from '../../rules/fees';
import { germanMoment } from '../../rules/germanTime';
import { NEEDS_CHECKING, NOT_STATED } from '../../rules/text';
import type { CheckedField, Program } from '../../types';

// JSON has no literal types, so the shape is checked by `npm run check-data` instead.
export const programRecords = (file as unknown as ProgramsFile).programs;

/** For names and for "is this program still in the data", which do not depend on the student. */
export const recordById = new Map(programRecords.map((record) => [String(record.id), record]));

const INTAKE_MONTHS = { winter: 10, summer: 4 };

/** The name alone, from a note such as "PRIMUSS; a VPD from uni-assist must be uploaded". */
function portalName(record: ProgramRecord): string {
  const { portal, old_data: old } = record;
  if (portal.confidence === 'not_confirmed') return old.portal_name ?? 'University portal';
  const name = (portal.note ?? '').replaceAll('"', '').split(/[;.,:]| \(|: /)[0].trim();
  if (/^uni-assist/i.test(name) || /uni-assist\.de/.test(portal.value ?? '')) return 'my.uni-assist';
  return name === '' || name.length > 45 || /^(page|link)\b/i.test(name) ? 'University portal' : name;
}

const GRADE_RULES = { Points: 'Points / Aptitude', 'No minimum': 'No fixed min' } as const;

/** The value and its note as two sentences. */
export const withNote = ({ value, note }: Fact<string>) =>
  value && (note ? `${value.replace(/\.$/, '')}. ${note}` : value);

/** The program with the deadline, fees and route for one student at one moment. */
export function forStudent(record: ProgramRecord, situation: Situation, now: Date): Program {
  const { group } = situation;
  const deadlines = deadlinesFor(record, group, now);
  const next = nextDeadline(record, situation, now, deadlines);
  const term = feeTerm(next, record.intakes.value, situation, germanMoment(now).date);
  const tuitionFee = feeFor(record.tuition, group, term);
  const applicationFee = feeFor(record.application_fee, group, term);

  const route = group === 'eu' ? record.route_eu : record.route;
  const vpd = group === 'eu' ? record.vpd_eu : record.vpd;
  const old = record.old_data;
  // A text from the old data only stands beside the same value from the old data or a check.
  const { interview, restricted } = record;
  const oldRestriction = old.restriction_details?.startsWith(`${restricted.value} `) || old.restriction_details === restricted.value
    ? old.restriction_details : null;
  const gpaNote = record.gpa_note.confidence === 'not_confirmed' ? null : record.gpa_note.value;

  const unconfirmed = new Set<CheckedField>();
  const mark = (field: CheckedField, { value, confidence }: Pick<Fact<unknown>, 'value' | 'confidence'>) => {
    if (value !== null && confidence === 'not_confirmed') unconfirmed.add(field);
  };
  mark('route', route);
  mark('vpd', vpd);
  mark('restricted', record.restricted);
  mark('ielts', record.ielts);
  mark('gre', record.gre);
  mark('exam', record.interview);
  mark('ects', record.ects);
  mark('duration', record.duration_semesters);
  mark('tuition', { value: tuitionFee.amount, confidence: tuitionFee.confidence });
  mark('fee', { value: applicationFee.amount, confidence: applicationFee.confidence });
  // A special rule, such as another way in, comes from the old data.
  const { min_gpa: minimum, grade_rule: gradeRule } = record;
  const isOldMinimum = minimum.value !== null && minimum.confidence === 'not_confirmed';
  if (isOldMinimum || (minimum.value !== null && (old.gpa_flexibility ?? 'strict') !== 'strict')) unconfirmed.add('gpa');
  const gpaDetail = minimum.note ?? gradeRule.note ?? gpaNote ?? (isOldMinimum ? old.gpa_details : null);
  if (isOldMinimum && !gpaNote) unconfirmed.add('gpa_detail');

  return {
    id: String(record.id),
    name: record.name,
    verify_with_university: record.conflicts.length > 0 || !record.still_offered,
    track: record.track,
    university: record.university,
    city: record.cities.join(', '),
    cities: record.cities,
    degree: record.degree,
    intakeMonths: (record.intakes.value ?? []).map((intake) => INTAKE_MONTHS[intake]),
    intake: situation.intake,
    duration: record.duration_semesters.value,
    ects: record.ects.value,

    deadline: next.deadline?.closesOn ?? null,
    deadline_status: record.still_offered ? undefined : 'retired',
    next,
    deadlines: deadlines.main,
    extraDeadlines: deadlines.extra,
    passedDeadlines: deadlines.over,

    tuition_semester: tuitionFee.amount,
    tuition: tuitionFee.amount === null ? null : tuitionFee.amount * 2,
    tuitionFee,
    contribution: feeFor(record.semester_contribution, group, term),
    fee: applicationFee.amount,

    ielts: record.ielts.value,
    english_requirement_detail: withNote(record.english_proof),
    gre: record.gre.value,
    application_route: route.value,
    // The checks looked at the route of non-EU applicants only.
    route_note: group === 'non_eu' && record.route_note.value
      ? { text: record.route_note.value, confidence: record.route_note.confidence }
      : null,
    portal_name: portalName(record),
    portal_url: record.portal_url ?? record.url,
    vpd_required: vpd.value,
    vpd_detail: group === 'non_eu' && vpd.value ? old.vpd_details : null,
    vpd_missing: group === 'eu' ? NEEDS_CHECKING : NOT_STATED,
    restricted: record.restricted.value,
    restriction_detail: restricted.note ?? oldRestriction,
    exam_interview: record.interview.value,
    exam_interview_detail: interview.confidence === 'not_confirmed'
      ? interview.value && old.interview_details : interview.note ?? null,
    min_gpa: record.min_gpa.value,
    min_gpa_direct:
      old.min_gpa_direct !== null && old.min_gpa_direct < (record.min_gpa.value ?? 0)
        ? old.min_gpa_direct
        : null,
    gpa_type: minimum.value !== null ? 'Fixed cutoff' : gradeRule.value ? GRADE_RULES[gradeRule.value] : 'Check site',
    gpa_flexibility: old.gpa_flexibility ?? 'strict',
    gpa_detail: gpaDetail,
    subject_ects: record.subject_credits.value,
    // The checked fields replace this old text.
    academic_requirements: record.subject_credits.confidence === 'not_confirmed' ? old.academic_requirements : null,
    qs_rank: record.ranks ? record.ranks.qs : old.qs_rank,
    the_rank: record.ranks ? record.ranks.the : old.the_rank,
    url: record.url,
    daad_url: old.daad_url,
    contact_email: record.contact.value,

    unconfirmed,
    group,
    record,
  };
}

export const programsFor = (situation: Situation, now: Date): Program[] =>
  programRecords.map((record) => forStudent(record, situation, now));

export const cities = [...new Set(programRecords.flatMap((p) => p.cities))].sort((a, b) =>
  a.localeCompare(b)
);
