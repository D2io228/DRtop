import { CHART } from '../engine/config';
import type { Band, StatsView } from '../inspect/stats';

/** One group as a layer of the chart, in its own pixels. */
export interface Layer {
  readonly band: Band;
  readonly path: string;
  /** Its name, where there is room for it. */
  readonly label: { readonly x: number; readonly y: number; readonly text: string } | null;
}

/** Upper and lower edge of every layer in every column: rows from the top. */
function edgesOf({ bands, top }: Pick<StatsView, 'bands' | 'top'>): Int16Array[] {
  const sums = new Float64Array(CHART.columns);
  const edges = [new Int16Array(CHART.columns).fill(CHART.rows)];
  for (const { values } of bands) {
    edges.push(Int16Array.from(sums, (_, x) => CHART.rows - Math.round(((sums[x] += values[x]) / top) * CHART.rows)));
  }
  return edges;
}

/** The widest calm stretch of a layer in which its name, or the last part of it, fits. */
function labelOf(name: string, upper: Int16Array, lower: Int16Array): Layer['label'] {
  for (const text of [name, name.replace(/^.* of (the )?/, '')]) {
    const width = Math.ceil(text.length * CHART.letter) + 2;
    let best: Layer['label'] = null;
    let most: number = CHART.name;
    for (let x = 0; x + width <= CHART.columns; x += 2) {
      let high = 0;
      let low: number = CHART.rows;
      for (let k = x; k < x + width; k++) {
        high = Math.max(high, upper[k]);
        low = Math.min(low, lower[k]);
      }
      if (low - high <= most) continue;
      most = low - high;
      best = { x: x + width / 2, y: (high + low + 1) / 2, text };
    }
    if (best) return best;
  }
  return null;
}

/** The groups on top of each other, from the bottom to the top, with one empty row between them. */
export function layersOf(view: Pick<StatsView, 'bands' | 'top'>): Layer[] {
  const edges = edgesOf(view);
  return view.bands.map((band, n) => {
    const [lower, upper] = [edges[n], edges[n + 1]];
    let path = '';
    for (let x = 0; x < CHART.columns; ) {
      const from = x;
      const [high, low] = [upper[x], lower[x]];
      while (x < CHART.columns && upper[x] === high && lower[x] === low) x++;
      if (low > high) path += `M${from} ${high + (low - high > 1 ? 1 : 0)}H${x}V${low}H${from}Z`;
    }
    return { band, path, label: labelOf(band.name, upper, lower) };
  });
}

/** The group at a place in the chart, or null above all of them. */
export function bandAt(view: Pick<StatsView, 'bands' | 'top'>, column: number, row: number): Band | null {
  const edges = edgesOf(view);
  const n = view.bands.findIndex((_, k) => row >= edges[k + 1][column] && row < edges[k][column]);
  return view.bands[n] ?? null;
}
