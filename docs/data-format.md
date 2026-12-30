# Program data format

`data/programs.json` holds every program. The TypeScript types are in `src/data/schema.ts`. Do not edit the file by hand while the checks are still running: `scripts/convert-data.mjs` builds it.

## Rules

1. **`null` means unknown.** Show "Unknown", or "Needs checking" for a rule of the student's group. For interview, GRE, NC and VPD, `null` means that the official pages were read and do not say it: show "Not stated". The words are in `src/rules/text.ts`. Never replace it with a default.
2. **Every important value has a confidence.**
   - `checked_twice`: two independent checks of official pages agree, or they differed and a third reading confirmed one of them.
   - `checked_once`: read once on an official page, or official pages disagree and this is the earlier date.
   - `not_confirmed`: unknown, or carried over from the old data. Never show it as a fact. An old value that would calm a student ("None", "Not required", "No-NC") is dropped instead of being kept as `not_confirmed`.
3. **Sources.** `source_url` is the page a value was read on. If it is `null`, the page is one of those in the program's `sources`.
4. **Where to apply** is `portal` (address, with the name as its note), and `contact` is the e-mail address for applicants. `ranks` holds QS and THE 2027; `null` inside it means not ranked. `grade_rule` says how the grade counts where `min_gpa` is `null`.
5. **Old texts** are in `old_data`. No recent check confirms any of them.
6. **An interview or test that only some applicants get counts.** The value is then "Interview" or a test, and the note says who gets it. "None" needs a page that describes the whole selection or rules an interview out.
7. **A value can have a `note`.** Show it with the value, for example "A2 must be proven by the start of the fourth semester".

The file starts with `format_version`, `checked_on` and `source_commit`, followed by `programs`. A program's `id` never changes, because saved shortlists depend on it.

## Deadlines

There is one record for each date. An empty list means the university publishes no date.

- `closes_md` is the day and month and is always present. `closes_date` is added only when the page gives the year, and `basis` is then `stated`. Otherwise `basis` is `expected`.
- **Next closing date:** use `closes_date` if it has not passed. If it has passed or is missing, use the next `closes_md` in the calendar and label it "Expected".
- **Opening date:** use `opens_date`, or else the last `opens_md` before the closing date.
- `start_term` is the start that `closes_date` belongs to, if the page names it. It is always `null` without `closes_date`. To get a start term for every deadline, use `startTermOf(deadline, closingDate)` from `src/data/terms.ts` (see below).
- A deadline ends at 23:59 in Germany. `closes_time` and `time_zone` appear only when the university says otherwise.
- `later_years_md` appears only beside a one-time date, such as an extension. It is the usual day in other years. `null` means that no page gives the usual day, so the app expects no date after this one.
- `group` is `all`, `non_eu` or `eu`. A student matches `all` and their own group.
- Some pages split by where the degree was earned, not by nationality. The date for foreign degrees is then `all`, because most EU students also have a degree from home, and the date for German degrees is limited to `german_degree`.
- The note "Official pages disagree" marks the earlier of two dates. The details are in `conflicts`.
- `limited_to` marks dates that only some students can use, such as `german_degree`, `scholarship` or `early_bird`. **Never use these as a student's next deadline**; list them in the details with their note. One exception: `no_visa_needed` counts for EU students.

### What the app shows

`src/rules/` turns these records into what a student sees. Every screen uses it, and no other code compares dates with the clock. `deadlines.ts` picks the next deadline and its label, `fees.ts` the fee, `germanTime.ts` the time in Germany and `text.ts` the words.

- The **coming start** is the first winter (1 October) or summer (1 April) start that has not begun.
- **Closed** means that the next closing date is for a later start than the coming one. On 29 December 2026, a summer deadline of 30 November is closed for summer 2027. A winter deadline of 15 July is not closed, because it is for winter 2027/28.
- If the round for the later start has already opened, the label is "Open now", with that start beside it.
- With both intakes chosen, a program is closed only if no intake with dates is left.
- The Explorer hides closed programs behind "Show closed". It never hides one that may still be open, because official pages disagree or another intake has no published date.
- A closed deadline on which official pages disagree also names the other day while that day is still ahead.

### Start term

A fee depends on the start term, and most pages do not name one for a deadline. `startTermOf` uses the page's `start_term` if there is one. Otherwise:

| Intake | Closes | Start term |
| --- | --- | --- |
| winter | January to November of year Y | winter Y |
| winter | December of year Y | winter Y+1 |
| summer | January to April of year Y | summer Y |
| summer | May to December of year Y | summer Y+1 |

If the app shows a later year than the page (an expected date), the page's start term moves by the same number of years.

Exception: some early-bird and scholarship rounds for winter close in October or November of the year before. The rule gives a term one year too early for them. Three such records name their start term; the yearly early rounds do not. They are all in `limited_to`, so they are never a student's next deadline.

## Fees

`tuition`, `semester_contribution` and `application_fee` are lists of the same record. Tuition and contribution are in EUR **per semester** (the old data field `tuition` was per year). The application fee is paid once.

- Pick the record for the student's group (or `all`) whose `valid_from` and `valid_to` include their start term. Both ends are included, and `null` means no known limit.
- `0` means an official page says it is free. An unconfirmed 0 in the old data became `null`, with a note.
- A record with `amount_eur: null` and a start term means that a new fee is coming but not published. Do not show the old amount for that term.
- `semester_contribution` is the amount due every semester. The note names one-time extras for new students.
- Start terms are written `2027-summer` (SS 2027) and `2027-winter` (WS 2027/28). They sort correctly as text.

