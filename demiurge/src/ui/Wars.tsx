import { useState } from 'react';
import { t } from '../engine/strings';
import type { ArmyRow } from '../inspect/army';
import type { WarView } from '../inspect/war';
import { kingdomRamp } from '../render/Palette';
import { Banner } from './Banner';
import { Button } from './Button';
import { useEngine } from './engine';
import { Why } from './Items';
import { tipProps } from './Tooltip';

/** Wars that are being fought; nothing in times of peace. */
export function Wars({ wars }: { wars: readonly WarView[] }) {
  if (wars.length === 0) return null;
  return (
    <section>
      <h3 className="panel-group">{t('wars.title')}</h3>
      <ul className="kingdoms-rows">
        {wars.map((war) => (
          <Entry key={war.id} war={war} />
        ))}
      </ul>
    </section>
  );
}

/** Both sides and how it stands; a click shows everything behind it. */
function Entry({ war }: { war: WarView }) {
  const [open, setOpen] = useState(false);
  const { sides, standing, score } = war;
  const [a, b] = [sides[0][0], sides[1][0]];
  if (!a || !b) return null;
  return (
    <li className="war">
      <Button
        className="kingdoms-row war-row"
        selected={open}
        tip={{ title: t(open ? 'wars.hide' : 'wars.show'), desc: t('wars.show.desc') }}
        onClick={() => setOpen(!open)}
      >
        <Banner color={a.color} />
        <span className="kingdoms-names">
          <span className="war-name">{t('wars.row', { a: a.name, b: b.name })}</span>
          <span className="kingdoms-note">{war.note}</span>
          <span
            className="war-bar"
            style={{ background: kingdomRamp(b.color - 1).hex[2] }}
            {...tipProps({ title: `${standing.label}: ${standing.sum}`, items: standing.items })}
          >
            <span style={{ background: kingdomRamp(a.color - 1).hex[2], transform: `scaleX(${(0.5 + score / 200).toFixed(3)})` }} />
          </span>
        </span>
        <Banner color={b.color} />
      </Button>
      {open && (
        <div className="relation-why">
          {sides.map(
            ([first, ...others]) =>
              others.length > 0 && (
                <p key={first.id} className="kingdoms-note">
                  {`${first.name}: ${t('wars.help', { names: others.map(({ name }) => name).join(', ') })}`}
                </p>
              ),
          )}
          <Why of={standing} />
          <div>
            <p className="why-head">{t('wars.treaty')}</p>
            {war.treaty.map((line) => (
              <p key={line} className="kingdoms-note">
                {line}
              </p>
            ))}
          </div>
          {war.moods.map((of) => (
            <Why key={of.label} of={of} />
          ))}
        </div>
      )}
    </li>
  );
}

/** Armies in the field; a click goes to their general. */
export function Armies({ armies }: { armies: readonly ArmyRow[] }) {
  const { cmd } = useEngine();
  if (armies.length === 0) return null;
  return (
    <section>
      <h3 className="panel-group">{t('armies.title')}</h3>
      <ul className="kingdoms-rows">
        {armies.map(({ id, title, note, morale }) => (
          <li key={id}>
            <Button className="kingdoms-row kingdoms-city" tip={{ title: t('armies.tip'), desc: morale.label, items: morale.items }} onClick={() => cmd.visitArmy(id)}>
              <span className="kingdoms-name">{title}</span>
              <span className="kingdoms-note">{note}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
