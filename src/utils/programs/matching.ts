import type { EligibilityResult, Program, StudentProfile } from '../../types';
import { formatEuro, intakeSeason, matchesIntake } from './format';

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
    if (p.gre == null) {
      softCheck = true;
      reasons.push('GRE rule unknown');
    } else if (p.gre === 'Required') {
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
    } else if (p.restricted == null) {
      softCheck = true;
      reasons.push('Admission restriction unknown');
    } else {
      hardFail = true;
      reasons.push('Admission restricted (NC)');
    }
  }

  if (profile.preferNoVpd) {
    totalChecked++;
    if (p.vpd_required === 'No') {
      passedCount++;
    } else if (p.vpd_required == null) {
      softCheck = true;
      reasons.push('VPD rule for your group needs checking');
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
