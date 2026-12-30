// The shape of data/programs.json. Plain-English guide: docs/data-format.md

/**
 * checked_twice: two independent checks of official pages agree, or a third reading confirmed one of them.
 * checked_once:  read once on an official page, or official pages disagree and this is the earlier date.
 * not_confirmed: unknown, or carried over from the old data. Never show it as a fact.
 */
export type Confidence = 'checked_twice' | 'checked_once' | 'not_confirmed';

export type Intake = 'winter' | 'summer';
export type ApplicantGroup = 'all' | 'non_eu' | 'eu';

/** "MM-DD", for example "07-15". */
export type MonthDay = string;
/** "YYYY-MM-DD". */
export type IsoDate = string;
/**
 * The year and season studies start: SS 2027 is "2027-summer", WS 2027/28 is "2027-winter".
 * Terms sort correctly as plain text.
 */
export type StartTerm = `${number}-${Intake}`;

/** One value with its trust level. `value: null` means unknown; say so, never assume a default. */
export interface Fact<T> {
  value: T | null;
  confidence: Confidence;
  /** The page the value was read on. Null: not recorded per value, see Program.sources. */
  source_url: string | null;
  /** A condition that the value alone does not show. */
  note?: string;
}

/** A deadline closes at this time unless the record says otherwise. */
export const DEFAULT_CLOSING_TIME = '23:59';
export const DEFAULT_TIME_ZONE = 'Europe/Berlin';

/**
 * Who a deadline is limited to, beyond its applicant group.
 * Only records with `limited_to: null` may be used as a student's next deadline.
 * Exception: "no_visa_needed" also counts for the EU group.
 */
export type DeadlineLimit =
  | 'german_degree' // only with a degree or certificate from Germany
  | 'no_visa_needed'
  | 'scholarship'
  | 'early_bird' // discount date, not the final deadline
  | 'other'; // see note

export interface Deadline {
  intake: Intake;
  group: ApplicantGroup;
  limited_to: DeadlineLimit | null;
  opens_md: MonthDay | null;
  opens_date: IsoDate | null;
  closes_md: MonthDay;
  /** Set only when the page itself gives the year. It may be in the past. */
  closes_date: IsoDate | null;
  /** "stated": the page gives the year. "expected": only a yearly day and month is known. */
  basis: 'stated' | 'expected';
  /**
   * Only for a one-time date in closes_date, such as an extension: the usual day in other years.
   * Null: the usual day is not known, so no date may be expected once closes_date has passed.
   */
  later_years_md?: MonthDay | null;
  /**
   * The start term that closes_date belongs to, if the page names it. Always null without closes_date.
   * Use startTermOf() in terms.ts to get a start term for every deadline.
   */
  start_term: StartTerm | null;
  /** "HH:MM", only when it differs from DEFAULT_CLOSING_TIME. */
  closes_time?: string;
  /** IANA name, only when it differs from DEFAULT_TIME_ZONE. */
  time_zone?: string;
  note: string | null;
  source_url: string | null;
  confidence: Confidence;
}

/** Used for tuition, semester contribution and application fee. */
export interface Fee {
  group: ApplicantGroup;
  /** Tuition and contribution: EUR per SEMESTER. Application fee: EUR once. Null = unknown, 0 = an official page says free. */
  amount_eur: number | null;
  /** First and last start term the amount applies to, both included. Null = no limit known. */
  valid_from: StartTerm | null;
  valid_to: StartTerm | null;
  note: string | null;
  source_url: string | null;
  confidence: Confidence;
}

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'B2+' | 'C1' | 'C2';

export type ApplicationRoute =
  | 'Uni portal without VPD'
  | 'VPD + Uni own portal'
  | 'Uni-assist'
  | 'Uni-assist + VPD'
  | 'Uni portal + conditional uni-assist';

export type VpdStatus = 'Yes' | 'No' | 'Conditional';

export type Category =
  | 'Computer Science'
  | 'Artificial Intelligence and Machine Learning'
  | 'Data Science and Analytics'
  | 'Cybersecurity'
  | 'Software Engineering and Web'
  | 'Information Systems and Business Informatics'
  | 'Human-Computer Interaction, Media and Games'
  | 'Computer Engineering and Embedded Systems'
  | 'Robotics and Autonomous Systems'
  | 'Bio-, Health and Geoinformatics';

