import { feeWarning, groupName, NOT_STATED, summaryLine } from '../../rules/text';
import type { CheckedField, EligibilityResult, Program, Requirement, StudentProfile } from '../../types';
import { isSurelyClosed } from './deadlines';
import { formatEuro, intakeSeason, matchesIntake } from './format';

export function hasActiveProfile(profile: StudentProfile): boolean {
  return Boolean(
    (profile.germanGpa ?? '').trim() ||
      profile.ielts.trim() ||
      profile.hasGre !== 'any' ||
      profile.maxTuition.trim() ||
      profile.intake !== 'all' ||
      profile.preferNoNc ||
      profile.preferNoVpd
  );
}

const NOT_SET = 'Not set';
const UNKNOWN = 'Unknown';
const NOT_CONFIRMED = ' (not confirmed)';

/** A saved choice such as "2.0" as a number. Null = not filled in. */
function numberOf(value: string | undefined): number | null {
  const text = (value ?? '').trim();
  return text === '' || Number.isNaN(Number(text)) ? null : Number(text);
}

const metIf = (met: boolean): Requirement['state'] => (met ? 'met' : 'not_met');

function deadlineRequirement(p: Program): Requirement {
  const { label } = p.next;
  let state: Requirement['state'] = 'met';
  if (label === 'no_date') state = 'unknown';
  else if (label === 'closed') state = isSurelyClosed(p) ? 'not_met' : 'check';
  return {
    label: 'Deadline',
    state,
    yours: `${groupName(p.group)}, ${p.intake === 'all' ? 'any' : p.intake} start`,
    program: summaryLine(p.next, p.group),
  };
}

function gradeRequirement(p: Program, profile: StudentProfile): Omit<Requirement, 'label'> {
  const grade = numberOf(profile.germanGpa);
  const yours = grade?.toFixed(1) ?? NOT_SET;
  const note = p.gpa_detail && `${p.gpa_detail}${p.unconfirmed.has('gpa_detail') ? NOT_CONFIRMED : ''}`;
  if (p.min_gpa == null) {
    const program = p.gpa_type === 'Points / Aptitude'
      ? 'No fixed limit, the grade counts together with other criteria'
      : p.gpa_type === 'No fixed min' ? 'No minimum grade' : NOT_STATED;
    return { state: p.gpa_type === 'No fixed min' ? 'met' : p.gpa_type === 'Points / Aptitude' ? 'check' : 'unknown', yours, program, note };
  }
  const limit = p.min_gpa.toFixed(1);
  const direct = p.gpa_flexibility === 'tiered' ? (p.min_gpa_direct ?? p.min_gpa) : p.min_gpa;
  const program = direct < p.min_gpa
    ? `${direct.toFixed(1)} or better, up to ${limit} in some cases`
    : `${limit} or better`;
  if (grade === null) return { state: 'unknown', yours, program, note };
  if (grade <= direct) return { state: 'met', yours, program };
  const otherWay = grade <= p.min_gpa || p.gpa_flexibility === 'alternative_route';
  return { state: otherWay ? 'check' : 'not_met', yours, program, note };
}

/**
 * Compares a program with a student: the deadline, grade, IELTS and GRE always, the student's wishes only if set.
 * A value missing on either side is "unknown", never met, so only a program that meets everything is "eligible".
 */
