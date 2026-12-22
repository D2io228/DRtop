import { useCallback, useState } from 'react';
import { HOTKEYS } from '../engine/config';
import { t, type StrKey } from '../engine/strings';
import { GALLERY_GROUNDS, GALLERY_SCALES, GALLERY_TABS } from '../render/Gallery';
import { IconButton } from './Button';
import { useEngine, useSlice } from './engine';
import { usePresence } from './usePresence';

/** The `gallery` command: every sprite, animation and ramp on four kinds of ground. */
export function GalleryPanel() {
  const { galleryOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(galleryOpen);
  return mounted ? <Body closing={closing} /> : null;
}

function Body({ closing }: { closing: boolean }) {
  const { cmd } = useEngine();
  const { gallery } = cmd;
  const [, redraw] = useState(0);
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      gallery.attach(canvas);
      return () => gallery.attach(null);
    },
    [gallery],
  );
  const choose = (change: () => void): void => {
    change();
    redraw((n) => n + 1);
  };
  return (
    <section className="panel panel-major gallery" aria-label={t('gallery.title')} data-closing={closing || undefined}>
      <header className="panel-head">
        <h2 className="panel-title">{t('gallery.title')}</h2>
        <IconButton
          icon="close"
          tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.close.cap }}
          onClick={() => cmd.toggleGallery()}
        />
      </header>
      <div className="gallery-bar">
        <Choice items={GALLERY_TABS} selected={gallery.tab} name={(id) => t(`gallery.tab.${id}` as StrKey)} onPick={(tab) => choose(() => (gallery.tab = tab))} />
        <Choice items={GALLERY_SCALES} selected={gallery.scale} name={(n) => t('gallery.scale', { n })} onPick={(scale) => choose(() => (gallery.scale = scale))} />
        <Choice items={GALLERY_GROUNDS} selected={gallery.ground} name={(id) => t(`gallery.ground.${id}` as StrKey)} onPick={(ground) => choose(() => (gallery.ground = ground))} />
      </div>
      <div className="gallery-scroll" tabIndex={0}>
        <div className="gallery-track">
          <canvas ref={attach} />
        </div>
      </div>
    </section>
  );
}

interface ChoiceProps<T> {
  items: readonly T[];
  selected: T;
  name: (item: T) => string;
  onPick: (item: T) => void;
}

function Choice<T extends string | number>({ items, selected, name, onPick }: ChoiceProps<T>) {
  return (
    <div className="segments" role="radiogroup">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          role="radio"
          aria-checked={item === selected}
          className="segment"
          onClick={() => onPick(item)}
        >
          <span className="segment-name">{name(item)}</span>
        </button>
      ))}
    </div>
  );
}