export type ProgramGroup = 'core' | 'related' | 'review';

/** Two checks or two official pages disagree and a person has to decide. */
export interface Conflict {
  /** For example "gre", "deadlines.winter.non_eu" (closing) or "deadlines.winter.all.opens" (opening). */
  field: string;
  options: { value: unknown; source_url: string | null }[];
  note: string | null;
}

export type ReviewProposal = 'keep' | 'relabel' | 'remove';

/** Programs that may not fit the app. A person decides; until then nothing is removed. */
export interface Review {
  proposal: ReviewProposal;
  /** Null: no second opinion was asked for. */
  second_opinion: ReviewProposal | null;
  reason: string;
  /** How much of the program is computing, as worded by the review. */
  cs_share: string | null;
  source_url: string | null;
}

/** Texts from the old app. No recent check confirms any of them. */
export interface OldData {
  portal_name: string | null;
  daad_url: string | null;
  contact_email: string | null;
  qs_rank: string | null;
  the_rank: string | null;
  academic_requirements: string | null;
  english_details: string | null;
  gpa_type: 'Fixed cutoff' | 'Points / Aptitude' | 'No fixed min' | 'Check site' | null;
  gpa_flexibility: 'strict' | 'alternative_route' | 'tiered' | null;
  min_gpa_direct: number | null;
  gpa_details: string | null;
  vpd_details: string | null;
  restriction_details: string | null;
  interview_details: string | null;
  tuition_label: string | null;
  /** Only where the check found no deadline but the old data had one. */
  deadline: IsoDate | null;
}

export interface Program {
  /** Unchanged from the old data, so saved shortlists keep working. */
  id: number;
  name: string;
  track: string | null;
  university: string;
  cities: string[];
  degree: string;
  url: string;
  portal_url: string | null;
  still_offered: boolean;
  /** Null: no category fits, see review. */
  category: Category | null;
  extra_categories: Category[];
  group: ProgramGroup | null;
  /** Only on programs that a person still has to decide on. */
  review?: Review;
  last_checked: IsoDate;

  /** Empty = the university publishes no date. */
  deadlines: Deadline[];
  tuition: Fee[];
  semester_contribution: Fee[];
  application_fee: Fee[];

  intakes: Fact<Intake[]>;
  duration_semesters: Fact<number>;
  ects: Fact<number>;
  /** As worded by the check, for example "German or English". */
  languages: Fact<string>;
  english_level: Fact<CefrLevel>;
  ielts: Fact<number>;
  /** "none" = an official page says no German is needed. */
  german_level: Fact<CefrLevel | 'none'>;
  /** German scale: 1.0 is best, 4.0 is a pass. */
  min_gpa: Fact<number>;
  gpa_note: Fact<string>;
  /** How the grade counts where no fixed limit is known (min_gpa is then null). */
  grade_rule: Fact<'Points' | 'No minimum'>;
  /** Accepted proof of English with scores. */
  english_proof: Fact<string>;
  subject_credits: Fact<string>;
  gre: Fact<'Not required' | 'Conditional' | 'Required'>;
  restricted: Fact<'NC' | 'No-NC'>;
  interview: Fact<'None' | 'Interview' | 'Written / Online test' | 'Test + Interview'>;

  /** Route and VPD as found for non-EU applicants. */
  route: Fact<ApplicationRoute>;
  route_note: Fact<string>;
  vpd: Fact<VpdStatus>;
  /** The same for EU applicants. Null = not checked separately: show "Needs checking". */
  route_eu: Fact<ApplicationRoute>;
  vpd_eu: Fact<VpdStatus>;

  /** Where to apply: the address, with the name of the portal as its note. */
  portal: Fact<string>;
  /** E-mail address for questions about applying. */
  contact: Fact<string>;
  /** World ranks of the edition 2027. Null as a rank: not in the ranking. Null as a whole: not checked. */
  ranks: { qs: string | null; the: string | null; qs_url: string | null; the_url: string | null } | null;

  sources: string[];
  notes: string | null;
  conflicts: Conflict[];
  old_data: OldData;
}

export interface ProgramsFile {
  format_version: 1;
  /** Date of the latest check used. */
  checked_on: IsoDate;
  /** Repository commit the check started from. */
  source_commit: string;
  programs: Program[];
}
