import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CLIME, HOTKEYS, POWER_SLOTS, BRUSH, type Hotkey } from '../engine/config';
import type { PowerSlice } from '../engine/snapshot';
import { t } from '../engine/strings';
import { powerById, powersOf } from '../powers/PowerRegistry';
import { CATEGORIES, type PowerDef } from '../powers/types';
import { Button, IconButton, Keycap } from './Button';
import { useEngine, useSlice } from './engine';
import { Icon } from './Icon';
import { Slider } from './Slider';
import { usePresence } from './usePresence';

/** Powers that can be reached from everywhere show that key as well. */
const GLOBAL_CAPS: Record<string, Hotkey> = { inspect: HOTKEYS.inspect, hand: HOTKEYS.hand, eraser: HOTKEYS.eraser };

/** The powers of a god: tabs for the categories, one button per power, all made from the registry. */
export function PowerBar() {
  const { category, power } = useSlice('power');
  const { cmd } = useEngine();
  const tabs = useRef<HTMLDivElement>(null);
  const [line, setLine] = useState({ left: 0, width: 0 });

  // The underline slides to the open tab, also after the fonts have arrived or the window changed.
  useLayoutEffect(() => {
    const box = tabs.current;
    if (!box) return;
    const place = (): void => {
      const tab = box.querySelector<HTMLElement>('[aria-selected="true"]');
      if (tab) setLine({ left: tab.offsetLeft, width: tab.offsetWidth });
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(box);
    return () => watch.disconnect();
  }, [category]);

  return (
    <section className="powers" aria-label={t('powers.label')}>
      <BrushPanel />
      <div className="panel powers-bar">
        <div className="powers-tabs" role="tablist" aria-label={t('powers.categories')} ref={tabs}>
          <Keycap>{HOTKEYS.categoryBack.cap}</Keycap>
          {CATEGORIES.map(({ id, icon }) => (
            <Button
              key={id}
              className="powers-tab"
              tab
              selected={id === category}
              tip={{ title: t(`category.${id}`), desc: t(`category.${id}.desc`) }}
              onClick={() => cmd.selectCategory(id)}
            >
              <Icon id={icon} />
              <span className="powers-tab-name">{t(`category.${id}`)}</span>
            </Button>
          ))}
          <Keycap>{HOTKEYS.categoryNext.cap}</Keycap>
          <span className="powers-line" style={{ transform: `translateX(${line.left}px)`, width: line.width }} />
        </div>
        <PowerRow key={category} powers={powersOf(category)} selected={power} />
      </div>
    </section>
  );
}

function PowerRow({ powers, selected }: { powers: readonly PowerDef[]; selected: string }) {
  const { cmd } = useEngine();
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  // Fades at the ends show that there is more to scroll to.
  useEffect(() => {
    const box = row.current;
    if (!box) return;
    const look = (): void => {
      const left = box.scrollLeft > 2;
      const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 2;
      setMore((old) => (old.left === left && old.right === right ? old : { left, right }));
    };
    const roll = (event: WheelEvent): void => {
      if (box.scrollWidth <= box.clientWidth || event.deltaX !== 0) return;
      event.preventDefault();
      box.scrollLeft += event.deltaY;
    };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box);
    box.addEventListener('scroll', look, { passive: true });
    box.addEventListener('wheel', roll, { passive: false });
    return () => {
      watch.disconnect();
      box.removeEventListener('scroll', look);
      box.removeEventListener('wheel', roll);
    };
  }, []);

  useEffect(() => {
    row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);

  return (
    <div className="powers-row" ref={row} data-more-left={more.left || undefined} data-more-right={more.right || undefined}>
      {powers.map((power, slot) => {
        const cap = GLOBAL_CAPS[power.id];
        return (
          <Button
            key={power.id}
            className="power"
            selected={power.id === selected}
            tip={{ title: t(power.nameKey), desc: t(power.descKey), cap: cap ? `${POWER_SLOTS[slot]} / ${cap.cap}` : POWER_SLOTS[slot] }}
            onClick={() => cmd.selectPower(power.id === selected ? 'inspect' : power.id)}
          >
            <Icon id={power.icon} />
            <Keycap>{POWER_SLOTS[slot]}</Keycap>
          </Button>
        );
      })}
    </div>
  );
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n).replace('-', '−'));

/** Name of the power in hand and the settings it understands. Absent while just looking around. */
function BrushPanel() {
  const slice = useSlice('power');
  const { mounted, closing } = usePresence(slice.power !== 'inspect');
  // While it closes it still shows the power that was put away.
  const [last, setLast] = useState(slice.power);
  if (slice.power !== 'inspect' && slice.power !== last) setLast(slice.power);
  if (!mounted) return null;
  return <Brush slice={slice} power={powerById(slice.power === 'inspect' ? last : slice.power)} closing={closing} />;
}

function Brush({ slice, power, closing }: { slice: PowerSlice; power: PowerDef; closing: boolean }) {
  const { cmd } = useEngine();
  const { size, shape, strength, climate } = slice;
  const { brush, dial } = power;
  const gauge = power.gauge?.(size);
  return (
    <div className="panel brush" aria-label={t('brush.label')} data-closing={closing || undefined}>
      <span className="brush-name">{t(power.nameKey)}</span>
      {brush && (
        <Slider
          label={t(gauge?.labelKey ?? 'brush.size')}
          description={t(gauge?.descKey ?? 'brush.size.desc')}
          value={size}
          readout={gauge?.readout ?? t(size === 1 ? 'brush.size.tile' : 'brush.size.tiles', { n: size })}
          min={brush.min}
          max={brush.max}
          step={1}
          caps={[HOTKEYS.smaller.cap, HOTKEYS.larger.cap]}
          onChange={(value) => cmd.setBrush({ size: value })}
        />
      )}
      {brush && brush.shapes.length > 1 && (
        <div className="brush-shapes" role="group" aria-label={t('brush.shape')}>
          {(['circle', 'square'] as const).map((id) => (
            <IconButton
              key={id}
              icon={id}
              selected={shape === id}
              tip={{ title: t(`brush.${id}`), desc: t('brush.shape.desc'), cap: HOTKEYS.shape.cap }}
              onClick={() => cmd.setBrush({ shape: id })}
            />
          ))}
        </div>
      )}
      {brush?.strength && (
        <Slider
          label={t('brush.strength')}
          description={t('brush.strength.desc')}
          value={strength}
          readout={String(strength)}
          min={1}
          max={BRUSH.maxStrength}
          step={1}
          caps={[HOTKEYS.weaker.cap, HOTKEYS.stronger.cap]}
          onChange={(value) => cmd.setBrush({ strength: value })}
        />
      )}
      {dial && climate && (
        <Slider
          label={t('dial.climate')}
          description={t('dial.climate.desc')}
          value={climate.wish}
          readout={climate.wish === climate.now ? t('dial.climate.value', { n: signed(climate.wish) }) : t('dial.climate.now', { now: signed(climate.now), n: signed(climate.wish) })}
          min={-CLIME.slider.most}
          max={CLIME.slider.most}
          step={1}
          caps={[HOTKEYS.smaller.cap, HOTKEYS.larger.cap]}
          onChange={(value) => cmd.setBrush({ climate: value })}
          onReset={() => cmd.setBrush({ climate: 0 })}
        />
      )}
      <IconButton
        icon="close"
        tip={{ title: t('brush.cancel'), desc: t('brush.cancel.desc'), cap: HOTKEYS.close.cap }}
        onClick={() => cmd.selectPower('inspect')}
      />
    </div>
  );
}
