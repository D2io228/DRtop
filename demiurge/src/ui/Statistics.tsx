import { useState } from 'react';
import { CHART, SPANS, SPLITS } from '../engine/config';
import { t } from '../engine/strings';
import { shareOf, type Band, type StatsView, type Toll, type WarRow } from '../inspect/stats';
import { Banner } from './Banner';
import { Button } from './Button';
import { Chart, colorOf, peopleOf, WarLine } from './Chart';
import { useEngine } from './engine';
import { Sentence } from './Sentence';
import { tipProps } from './Tooltip';

/** How far to look back, and what to divide the people by. Both hold for everything below them. */
export function StatFilters({ of: { split, span } }: { of: StatsView }) {
  const { cmd } = useEngine();
  return (
    <>
      <div className="chronicle-group stats-choices stats-spans" role="group" aria-label={t('stats.span')}>
        {SPANS.map((years) => (
          <Button key={years} className="chronicle-choice" selected={span === years} tip={{ title: t(`stats.span.${years}`), desc: t(`stats.span.${years}.desc`) }} onClick={() => cmd.reader.setSpan(years)}>
            {t(`stats.span.${years}`)}
          </Button>
        ))}
      </div>
      <div className="chronicle-group stats-choices" role="group" aria-label={t('stats.split')}>
        {SPLITS.map((key) => (
          <Button key={key} className="chronicle-choice" selected={split === key} tip={{ title: t(`stats.split.${key}`), desc: t(`stats.split.${key}.desc`) }} onClick={() => cmd.reader.setSplit(key)}>
            {t(`stats.split.${key}`)}
          </Button>
        ))}
      </div>
    </>
  );
}

/** The history of the world in numbers. Pointing at a year shows how things stood then. */
export function Statistics({ of }: { of: StatsView }) {
  const [at, setAt] = useState<number | null>(null);
  const [hot, setHot] = useState<number | null>(null);
  if (of.bands.length === 0) return <p className="kingdoms-none">{t('chronicle.none.stats')}</p>;
  const column = at ?? CHART.columns - 1;
  const { when, age, people } = of.moments[column];
  return (
    <div className="inspector-body chronicle-body" key="stats">
      <Tiles of={of} />
      <section>
        <p className="stats-now">
          <strong>{peopleOf(people)}</strong>
          <span>{when}</span>
          <span className="stats-age">{age}</span>
        </p>
        <Chart of={of} at={at} onAt={setAt} hot={hot} onHot={setHot} />
        <Keys of={of} column={column} hot={hot} onHot={setHot} />
      </section>
      <section>
        <h3 className="panel-group">{t('stats.wars')}</h3>
        {of.wars.length === 0 ? <p className="stats-nothing">{t('stats.wars.none')}</p> : <WarLine wars={of.wars} at={at} onAt={setAt} />}
        {of.deadliest.length > 0 && <Deadliest rows={of.deadliest} />}
      </section>
      <section>
        <h3 className="panel-group">{t('stats.deaths')}</h3>
        {of.deaths.length === 0 ? <p className="stats-nothing">{t('stats.deaths.none')}</p> : <Deaths rows={of.deaths} />}
      </section>
    </div>
  );
}

function Tiles({ of: { tiles } }: { of: StatsView }) {
  return (
    <ul className="stats-tiles">
      {tiles.map(({ key, value, desc, items }) => {
        const label = t(key === 'people' ? 'stats.people' : `stats.tile.${key}`);
        return (
          <li key={key} {...tipProps({ title: label, desc, items })}>
            <span className="stats-label">{label}</span>
            <span className="stats-value">{value.toLocaleString('en')}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** What the layers are, in the same order, and how many people there were in the year that is read. */
function Keys({ of: { split, bands, moments }, column, hot, onHot }: { of: StatsView; column: number; hot: number | null; onHot: (band: number | null) => void }) {
  const { people } = moments[column];
  return (
    <ul className="stats-keys" onPointerLeave={() => onHot(null)}>
      {bands.toReversed().map((band) => {
        const n = band.values[column];
        return (
          <li key={band.id} data-hot={hot === band.id || undefined} data-none={n === 0 || undefined} onPointerEnter={() => onHot(band.id)}>
            <span className="legend-swatch" style={{ background: colorOf(split, band) }} />
            <KeyName band={band} />
            <span className="stats-count">{n.toLocaleString('en')}</span>
            <span className="stats-share">{n > 0 && shareOf(n, people)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function KeyName({ band: { name, to, gone } }: { band: Band }) {
  const { cmd } = useEngine();
  if (!to) return <span>{name}</span>;
  return (
    <Button className="person-link" tip={{ title: name, desc: t('stats.key.desc') }} onClick={() => cmd.reader.open(to)}>
      <span data-gone={gone || undefined}>{name}</span>
    </Button>
  );
}

function Deadliest({ rows }: { rows: readonly WarRow[] }) {
  return (
    <>
      <h4 className="stats-sub">{t('stats.war.most')}</h4>
      <ol className="stats-most">
        {rows.map(({ id, colors, spans, note }) => (
          <li key={id}>
            <span className="stats-flags">
              {colors.map((color, side) => (
                <Banner key={side} color={color} />
              ))}
            </span>
            <span className="chronicle-text">
              <Sentence spans={spans} />
              <span className="kingdoms-note stats-note">{note}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

function Deaths({ rows }: { rows: readonly Toll[] }) {
  return (
    <ol className="stats-deaths">
      {rows.map(({ key, label, n, part, why }) => (
        <li key={key} {...tipProps({ title: label, desc: why })}>
          <span>{label}</span>
          <span className="stats-bar" style={{ width: `${Math.max(1, part * 100).toFixed(1)}%` }} />
          <span className="stats-count">{n.toLocaleString('en')}</span>
        </li>
      ))}
    </ol>
  );
}