export function evaluateEligibility(p: Program, profile: StudentProfile): EligibilityResult {
  if (!hasActiveProfile(profile)) return { status: 'neutral', requirements: [] };

  const requirements: Requirement[] = [];
  const add = (label: string, requirement: Omit<Requirement, 'label'>, field?: CheckedField) => {
    const unconfirmed = requirement.unconfirmed || (field !== undefined && p.unconfirmed.has(field));
    const program = unconfirmed ? requirement.program + NOT_CONFIRMED : requirement.program;
    requirements.push({ label, ...requirement, program, unconfirmed });
  };

  const intake = p.intake === 'all' ? profile.intake : p.intake;
  const offered = matchesIntake(p, intake);
  if (intake !== 'all' && !p.next.replaced) {
    add('Intake', {
      state: p.intakeMonths.length === 0 ? 'unknown' : metIf(offered),
      yours: (intake === 'winter' ? 'Winter' : 'Summer') +
        (intake === profile.intake ? '' : ' (chosen at the top of the page)'),
      program: p.intakeMonths.length === 0 ? UNKNOWN : intakeSeason(p),
    });
  }
  // Without a start in this intake there is no deadline to judge.
  if (p.next.reason !== 'intake_not_offered') requirements.push(deadlineRequirement(p));

  add('German grade', gradeRequirement(p, profile), p.min_gpa == null ? undefined : 'gpa');

  const ielts = numberOf(profile.ielts);
  add('IELTS', {
    state: ielts === null || p.ielts == null ? 'unknown' : metIf(ielts >= p.ielts),
    yours: ielts?.toFixed(1) ?? NOT_SET,
    program: p.ielts == null ? UNKNOWN : `${p.ielts.toFixed(1)} or higher`,
    note: p.ielts == null && p.english_requirement_detail
      ? p.english_requirement_detail + (p.record.english_proof.confidence === 'not_confirmed' ? NOT_CONFIRMED : '')
      : null,
  }, 'ielts');

  const german = p.record.german_level.value;
  add('German level', {
    // The profile does not ask for it, so a known level is for the student to check.
    state: german === null ? 'unknown' : german === 'none' ? 'met' : 'check',
    yours: german === 'none' ? 'Not needed' : 'Not asked here',
    program: german === null ? UNKNOWN : german === 'none' ? 'No German needed' : `German ${german}`,
    unconfirmed: german !== null && p.record.german_level.confidence === 'not_confirmed',
  });

  let gre: Requirement['state'] = 'unknown';
  if (p.gre === 'Not required' || (p.gre && profile.hasGre === 'yes')) gre = 'met';
  else if (p.gre && profile.hasGre === 'no') gre = p.gre === 'Required' ? 'not_met' : 'check';
  add('GRE', {
    state: gre,
    yours: { any: NOT_SET, yes: 'I have a GRE score', no: 'No GRE score' }[profile.hasGre],
    program: p.gre === 'Conditional' ? 'Required for some applicants' : (p.gre ?? NOT_STATED),
  }, 'gre');

  const budget = numberOf(profile.maxTuition);
  if (budget !== null) {
    add('Tuition', {
      state: p.tuition == null ? 'unknown' : metIf(p.tuition <= budget),
      yours: budget === 0 ? '€0' : `Up to ${formatEuro(budget)} per year`,
      program: p.tuition == null ? UNKNOWN : `${p.tuition === 0 ? '€0' : formatEuro(p.tuition)} per year`,
      note: feeWarning(p.tuitionFee),
    }, 'tuition');
  }

  if (profile.preferNoNc) {
    add('Admission limit (NC)', {
      state: p.restricted == null ? 'unknown' : metIf(p.restricted === 'No-NC'),
      yours: 'No NC',
      program: p.restricted == null ? NOT_STATED : p.restricted === 'NC' ? 'NC' : 'No NC',
    }, 'restricted');
  }

  if (profile.preferNoVpd) {
    add('VPD', {
      state: p.vpd_required == null ? 'unknown'
        : p.vpd_required === 'Conditional' ? 'check' : metIf(p.vpd_required === 'No'),
      yours: 'No VPD',
      program: p.vpd_required == null ? p.vpd_missing
        : { Yes: 'Required', No: 'Not required', Conditional: 'Required for some applicants' }[p.vpd_required],
    }, 'vpd');
  }

  const has = (...states: Requirement['state'][]) => requirements.some((r) => states.includes(r.state));
  return {
    status: has('not_met') ? 'ineligible' : has('check', 'unknown') ? 'check' : 'eligible',
    requirements,
  };
}

/** What the student still has to find out or fill in. */
export const openQuestions = ({ requirements }: EligibilityResult) =>
  requirements.filter((r) => r.state === 'check' || r.state === 'unknown');
