import { t } from '../engine/strings';
import type { ToastView } from '../engine/Toasts';
import { Button, IconButton } from './Button';
import { useEngine, useSlice } from './engine';
import { Icon } from './Icon';

export function Toasts() {
  const toasts = useSlice('toasts');
  const { cmd } = useEngine();
  return (
    <div
      className="toasts"
      role="status"
      aria-label={t('toast.region')}
      onPointerEnter={() => cmd.hoverToasts(true)}
      onPointerLeave={() => cmd.hoverToasts(false)}
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function Toast({ toast }: { toast: ToastView }) {
  const { cmd } = useEngine();
  return (
    <div className="panel toast" data-tone={toast.tone} data-leaving={toast.leaving || undefined}>
      {/* The key replays the pulse whenever another event merges in. */}
      <span className="toast-icon" key={toast.count}>
        <Icon id={toast.icon} />
      </span>
      <div className="toast-main">
        <p className="toast-text">{toast.text}</p>
        {toast.action === 'openConsole' && (
          <Button
            className="toast-action"
            tip={{ title: t('toast.openConsole'), desc: t('toast.openConsole.desc') }}
            onClick={() => cmd.toastAction(toast.id)}
          >
            {t('toast.openConsole')}
          </Button>
        )}
      </div>
      <IconButton
        icon="close"
        tip={{ title: t('toast.dismiss'), desc: t('toast.dismiss.desc') }}
        onClick={() => cmd.dismissToast(toast.id)}
      />
    </div>
  );
}
