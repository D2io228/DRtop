import { useCallback, useState } from 'react';
import { t } from '../engine/strings';
import { useEngine, useSlice } from './engine';
import { usePresence } from './usePresence';

/** Shows which stage the new world is in. Lingers for a moment while the world is revealed. */
export function GenerationOverlay() {
  const flow = useSlice('flow');
  const active = flow.screen === 'generating';
  const { mounted, closing } = usePresence(active);
  const [last, setLast] = useState(flow);
  if (active && last !== flow) setLast(flow);
  if (!mounted) return null;
  const percent = closing ? 100 : Math.round(last.progress * 100);
  return (
    <section className="generation" data-closing={closing || undefined} aria-live="polite">
      <h2 className="generation-name">{last.name}</h2>
      {last.years !== null && <AgesPicture />}
      <div className="generation-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <p className="generation-stage">{last.years === null ? t(`stage.${last.stage}`) : last.stage === 'height' ? t('ages.passed', { n: last.years.toLocaleString('en') }) : t('ages.life')}</p>
    </section>
  );
}

/** The land seen from above, while its plates move. */
function AgesPicture() {
  const { cmd } = useEngine();
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      cmd.ages.attach(canvas);
      return () => cmd.ages.attach(null);
    },
    [cmd],
  );
  return <canvas ref={attach} className="ages-picture" role="img" aria-label={t('ages.title')} />;
}
