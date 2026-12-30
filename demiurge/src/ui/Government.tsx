import type { ReactNode } from 'react';
import { t, type StrKey } from '../engine/strings';
import type { InspectorRow } from '../inspect/model';
import type { GovernmentView } from '../inspect/politics';
import { Row } from './InspectorPanel';
import { Why } from './Items';

/** One part of what is known about a kingdom. */
export function Part({ title, rows, children }: { title: StrKey; rows: readonly InspectorRow[]; children?: ReactNode }) {
  return (
    <section>
      <h3 className="panel-group">{t(title)}</h3>
      <dl>
        {rows.map((row, k) => (
          <Row key={k} row={row} />
        ))}
      </dl>
      {children}
    </section>
  );
}

/** How a kingdom is ruled: who sits where, whose word counts, its laws, its chest, and what was asked for. */
export function Government({ view }: { view: GovernmentView }) {
  return (
    <>
      <Part title="kingdoms.government" rows={view.rule}>
        {view.standing.map((of) => (
          <Why key={of.label} of={of} />
        ))}
      </Part>
      <Part title="inspect.court" rows={view.court} />
      <section>
        <h3 className="panel-group">{t('kingdoms.estates')}</h3>
        {view.estates.map(({ row, mood }) => (
          <div key={row.label}>
            <dl>
              <Row row={row} />
            </dl>
            <Why of={mood} />
          </div>
        ))}
      </section>
      <Part title="kingdoms.laws" rows={view.laws} />
      <Part title="kingdoms.treasury" rows={view.chest}>
        <Why of={view.rate} />
      </Part>
      {view.votes.length > 0 && <Part title="kingdoms.votes" rows={view.votes} />}
    </>
  );
}
