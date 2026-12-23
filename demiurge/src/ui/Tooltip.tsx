import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { TOOLTIP_DELAY_MS, TOOLTIP_GAP_PX } from '../engine/config';

export interface Tip {
  title: string;
  desc?: string;
  /** Hotkey shown as a keycap. */
  cap?: string;
}

/** Marks an element as having a tooltip. One layer serves the whole interface. */
export function tipProps(tip: Tip): Record<`data-tip${string}`, string | undefined> {
  return { 'data-tip': tip.title, 'data-tip-desc': tip.desc, 'data-tip-cap': tip.cap };
}

interface Shown extends Tip {
  anchor: DOMRect;
}

/** Moving between neighboring controls within this time shows the next tooltip at once. */
const CHAIN_MS = 250;

export function TooltipLayer() {
  const [shown, setShown] = useState<Shown | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    const { signal } = abort;
    let timer = 0;
    let target: Element | null = null;
    let hiddenAt = -Infinity;
    let visible = false;

    const hide = (): void => {
      clearTimeout(timer);
      target = null;
      if (visible) hiddenAt = performance.now();
      visible = false;
      setShown(null);
    };
    const show = (element: HTMLElement): void => {
      const { tip, tipDesc, tipCap } = element.dataset;
      if (!tip || !element.isConnected) return;
      visible = true;
      setShown({ title: tip, desc: tipDesc, cap: tipCap, anchor: element.getBoundingClientRect() });
    };
    const aim = (origin: EventTarget | null): void => {
      const next = origin instanceof Element ? origin.closest<HTMLElement>('[data-tip]') : null;
      if (next === target) return;
      hide();
      if (!next) return;
      target = next;
      const delay = performance.now() - hiddenAt < CHAIN_MS ? 0 : TOOLTIP_DELAY_MS;
      timer = window.setTimeout(() => show(next), delay);
    };

    document.addEventListener(
      'pointerover',
      (e) => {
        if (e.pointerType !== 'touch') aim(e.target);
      },
      { signal },
    );
    document.addEventListener(
      'focusin',
      (e) => {
        if (e.target instanceof Element && e.target.matches(':focus-visible')) aim(e.target);
      },
      { signal },
    );
    document.addEventListener('focusout', hide, { signal });
    document.documentElement.addEventListener('pointerleave', hide, { signal });
    // A press answers by itself; the text may describe the old state by now.
    document.addEventListener(
      'pointerdown',
      () => {
        const pressed = target;
        hide();
        target = pressed;
      },
      { signal },
    );
    window.addEventListener('resize', hide, { signal });
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, []);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || !shown) return;
    const { anchor } = shown;
    // On very large screens the whole interface is zoomed; anchors are measured in screen pixels.
    const zoom = box.currentCSSZoom ?? 1;
    const w = box.offsetWidth * zoom;
    const h = box.offsetHeight * zoom;
    const x = Math.round(anchor.left + anchor.width / 2 - w / 2);
    const maxX = window.innerWidth - w - TOOLTIP_GAP_PX;
    const above = anchor.top + anchor.height / 2 > window.innerHeight / 2;
    const y = above ? anchor.top - h - TOOLTIP_GAP_PX : anchor.bottom + TOOLTIP_GAP_PX;
    box.style.left = `${Math.max(TOOLTIP_GAP_PX, Math.min(maxX, x)) / zoom}px`;
    box.style.top = `${Math.round(y) / zoom}px`;
  }, [shown]);

  if (!shown) return null;
  return (
    <div className="tooltip" role="tooltip" ref={boxRef}>
      <div className="tooltip-head">
        <span className="tooltip-title">{shown.title}</span>
        {shown.cap && <kbd className="keycap">{shown.cap}</kbd>}
      </div>
      {shown.desc && <div className="tooltip-desc">{shown.desc}</div>}
    </div>
  );
}
