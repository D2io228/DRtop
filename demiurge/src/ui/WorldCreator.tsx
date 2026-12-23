import { useCallback, useState, type KeyboardEvent } from 'react';
import { CREATOR, MINI_PREVIEW_SIZE, PRESET_IDS, SLIDERS, WORLD_SIZES, type PresetId, type SliderId, type WorldSizeId } from '../engine/config';
import type { CreatorSlice } from '../engine/snapshot';
import { t } from '../engine/strings';
import { Button } from './Button';
import { useEngine, useSlice } from './engine';
import { Icon } from './Icon';
import { Slider } from './Slider';
import { tipProps } from './Tooltip';

const SLIDER_IDS = Object.keys(SLIDERS) as SliderId[];
const SIZE_IDS = Object.keys(WORLD_SIZES) as WorldSizeId[];

/** The start screen (section 7.1). All choices live in the engine; this only shows and forwards them. */
export function WorldCreator() {
  const { screen } = useSlice('flow');
  const draft = useSlice('creator');
  const { cmd } = useEngine();
  if (screen !== 'creator') return null;
  const play = (): void => {
    if (draft.seedValid) cmd.creator.begin('generated');
  };
  // Not a form: sandboxed preview frames block those. Enter in a field starts the game all the same.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.target instanceof HTMLInputElement) play();
  };
  return (
    <main className="creator">
      <Logotype />
      <div className="creator-body" onKeyDown={onKeyDown}>
        <section className="panel panel-major creator-card" aria-label={t('creator.settings')}>
          <Identity draft={draft} />
          <Shapes selected={draft.preset} />
          <div className="creator-sliders">
            {SLIDER_IDS.map((id) => (
              <Slider
                key={id}
                label={t(`creator.${id}`)}
                description={t(`creator.${id}.desc`)}
                value={draft.sliders[id]}
                readout={readout(id, draft.sliders[id])}
                {...pick(id)}
                onChange={(value) => cmd.creator.setSlider(id, value)}
                onReset={() => cmd.creator.resetSlider(id)}
              />
            ))}
          </div>
        </section>
        <section className="creator-view" aria-label={t('creator.preview')}>
          <div className="panel panel-major creator-frame">
            <Preview />
          </div>
          <Stats stats={draft.stats} />
          <div className="creator-actions">
            <button
              type="button"
              className="button button-primary"
              disabled={!draft.seedValid}
              onClick={play}
              {...tipProps({ title: t('creator.play'), desc: t('creator.play.desc'), cap: t('key.enter') })}
            >
              {t('creator.play')}
            </button>
            <Button
              tip={{ title: t('creator.ocean'), desc: t('creator.ocean.desc') }}
              onClick={() => cmd.creator.begin('ocean')}
            >
              {t('creator.ocean')}
            </Button>
            <Button
              tip={{ title: t('creator.grassland'), desc: t('creator.grassland.desc') }}
              onClick={() => cmd.creator.begin('grassland')}
            >
              {t('creator.grassland')}
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}

function pick(id: SliderId): { min: number; max: number; step: number } {
  const { min, max, step } = SLIDERS[id];
  return { min, max, step };
}

function readout(id: SliderId, value: number): string {
  const sign = value > 0 ? '+' : '';
  if (id === 'temperature') return t('creator.degrees', { value: `${sign}${value}` });
  if (id === 'mountains' || id === 'rivers') return t('legend.percent', { value: Math.round(value * 100) });
  return t('legend.percent', { value: `${sign}${Math.round(value * 100)}` });
}

/** Gold letters over their own dark outline; a slow light passes across them. */
function Logotype() {
  const name = t('app.name');
  return (
    <header className="logotype">
      <h1 className="logotype-word" data-text={name}>
        <span>{name}</span>
      </h1>
      <p className="logotype-line">{t('app.tagline')}</p>
    </header>
  );
}

function Identity({ draft }: { draft: CreatorSlice }) {
  const { cmd } = useEngine();
  const [rolls, setRolls] = useState(0);
  return (
    <div className="creator-identity">
      <label className="field">
        <span className="field-label">{t('creator.name')}</span>
        <input
          className="text-input"
          type="text"
          value={draft.name}
          maxLength={CREATOR.nameLength}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => cmd.creator.setName(event.currentTarget.value)}
          onBlur={() => cmd.creator.settleName()}
        />
      </label>
      <label className="field">
        <span className="field-label">{t('creator.seed')}</span>
        <input
          className="text-input text-input-exact"
          type="text"
          value={draft.seed}
          maxLength={32}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!draft.seedValid}
          onChange={(event) => cmd.creator.setSeed(event.currentTarget.value)}
        />
      </label>
      <Button
        className="button-icon dice"
        tip={{ title: t('creator.roll'), desc: t('creator.roll.desc') }}
        onClick={() => {
          setRolls(rolls + 1);
          cmd.creator.roll();
        }}
      >
        {/* A new key restarts the tumble. */}
        <span className="dice-roll" key={rolls} data-rolling={rolls > 0 || undefined}>
          <Icon id="dice5" />
          <Icon id="dice3" />
          <Icon id="dice6" />
        </span>
      </Button>
      <div className="field creator-size">
        <span className="field-label">{t('creator.size')}</span>
        <div className="segments" role="radiogroup" aria-label={t('creator.size')}>
          {SIZE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={draft.size === WORLD_SIZES[id]}
              className="segment"
              onClick={() => cmd.creator.setSize(WORLD_SIZES[id])}
              {...tipProps({ title: t(`size.${id}`), desc: t(`size.${id}.desc`) })}
            >
              <span className="segment-name">{t(`size.${id}`)}</span>
              <span className="segment-note">{t('size.tiles', { n: WORLD_SIZES[id] })}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Shapes({ selected }: { selected: PresetId }) {
  return (
    <div className="field">
      <span className="field-label">{t('creator.shape')}</span>
      <div className="presets" role="radiogroup" aria-label={t('creator.shape')}>
        {PRESET_IDS.map((id) => (
          <PresetCard key={id} id={id} selected={id === selected} />
        ))}
      </div>
    </div>
  );
}

function PresetCard({ id, selected }: { id: PresetId; selected: boolean }) {
  const { cmd } = useEngine();
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      cmd.creator.attachMini(id, canvas);
      return () => cmd.creator.attachMini(id, null);
    },
    [cmd, id],
  );
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className="preset"
      onClick={() => cmd.creator.setPreset(id)}
      {...tipProps({ title: t(`preset.${id}`), desc: t(`preset.${id}.desc`) })}
    >
      <canvas ref={attach} width={MINI_PREVIEW_SIZE} height={MINI_PREVIEW_SIZE} />
      <span className="preset-name">{t(`preset.${id}`)}</span>
    </button>
  );
}

function Preview() {
  const { cmd } = useEngine();
  const attach = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      cmd.creator.preview.attach(canvas);
      return () => cmd.creator.preview.attach(null);
    },
    [cmd],
  );
  return <canvas ref={attach} className="creator-preview" role="img" aria-label={t('creator.preview')} />;
}

function Stats({ stats }: { stats: CreatorSlice['stats'] }) {
  const percent = (v: number): string => t('legend.percent', { value: Math.round(v * 100) });
  const rows = [
    [t('creator.stat.land'), stats && percent(stats.land)],
    [t('creator.stat.mountains'), stats && percent(stats.mountains)],
    [t('creator.stat.rivers'), stats && t('creator.about', { n: stats.rivers })],
    [t('creator.stat.lakes'), stats && t('creator.about', { n: stats.lakes })],
  ];
  return (
    <dl className="creator-stats">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
