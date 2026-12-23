import { useEffect, useRef } from 'react';
import { FRAME_BUDGET_MS, PERF_HISTORY_FRAMES } from '../engine/config';
import type { PerfMonitor } from '../engine/PerfMonitor';
import type { PerfSlice, UnitCost } from '../engine/snapshot';
import { t } from '../engine/strings';
import { useEngine, useSlice } from './engine';

const GRAPH_W = 108;
const GRAPH_H = 24;
/** Frame time at the top edge of the graph. */
const GRAPH_MAX_MS = 40;
/** Frames slower than this are drawn as misses; vsync itself jitters by a few tenths. */
const MISS_MS = FRAME_BUDGET_MS * 1.25;

/** Systems and layers listed by name. */
const UNITS = 7;

export function PerfOverlay() {
  const perf = useSlice('perf');
  return perf && <Body perf={perf} />;
}

function Body({ perf }: { perf: PerfSlice }) {
  const life = useSlice('life');
  const ms = (value: number): string => t('perf.ms', { ms: value.toFixed(value < 10 ? 2 : 1) });
  const costly = expensive(perf.units);
  const rest = perf.units.reduce((sum, unit) => sum + unit.ms, 0) - costly.reduce((sum, unit) => sum + unit.ms, 0);
  const speed = (value: number): string => t('time.speed', { speed: Number(value.toFixed(1)) });
  return (
    <section className="panel perf" aria-label={t('perf.title')}>
      <div className="perf-top">
        <strong className="perf-fps">{perf.fps.toFixed(0)}</strong>
        <span className="perf-unit">{t('perf.fps')}</span>
        <Graph perf={perf} />
      </div>
      <dl className="perf-rows">
        <Row label={t('perf.low')} value={perf.fpsLow.toFixed(0)} />
        <Row label={t('perf.frame')} value={ms(perf.frameMs)} />
        <Row label={t('perf.sim')} value={ms(perf.simMs)} />
        <Row label={t('perf.render')} value={ms(perf.renderMs)} />
        <Row label={t('perf.bake')} value={ms(perf.bakeMs)} />
        <Row
          label={t('perf.chunks')}
          value={t('perf.chunks.value', { cached: perf.chunksCached, baked: perf.chunksBaked })}
        />
        <Row label={t('perf.animals')} value={t('perf.inView', { seen: perf.animalsSeen, all: life.animals })} />
        <Row label={t('perf.trees')} value={t('perf.inView', { seen: perf.treesSeen, all: life.trees })} />
        <Row label={t('perf.particles')} value={String(perf.particles)} />
        <Row label={t('perf.ticks')} value={perf.ticksPerFrame.toFixed(2)} />
        <Row
          label={t('perf.speed')}
          value={
            perf.speed === perf.effectiveSpeed
              ? speed(perf.speed)
              : `${speed(perf.speed)} → ${speed(perf.effectiveSpeed)}`
          }
        />
        <Row label={t('perf.quality')} value={t('perf.quality.value', { level: perf.quality, max: perf.qualityMax })} />
      </dl>
      <dl className="perf-rows perf-units">
        {costly.map((unit) => (
          <Row
            key={`${unit.kind}-${unit.id}`}
            label={unit.id}
            value={unit.suspended ? t('perf.suspended') : ms(unit.ms)}
            bad={unit.suspended}
          />
        ))}
        <Row label={t('perf.others', { n: perf.units.length - costly.length })} value={ms(rest)} />
      </dl>
    </section>
  );
}

/** The systems and layers that cost most, and all that failed, in the order in which they run. */
function expensive(units: readonly UnitCost[]): UnitCost[] {
  const cost = ({ ms, suspended }: UnitCost): number => (suspended ? Infinity : ms);
  const top = new Set([...units].sort((a, b) => cost(b) - cost(a)).slice(0, UNITS));
  return units.filter((unit) => top.has(unit));
}

function Row({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="perf-row" data-bad={bad || undefined}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** Redrawn with every snapshot, straight from the engine's ring buffer. */
function Graph({ perf }: { perf: PerfSlice }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { perf: monitor } = useEngine();
  useEffect(() => {
    if (canvasRef.current) drawGraph(canvasRef.current, monitor);
  }, [perf, monitor]);
  return (
    <canvas
      ref={canvasRef}
      className="perf-graph"
      width={GRAPH_W}
      height={GRAPH_H}
      role="img"
      aria-label={t('perf.graph')}
    />
  );
}

function drawGraph(canvas: HTMLCanvasElement, monitor: PerfMonitor): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const style = getComputedStyle(canvas);
  const good = style.getPropertyValue('--success');
  const miss = style.getPropertyValue('--danger');
  const toY = (ms: number): number =>
    Math.max(0, Math.round(GRAPH_H - (ms / GRAPH_MAX_MS) * GRAPH_H));
  ctx.clearRect(0, 0, GRAPH_W, GRAPH_H);
  const n = Math.min(GRAPH_W, monitor.count);
  for (let k = 1; k <= n; k++) {
    const ms = monitor.intervals[(monitor.head - k + PERF_HISTORY_FRAMES) % PERF_HISTORY_FRAMES];
    ctx.fillStyle = ms > MISS_MS ? miss : good;
    const y = toY(ms);
    ctx.fillRect(GRAPH_W - k, y, 1, GRAPH_H - y);
  }
  ctx.fillStyle = style.getPropertyValue('--text');
  ctx.globalAlpha = 0.5;
  ctx.fillRect(0, toY(FRAME_BUDGET_MS) - 1, GRAPH_W, 1);
  ctx.globalAlpha = 1;
}
