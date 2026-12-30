// Decisions made by hand while reading the notes of the two checks (2026-12-29).
// scripts/convert-data.mjs uses them; everything else is decided by its rules.
// "Day" keys are: id, intake, group in the first check, closing day (and opening day where two
// records close on the same day).

/** Deadlines of the first check that not everyone in their group can use. */
export const LIMITED = {
  german_degree: [
    '6274 winter eu 08-01', '6274 summer eu 02-01', '3903 winter eu 09-15', '3799 winter eu 05-15',
    '3799 summer eu 11-15', '10332 winter eu 09-15', '9626 winter all 06-15 06-01', '11277 winter eu 08-01',
    '9043 summer eu 02-26', '9043 winter eu 08-21', '9042 summer eu 02-26', '9042 winter eu 08-21',
    '9046 summer eu 02-26', '9046 winter eu 08-21', '9061 winter eu 09-15', '4427 winter eu 07-15',
    '4427 summer eu 01-15', '4429 winter eu 07-15', '4429 summer eu 01-15', '5625 summer all 02-15',
    '5625 winter all 08-15', '5616 summer all 02-15', '5616 winter all 08-15', '8353 winter all 07-15',
    '8353 summer all 01-15', '4162 winter all 08-31', '11031 winter eu 05-15', '11031 winter eu 07-15',
    '7670 winter eu 07-15',
  ],
  no_visa_needed: ['8406 winter all 05-15', '8406 winter all 09-30'],
  scholarship: ['7169 winter non_eu 01-15', '7169 winter eu 02-15', '11188 winter all 01-07'],
  early_bird: ['7169 winter all 12-01'],
  // German residence permit; advanced entry; one track; one-off date; only if places remain; on request
  other: [
    '4632 winter all 09-15', '4632 summer all 03-31', '11006 summer non_eu 11-01', '11006 summer eu 01-15',
    '10470 summer all 01-15', '3799 summer eu 12-15', '4634 summer all 01-15', '9001 winter all 07-15',
    '9001 summer all 01-15', '9673 summer eu 12-15', '11240 summer all 03-19',
  ],
};

/**
 * These pages split by where the degree was earned, not by nationality. The date for foreign
 * degrees therefore also counts for EU citizens, who normally have a degree from home.
 */
export const SPLIT_BY_DEGREE = [
  6274, 3903, 3799, 10332, 9043, 9042, 9046, 9061, 4427, 4429, 11031, 7670, 11277,
];

/** Closing times other than 23:59 in Germany. Etc/GMT-2 is the IANA name for UTC+2. */
export const CLOSING_TIMES = {
  '10527 winter 01-05': { closes_time: '15:00', time_zone: 'Etc/GMT-2' },
  '11188 winter 01-07': { closes_time: '18:00' },
};

/** The page names the start, but neither check wrote it into start_term. */
export const START_TERMS = {
  '4842 winter 2026-10-31': '2027-winter',
  '6963 winter 2026-10-15': '2027-winter',
  '11000 winter 2026-11-15': '2027-winter',
};

/**
 * Unsettled deadlines where the earliest open date is not simply the earliest date of the two checks.
 * closes_md:  an earlier date that only the third reading found.
 * limits:     dates of the two checks that are not open to everyone.
 * limited_to: for the date that is kept.
 * note:       replaces "Official pages disagree".
 */
export const UNSETTLED = {
  '4486 deadlines.winter.eu': { closes_md: '04-30', limits: { '08-31': 'german_degree' } },
  '11105 deadlines.winter.eu': { closes_md: '04-30', limits: { '09-15': 'german_degree' } },
  '11105 deadlines.summer.eu': { closes_md: '10-31', limits: { '03-15': 'german_degree' } },
  '10362 deadlines.summer.non_eu': {
    limited_to: 'no_visa_needed',
    note: 'Official pages disagree. The university says this part-time online program gives no right to a study visa.',
  },
  '6445 deadlines.winter.non_eu': {
    note: 'Needs confirmation: only a university-wide page with older dates gives this day. Winter start only for the 3-semester variant.',
  },
};

