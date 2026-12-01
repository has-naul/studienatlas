import rawDataset from '../../data/studienatlas_masters.json';
import type {
  ApplicationDeadline,
  EligibilityResult,
  FilterState,
  Program,
  SortKey,
  StudentProfile,
  UniversityRank,
} from '../types';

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

const euroFmt = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const euroCentsFmt = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatEuro(amount: number | null | undefined): string {
  if (amount == null) return '—';
  if (amount === 0) return 'Free (€0)';
  return Number.isInteger(amount) ? euroFmt.format(amount) : euroCentsFmt.format(amount);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Rolling / Check';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return dateFmt.format(d);
}

export function applicationDeadlines(program: Program): ApplicationDeadline[] {
  if (program.deadline_status) return [];
  if (program.application_deadlines) return program.application_deadlines;
  if (!program.deadline) return [];

  const summer = matchesIntake(program, 'summer');
  const winter = matchesIntake(program, 'winter');
  return [{
    date: program.deadline,
    intake: summer === winter ? null : summer ? 'summer' : 'winter',
  }];
}

export function deadlineLabel(deadline: ApplicationDeadline): string {
  const intake = deadline.intake === 'summer' ? 'Summer' : deadline.intake === 'winter' ? 'Winter' : '';
  return [intake, deadline.audience].filter(Boolean).join(' · ');
}

export function formatProgramDeadline(program: Program): string {
  if (program.deadline_status === 'retired') return 'Program replaced';
  if (program.deadline_status === 'unpublished') return 'Date to be confirmed';
  const date = applicationDeadlines(program)[0];
  if (!date) return formatDate(null);
  const label = deadlineLabel(date);
  return label ? `${formatDate(date.date)} · ${label}` : formatDate(date.date);
}

export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.ceil((target - todayUtc) / 86_400_000);
}

export function shortDegree(deg: string): string {
  const map: Record<string, string> = {
    'Master of Science': 'M.Sc.',
    'Master of Engineering': 'M.Eng.',
    'Master of Arts': 'M.A.',
    'Master of Business Administration': 'MBA',
    'Master of Laws': 'LL.M.',
  };
  return map[deg] || deg || 'M.Sc.';
}

export function intakeSeason(p: Program): string {
  if (p.deadline_status === 'retired') return 'Program replaced';
  const ms = p.intakeMonths?.length ? p.intakeMonths : p.intakeMonth ? [p.intakeMonth] : [];
  const hasW = ms.some((m) => m === 9 || m === 10);
  const hasS = ms.some((m) => m === 3 || m === 4);
  if (hasW && hasS) return 'Winter & Summer';
  if (hasW) return 'Winter';
  if (hasS) return 'Summer';
  return 'Check site';
}

export function matchesIntake(p: Program, intake: 'all' | 'winter' | 'summer'): boolean {
  if (intake === 'all') return true;
  if (p.deadline_status === 'retired') return false;
  const ms = p.intakeMonths?.length ? p.intakeMonths : p.intakeMonth ? [p.intakeMonth] : [];
  if (intake === 'winter') return ms.some((m) => m === 9 || m === 10);
  if (intake === 'summer') return ms.some((m) => m === 3 || m === 4);
  return true;
}

