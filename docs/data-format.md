# Program data format

`data/programs.json` holds every program. The TypeScript types are in `src/data/schema.ts`. Do not edit the file by hand while the checks are still running: `scripts/convert-data.mjs` builds it.

## Rules

1. **`null` means unknown.** Show "Not stated, check the program page". Never replace it with a default.
2. **Every important value has a confidence.**
   - `checked_twice`: two independent checks of official pages agree.
   - `checked_once`: read once on an official page.
   - `not_confirmed`: unknown, or carried over from the old data. Never show it as a fact.
3. **Sources.** `source_url` is the page a value was read on. If it is `null`, the page is one of those in the program's `sources`.
4. **Old texts** are in `old_data`. No recent check confirms any of them.

The file starts with `format_version`, `checked_on` and `source_commit`, followed by `programs`. A program's `id` never changes, because saved shortlists depend on it.

## Deadlines

There is one record for each date. An empty list means the university publishes no date.

- `closes_md` is the day and month and is always present. `closes_date` is added only when the page gives the year, and `basis` is then `stated`. Otherwise `basis` is `expected`.
- **Next closing date:** use `closes_date` if it has not passed. If it has passed or is missing, use the next `closes_md` in the calendar and label it "Expected".
- **Opening date:** use `opens_date`, or else the last `opens_md` before the closing date.
- A deadline ends at 23:59 in Germany. `closes_time` and `time_zone` appear only when the university says otherwise.
- `group` is `all`, `non_eu` or `eu`. A student matches `all` and their own group.
- `limited_to` marks dates that only some students can use, such as `german_degree`, `scholarship` or `early_bird`. **Never use these as a student's next deadline**; list them in the details with their note. One exception: `no_visa_needed` counts for EU students.

## Fees

`tuition`, `semester_contribution` and `application_fee` are lists of the same record. Tuition and contribution are in EUR **per semester** (the old data field `tuition` was per year). The application fee is paid once.

- Pick the record for the student's group (or `all`) whose `valid_from` and `valid_to` include their start term. Both ends are included, and `null` means no known limit.
- `0` means an official page says it is free. An unconfirmed 0 in the old data became `null`, with a note.
- Start terms are written `2027-summer` (SS 2027) and `2027-winter` (WS 2027/28). They sort correctly as text.

## Other fields

- `route` and `vpd` describe non-EU applicants. `route_eu` and `vpd_eu` are still unknown everywhere: show "Needs checking".
- `german_level` is `none` only when an official page says no German is needed.
- `category` and `group` (`core`, `related` or `review`) are `null` until categories are assigned.
- `conflicts` lists values on which two checks disagree, for a person to decide. The program keeps the first check's value until then.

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
  "category": null,
  "extra_categories": [],
  "group": null,
  "last_checked": "2026-12-29",
  "deadlines": [
    { "intake": "winter", "group": "all", "limited_to": null,
      "opens_md": "02-01", "opens_date": null, "closes_md": "05-31", "closes_date": null,
      "basis": "expected", "start_term": null,
      "note": "Recommended for visa applicants: apply by 31 March (compulsory 31 May)",
      "source_url": "https://www.tum.de/…/informatics-master-of-science-msc", "confidence": "checked_once" }
  ],
  "tuition": [
    { "group": "non_eu", "amount_eur": 6000, "valid_from": null, "valid_to": "2027-summer",
      "note": null, "source_url": "https://www.tum.de/…", "confidence": "checked_once" },
    { "group": "non_eu", "amount_eur": 6800, "valid_from": "2027-winter", "valid_to": null,
      "note": "TUM charges 4,600 or 6,800 EUR from winter 2027/28. …",
      "source_url": "https://www.tum.de/en/studies/fees/tuition", "confidence": "checked_once" },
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
  "intakes": { "value": ["winter", "summer"], "confidence": "checked_once", "source_url": null },
  "duration_semesters": { "value": 4, "confidence": "checked_once", "source_url": null },
  "ects": { "value": 120, "confidence": "checked_once", "source_url": null },
  "languages": { "value": "English", "confidence": "checked_once", "source_url": null },
  "english_level": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "ielts": { "value": 6.5, "confidence": "not_confirmed", "source_url": null },
  "german_level": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "min_gpa": { "value": null, "confidence": "not_confirmed", "source_url": null },
  "gpa_note": { "value": "GRE or GATE required for B.Sc. from …", "confidence": "checked_once", "source_url": null },
  "subject_credits": { "value": "…", "confidence": "not_confirmed", "source_url": null },
  "gre": { "value": "Conditional", "confidence": "checked_once", "source_url": null },
  "restricted": { "value": "No-NC", "confidence": "not_confirmed", "source_url": null },
  "interview": { "value": "Written / Online test", "confidence": "not_confirmed", "source_url": null },
  "route": { "value": "VPD + Uni own portal", "confidence": "not_confirmed", "source_url": null },
  "route_note": { "value": "VPD from uni-assist required if …", "confidence": "checked_once", "source_url": null },
  "vpd": { "value": "Conditional", "confidence": "checked_once", "source_url": null },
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
node scripts/convert-data.mjs --check first-check.json \
  --second second-check.json --categories categories.json --conflicts conflicts.json
```

Only `--check` is required. The other files are described at the top of the script.
