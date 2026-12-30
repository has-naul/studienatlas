import type {
  Deadline,
  ApplicationRoute, Confidence, Program as ProgramRecord, VpdStatus,
} from './data/schema';
import type { NextDeadline, ResolvedDeadline, Situation, StudentGroup } from './rules/deadlines';
import type { FeeResult } from './rules/fees';

export type { ApplicationRoute, VpdStatus };
export type RestrictionStatus = 'NC' | 'No-NC';
export type GreStatus = 'Not required' | 'Conditional' | 'Required';
export type ExamInterviewType =
  | 'None'
  | 'Interview'
  | 'Written / Online test'
  | 'Test + Interview';

export type GpaType =
  | 'Fixed cutoff'
  | 'Points / Aptitude'
  | 'No fixed min'
  | 'Check site';

export type GpaFlexibility = 'strict' | 'alternative_route' | 'tiered';

/** Values that can be shown with the words "Not confirmed". */
export type CheckedField =
  | 'route' | 'vpd' | 'restricted' | 'ielts' | 'gre' | 'gpa' | 'exam' | 'ects' | 'duration'
  | 'tuition' | 'fee' | 'gpa_detail';

/**
 * A program as one student sees it: the deadline, fees and route are already those for the student's
 * group and intake. `forStudent()` in utils/programs/data.ts makes it, and every screen reads from it.
 */
export interface Program {
  id: string;
  name: string;
  verify_with_university?: boolean;
  track?: string | null;
  university: string;
  /** All cities as one text. */
  city: string;
  cities: string[];
  degree: string;
  intakeMonths: number[];
  /** The intake the student chose. `next` and the fees are for it. */
  intake: Situation['intake'];
  duration: number | null;
  ects: number | null;

  /** Next closing date in Germany. Never in the past. Use `next` to show it. */
  deadline: string | null;
  deadline_status?: 'retired';
  next: NextDeadline;
  /** Every deadline this student can use, earliest first. */
  deadlines: ResolvedDeadline[];
  /** Deadlines that only some students of the group can use. */
  extraDeadlines: ResolvedDeadline[];
  /** One-time dates that are over, with no later date published. */
  passedDeadlines: Deadline[];

  /** EUR per semester, and the same for a year. Null = unknown, never free. */
  tuition_semester: number | null;
  tuition: number | null;
  tuitionFee: FeeResult;
  contribution: FeeResult;
  /** Application fee in EUR. */
  fee: number | null;

  ielts: number | null;
  english_requirement_detail?: string | null;
  gre: GreStatus | null;
  /** Null = the rule for the student's group needs checking. */
  application_route: ApplicationRoute | null;
  route_note: { text: string; confidence: Confidence } | null;
  portal_name: string;
  portal_url: string;
  vpd_required: VpdStatus | null;
  vpd_detail?: string | null;
  /** What to show without a VPD value. */
  vpd_missing: string;
  restricted: RestrictionStatus | null;
  restriction_detail?: string | null;
  exam_interview: ExamInterviewType | null;
  exam_interview_detail?: string | null;
  min_gpa?: number | null;
  min_gpa_direct?: number | null;
  gpa_type?: GpaType;
  gpa_flexibility?: GpaFlexibility;
  gpa_detail?: string | null;
  subject_ects?: string | null;
  academic_requirements?: string | null;
  qs_rank: string | null;
  the_rank: string | null;
  url: string;
  daad_url?: string | null;
  contact_email?: string | null;
  isCustom?: boolean;
  isEdited?: boolean;

  /** Known values that no recent check confirms. */
  unconfirmed: ReadonlySet<CheckedField>;
  group: StudentGroup;
  record: ProgramRecord;
}

export interface UniversityRank {
  the: string | null;
  qs: string | null;
}

export interface StudentProfile {
  germanGpa: string; // e.g. "" or "2.3" (lower is better on German 1.0–4.0 scale)
  ielts: string; // e.g. "" or "6.5"
  hasGre: 'any' | 'yes' | 'no';
  maxTuition: string; // annual EUR, e.g. "" or "0" or "3000"
  intake: 'all' | 'winter' | 'summer';
  preferNoNc: boolean;
  preferNoVpd: boolean;
  eligibleOnly: boolean;
}

/** One line of the comparison between a student and a program. */
export interface Requirement {
  label: string;
  /** "check": the rule is known, but it depends on more than the profile. "unknown": a value is missing. */
  state: 'met' | 'check' | 'unknown' | 'not_met';
  yours: string;
  program: string;
  note?: string | null;
  /** True if the program's value is not confirmed by an official page. */
  unconfirmed?: boolean;
}

export interface EligibilityResult {
  status: 'eligible' | 'check' | 'ineligible' | 'neutral';
  requirements: Requirement[];
}

export interface FilterState {
  query: string;
  /** Also list programs that are closed for the coming start. */
  showClosed: boolean;
  category: string[];
  intake: ('winter' | 'summer')[];
  route: string[];
  restricted: string[];
  vpd: string[];
  exam: string[];
  city: string[];
  tuition: string[];
  fee: string[];
  ielts: string[];
  gre: string[];
  deadlineBy: string;
}

export type SortKey =
  /** Open programs first. */
  | 'open'
  | 'university'
  | 'name'
  | 'intake'
  | 'deadline'
  | 'route'
  | 'vpd'
  | 'restricted'
  | 'ielts'
  | 'gre'
  | 'gpa'
  | 'exam'
  | 'tuition'
  | 'fee'
  | 'qs'
  | 'the'
  | 'eligibility';

export type ActiveTab = 'explorer' | 'shortlist' | 'calendar';
