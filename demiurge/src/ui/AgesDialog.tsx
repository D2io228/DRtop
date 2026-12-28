import { useState } from 'react';
import { AGES, HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import { Button } from './Button';
import { useEngine, useSlice } from './engine';
import { useDialog } from './useDialog';
import { usePresence } from './usePresence';

/** How many years shall go by? */
export function AgesDialog() {
  const { agesOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(agesOpen);
  return mounted ? <Body closing={closing} /> : null;
}

function Body({ closing }: { closing: boolean }) {
  const { name } = useSlice('world');
  const { people } = useSlice('life');
  const { cmd } = useEngine();
  const [span, setSpan] = useState(1);
  const boxRef = useDialog();
  const { years } = AGES.spans[span];
  return (
    <div className="veil" data-closing={closing || undefined} onPointerDown={() => cmd.ages.toggle()}>
      <div
        ref={boxRef}
        className="panel panel-major dialog ages"
        role="dialog"
        aria-modal="true"
        aria-label={t('ages.title')}
        tabIndex={-1}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <h2 className="panel-title">{t('ages.title')}</h2>
        <p>{t('ages.body', { name })}</p>
        <div className="ages-spans" role="radiogroup" aria-label={t('ages.title')}>
          {AGES.spans.map(({ years: n }, k) => (
            <button key={n} type="button" role="radio" aria-checked={k === span} className="ages-span" onClick={() => setSpan(k)}>
              <span className="ages-years">{t('ages.years', { n: n.toLocaleString('en') })}</span>
              <span className="ages-note">{t(`ages.span.${k as 0 | 1 | 2 | 3}`)}</span>
            </button>
          ))}
        </div>
        <p className="ages-price">{people > 0 ? t('ages.price', { n: people.toLocaleString('en') }) : t('ages.price.none')}</p>
        <div className="dialog-actions">
          <Button tip={{ title: t('confirm.stay'), desc: t('confirm.stay.desc'), cap: HOTKEYS.close.cap }} onClick={() => cmd.ages.toggle()}>
            {t('confirm.stay')}
          </Button>
          <Button
            className={people > 0 ? 'button-danger' : 'button-primary'}
            tip={{ title: t('ages.go'), desc: t('ages.go.desc', { n: years.toLocaleString('en') }) }}
            onClick={() => cmd.ages.pass(span)}
          >
            {t('ages.go')}
          </Button>
        </div>
      </div>
    </div>
  );
}
