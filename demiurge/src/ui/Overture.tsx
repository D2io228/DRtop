import { HOTKEYS, SPEED_HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import { Keycap } from './Button';

/** Shown while there is no world yet: a title for the void and the keys that already work. */
export function Overture() {
  return (
    <section className="overture">
      <h1 className="overture-title">{t('overture.title')}</h1>
      <p className="overture-body">{t('overture.body')}</p>
      <ul className="overture-keys">
        <li>
          <Keycap>{HOTKEYS.pause.cap}</Keycap>
          {t('overture.pause')}
        </li>
        <li>
          {SPEED_HOTKEYS.map((key) => (
            <Keycap key={key.code}>{key.cap}</Keycap>
          ))}
          {t('overture.speed')}
        </li>
        <li>
          <Keycap>{HOTKEYS.perf.cap}</Keycap>
          {t('overture.perf')}
        </li>
        <li>
          <Keycap>{HOTKEYS.console.cap}</Keycap>
          {t('overture.console')}
        </li>
      </ul>
    </section>
  );
}
