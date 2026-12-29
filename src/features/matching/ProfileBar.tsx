import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, SlidersHorizontal, X } from 'lucide-react';
import type { StudentProfile } from '../../types';
import { hasActiveProfile } from '../../utils/programs';

/** What is filled in, on one line. */
function profileSummary(profile: StudentProfile, canHide: boolean): string {
  const parts = [
    profile.germanGpa && `Grade ${profile.germanGpa}`,
    profile.ielts && `IELTS ${profile.ielts}`,
    profile.hasGre !== 'any' && (profile.hasGre === 'yes' ? 'GRE' : 'No GRE'),
    profile.maxTuition && `Up to €${Number(profile.maxTuition).toLocaleString('en')} / yr`,
    profile.intake !== 'all' && (profile.intake === 'winter' ? 'Winter' : 'Summer'),
    profile.preferNoNc && 'No NC',
    profile.preferNoVpd && 'No VPD',
    canHide && profile.eligibleOnly && 'Mismatches hidden',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Nothing filled in';
}

interface ProfileBarProps {
  profile: StudentProfile;
  onChange: (next: StudentProfile) => void;
  eligibleCount: number;
  checkCount: number;
  totalCount: number;
  open: boolean;
  onToggleOpen: () => void;
  /** False in the shortlist, which never hides a program. */
  canHide: boolean;
}

export function ProfileBar({
  profile,
  onChange,
  eligibleCount,
  checkCount,
  totalCount,
  open,
  onToggleOpen,
  canHide,
}: ProfileBarProps) {
  const active = hasActiveProfile(profile);
  // Phones start with the panel closed. `open` is for wider screens only.
  const [phoneOpen, setPhoneOpen] = useState(false);
  const missing = [
    !profile.germanGpa && 'German grade',
    !profile.ielts && 'IELTS',
    profile.hasGre === 'any' && 'GRE',
  ].filter(Boolean);

  const resetProfile = () =>
    onChange({
      germanGpa: '',
      ielts: '',
      hasGre: 'any',
      maxTuition: '',
      intake: 'all',
      preferNoNc: false,
      preferNoVpd: false,
      eligibleOnly: false,
    });

  return (
    <section
      aria-label="My eligibility profile"
      className="no-print mb-4 rounded-2xl border-2 border-[#17162E] bg-[#FFE14D] px-4 py-3.5 shadow-[4px_4px_0px_#17162E] dark:border-[#FACC15]/70 dark:bg-[#171A24] dark:shadow-lg dark:shadow-black/30"
    >
      <button
        type="button"
        aria-expanded={phoneOpen}
        onClick={() => setPhoneOpen((o) => !o)}
        className="flex w-full items-center gap-2 text-left text-[#17162E] dark:text-[#FDE047] sm:hidden"
      >
        <SlidersHorizontal className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="font-editorial block text-base font-extrabold">My profile</span>
          <span className="block truncate text-xs font-semibold text-[#17162E]/75 dark:text-[#C3CFDF]">
            {profileSummary(profile, canHide)}
          </span>
        </span>
        {phoneOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
      </button>

      <div className={`flex-wrap items-center justify-between gap-2 sm:flex ${phoneOpen && active ? 'mt-3 flex' : 'hidden'}`}>
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggleOpen}
          className="font-editorial hidden sm:inline-flex items-center gap-2 text-base font-extrabold text-[#17162E] dark:text-[#FDE047] hover:underline"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>My profile eligibility matcher</span>
          <span className="font-sans text-xs font-semibold text-[#17162E]/75 dark:text-[#C3CFDF]">
            {open ? '(hide)' : active ? profileSummary(profile, canHide)
              : '(set GPA, IELTS, GRE, or budget to highlight matching programs)'}
          </span>
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {active && (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E9F7EF] px-2.5 py-1 font-semibold text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7] tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {eligibleCount} match
                {checkCount > 0 ? ` · ${checkCount} check` : ''} / {totalCount}
              </span>
              {canHide && <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#17162E] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={profile.eligibleOnly}
                  onChange={(e) => onChange({ ...profile, eligibleOnly: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                />
                Hide mismatches
              </label>}
              <button
                type="button"
                onClick={resetProfile}
                className="inline-flex items-center gap-1 font-semibold text-[#17162E]/80 hover:text-[#17162E] dark:text-[#C3CFDF] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                Clear profile
              </button>
            </>
          )}
        </div>
      </div>

      {(open || phoneOpen) && (
        <div className={`${phoneOpen ? '' : 'max-sm:hidden'} ${open ? '' : 'sm:hidden'}`}>
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t-2 border-[#17162E]/20 pt-3 dark:border-[#2A3347] sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-7">
            <div className="min-w-0">
              <label className="grid min-w-0 content-start gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
                <span className="truncate">German GPA (optional)</span>
                <select
                  aria-describedby="grade-scale"
                  value={profile.germanGpa ?? ''}
                  onChange={(e) => onChange({ ...profile, germanGpa: e.target.value })}
                  className="h-9 w-full min-w-0 rounded-lg border-2 border-[#17162E] bg-white px-2.5 text-sm font-semibold text-[#17162E] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
                >
                  <option value="">Not set</option>
                  <option value="1.5">1.5 or better</option>
                  <option value="2.0">2.0</option>
                  <option value="2.3">2.3</option>
                  <option value="2.5">2.5</option>
                  <option value="2.7">2.7</option>
                  <option value="3.0">3.0</option>
                  <option value="3.5">3.5</option>
                </select>
              </label>
              <p id="grade-scale" className="mt-1 text-[11px] font-medium text-[#17162E] dark:text-[#C3CFDF]">
                1.0 is the best grade, 4.0 the lowest pass.
              </p>
            </div>

            <label className="grid min-w-0 content-start gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              <span className="truncate">Your IELTS score (optional)</span>
              <select
                value={profile.ielts}
                onChange={(e) => onChange({ ...profile, ielts: e.target.value })}
                className="h-9 w-full min-w-0 rounded-lg border-2 border-[#17162E] bg-white px-2.5 text-sm font-semibold text-[#17162E] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
              >
                <option value="">Not set</option>
                <option value="5.5">5.5</option>
                <option value="6.0">6.0</option>
                <option value="6.5">6.5</option>
                <option value="7.0">7.0</option>
                <option value="7.5">7.5+</option>
              </select>
            </label>

            <label className="grid min-w-0 content-start gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              <span className="truncate">GRE score (optional)</span>
              <select
                value={profile.hasGre}
                onChange={(e) =>
                  onChange({ ...profile, hasGre: e.target.value as StudentProfile['hasGre'] })
                }
                className="h-9 w-full min-w-0 rounded-lg border-2 border-[#17162E] bg-white px-2.5 text-sm font-semibold text-[#17162E] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
              >
                <option value="any">Not set</option>
                <option value="no">No GRE</option>
                <option value="yes">I have GRE</option>
              </select>
            </label>

            <label className="grid min-w-0 content-start gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              <span className="truncate">Max annual tuition / fees (optional)</span>
              <select
                value={profile.maxTuition}
                onChange={(e) => onChange({ ...profile, maxTuition: e.target.value })}
                className="h-9 w-full min-w-0 rounded-lg border-2 border-[#17162E] bg-white px-2.5 text-sm font-semibold text-[#17162E] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
              >
                <option value="">Any budget</option>
                <option value="0">€0</option>
                <option value="1500">Up to €1,500 / yr</option>
                <option value="3000">Up to €3,000 / yr</option>
                <option value="6000">Up to €6,000 / yr</option>
                <option value="12000">Up to €12,000 / yr</option>
              </select>
            </label>

            <label className="grid min-w-0 content-start gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              <span className="truncate">Target intake (optional)</span>
              <select
                value={profile.intake}
                onChange={(e) =>
                  onChange({ ...profile, intake: e.target.value as StudentProfile['intake'] })
                }
                className="h-9 w-full min-w-0 rounded-lg border-2 border-[#17162E] bg-white px-2.5 text-sm font-semibold text-[#17162E] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
              >
                <option value="all">Any intake</option>
                <option value="winter">Winter (Sep/Oct)</option>
                <option value="summer">Summer (Mar/Apr)</option>
              </select>
            </label>

            <div className="flex items-end pb-1.5 min-w-0">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#17162E] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={profile.preferNoNc}
                  onChange={(e) => onChange({ ...profile, preferNoNc: e.target.checked })}
                  className="h-4 w-4 shrink-0 rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                />
                <span>Prefer No-NC (optional)</span>
              </label>
            </div>

            <div className="flex items-end pb-1.5 min-w-0">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#17162E] dark:text-[#F8FAFC]">
                <input
                  type="checkbox"
                  checked={profile.preferNoVpd}
                  onChange={(e) => onChange({ ...profile, preferNoVpd: e.target.checked })}
                  className="h-4 w-4 shrink-0 rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                />
                <span>Prefer No VPD (optional)</span>
              </label>
            </div>
          </div>
          {active && missing.length > 0 && (
            <p className="mt-2 text-xs font-medium text-[#17162E] dark:text-[#C3CFDF]">
              Not set: {missing.join(', ')}. A program that asks for one of these shows it as unknown.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
