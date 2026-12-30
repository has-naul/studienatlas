// How applicants are selected: a page that says nothing must not look like "no interview" or "no GRE".
import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Program as ProgramRecord } from '../src/data/schema';
import { FactOrigin } from '../src/features/details/FactOrigin';
import { forStudent, programRecords } from '../src/utils/programs/data';
import { gradeText, ranksText } from '../src/utils/programs/format';
import { NOW } from './setup';

const base = programRecords[0];
const silent = { value: null, confidence: 'not_confirmed', source_url: null } as const;
const shown = (change: Partial<ProgramRecord>, group: 'eu' | 'non_eu' = 'non_eu') =>
  forStudent({ ...base, ...change }, { group, intake: 'all' }, new Date(NOW));

it('drops the old text when the pages say nothing', () => {
  const p = shown({ interview: silent, restricted: silent, vpd: silent });
  expect([p.exam_interview, p.exam_interview_detail, p.restriction_detail, p.vpd_detail]).toEqual([null, null, null, null]);
  expect(p.vpd_missing).toBe('Not stated');
  expect(shown({}, 'eu').vpd_missing).toBe('Needs checking');
});

it('shows the note of the check, and an old warning only as not confirmed', () => {
  const note = 'Only applicants with 65 to 74 points.';
  const checked = shown({ interview: { value: 'Interview', confidence: 'checked_twice', source_url: 'https://example.org', note } });
  expect(checked.exam_interview_detail).toBe(note);
  expect(checked.unconfirmed.has('exam')).toBe(false);
  const old = shown({
    interview: { value: 'Interview', confidence: 'not_confirmed', source_url: null },
    old_data: { ...base.old_data, interview_details: 'Interview possible' },
  });
  expect(old.exam_interview_detail).toBe('Interview possible');
  expect(old.unconfirmed.has('exam')).toBe(true);
});

it('does not put an old text beside a value that contradicts it', () => {
  const old_data = { ...base.old_data, restriction_details: 'No-NC (free admission)' };
  expect(shown({ old_data, restricted: { value: 'NC', confidence: 'checked_once', source_url: 'https://example.org' } }).restriction_detail).toBeNull();
  expect(shown({ old_data, restricted: { value: 'No-NC', confidence: 'checked_once', source_url: null } }).restriction_detail).toBe('No-NC (free admission)');
});

it('names the source only for a text that comes from the check', () => {
  const fact = { value: 'NC', confidence: 'checked_once', source_url: 'https://example.org/nc', note: 'Limited to 20 places.' } as const;
  const { rerender } = render(<FactOrigin fact={fact} text="Limited to 20 places." />);
  expect(screen.getByRole('link', { name: 'source' }).getAttribute('href')).toBe('https://example.org/nc');
  rerender(<FactOrigin fact={fact} text="NC (old text)" />);
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByText(/from older data, not confirmed/)).toBeTruthy();
});

it('has no unconfirmed "None", "Not required" or "No-NC" left in the data', () => {
  const { programs } = JSON.parse(readFileSync('data/programs.json', 'utf8')) as { programs: ProgramRecord[] };
  const calming = programs.flatMap((p) => [p.interview, p.gre, p.restricted, p.vpd])
    .filter((f) => f.confidence === 'not_confirmed' && ['None', 'Not required', 'No-NC', 'No'].includes(String(f.value)));
  expect(calming).toEqual([]);
});

const PAGE = 'https://example.org/page';
const checked = <T,>(value: T, note?: string) => ({ value, confidence: 'checked_once' as const, source_url: PAGE, ...(note && { note }) });

it('shows the checked grade rule, English proof, contact and ranks instead of the old data', () => {
  const p = shown({
    min_gpa: silent, grade_rule: checked('Points', '60 of 100 points needed'), english_proof: checked('IELTS 6.5', 'Or a degree in English'),
    contact: checked('new@example.org'), ranks: { qs: '=97', the: null, qs_url: PAGE, the_url: null }, subject_credits: checked('180 ECTS'),
  });
  expect(p).toMatchObject({
    gpa_type: 'Points / Aptitude', gpa_detail: '60 of 100 points needed', english_requirement_detail: 'IELTS 6.5. Or a degree in English',
    contact_email: 'new@example.org', academic_requirements: null,
  });
  expect(p.unconfirmed.has('gpa')).toBe(false);
  expect(ranksText(p)).toBe('=97 / Not ranked');
  expect(gradeText(shown({ min_gpa: silent, grade_rule: silent, gpa_note: silent }))).toBe('Not stated');
});

it('takes a short portal name from the note', () => {
  const name = (note: string, value = PAGE) => shown({ portal: checked(value, note) }).portal_name;
  expect(name('PRIMUSS; a VPD from uni-assist must be uploaded')).toBe('PRIMUSS');
  expect(name('uni-assist, for degrees from outside the EU', 'https://my.uni-assist.de/')).toBe('my.uni-assist');
  expect(name('Page that links the forms')).toBe('University portal');
});
