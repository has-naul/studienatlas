import { UNKNOWN } from '../../rules/text';

/** The filter option for programs whose value is not known. NaN keeps it out of every amount comparison. */
const unknown = { value: 'unknown', label: UNKNOWN, upper: NaN };

export const tuitionBands = [
  { value: '0', label: '€0 per year', upper: 0 },
  { value: '1500', label: 'Over €0 to €1,500 per year', upper: 1500 },
  { value: '3000', label: 'Over €1,500 to €3,000 per year', upper: 3000 },
  { value: '6000', label: 'Over €3,000 to €6,000 per year', upper: 6000 },
  { value: '12000', label: 'Over €6,000 to €12,000 per year', upper: 12000 },
  { value: 'over12000', label: 'Over €12,000 per year', upper: Infinity },
  unknown,
];

export const feeBands = [
  { value: '0', label: 'Free (€0)', upper: 0 },
  { value: '75', label: 'Over €0 to €75', upper: 75 },
  { value: 'over75', label: 'Over €75 ', upper: Infinity },
  unknown,
];
