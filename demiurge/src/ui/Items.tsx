import type { Breakdown, Item } from '../inspect/breakdown';
import type { Grounds } from '../inspect/grounds';

/** Everything that went into a number, line by line. */
export function Items({ items }: { items: readonly Item[] }) {
  return (
    <ul className="items">
      {items.map(({ label, points, good }) => (
        <li key={label}>
          <span>{label}</span>
          <span className="items-points" data-good={good}>
            {points}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A number under its question, and everything that went into it. */
export function Why({ of: { label, sum, tone, items } }: { of: Breakdown }) {
  return (
    <div className="why">
      <p className="why-head">
        <span>{label}</span>
        <Sum tone={tone}>{sum}</Sum>
      </p>
      <Items items={items} />
    </div>
  );
}

/** The answer to "Why?": all points, and what no number says. */
export function Answer({ of }: { of: Grounds }) {
  return (
    <div className="answer">
      {of.items.length > 0 && <Why of={of} />}
      {of.note !== '' && <p className="answer-note">{of.note}</p>}
    </div>
  );
}

/** "+12", in the color of what it means. */
export function Sum({ tone, children }: { tone: Breakdown['tone']; children: string }) {
  return (
    <span className="sum" data-tone={tone}>
      {children}
    </span>
  );
}
