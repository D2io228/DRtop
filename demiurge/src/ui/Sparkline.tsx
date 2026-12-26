import { useMemo } from 'react';

const LINE_W = 128;
const LINE_H = 28;

/** One sample per season, zero at the bottom, so whatever dies out is seen to die. */
export function Sparkline({ history }: { history: readonly number[] }) {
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
