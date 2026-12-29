import { useMemo } from 'react';
import type { Program, StudentProfile } from '../types';
import { evaluateEligibility, hasActiveProfile } from '../utils/programs';
import { useSavedState } from './useSavedData';

const DEFAULT_PROFILE: StudentProfile = {
  germanGpa: '',
  ielts: '',
  hasGre: 'any',
  maxTuition: '',
  intake: 'all',
  preferNoNc: false,
  preferNoVpd: false,
  eligibleOnly: false,
};

export function useProfile() {
  const [profile, setProfile] = useSavedState<StudentProfile>('profile', DEFAULT_PROFILE);
  return { profile, setProfile };
}

/** How many of the given programs match the profile, fully or with something to check. */
export function useMatchStats(programs: Program[], profile: StudentProfile) {
  return useMemo(() => {
    if (!hasActiveProfile(profile)) {
      return { eligible: 0, check: 0 };
    }
    let eligible = 0;
    let check = 0;
    for (const p of programs) {
      const r = evaluateEligibility(p, profile);
      if (r.status === 'eligible') eligible++;
      else if (r.status === 'check') check++;
    }
    return { eligible, check };
  }, [programs, profile]);
}
