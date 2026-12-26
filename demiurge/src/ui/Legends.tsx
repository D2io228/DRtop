import { CALLINGS, type Calling } from '../engine/config';
import type { ChronicleSlice } from '../engine/snapshot';
import { t } from '../engine/strings';
import type { LegendRow } from '../inspect/legends';
import type { PersonCard } from '../inspect/story';
import type { IconId } from '../render/icons';
import { Button, IconButton } from './Button';
import { useEngine } from './engine';
import { Portrait } from './Portrait';

const CALLING_ICONS: Record<Calling, IconId> = { crown: 'crown', sword: 'swords', faith: 'revelation', craft: 'hammer' };

/** Living or dead, and what they are known for. */
export function LegendFilters({ of: { lives, callings } }: { of: ChronicleSlice }) {
  const { cmd } = useEngine();
  return (
    <div className="chronicle-filters">
      <div className="chronicle-group" role="group" aria-label={t('legends.lives')}>
        {(['all', 'living', 'dead'] as const).map((id) => (
          <Button key={id} className="chronicle-choice" selected={lives === id} tip={{ title: t(`legends.${id}`), desc: t(`legends.${id}.desc`) }} onClick={() => cmd.reader.setLives(id)}>
            {t(`legends.${id}`)}
          </Button>
        ))}
      </div>
      <div className="chronicle-group chronicle-topics legends-callings" role="group" aria-label={t('legends.callings')}>
        {CALLINGS.map((calling) => {
          const on = callings.includes(calling);
          return (
            <IconButton
              key={calling}
              icon={CALLING_ICONS[calling]}
              selected={on}
              tip={{ title: t(on ? 'legends.calling.hide' : 'legends.calling.show', { calling: t(`legends.calling.${calling}`) }), desc: t(`legends.calling.${calling}.desc`) }}
              onClick={() => cmd.reader.toggleCalling(calling)}
            />
          );
        })}
      </div>
    </div>
  );
}

/** The notable people, the most famous first. */
export function LegendRows({ rows }: { rows: readonly LegendRow[] }) {
  const { cmd } = useEngine();
  return (
    <ul className="kingdoms-rows">
      {rows.map(({ id, name, likeness, who, fame, deed, gone }) => (
        <li key={id}>
          <Button className="kingdoms-row legends-row" tip={{ title: name, desc: t('chronicle.link.desc') }} onClick={() => cmd.reader.open({ to: 'person', id })}>
            <Portrait of={likeness} />
            <span className="kingdoms-names">
              <span className="legends-title">
                <span className="kingdoms-name" data-gone={gone || undefined}>{name}</span>
                <span className="legends-fame">{fame}</span>
              </span>
              <span className="kingdoms-note">{who}</span>
              <span className="kingdoms-note legends-deed">{deed}</span>
            </span>
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** The faces of a family; each of them has a story of its own. */
export function Family({ of: { family, more } }: { of: PersonCard }) {
  const { cmd } = useEngine();
  if (family.length === 0) return null;
  return (
    <section>
      <h3 className="panel-group">{t('story.family')}</h3>
      <ul className="legends-family">
        {family.map(({ id, role, name, likeness }) => (
          <li key={id}>
            <Button className="legends-face" tip={{ title: name, desc: t('chronicle.link.desc') }} onClick={() => cmd.reader.open({ to: 'person', id })}>
              <Portrait of={likeness} />
              <span className="legends-name">{name}</span>
              <span className="legends-role">{role}</span>
            </Button>
          </li>
        ))}
        {more > 0 && <li className="legends-more">{t('story.family.more', { n: more })}</li>}
      </ul>
    </section>
  );
}
