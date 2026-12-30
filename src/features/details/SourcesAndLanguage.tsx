import { NOT_STATED, UNKNOWN, confidenceText, dateText } from '../../rules/text';
import type { Program } from '../../types';

const heading = 'text-xs font-semibold text-[#526075] dark:text-[#96A5BA]';
const text = 'mt-0.5 text-[#101828] dark:text-[#EEF2F7]';
const link = 'font-semibold text-[#1E40AF] hover:underline dark:text-[#7DA8FF]';

/** "www.tum.de/en/studies/fees" for a link. */
function pageName(address: string): string {
  const { hostname, pathname } = new URL(address);
  return hostname.replace(/^www\./, '') + pathname.replace(/\/$/, '');
}

/** The languages, the subject, and the pages that were read, in the details. */
export function SourcesAndLanguage({ program: { record } }: { program: Program }) {
  const { german_level: german, languages, category, extra_categories: extra, sources } = record;
  const level = german.value === 'none' ? 'No German needed' : german.value;

  return (
    <>
      <div>
        <h3 className={heading}>German level needed</h3>
        <p className={text}>
          {level === null ? `${NOT_STATED}. Ask the university.` : `${level} · ${confidenceText[german.confidence]}`}
          {german.note && ` · ${german.note}`}
          {german.source_url && (
            <>
              {' · '}
              <a href={german.source_url} target="_blank" rel="noopener noreferrer" className={link}>Source page</a>
            </>
          )}
        </p>
      </div>
      <div>
        <h3 className={heading}>Teaching language</h3>
        <p className={text}>
          {languages.value ?? UNKNOWN}
          {languages.value && ` · ${confidenceText[languages.confidence]}`}
        </p>
      </div>
      <div>
        <h3 className={heading}>Subject</h3>
        <p className={text}>
          {category ? [category, ...extra].join(', ') : 'Other or related subject'}
          {category && record.group === 'related' && ' (related program)'}
        </p>
      </div>
      <div>
        <h3 className={heading}>Sources, checked on {dateText(record.last_checked)}</h3>
        <ul className="mt-0.5 space-y-0.5 text-xs">
          {sources.map((source) => (
            <li key={source}>
              <a href={source} target="_blank" rel="noopener noreferrer" className={`${link} break-all`}>
                {pageName(source)}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-[#526075] dark:text-[#96A5BA]">
          Values marked “not confirmed” come from older data. The check did not confirm them on these pages.
        </p>
      </div>
    </>
  );
}
