import { formatPaise } from '@fairshare/shared/money';
import { previewSplit } from '../lib/splitPreview.js';

/**
 * The shares exactly as the server will store them, recomputed on every keystroke with the
 * same computeShares the API runs. Paise that do not divide evenly are shown going to the
 * people who receive them, so nothing about the rounding is hidden.
 */
export function SplitPreview({ body, people }) {
  const { shares, issues } = previewSplit(body);
  const nameOf = new Map(people.map((person) => [person.id, person.name]));

  return (
    <section
      aria-labelledby="split-preview-heading"
      className="rounded-md border border-stone-200 bg-stone-50 p-4"
    >
      <h3 id="split-preview-heading" className="text-sm font-medium text-stone-700">
        Split preview
      </h3>
      {issues.length > 0 ? (
        <PreviewIssues issues={issues} nameOf={nameOf} splits={body.splits} />
      ) : (
        <PreviewShares shares={shares} nameOf={nameOf} amountPaise={body.amountPaise} />
      )}
    </section>
  );
}

function PreviewShares({ shares, nameOf, amountPaise }) {
  const roundedUp = shares.filter((share) => share.carriesRemainder);
  return (
    <>
      <ul className="mt-3 space-y-1 text-sm">
        {shares.map((share) => (
          <li key={share.user} className="flex justify-between gap-4">
            <span className="text-stone-700">{nameOf.get(share.user)}</span>
            <span className="font-medium text-stone-900 tabular-nums">
              {formatPaise(share.sharePaise)}
              {share.carriesRemainder ? (
                <span className="ml-2 text-xs font-normal text-teal-800">+1 paise</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-stone-200 pt-3 text-xs text-stone-600">
        {roundedUp.length > 0 ? `${remainderNote(roundedUp, nameOf, amountPaise)} ` : null}
        The shares add up to exactly {formatPaise(amountPaise)}.
      </p>
    </>
  );
}

function remainderNote(roundedUp, nameOf, amountPaise) {
  const names = roundedUp.map((share) => nameOf.get(share.user)).join(', ');
  const total = formatPaise(amountPaise);
  if (roundedUp.length === 1) {
    return `${total} does not divide exactly, so the leftover paise goes to ${names}.`;
  }
  return `${total} does not divide exactly, so ${roundedUp.length} leftover paise go one each to ${names}.`;
}

function PreviewIssues({ issues, nameOf, splits }) {
  if (issues[0].path[0] === 'amountPaise') {
    return <p className="mt-2 text-sm text-stone-600">Enter an amount to see how it splits.</p>;
  }
  return (
    <ul className="mt-2 space-y-1 text-sm text-red-700">
      {issues.map(({ path, message }) => (
        <li key={path.join('.')}>{describeIssue(path, message, nameOf, splits)}</li>
      ))}
    </ul>
  );
}

function describeIssue(path, message, nameOf, splits) {
  const [field, index] = path;
  if (field === 'splits' && index !== undefined) {
    return `${nameOf.get(splits[index].user)}: ${message}`;
  }
  return message;
}