## Other fields

- `route` and `vpd` describe non-EU applicants. `route_eu` and `vpd_eu` are still unknown everywhere: show "Needs checking".
- `german_level` is `none` only when an official page says no German is needed.
- `category` is `null` when none fits. `group` is `core`, `related` or `review`.
- `review` is only on programs that may not fit the app. It holds the `proposal` (`keep`, `relabel` or `remove`), the `second_opinion` if there is one, the `reason`, the share of computing (`cs_share`) and the page. Nothing is removed until a person decides. `data/removed-programs.json` lists removed programs with the reason, and `data/merged-programs.json` leads the number of a merged entry to the one that stayed.
- `conflicts` lists what a person still has to decide, with all options. Until then a closing date is the earliest one, and every other value is `null`. Names such as `deadlines.winter.all.opens` are about the opening day only.

## Example

Shortened: `old_data` has more texts, and long links are cut.

```json
{
  "id": 3607,
  "name": "Informatics (Computer Science) (MSc)",
  "track": null,
  "university": "Technical University of Munich",
  "cities": ["Garching b. München"],
  "degree": "Master of Science",
  "url": "https://www.cit.tum.de/…/master-informatics/",
  "portal_url": "https://campus.tum.de/tumonline/",
  "still_offered": true,
  "category": "Computer Science",
  "extra_categories": [],
  "group": "core",
  "last_checked": "2026-12-29",
  "deadlines": [
    { "intake": "winter", "group": "all", "limited_to": null,
      "opens_md": "02-01", "opens_date": null, "closes_md": "05-31", "closes_date": null,
      "basis": "expected", "start_term": null,
      "note": "Recommended for visa applicants: apply by 31 March (compulsory 31 May)",
      "source_url": "https://www.tum.de/…/informatics-master-of-science-msc", "confidence": "checked_twice" }
  ],
  "tuition": [
    { "group": "non_eu", "amount_eur": 6000, "valid_from": null, "valid_to": "2027-summer",
      "note": null, "source_url": "https://www.tum.de/…", "confidence": "checked_twice" },
    { "group": "non_eu", "amount_eur": 6800, "valid_from": "2027-winter", "valid_to": null,
      "note": null, "source_url": "https://www.tum.de/…", "confidence": "checked_once" },
    { "group": "eu", "amount_eur": 0, "valid_from": null, "valid_to": null,
      "note": null, "source_url": "https://www.tum.de/…", "confidence": "checked_once" }
  ],
  "semester_contribution": [
    { "group": "all", "amount_eur": 97, "valid_from": null, "valid_to": null,
      "note": null, "source_url": null, "confidence": "checked_once" }
  ],
  "application_fee": [
    { "group": "non_eu", "amount_eur": 75, "valid_from": null, "valid_to": null,
      "note": null, "source_url": null, "confidence": "not_confirmed" },
    { "group": "eu", "amount_eur": null, "valid_from": null, "valid_to": null,
      "note": null, "source_url": null, "confidence": "not_confirmed" }
  ],
  "intakes": { "value": ["winter", "summer"], "confidence": "checked_twice", "source_url": null },
  "duration_semesters": { "value": 4, "confidence": "checked_twice", "source_url": null },
  "ects": { "value": 120, "confidence": "checked_twice", "source_url": null },
  "languages": { "value": "English", "confidence": "checked_twice", "source_url": null },
  "english_level": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "ielts": { "value": 6.5, "confidence": "not_confirmed", "source_url": null },
  "german_level": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "min_gpa": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "gpa_note": { "value": "GRE or GATE required for B.Sc. from …", "confidence": "checked_once", "source_url": null },
  "grade_rule": { "value": "Points", "confidence": "checked_twice", "source_url": "https://…" },
  "english_proof": { "value": "IELTS 6.5 or TOEFL iBT 88", "confidence": "checked_once", "source_url": "https://…" },
  "subject_credits": { "value": "…", "confidence": "checked_once", "source_url": "https://…" },
  "gre": { "value": "Conditional", "confidence": "checked_twice", "source_url": null },
  "restricted": { "value": "No-NC", "confidence": "checked_once", "source_url": null },
  "interview": { "value": "Interview", "confidence": "checked_twice", "source_url": "https://…", "note": "Only applicants with 65 to 74 points." },
  "route": { "value": "VPD + Uni own portal", "confidence": "not_confirmed", "source_url": null },
  "route_note": { "value": "VPD from uni-assist required if …", "confidence": "checked_once", "source_url": null },
  "vpd": { "value": "Conditional", "confidence": "checked_twice", "source_url": null },
  "route_eu": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "vpd_eu": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "sources": ["https://www.tum.de/…", "https://www.tum.de/en/studies/fees/tuition"],
  "notes": "Part-time study possible.",
  "conflicts": [],
  "old_data": { "portal_name": "TUMonline", "qs_rank": "25", "the_rank": "25" }
}
```

## Using and rebuilding the file

```ts
import data from '../../data/programs.json';
import type { ProgramsFile } from './schema';

const { programs } = data as ProgramsFile;
```

```sh
node scripts/convert-data.mjs --data <folder with the checks> --report <file>
```

The files that the folder must hold are listed at the top of the script. Decisions made by hand, such as which dates are limited, are in `scripts/convert-decisions.mjs`. `--report` is optional and writes counts, conflicts and all changes against the old data.