export function parseRankNumber(rank: string | null | undefined): number | null {
  if (!rank) return null;
  const m = String(rank).match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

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

/**
 * Evaluates a program ONLY against the profile fields the user actually filled in.
 * Unchecked preferNoNc / preferNoVpd or empty fields are completely ignored.
 */
export function evaluateEligibility(
  p: Program,
  profile: StudentProfile
): EligibilityResult {
  const reasons: string[] = [];
  let totalChecked = 0;
  let passedCount = 0;
  let hardFail = false;
  let softCheck = false;

  if ((profile.germanGpa ?? '').trim() !== '') {
    const userGpa = Number(profile.germanGpa);
    if (!Number.isNaN(userGpa)) {
      totalChecked++;
      if (p.min_gpa != null) {
        const flex = p.gpa_flexibility || 'strict';
        if (flex === 'tiered') {
          const directLimit = p.min_gpa_direct ?? p.min_gpa;
          if (userGpa <= directLimit) {
            passedCount++;
          } else if (userGpa <= p.min_gpa) {
            softCheck = true;
            reasons.push(
              p.gpa_detail
                ? `Tiered GPA rule (yours: ${userGpa.toFixed(1)}): ${p.gpa_detail}`
                : `Tiered GPA cutoff (direct ≤ ${directLimit.toFixed(1)}, extended ≤ ${p.min_gpa.toFixed(1)}) — verify track`
            );
          } else {
            hardFail = true;
            reasons.push(`Needs German GPA ≤ ${p.min_gpa.toFixed(1)} (yours: ${userGpa.toFixed(1)})`);
          }
        } else if (userGpa <= p.min_gpa) {
          passedCount++;
        } else if (flex === 'alternative_route') {
          softCheck = true;
          reasons.push(
            p.gpa_detail
              ? `Standard GPA ≤ ${p.min_gpa.toFixed(1)} (yours: ${userGpa.toFixed(1)}), alternative route exists: ${p.gpa_detail}`
              : `Standard GPA ≤ ${p.min_gpa.toFixed(1)} (yours: ${userGpa.toFixed(1)}), but an alternative route / commission review exists`
          );
        } else {
          hardFail = true;
          reasons.push(`Needs German GPA ≤ ${p.min_gpa.toFixed(1)} (yours: ${userGpa.toFixed(1)})`);
        }
      } else if (p.gpa_type === 'Points / Aptitude') {
        softCheck = true;
        reasons.push('GPA is assessed with other aptitude criteria. Check the official requirements.');
      } else if (p.gpa_type === 'No fixed min') {
        passedCount++;
      } else {
        softCheck = true;
        reasons.push('Minimum GPA not listed (check official site)');
      }
    }
  }

  if (profile.ielts.trim() !== '') {
    const userIelts = Number(profile.ielts);
    if (!Number.isNaN(userIelts)) {
      totalChecked++;
      if (p.ielts == null) {
        softCheck = true;
        reasons.push('IELTS score not explicitly listed (check CEFR requirement)');
      } else if (userIelts >= p.ielts) {
        passedCount++;
      } else {
        hardFail = true;
        reasons.push(`Needs IELTS ${p.ielts.toFixed(1)} (yours: ${userIelts.toFixed(1)})`);
      }
    }
  }

  if (profile.hasGre === 'no') {
    totalChecked++;
    if (p.gre === 'Required') {
      hardFail = true;
      reasons.push('GRE required');
    } else if (p.gre === 'Conditional') {
      softCheck = true;
      reasons.push('GRE conditional (check non-EU / degree exemption)');
    } else {
      passedCount++;
    }
  } else if (profile.hasGre === 'yes') {
    totalChecked++;
    passedCount++;
  }

  if (profile.maxTuition.trim() !== '') {
    const maxBudget = Number(profile.maxTuition);
    if (!Number.isNaN(maxBudget)) {
      totalChecked++;
      if (p.tuition == null) {
        softCheck = true;
        reasons.push('Annual tuition or fees not specified');
      } else if (p.tuition <= maxBudget) {
        passedCount++;
      } else if (p.tuition_min_annual != null && p.tuition_min_annual <= maxBudget) {
        softCheck = true;
        reasons.push('The listed fees exceed your budget. Check whether you qualify for an exemption or reduced rate.');
      } else {
        hardFail = true;
        reasons.push(`Tuition or fees of ${formatEuro(p.tuition)}/yr exceed budget`);
      }
    }
  }

  if (profile.intake !== 'all') {
    totalChecked++;
    if (matchesIntake(p, profile.intake)) {
      passedCount++;
    } else {
      hardFail = true;
      reasons.push(p.deadline_status === 'retired' ? 'Program replaced' : `Only offers ${intakeSeason(p)} intake`);
    }
  }

  if (profile.preferNoNc) {
    totalChecked++;
    if (p.restricted === 'No-NC') {
      passedCount++;
    } else {
      hardFail = true;
      reasons.push('Admission restricted (NC)');
    }
  }

  if (profile.preferNoVpd) {
    totalChecked++;
    if (p.vpd_required === 'No') {
      passedCount++;
    } else if (p.vpd_required === 'Conditional') {
      softCheck = true;
      reasons.push('VPD conditional');
    } else {
      hardFail = true;
      reasons.push('Requires uni-assist VPD');
    }
  }

  if (totalChecked === 0) {
    return { status: 'neutral', reasons: [], passedCount: 0, totalChecked: 0 };
  }
  if (hardFail) {
    return { status: 'ineligible', reasons, passedCount, totalChecked };
  }
  if (softCheck) {
    return { status: 'check', reasons, passedCount, totalChecked };
  }
  return { status: 'eligible', reasons: ['Matches all set criteria'], passedCount, totalChecked };
}

export function deadlineFilterStatus(
  program: Program,
  filters: FilterState,
  profile: StudentProfile
): 'match' | 'check' | 'exclude' {
  if (!filters.deadlineBy) return 'match';

  const intake = filters.intake.length === 1 ? filters.intake[0]
    : filters.intake.length === 0 ? profile.intake
    : 'all';
  if (!matchesIntake(program, intake)) return 'exclude';

  const deadlines = applicationDeadlines(program);
  if (deadlines.some(({ date, intake: term }) =>
    date <= filters.deadlineBy && (intake === 'all' || term === intake)
  )) return 'match';

  // A date without an intake cannot rule out either of the program's listed intakes.
  if (intake !== 'all' && deadlines.some(({ intake: term }) => term === null)) {
    return 'check';
  }

  return 'exclude';
}

export const tuitionBands = [
  { value: '0', label: '€0 per year (including possible exemptions)', upper: 0 },
  { value: '1500', label: 'Over €0 to €1,500 per year', upper: 1500 },
  { value: '3000', label: 'Over €1,500 to €3,000 per year', upper: 3000 },
  { value: '6000', label: 'Over €3,000 to €6,000 per year', upper: 6000 },
  { value: '12000', label: 'Over €6,000 to €12,000 per year', upper: 12000 },
  { value: 'over12000', label: 'Over €12,000 per year', upper: Infinity },
];

export const feeBands = [
  { value: '0', label: 'Free (€0)', upper: 0 },
  { value: '75', label: 'Over €0 to €75', upper: 75 },
  { value: 'over75', label: 'Over €75 (€100–€125)', upper: Infinity },
];

export function filterPrograms(
  programs: Program[],
  filters: FilterState,
  profile: StudentProfile
): Program[] {
  const terms = normalizeSearch(filters.query.trim()).split(/\s+/).filter(Boolean);

  const routes = new Set(filters.route);
  const cities = new Set(filters.city);
  const tuition = new Set(filters.tuition);
  const fees = new Set(filters.fee);
  const matchesTuition = (amount: number | null | undefined) => {
    if (amount == null || amount < 0) return false;
    const band = tuitionBands.find((option) => amount <= option.upper);
    return band != null && tuition.has(band.value);
  };
  const matchesFee = (amount: number | null | undefined) => {
    if (amount == null || amount < 0) return false;
    const band = feeBands.find((option) => amount <= option.upper);
    return band != null && fees.has(band.value);
  };

  return programs.filter((p) => {
    if (filters.intake.length > 0 && !filters.intake.some((term) => matchesIntake(p, term))) return false;

    if (terms.length > 0) {
      const hay = normalizeSearch(
        [
          p.name,
          p.track,
          p.university,
          p.city,
          p.degree,
          p.portal_name,
          p.application_route,
          p.exam_interview_detail,
        ]
          .filter(Boolean)
          .join(' ')
      );
      if (!terms.every((t) => hay.includes(t))) return false;
    }

    if (routes.size > 0 && !routes.has(p.application_route)) return false;
    if (filters.restricted.length > 0 && !filters.restricted.includes(p.restricted)) return false;
    if (filters.vpd.length > 0 && !filters.vpd.includes(p.vpd_required)) return false;
    if (filters.exam.length > 0 && !filters.exam.includes(p.exam_interview)) return false;
    if (cities.size > 0 && !cities.has(p.city)) return false;
    if (filters.gre.length > 0 && !filters.gre.includes(p.gre)) return false;

    if (deadlineFilterStatus(p, filters, profile) === 'exclude') return false;

    if (tuition.size > 0 && !matchesTuition(p.tuition) && !matchesTuition(p.tuition_min_annual)) {
      return false;
    }

    if (fees.size > 0 && !matchesFee(p.fee)) {
      return false;
    }

    if (filters.ielts.length > 0 && !filters.ielts.some((option) =>
      p.ielts == null ? option === 'na' : option !== 'na' && p.ielts <= Number(option)
    )) return false;

    if (profile.eligibleOnly && hasActiveProfile(profile)) {
      const res = evaluateEligibility(p, profile);
      if (res.status === 'ineligible') return false;
    }

    return true;
  });
}

const greRank: Record<string, number> = {
  'Not required': 0,
  Conditional: 1,
  Required: 2,
};

const eligRank: Record<EligibilityResult['status'], number> = {
  eligible: 0,
  check: 1,
  neutral: 2,
  ineligible: 3,
};

export function sortPrograms(
  programs: Program[],
  sortKey: SortKey,
  direction: 1 | -1,
  profile: StudentProfile
): Program[] {
  const getVal = (p: Program): string | number | null => {
    switch (sortKey) {
      case 'university':
        return p.university;
      case 'name':
        return p.name;
      case 'intake':
        return intakeSeason(p);
      case 'deadline':
        return applicationDeadlines(p)[0]?.date ?? null;
      case 'route':
        return p.application_route;
      case 'vpd':
        return p.vpd_required;
      case 'restricted':
        return p.restricted;
      case 'ielts':
        return p.ielts;
      case 'gre':
        return greRank[p.gre] ?? 9;
      case 'gpa':
        return p.min_gpa != null ? p.min_gpa : p.gpa_type === 'No fixed min' ? 4.5 : 5.0;
      case 'exam':
        return p.exam_interview;
      case 'tuition':
        return p.tuition;
      case 'fee':
        return p.fee;
      case 'qs':
        return parseRankNumber(p.qs_rank);
      case 'the':
        return parseRankNumber(p.the_rank);
      case 'eligibility':
        return eligRank[evaluateEligibility(p, profile).status];
    }
  };

  return [...programs].sort((a, b) => {
    const va = getVal(a);
    const vb = getVal(b);
    if (va == null || vb == null) {
      return Number(va == null) - Number(vb == null);
    }
    const diff =
      typeof va === 'string' && typeof vb === 'string'
        ? va.localeCompare(vb)
        : Number(va) - Number(vb);
    return (
      direction * diff ||
      a.university.localeCompare(b.university) ||
      a.name.localeCompare(b.name)
    );
  });
}
