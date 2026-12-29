import type { Category } from '../../data/schema';
import type { EligibilityResult, FilterState, Program, SortKey, StudentProfile } from '../../types';
import { compareOpenFirst, deadlineFilterStatus } from './deadlines';
import { feeBands, tuitionBands } from './fees';
import { intakeSeason, matchesIntake, normalizeSearch, parseRankNumber } from './format';
import { evaluateEligibility, hasActiveProfile, openQuestions } from './matching';

export const CATEGORIES: Category[] = [
  'Computer Science',
  'Artificial Intelligence and Machine Learning',
  'Data Science and Analytics',
  'Cybersecurity',
  'Software Engineering and Web',
  'Information Systems and Business Informatics',
  'Human-Computer Interaction, Media and Games',
  'Computer Engineering and Embedded Systems',
  'Robotics and Autonomous Systems',
  'Bio-, Health and Geoinformatics',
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
    if (amount == null) return tuition.has('unknown');
    const band = tuitionBands.find((option) => amount <= option.upper);
    return band != null && tuition.has(band.value);
  };
  const matchesFee = (amount: number | null | undefined) => {
    if (amount == null) return fees.has('unknown');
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

    if (routes.size > 0 && !routes.has(p.application_route ?? 'unknown')) return false;
    if (filters.restricted.length > 0 && !filters.restricted.includes(p.restricted ?? 'unknown')) return false;
    if (filters.vpd.length > 0 && !filters.vpd.includes(p.vpd_required ?? 'unknown')) return false;
    if (filters.exam.length > 0 && !filters.exam.includes(p.exam_interview ?? 'unknown')) return false;
    if (filters.category.length > 0) {
      const own = p.record.category ? [p.record.category, ...p.record.extra_categories] : ['none'];
      if (!own.some((category) => filters.category.includes(category))) return false;
    }
    if (cities.size > 0 && !p.cities.some((city) => cities.has(city))) return false;
    if (filters.gre.length > 0 && !filters.gre.includes(p.gre ?? 'unknown')) return false;

    if (deadlineFilterStatus(p, filters) === 'exclude') return false;

    if (tuition.size > 0 && !matchesTuition(p.tuition)) {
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
  const byName = (a: Program, b: Program) =>
    a.university.localeCompare(b.university) || a.name.localeCompare(b.name);
  if (sortKey === 'open') return [...programs].sort((a, b) => compareOpenFirst(a, b) || byName(a, b));

  const getVal = (p: Program): string | number | null => {
    switch (sortKey) {
      case 'university':
        return p.university;
      case 'name':
        return p.name;
      case 'intake':
        return intakeSeason(p);
      case 'deadline':
        return p.next.deadline?.closesAt.getTime() ?? null;
      case 'route':
        return p.application_route;
      case 'vpd':
        return p.vpd_required;
      case 'restricted':
        return p.restricted;
      case 'ielts':
        return p.ielts;
      case 'gre':
        return p.gre && greRank[p.gre];
      case 'gpa':
        return p.min_gpa ?? null;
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
      case 'eligibility': {
        const result = evaluateEligibility(p, profile);
        // Within one status, fewer open questions is the better match.
        return eligRank[result.status] + openQuestions(result).length / 100;
      }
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
    return direction * diff || byName(a, b);
  });
}
