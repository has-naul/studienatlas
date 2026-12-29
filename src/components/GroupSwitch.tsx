import { useNow } from '../hooks/useNow';
import { germanMoment } from '../rules/germanTime';
import { dateText } from '../rules/text';
import type { StudentGroup } from '../rules/deadlines';

interface GroupSwitchProps {
  group: StudentGroup;
  onGroupChange: (group: StudentGroup) => void;
}

/** On its own, so that only the clock is drawn again every minute. */
function GermanClock() {
  const { date, time } = germanMoment(useNow());
  return (
    <div
      className="whitespace-nowrap text-right text-[11px] font-bold leading-tight text-[#17162E] tabular-nums max-[359px]:text-[10px] dark:text-[#F4F3FF]"
      title="Deadlines are judged by the time in Germany"
    >
      <span className="block font-semibold text-[#545270] dark:text-[#B9B7D3]">Germany</span>
      <time dateTime={`${date}T${time}`}>
        {dateText(date).slice(0, -5)}, {time}
      </time>
    </div>
  );
}

/** The applicant group, which changes deadlines, fees and route everywhere, and the time in Germany. */
export function GroupSwitch({ group, onGroupChange }: GroupSwitchProps) {
  return (
    <div className="flex shrink-0 items-center gap-2 max-[359px]:gap-1 min-[1360px]:gap-3">
      <GermanClock />
      <div
        role="group"
        aria-label="Your applicant group"
        className="inline-flex rounded-xl border-2 border-[#17162E] bg-white p-0.5 text-xs font-extrabold dark:border-[#7666EE] dark:bg-[#1C1A36]"
      >
        {([['non_eu', 'Non-EU'], ['eu', 'EU']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={group === value}
            onClick={() => onGroupChange(value)}
            className={`whitespace-nowrap rounded-lg px-2 py-1.5 max-[359px]:px-1.5 sm:px-2.5 ${
              group === value
                ? 'bg-[#5B4CE6] text-white'
                : 'text-[#17162E] hover:bg-[#F3F0FF] dark:text-[#F4F3FF] dark:hover:bg-[#2A2650]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
