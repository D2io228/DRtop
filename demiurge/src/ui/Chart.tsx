import { useMemo, type KeyboardEvent, type PointerEvent } from 'react';
import { CHART, type SplitKey } from '../engine/config';
import { t } from '../engine/strings';
import { NONE, REST, type Band, type StatsView, type WarBar } from '../inspect/stats';
import { bannerOf, cultureColor } from '../render/MindMap';
import { kingdomRamp } from '../render/Palette';
import { bandAt, layersOf } from './strata';
import { tipProps } from './Tooltip';

/** CSS pixels per pixel of the chart. */
const PX = 2;
const LAST = CHART.columns - 1;
const WIDTH = CHART.columns * PX;

/** The same color as on the map; whoever belongs to none stays grey. */
export function colorOf(split: SplitKey, { id, color }: Band): string {
  if (id === NONE) return 'var(--chart-none)';
  if (id === REST) return 'var(--chart-rest)';
  return split === 'cultures' ? cultureColor(id) : kingdomRamp(split === 'faiths' ? bannerOf(id) : color - 1).hex[2];
}

const columnAt = ({ clientX, currentTarget }: PointerEvent): number => Math.max(0, Math.min(LAST, Math.floor((clientX - currentTarget.getBoundingClientRect().left) / PX)));

export const peopleOf = (n: number): string => (n === 1 ? t('stats.people.one') : t('stats.people.at', { n: n.toLocaleString('en') }));

const STEPS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1, PageDown: -12, PageUp: 12, Home: -LAST, End: LAST };

interface ChartProps {
  of: StatsView;
  /** The column that is read; null = today. */
  at: number | null;
  onAt: (column: number | null) => void;
  /** The group that stands out. */
  hot: number | null;
  onHot: (band: number | null) => void;
}

/** The people of the world as layers: how many there were, and to what they belonged. */
export function Chart({ of, at, onAt, hot, onHot }: ChartProps) {
  const { split, bands, top, lines, years, moments } = of;
  const layers = useMemo(() => layersOf({ bands, top }), [bands, top]);
  const column = at ?? LAST;
  const { when, people } = moments[column];
  const read = (event: PointerEvent): void => {
    const x = columnAt(event);
    const row = Math.floor((event.clientY - event.currentTarget.getBoundingClientRect().top) / PX);
    onAt(x);
    onHot(bandAt(of, x, row)?.id ?? null);
  };
  const leave = (): void => {
    onAt(null);
    onHot(null);
  };
  const step = (event: KeyboardEvent): void => {
    const by = STEPS[event.key];
    if (by === undefined) return;
    // The camera stays where it is while somebody goes through the years.
    event.preventDefault();
    event.stopPropagation();
    onAt(Math.max(0, Math.min(LAST, column + by)));
  };
  const list = bands.filter(({ values }) => values[column] > 0).map(({ name, values }) => t('stats.chart.part', { name, n: values[column] })).join(', ');
  return (
    <div className="stats-chart">
      <div
        className="stats-plot"
        role="slider"
        tabIndex={0}
        aria-label={t('stats.chart')}
        aria-valuemin={0}
        aria-valuemax={LAST}
        aria-valuenow={column}
        aria-valuetext={t('stats.chart.value', { when, people: peopleOf(people), list })}
        style={{ width: WIDTH, height: CHART.rows * PX }}
        onPointerMove={read}
        onPointerDown={read}
        onPointerLeave={leave}
        onKeyDown={step}
        onBlur={leave}
      >
        <svg width={WIDTH} height={CHART.rows * PX} viewBox={`0 0 ${CHART.columns} ${CHART.rows}`} aria-hidden="true">
          {lines.map((line) => (
            <path key={line.label} className="stats-grid" d={`M0 ${Math.round((1 - line.at) * CHART.rows * PX) / PX - 0.25}H${CHART.columns}`} />
          ))}
          {layers.map(({ band, path }) => (
            <path key={band.id} className="stats-layer" data-quiet={(hot !== null && hot !== band.id) || undefined} style={{ fill: colorOf(split, band) }} d={path} />
          ))}
          <Cross at={at} height={CHART.rows} />
        </svg>
        {layers.map(
          ({ band, label }) =>
            label && band.id > 0 && (
              <span key={band.id} className="stats-name" data-quiet={(hot !== null && hot !== band.id) || undefined} style={{ left: label.x * PX, top: label.y * PX }}>
                {label.text}
              </span>
            ),
        )}
      </div>
      <div className="stats-axis" style={{ left: WIDTH }} aria-hidden="true">
        {lines.map((line) => (
          <span key={line.label} style={{ top: `${((1 - line.at) * 100).toFixed(1)}%` }}>
            {line.label}
          </span>
        ))}
      </div>
      <div className="stats-years" style={{ width: WIDTH }} aria-hidden="true">
        {years.map((year, k) => (
          <span key={year.label} data-edge={year.at < 0.08 ? 'start' : year.at > 0.95 ? 'end' : undefined} style={{ left: year.at * WIDTH }}>
            {k === 0 ? t('stats.year', { n: year.label }) : year.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A line through the column that is being read. */
function Cross({ at, height }: { at: number | null; height: number }) {
  return at === null ? null : <rect className="stats-cross" x={at} y={0} width={1} height={height} />;
}

/** All wars under the years they lasted, in the colors of both sides. */
export function WarLine({ wars, at, onAt }: { wars: readonly WarBar[]; at: number | null; onAt: (column: number | null) => void }) {
  const height = Math.max(...wars.map(({ lane }) => lane + 1)) * (CHART.war + 2);
  return (
    <svg className="stats-wars" width={WIDTH} height={height * PX} viewBox={`0 0 ${CHART.columns} ${height}`} onPointerMove={(event) => onAt(columnAt(event))} onPointerLeave={() => onAt(null)}>
      <Cross at={at} height={height} />
      {wars.map(({ id, title, note, colors: [a, b], from, to, lane }) => {
        const [y, w] = [lane * (CHART.war + 2) + 1, to - from + 1];
        return (
          <g key={id} className="stats-war" {...tipProps({ title, desc: note })}>
            <rect className="stats-reach" x={from} y={y - 1} width={w} height={CHART.war + 2} />
            <rect x={from} y={y} width={w} height={CHART.war / 2} style={{ fill: kingdomRamp(a - 1).hex[2] }} />
            <rect x={from} y={y + CHART.war / 2} width={w} height={CHART.war / 2} style={{ fill: kingdomRamp(b - 1).hex[2] }} />
          </g>
        );
      })}
    </svg>
  );
}
