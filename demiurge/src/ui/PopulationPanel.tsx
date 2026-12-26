import { useMemo } from 'react';
import { FIRST_RACE, HOTKEYS, UNDEAD } from '../engine/config';
import type { SpeciesRow } from '../engine/snapshot';
import { t } from '../engine/strings';
import { DEFS } from '../sim/Kinds';
import { Button, IconButton } from './Button';
import { Counter } from './Counter';
import { useEngine, useSlice } from './engine';
import { Icon } from './Icon';
import { usePresence } from './usePresence';

const LINE_W = 128;
const LINE_H = 28;
/** Peoples first, then the animals. */
const ORDER = DEFS.map((_, k) => (k + FIRST_RACE) % DEFS.length);

/** Who lives in this world, and how they fared over the last hundred years. */
export function PopulationPanel() {
  const { populationOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(populationOpen);
  const population = useSlice('population');
  const { cmd } = useEngine();
  if (!mounted || !population) return null;
  return (
    <aside className="panel panel-major population" aria-label={t('population.title')} data-closing={closing || undefined}>
      <header className="panel-head">
        <h2 className="panel-title">{t('population.title')}</h2>
        <IconButton
          icon="close"
          tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.close.cap }}
          onClick={() => cmd.togglePopulation()}
        />
      </header>
      <ul className="population-rows">
        {ORDER.filter((k) => k !== UNDEAD || population.rows[k].peak > 0).map((k) => (
          <Row key={DEFS[k].key} species={k} row={population.rows[k]} />
        ))}
      </ul>
      <p className="population-foot">{t(population.years > 1 ? 'population.span' : 'population.young', { years: population.years })}</p>
    </aside>
  );
}

function Row({ species, row }: { species: number; row: SpeciesRow }) {
  const { key } = DEFS[species];
  const { cmd } = useEngine();
  const name = t(`species.${key}.many`);
  const { count, trend, history, peak, births, deaths } = row;
  const facts = t('population.facts', { peak: peak.toLocaleString('en'), births: births.toLocaleString('en'), deaths: deaths.toLocaleString('en') });
  return (
    <li>
      <Button
        className="population-row"
        tip={{ title: t(count > 0 ? 'population.visit' : peak > 0 ? 'population.gone' : 'population.never', { species: name }), desc: facts }}
        onClick={() => cmd.visitSpecies(species)}
      >
        <Icon id={key} />
        <span className="population-name">{name}</span>
        <Sparkline history={history} />
        <span className="population-count" data-none={(count === 0 && peak > 0) || undefined}>
          <Counter value={count} />
        </span>
        <Trend trend={trend} />
      </Button>
    </li>
  );
}

function Trend({ trend }: { trend: SpeciesRow['trend'] }) {
  const word = trend > 0 ? 'up' : trend < 0 ? 'down' : 'steady';
  return (
    <svg className="trend" data-trend={word} width="12" height="12" viewBox="0 0 6 6" role="img" aria-label={t(`population.trend.${word}`)}>
      {trend === 0 ? <path d="M1 2.5h4v1H1z" /> : <path d={trend > 0 ? 'M2 1h2v1h1v1h1v1H0V3h1V2h1z' : 'M0 2h6v1H5v1H4v1H2V4H1V3H0z'} />}
    </svg>
  );
}

/** One sample per season, zero at the bottom, so a dying species is seen to die. */
function Sparkline({ history }: { history: readonly number[] }) {
  const { line, area } = useMemo(() => {
    const top = Math.max(1, ...history);
    const step = history.length > 1 ? LINE_W / (history.length - 1) : 0;
    const points = history.map((n, i) => `${(i * step).toFixed(1)},${(LINE_H - 2 - (n / top) * (LINE_H - 4)).toFixed(1)}`);
    const path = `M${points.join('L')}`;
    return { line: path, area: `${path}L${LINE_W},${LINE_H}L0,${LINE_H}Z` };
  }, [history]);
  return (
    <svg className="sparkline" width={LINE_W} height={LINE_H} viewBox={`0 0 ${LINE_W} ${LINE_H}`} aria-hidden="true">
      {history.length > 1 && (
        <>
          <path className="sparkline-area" d={area} />
          <path className="sparkline-line" d={line} />
        </>
      )}
    </svg>
  );
}
