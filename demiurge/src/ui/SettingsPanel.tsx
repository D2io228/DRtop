import { DEFAULT_VOLUME, DENSITY, HOTKEYS, VOLUMES, type DensityId } from '../engine/config';
import { t } from '../engine/strings';
import { Button, IconButton, SegmentRow, SwitchRow } from './Button';
import { Icon } from './Icon';
import { Slider } from './Slider';
import { useEngine, useSlice } from './engine';
import { usePresence } from './usePresence';

const DENSITIES = Object.keys(DENSITY) as DensityId[];

export function SettingsPanel() {
  const { settingsOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(settingsOpen);
  return mounted ? <Body closing={closing} /> : null;
}

function Body({ closing }: { closing: boolean }) {
  const settings = useSlice('settings');
  const { cmd } = useEngine();
  return (
    <aside className="panel panel-major settings" aria-label={t('settings.title')} data-closing={closing || undefined}>
      <header className="panel-head">
        <h2 className="panel-title">{t('settings.title')}</h2>
        <IconButton
          icon="close"
          tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.close.cap }}
          onClick={() => cmd.toggleSettings()}
        />
      </header>
      <div className="settings-body">
        <h3 className="panel-group">{t('settings.group.sound')}</h3>
        <div className="settings-volumes" data-muted={settings.muted || undefined}>
          {VOLUMES.map((id) => (
            <Slider
              key={id}
              label={t(`settings.volume.${id}`)}
              description={t(`settings.volume.${id}.desc`)}
              value={Math.round(settings.volume[id] * 100)}
              readout={t('inspect.percent', { n: Math.round(settings.volume[id] * 100) })}
              min={0}
              max={100}
              step={5}
              onChange={(value) => cmd.setVolume(id, value / 100)}
              onReset={() => cmd.setVolume(id, DEFAULT_VOLUME[id])}
            />
          ))}
        </div>
        <SwitchRow
          label={t('settings.muted')}
          description={t('settings.muted.desc')}
          checked={settings.muted}
          onChange={(muted) => cmd.changeSettings({ muted })}
        />
        <h3 className="panel-group">{t('settings.group.comfort')}</h3>
        <SwitchRow
          label={t('settings.reduceMotion')}
          description={t('settings.reduceMotion.desc')}
          checked={settings.reduceMotion}
          onChange={(reduceMotion) => cmd.changeSettings({ reduceMotion })}
        />
        <SwitchRow
          label={t('settings.pixelPerfect')}
          description={t('settings.pixelPerfect.desc')}
          checked={settings.pixelPerfect}
          onChange={(pixelPerfect) => cmd.changeSettings({ pixelPerfect })}
        />
        <SegmentRow
          label={t('settings.particles')}
          description={t('settings.particles.desc')}
          options={DENSITIES.map((id) => ({ id, name: t(`settings.particles.${id}`) }))}
          value={settings.particles}
          onChange={(particles) => cmd.changeSettings({ particles })}
        />
        <h3 className="panel-group">{t('settings.group.tools')}</h3>
        <SwitchRow
          label={t('settings.showPerf')}
          description={t('settings.showPerf.desc')}
          checked={settings.showPerf}
          onChange={(showPerf) => cmd.changeSettings({ showPerf })}
          cap={HOTKEYS.perf.cap}
        />
        <h3 className="panel-group">{t('settings.group.world')}</h3>
        <div className="settings-action">
          <Button
            tip={{ title: t('settings.newWorld'), desc: t('settings.newWorld.desc') }}
            onClick={() => cmd.askNewWorld(true)}
          >
            <Icon id="globe" />
            {t('settings.newWorld')}
          </Button>
        </div>
      </div>
    </aside>
  );
}