/** Settled values that do not fit the format as worded. A note keeps the rest of the meaning. */
export const REWORDED = {
  '11013 english_level': { value: 'C1', note: 'C1 for speaking and writing, C2 for listening and reading (IELTS 7.5 or TOEFL 105).' },
  '6119 english_level': { value: 'B2', note: 'The page writes "B2/C1", with IELTS 6.5 or TOEFL 79 as the minimum.' },
  '9813 german_required': { value: 'C1', note: 'DSH-2 (about C1), needed by enrolment.' },
  '9894 german_required': { value: 'none', note: 'Not needed to apply. A2 must be proven by the start of the fourth semester.' },
  '9892 german_required': { value: 'none', note: 'Not needed to apply. A2 must be proven by the start of the fourth semester.' },
  '6119 german_required': { value: 'C1', note: 'Only with a biology, chemistry or computer science background. Not needed with a bioinformatics bachelor.' },
  '6104 german_required': { value: 'C1', note: 'Only with a medicine or computer science background. Not needed with a medical informatics bachelor.' },
  '9012 duration_semesters': { value: 3, note: '3 semesters after a 210 ECTS bachelor, 4 semesters after a 180 ECTS bachelor.' },
  '9012 ects': { value: 90, note: '90 ECTS after a 210 ECTS bachelor, 120 ECTS after a 180 ECTS bachelor.' },
};

/** The checks differ on the intakes, but the settled deadlines or both notes answer it. */
export const INTAKES = {
  5378: { value: ['summer'], confidence: 'checked_twice', note: 'Cham campus. The winter start is a separate program in Deggendorf.' },
  6304: { value: ['winter', 'summer'], confidence: 'checked_once', note: 'The program page lists only a winter start; the summer dates are the university-wide ones.' },
  9012: { value: ['winter'], confidence: 'checked_once', note: 'Everyone applies for winter, but a place may be offered for the following summer.' },
  9666: { value: ['winter'], confidence: 'checked_once', note: 'A summer start is possible only after applying and being admitted in the winter round.' },
};

export const FEE_NOTES = {
  '8324 application_fee': 'The university charges nothing. Foreign degrees need a VPD from uni-assist, which costs 75 EUR.',
  '6937 application_fee': 'The university charges nothing. Uni-assist charges 75 EUR for the VPD.',
};

/** The settled list for universities was read from an older page than the one for these programs. */
export const NEWER_CONTRIBUTION = { 5351: '2027-summer', 6304: '2027-summer' };

export const CONTRIBUTION_NOTES = {
  8406: 'About 300 EUR on the program page. A presentation of the program names 376.80 to 381.80 EUR.',
  7856: 'Added up from the basic fee and the semester ticket.',
  3667: 'Added up from the basic fee and the semester ticket.',
  6924: 'New students pay 10 EUR more once.',
  4384: 'New students pay 10 EUR more once.',
  6445: 'New students pay 24 EUR more once.',
  5351: 'New students pay more once for the student card.',
  6304: 'New students pay more once for the student card.',
};

/** SRH: the present fee holds only for admission by 10 January 2027. */
export const SRH_PROGRAMS = [3981, 4886, 9077, 9691];

/**
 * Dates (for EU citizens, or for everyone in EARLIER_FOR_ALL) where another official page gives an earlier day. The earlier day is shown, so that
 * nobody misses a deadline, and both days are listed as a conflict for a person to settle.
 * Key: id, intake. Value: [day shown, later day, why, page with the earlier day if recorded].
 */
const RPTU = 'The general RPTU page gives the earlier day for foreign certificates.';
const RWTH = "RWTH's page for applicants with a German degree says 5 January, the other page 15 January.";
const RWTH_PAGE = 'https://www.rwth-aachen.de/cms/root/studium/vor-dem-studium/bewerbung-um-einen-studienplatz/~dedx/master-bewerbung?lidx=1';
const TRIER = 'The page on English-taught masters has an undated table with the earlier day; the dated list gives the later one.';
const DRESDEN = 'The page gives 15 July in its table and 15 June in its text for EU applicants.';
export const EARLIER_FOR_ALL = ['3841 winter'];
const HKA = 'The January 2026 application form of the earlier Geomatics program gives the earlier day for EU citizens.';
export const EARLIER_EU = {
  '3841 winter': ['07-15', '08-15', 'The international office of RPTU gives 15 July for distance programs; the program page gives 15 August.'],
  '11100 winter': ['06-15', '07-15', HKA], '11100 summer': ['12-15', '01-15', HKA],
  '5351 winter': ['07-15', '09-15', TRIER], '5351 summer': ['01-15', '03-15', TRIER],
  '6304 winter': ['07-15', '09-15', TRIER], '6304 summer': ['01-15', '03-15', TRIER],
  '9040 winter': ['03-01', '07-15', 'The central TUHH page gives 1 March for all international programs; the program page gives 15 July for EU applicants.'],
  '10354 winter': ['05-31', '07-15', 'The faculty page applies the earlier day to everyone with a foreign school-leaving certificate.'],
  '10354 summer': ['11-30', '01-15', 'The faculty page applies the earlier day to everyone with a foreign school-leaving certificate.'],
  '3629 winter': ['07-15', '09-15', RPTU], '3629 summer': ['01-15', '03-15', RPTU],
  '8911 winter': ['06-15', '07-15', DRESDEN], '11051 winter': ['06-15', '07-15', DRESDEN],
  '6318 summer': ['01-05', '01-15', RWTH, RWTH_PAGE], '10388 summer': ['01-05', '01-15', RWTH, RWTH_PAGE],
  '5226 summer': ['01-05', '01-15', RWTH, RWTH_PAGE], '7636 summer': ['01-05', '01-15', RWTH, RWTH_PAGE],
  '8518 summer': ['11-30', '01-15', 'The program page gives 30 November for everyone; the university table gives 15 January with an EU degree.'],
  '8336 summer': ['03-30', '03-31', 'The English program page says 30 March, the German one 31 March.'],
};

