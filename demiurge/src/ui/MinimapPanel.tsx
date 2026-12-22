import { useCallback, useState, type PointerEvent } from 'react';
import { HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import { IconButton } from './Button';
import { useEngine } from './engine';

export function MinimapPanel() {
  const [open, setOpen] = useState(true);
  const { cmd } = useEngine();
  return (
    <aside className="panel minimap" data-open={open || undefined}>
      {open && <MinimapCanvas />}
      <div className="minimap-bar">
        <IconButton
          icon="home"
          tip={{ title: t('minimap.home.tip'), desc: t('minimap.home.desc'), cap: HOTKEYS.home.cap }}
          onClick={() => cmd.home()}
        />
        <IconButton
          icon={open ? 'collapse' : 'map'}
          tip={{ title: t(open ? 'minimap.hide.tip' : 'minimap.show.tip') }}
          onClick={() => setOpen(!open)}
        />
      </div>
    </aside>
  );
}

/** The engine draws into this canvas; React only reports where the pointer is. */
function MinimapCanvas() {
  const { cmd } = useEngine();
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      cmd.attachMinimap(canvas);
      return () => cmd.attachMinimap(null);
    },
    [cmd],
  );
  const go = (event: PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>, fly: boolean): void => {
    const box = event.currentTarget.getBoundingClientRect();
    cmd.minimapTo((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height, fly);
  };
  return (
    <canvas
      ref={attach}
      className="minimap-canvas"
      role="img"
      aria-label={t('minimap.label')}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        go(event, false);
      }}
      onPointerMove={(event) => {
        if (event.buttons !== 0) go(event, false);
      }}
      onDoubleClick={(event) => go(event, true)}
    />
  );
}
