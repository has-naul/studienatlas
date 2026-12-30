import type { Fact } from '../../data/schema';
import { confidenceText } from '../../rules/text';

/** Beside a heading: how well the text below is checked, with a link to the page it was read on.
 * Give `text` where the text may also come from the old data. */
export function FactOrigin({ fact, text }: { fact: Fact<unknown>; text?: string }) {
  const isFromCheck = text === undefined || text === fact.note || text === fact.value;
  if (!isFromCheck || fact.confidence === 'not_confirmed' || !fact.source_url) {
    return <span className="font-normal"> (from older data, not confirmed)</span>;
  }
  return (
    <span className="font-normal">
      {' '}({confidenceText[fact.confidence].toLowerCase()},{' '}
      <a href={fact.source_url} target="_blank" rel="noopener noreferrer" className="underline">source</a>)
    </span>
  );
}