/** LMU: the fee page says no tuition; the press reports a fee for non-EU students from winter 2027/28. */
export const LMU_PROGRAMS = [4104, 4415];
/** SRH programs without the notice on their own page; the change on the other SRH pages may apply. */
export const SRH_MAYBE = [10502, 6362];
export const TUITION_NOTES = { '5576 eu': 'EU students pay a service fee of 150 EUR per semester instead of tuition.' };

/** Semester contributions that a page already announces for winter 2027/28. */
const DEGGENDORF = [9024, 9841, 7691, 5378, 4870, 7124, 4600, 7744, 6399, 9838];
export const COMING_CONTRIBUTION = {
  9016: 159.52, 4728: 192, ...Object.fromEntries(DEGGENDORF.map((id) => [id, 92])),
};

/**
 * 5 January 2027 is a one-time opening after an outage. It is expected, not confirmed, and no yearly day.
 * Value: a sentence for the note, or null if the note already says it.
 */
export const ONE_TIME_OPENING = {
  '5351 summer non_eu': null,
  '6304 summer non_eu': null,
  '6304 summer eu': 'In summer 2027 the portal is expected to open on 5 January after an outage. Usually it opens on 15 December.',
};

/** Programs that are not computing, with the reason in `review`. Hasnaul approved the removal on 29 December 2026. */
export const REMOVED = ['4617', '9813', '11016', '4507', '10395', '6527', '6257', '11293'];

/**
 * One-time dates, such as an extension. Value: the usual day in other years, or null if no page gives it.
 * TU Dortmund: "Friday before lectures start" is another day each year.
 */
export const ONE_TIME = {
  '5351 summer 2027-01-31': '01-15', '6304 summer 2027-01-31': '01-15', '4258 summer 2027-01-22': '01-15',
  '8951 winter 2027-10-08': null, '8951 summer 2027-04-02': null, '7852 summer 2026-12-15': null,
};

/** One program at two sites that was listed twice: the entry that goes, and the one that stays. Approved by Hasnaul on 29 December 2026. */
export const MERGED = { 9954: '9953' };

/** Borderline programs that stay as related. Approved by Hasnaul on 29 December 2026. */
export const KEPT_AS_RELATED = ['7944', '8406', '8911', '11051', '3613', '4415', '11087', '4162', '11284', '5206', '8336'];

/** Corrections to the check of 30 December 2026, where its second reading left the value open. */
const PASSAU_EXAM = {
  value: 'Written / Online test',
  detail: 'Only in individual cases: the board may ask an applicant for additional exams. The rules do not say in which form.',
};
export const SELECTION_FIXES = {
  '4455 interview': PASSAU_EXAM,
  '5367 interview': PASSAU_EXAM,
  '7784 interview': PASSAU_EXAM,
};

/** SRH: its pages say that applications are open all year. The portal names a last day for each start. */
export const SRH_DEADLINES = {
  ids: [3981, 4886, 6362, 9077, 9691, 10502],
  note: 'You can apply all year; this is the last day that the portal names. If you need a visa, SRH advises to apply at least four months before the start.',
};
/** The page names another city than the old data. */
export const CITIES = { 4886: ['Heidelberg'] };
/** Heilbronn: only the recognition of the degree through Konstanz is stated as free, not the application. */
export const HEILBRONN_FEE = {
  ids: [3960, 10372, 10374],
  note: 'Recognition of a foreign degree is free through Studienkolleg Konstanz and costs 75 EUR through uni-assist. No page names an application fee.',
};
