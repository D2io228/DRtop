import { useEffect, useRef } from 'react';
import { HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import { Button } from './Button';
import { useEngine, useSlice } from './engine';
import { usePresence } from './usePresence';

/** "Leave this world?" — the only question the game ever asks. */
export function ConfirmDialog() {
  const { confirmOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(confirmOpen);
  return mounted ? <Body closing={closing} /> : null;
}

function Body({ closing }: { closing: boolean }) {
  const { name } = useSlice('world');
  const { cmd } = useEngine();
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => boxRef.current?.focus(), []);
  return (
    <div className="veil" data-closing={closing || undefined} onPointerDown={() => cmd.askNewWorld(false)}>
      <div
        ref={boxRef}
        className="panel panel-major dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={t('confirm.title', { name })}
        tabIndex={-1}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <h2 className="panel-title">{t('confirm.title', { name })}</h2>
        <p>{t('confirm.body')}</p>
        <div className="dialog-actions">
          <Button
            tip={{ title: t('confirm.stay'), desc: t('confirm.stay.desc'), cap: HOTKEYS.close.cap }}
            onClick={() => cmd.askNewWorld(false)}
          >
            {t('confirm.stay')}
          </Button>
          <Button
            className="button-danger"
            tip={{ title: t('confirm.leave'), desc: t('confirm.leave.desc') }}
            onClick={() => cmd.newWorld()}
          >
            {t('confirm.leave')}
          </Button>
        </div>
      </div>
    </div>
  );
}
