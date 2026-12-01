export type ApplicationRoute =
  | 'Uni portal without VPD'
  | 'VPD + Uni own portal'
  | 'Uni-assist'
  | 'Uni-assist + VPD'
  | 'Uni portal + conditional uni-assist';

export type VpdStatus = 'Yes' | 'No' | 'Conditional';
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

export interface ApplicationDeadline {
  date: string;
  intake: 'winter' | 'summer' | null;
  audience?: string;
}

export interface Program {
  id: string;
  slug?: string;
  name: string;
  verify_with_university?: boolean;
  track?: string | null;
  university: string;
  city: string;
  mark?: string;
  degree: string;
  is_masters?: boolean;
  intakeMonth?: number | null;
  intakeMonths: number[];
  duration: number | null;
  ects: number | null;
  deadline: string | null;
  deadline_detail?: string | null;
  application_deadlines?: ApplicationDeadline[];
  deadline_status?: 'unpublished' | 'retired';
  tuition_semester: number | null;
  tuition: number | null;
  tuition_label?: string | null;
  tuition_min_annual?: number | null;
  semester_contribution?: string | null;
  ielts: number | null;
  english_requirement_detail?: string | null;
  gre: GreStatus;
  fee: number | null;
  application_route: ApplicationRoute;
  portal_name: string;
  portal_url: string;
  vpd_required: VpdStatus;
  vpd_detail?: string | null;
  restricted: RestrictionStatus;
  restriction_detail?: string | null;
  exam_interview: ExamInterviewType;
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

export interface EligibilityResult {
  status: 'eligible' | 'check' | 'ineligible' | 'neutral';
  reasons: string[];
  passedCount: number;
  totalChecked: number;
}

export interface FilterState {
  query: string;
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
