import { useState } from 'react';
import { t } from '../engine/strings';
import { useSlice } from './engine';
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
      <div className="generation-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <p className="generation-stage">{t(`stage.${last.stage}`)}</p>
    </section>
  );
}
