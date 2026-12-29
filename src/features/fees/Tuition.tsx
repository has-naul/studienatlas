import { NotConfirmed } from '../../components/NotConfirmed';
import { confidenceText, dateText, groupName, termText } from '../../rules/text';
import type { FeeResult } from '../../rules/fees';
import type { Program } from '../../types';
import { formatEuro } from '../../utils/programs';

const muted = 'block text-[10.5px] font-medium text-[#526075] dark:text-[#C3CFDF]';
const warning = 'block text-[10.5px] font-medium text-[#9A4D09] dark:text-[#FDE047]';

/** What must be read with the amount. */
function TuitionNotes({ program }: { program: Program }) {
  const { tuitionFee } = program;
  return (
    <>
      <NotConfirmed program={program} field="tuition" />
      {tuitionFee.newFeePending && <span className={warning}>New fee not published</span>}
      {usefulNote(tuitionFee) && !tuitionFee.newFeePending && (
        <span className={warning} title={usefulNote(tuitionFee)!}>See fee note</span>
      )}
    </>
  );
}

/** Notes that only name a semester say when the page was read, which helps nobody. */
export function usefulNote({ record }: FeeResult): string | null {
  const note = record?.note ?? null;
  return note && /^(SS|WS) \d{4}(\/\d{2})?$/.test(note) ? null : note;
}

/** Tuition in a table cell: per semester and per year. */
export function TableTuition({ program: p }: { program: Program }) {
  return (
    <>
      {p.tuition === 0 ? (
        <span className="inline-block rounded-md bg-[#E9F7EF] px-2 py-0.5 text-[11px] font-semibold text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]">
          Free (€0)
        </span>
      ) : p.tuition != null ? (
        <div>
          <div className="font-semibold text-[#101828] dark:text-[#F8FAFC]">
            {formatEuro(p.tuition_semester)}/sem
          </div>
          <div className="text-[11px] text-[#526075] dark:text-[#C3CFDF]">
            {formatEuro(p.tuition)}/yr
          </div>
        </div>
      ) : (
        'Unknown'
      )}
      <TuitionNotes program={p} />
    </>
  );
}

/** Tuition on a card: per semester. */
export function CardTuition({ program: p }: { program: Program }) {
  return (
    <>
      {p.tuition_semester ? `${formatEuro(p.tuition_semester)}/sem` : formatEuro(p.tuition_semester)}
      <TuitionNotes program={p} />
    </>
  );
}

/** Tuition in the details: per semester, with the start it is for. */
export function DetailsTuition({ program: p }: { program: Program }) {
  return (
    <>
      {formatEuro(p.tuition_semester)}
      <span className={muted}>for {termText(p.tuitionFee.term)} start</span>
      <TuitionNotes program={p} />
    </>
  );
}

function FeeLine({ name, fee, unit, program }: {
  name: string;
  fee: FeeResult;
  unit: string;
  program: Program;
}) {
  const { amount, confidence, record } = fee;
  const note = usefulNote(fee)?.replace(/^Old data: /, 'Older data, not confirmed: ');
  return (
    <li>
      <strong className="font-semibold">{name}:</strong>{' '}
      {amount ? `${formatEuro(amount)} ${unit}` : formatEuro(amount)}
      {amount !== null && ` · ${confidenceText[confidence]}`}
      {note && ` · ${note}`}
      {record?.source_url && (
        <>
          {' · '}
          <a
            href={record.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
          >
            Source page
          </a>
          {' · '}{dateText(program.record.last_checked)}
        </>
      )}
    </li>
  );
}

/** Tuition and semester contribution with their notes and sources, in the details. */
export function FeeDetails({ program }: { program: Program }) {
  const { tuitionFee, contribution } = program;
  return (
    <div>
      <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
        Fees for {groupName(program.group)} students, {termText(tuitionFee.term)} start
      </h3>
      <ul className="mt-0.5 space-y-0.5 text-[#101828] dark:text-[#EEF2F7]">
        <FeeLine name="Tuition" fee={tuitionFee} unit="per semester" program={program} />
        <FeeLine name="Semester contribution" fee={contribution} unit="per semester" program={program} />
      </ul>
    </div>
  );
}
