import type { CSSProperties } from 'react';
import { t } from '../engine/strings';
import type { TreeRow } from '../inspect/model';
import { Icon } from './Icon';
import { Names } from './InspectorPanel';
import { tipProps } from './Tooltip';

/** A family from its founder on: whoever stands further to the right is a child of the one above. */
export function FamilyTree({ rows }: { rows: readonly TreeRow[] }) {
  return (
    <ul className="tree">
      {rows.map(({ depth, person, spouse, span, crowned, more }) => (
        <li key={person.id} style={{ '--depth': depth } as CSSProperties} data-gone={person.gone || undefined}>
          {crowned && (
            <span className="tree-crown" {...tipProps({ title: t('house.tree.ruled') })}>
              <Icon id="crown" />
            </span>
          )}
          <Names links={[person]} />
          {spouse && (
            <span className="tree-spouse">
              {'\u221e'} <Names links={[spouse]} />
            </span>
          )}
          <span className="tree-span">{span}</span>
          {more > 0 && <span className="tree-more">{more === 1 ? t('house.tree.more.one') : t('house.tree.more', { n: more })}</span>}
        </li>
      ))}
    </ul>
  );
}
