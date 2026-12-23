import { CONTROL_GROUPS, HOTKEYS } from '../engine/config';
import { t, type StrKey } from '../engine/strings';
import { IconButton, Keycap } from './Button';
import { useEngine, useSlice } from './engine';
import { useDialog } from './useDialog';
import { usePresence } from './usePresence';

/** Every key, click and gesture on one page, made from the same table the keyboard uses. */
export function ControlsPanel() {
  const { controlsOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(controlsOpen);
  return mounted ? <Body closing={closing} /> : null;
}

interface RowProps {
  text: StrKey;
  caps?: readonly string[];
  words?: ReadonlyArray<StrKey>;
}

function Body({ closing }: { closing: boolean }) {
  const { cmd } = useEngine();
  const box = useDialog();
  return (
    <div className="veil" data-closing={closing || undefined} onPointerDown={() => cmd.toggleControls()}>
      <div
        ref={box}
        className="panel panel-major controls"
        role="dialog"
        aria-modal="true"
        aria-label={t('controls.title')}
        tabIndex={-1}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <header className="panel-head">
          <h2 className="panel-title">{t('controls.title')}</h2>
          <IconButton
            icon="close"
            tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.close.cap }}
            onClick={() => cmd.toggleControls()}
          />
        </header>
        <div className="controls-groups">
          {CONTROL_GROUPS.map(({ id, rows }) => (
            <section key={id} className="controls-group">
              <h3 className="panel-group">{t(`controls.${id}`)}</h3>
              <dl>
                {rows.map((row) => (
                  <Row
                    key={row.id}
                    text={`controls.${id}.${row.id}` as StrKey}
                    caps={'caps' in row ? row.caps : undefined}
                    words={'words' in row ? row.words.map((word) => `controls.word.${word}` as const) : undefined}
                  />
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="controls-hint">{t('controls.hint')}</p>
      </div>
    </div>
  );
}

function Row({ text, caps = [], words = [] }: RowProps) {
  return (
    <div className="controls-row">
      <dt className="controls-keys">
        {words.map((word) => (
          <span key={word} className="controls-word">
            {t(word)}
          </span>
        ))}
        {caps.map((cap) => (
          <Keycap key={cap}>{cap}</Keycap>
        ))}
      </dt>
      <dd>{t(text)}</dd>
    </div>
  );
}
