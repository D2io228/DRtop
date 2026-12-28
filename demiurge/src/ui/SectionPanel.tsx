import { useCallback, useState, type PointerEvent } from 'react';
import { t } from '../engine/strings';
import { IconButton } from './Button';
import { useEngine, useSlice } from './engine';
import { usePresence } from './usePresence';

/** The world cut open along the middle of the view. */
export function SectionPanel() {
  const { sectionOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(sectionOpen);
  return mounted ? <Section closing={closing} /> : null;
}

function Section({ closing }: { closing: boolean }) {
  const { cmd } = useEngine();
  /** What the pointer is on, and how far along the cut. */
  const [point, setPoint] = useState<{ text: string; u: number } | null>(null);
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      cmd.section.attach(canvas);
      return () => cmd.section.attach(null);
    },
    [cmd],
  );
  const place = (event: PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>): { u: number; v: number } => {
    const box = event.currentTarget.getBoundingClientRect();
    return { u: (event.clientX - box.left) / box.width, v: (event.clientY - box.top) / box.height };
  };
  return (
    <>
      <div className="section-line" data-closing={closing || undefined} aria-hidden="true">
        {point && <span className="section-mark" style={{ left: cmd.section.screenX(point.u) }} />}
      </div>
      <aside className="panel section" aria-label={t('section.label')} data-closing={closing || undefined}>
        <header className="section-head">
          <h2 className="legend-title">{t('section.tip')}</h2>
          <p className="section-what" aria-live="polite">
            {point ? point.text : t('section.hint')}
          </p>
          <IconButton icon="close" className="legend-close" tip={{ title: t('common.close') }} onClick={() => cmd.toggleSection()} />
        </header>
        <canvas
          ref={attach}
          className="section-canvas"
          role="img"
          aria-label={t('section.label')}
          onPointerMove={(event) => {
            const { u, v } = place(event);
            setPoint({ u, text: cmd.section.describe(u, v) });
          }}
          onPointerLeave={() => setPoint(null)}
          onClick={(event) => cmd.flyTo(cmd.section.xAt(place(event).u), cmd.section.y)}
        />
      </aside>
    </>
  );
}
