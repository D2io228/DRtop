import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { ATLAS, SPLITS, type SplitKey } from '../engine/config';
import { t } from '../engine/strings';
import type { AtlasPicture, AtlasRow, AtlasView } from '../inspect/atlas';
import { groupRamp, paintPlate } from '../render/AtlasMap';
import { Button, IconButton } from './Button';
import { useEngine } from './engine';
import { Lines } from './TaleLines';
import { tipProps } from './Tooltip';

const { side: SIDE } = ATLAS;

/** By what the land is colored. */
export function AtlasFilters({ of: { split } }: { of: AtlasView }) {
  const { cmd } = useEngine();
  return (
    <div className="chronicle-group stats-choices" role="group" aria-label={t('stats.split')}>
      {SPLITS.map((key) => (
        <Button key={key} className="chronicle-choice" selected={split === key} tip={{ title: t(`stats.split.${key}`), desc: t(`stats.split.${key}.desc`) }} onClick={() => cmd.reader.setSplit(key)}>
          {t(`stats.split.${key}`)}
        </Button>
      ))}
    </div>
  );
}

/** The borders of the past, page by page, with everything that happened at that time. */
export function Atlas({ of }: { of: AtlasView }) {
  const { when, age, today, split, rows, more, told, picture, caption } = of;
  return (
    <div className="inspector-body chronicle-body" key="atlas">
      <section>
        <p className="stats-now">
          <strong>{when}</strong>
          {today && <span>{t('atlas.today')}</span>}
          <span className="stats-age">{age}</span>
        </p>
        <Plate of={picture} caption={caption} />
        {of.last > 0 && <TimeLine of={of} />}
        {rows.length === 0 && <p className="stats-nothing">{t('atlas.empty')}</p>}
        <ul className="stats-keys atlas-keys">
          {rows.map((row) => (
            <Key key={row.id} split={split} row={row} />
          ))}
        </ul>
        {more > 0 && <p className="stats-nothing">{t('atlas.more', { n: more })}</p>}
      </section>
      <section>
        <h3 className="panel-group">{t('atlas.told')}</h3>
        {told.length === 0 ? <p className="stats-nothing">{t('atlas.told.none')}</p> : <Lines lines={told} />}
      </section>
      <p className="legend-note">{t('atlas.note')}</p>
    </div>
  );
}

function Plate({ of, caption }: { of: AtlasPicture; caption: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(SIDE, SIDE);
    new Uint32Array(image.data.buffer).set(paintPlate(of));
    ctx.putImageData(image, 0, 0);
  }, [of]);
  return <canvas ref={ref} className="atlas-plate" width={SIDE} height={SIDE} role="img" aria-label={caption} />;
}

function TimeLine({ of: { at, last, playing, today, when, marks } }: { of: AtlasView }) {
  const { cmd } = useEngine();
  const { reader } = cmd;
  // The camera stays where it is while somebody goes through the years.
  const keep = (event: KeyboardEvent): void => {
    if (event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End') event.stopPropagation();
  };
  const fill = `${((at / Math.max(1, last)) * 100).toFixed(1)}%`;
  return (
    <div className="atlas-time">
      <IconButton
        icon={playing ? 'pause' : 'play'}
        selected={playing}
        tip={{ title: t(playing ? 'atlas.stop' : 'atlas.play'), desc: t(playing ? 'atlas.stop.desc' : 'atlas.play.desc') }}
        onClick={() => reader.togglePlay()}
      />
      <div className="atlas-line" {...tipProps({ title: t('atlas.time'), desc: t('atlas.time.desc') })}>
        <input
          type="range"
          min={0}
          max={Math.max(1, last)}
          step={1}
          value={at}
          aria-label={t('atlas.time')}
          aria-valuetext={when}
          style={{ '--fill': fill } as CSSProperties}
          onKeyDown={keep}
          onChange={(event) => reader.leaf(event.currentTarget.valueAsNumber)}
          onPointerUp={(event) => event.currentTarget.blur()}
        />
        <span className="atlas-marks" aria-hidden="true">
          {marks.map((mark) => (
            <span key={mark} style={{ left: `${(mark * 100).toFixed(2)}%` }} />
          ))}
        </span>
      </div>
      <Button className="chronicle-choice" selected={today} tip={{ title: t('atlas.last'), desc: t('atlas.last.desc') }} onClick={() => reader.leaf(last)}>
        {t('atlas.today')}
      </Button>
    </div>
  );
}

function Key({ split, row: { id, name, color, to, gone, share, note } }: { split: SplitKey; row: AtlasRow }) {
  const { cmd } = useEngine();
  return (
    <li>
      <span className="legend-swatch" style={{ background: groupRamp(split, id, color)?.hex[2] ?? 'var(--chart-none)' }} />
      {to ? (
        <Button className="person-link" tip={{ title: name, desc: t('stats.key.desc') }} onClick={() => cmd.reader.open(to)}>
          <span data-gone={gone || undefined}>{name}</span>
        </Button>
      ) : (
        <span>{name}</span>
      )}
      <span className="stats-count">{share}</span>
      <span className="stats-share">{note}</span>
    </li>
  );
}
