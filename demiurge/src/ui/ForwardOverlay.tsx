import { HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import { Keycap } from './Button';
import { useSlice } from './engine';

/** Progress while a world lives ahead without being drawn (`ff`, `ecotest`). */
export function ForwardOverlay() {
  const forward = useSlice('forward');
  if (!forward) return null;
  const percent = Math.round(forward.progress * 100);
  return (
    <section className="panel forward" aria-live="polite">
      <p className="forward-note">{forward.note}</p>
      <div className="generation-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ transform: `scaleX(${forward.progress})` }} />
      </div>
      <p className="forward-hint">
        <Keycap>{HOTKEYS.close.cap}</Keycap>
        {t('forward.cancel')}
      </p>
    </section>
  );
}
