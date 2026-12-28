import { useState } from 'react';
import { CREATOR, HOTKEYS, SECONDS_PER_YEAR, SPEEDS, SPEED_HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import { Button, IconButton } from './Button';
import { Counter } from './Counter';
import { Digits } from './Digits';
import { useEngine, useSlice } from './engine';
import { Icon } from './Icon';
import { tipProps } from './Tooltip';

export function TopBar() {
  return (
    <header className="topbar" aria-label={t('topbar.label')}>
      <div className="topbar-left">
        <WorldName />
        <SeedChip />
      </div>
      <div className="topbar-center">
        <DateBlock />
        <SpeedControls />
      </div>
      <div className="topbar-right">
        <Counters />
        <ViewControls />
      </div>
    </header>
  );
}

/** A click turns the name into a text field; Enter or leaving it saves, Esc does not. */
function WorldName() {
  const { name } = useSlice('world');
  const { cmd } = useEngine();
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <Button
        className="world-name"
        tip={{ title: t('topbar.rename.tip'), desc: t('topbar.rename.desc') }}
        onClick={() => setDraft(name)}
      >
        {name}
      </Button>
    );
  }
  return (
    <input
      className="text-input world-name-input"
      type="text"
      value={draft}
      maxLength={CREATOR.nameLength}
      aria-label={t('topbar.rename.tip')}
      spellCheck={false}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => {
        cmd.renameWorld(draft);
        setDraft(null);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key !== 'Escape') return;
        // The field alone reacts to this key, not the panels behind it.
        event.nativeEvent.stopImmediatePropagation();
        event.stopPropagation();
        setDraft(null);
      }}
    />
  );
}

function SeedChip() {
  const { seed } = useSlice('world');
  const { cmd } = useEngine();
  return (
    <Button
      className="seed-chip"
      tip={{ title: t('topbar.seed.tip'), desc: t('topbar.seed.desc') }}
      onClick={() => cmd.copySeed()}
    >
      <span className="seed-word">{t('topbar.seed')}</span>
      <span className="seed-text">{seed}</span>
      <Icon id="copy" />
    </Button>
  );
}

function DateBlock() {
  const { year, season, seasonProgress, paused } = useSlice('time');
  return (
    <div className="date" data-paused={paused || undefined} {...tipProps({ title: t('topbar.date.tip'), desc: t('topbar.date.desc') })}>
      <Icon id={season} />
      <div className="date-text">
        <span className="date-label">
          <Digits>{t('time.year', { year: year < 10_000 ? year : year.toLocaleString('en') })}</Digits>
          <span className="date-season">{t('time.season', { season: t(`season.${season}`) })}</span>
        </span>
        {/* A new key per season: the bar starts over instead of running backwards. */}
        <span className="date-track">
          <span
            key={`${year}-${season}`}
            className="date-fill"
            style={{ transform: `scaleX(${seasonProgress})` }}
          />
        </span>
      </div>
    </div>
  );
}

function SpeedControls() {
  const { paused, speedIndex, effectiveSpeed } = useSlice('time');
  const { agesOpen } = useSlice('shell');
  const { cmd } = useEngine();
  const pauseTip = paused
    ? { title: t('topbar.resume.tip'), desc: t('topbar.resume.desc') }
    : { title: t('topbar.pause.tip'), desc: t('topbar.pause.desc') };
  return (
    <div className="speeds" role="group" aria-label={t('topbar.speeds')}>
      <IconButton
        icon={paused ? 'play' : 'pause'}
        selected={paused}
        tip={{ ...pauseTip, cap: HOTKEYS.pause.cap }}
        onClick={() => cmd.togglePause()}
      />
      {SPEEDS.map((speed, index) => (
        <Button
          key={speed}
          className="speed"
          selected={!paused && index === speedIndex}
          tip={{
            title: t('topbar.speed.tip', { speed }),
            desc: t('topbar.speed.desc', { seconds: SECONDS_PER_YEAR / speed }),
            cap: SPEED_HOTKEYS[index].cap,
          }}
          onClick={() => cmd.setSpeed(index)}
        >
          {t('time.speed', { speed })}
        </Button>
      ))}
      <IconButton
        icon="hourglass"
        selected={agesOpen}
        tip={{ title: t('ages.tip'), desc: t('ages.desc'), cap: HOTKEYS.ages.cap }}
        onClick={() => cmd.ages.toggle()}
      />
      {effectiveSpeed !== null && !paused && (
        <span
          className="throttled"
          {...tipProps({ title: t('topbar.throttled.tip'), desc: t('topbar.throttled.desc') })}
        >
          <Digits>
            {t('time.throttled', {
              speed: SPEEDS[speedIndex],
              effective: effectiveSpeed < 10 ? effectiveSpeed.toFixed(1) : effectiveSpeed.toFixed(0),
            })}
          </Digits>
        </span>
      )}
    </div>
  );
}

function Counters() {
  const { animals, people, trees } = useSlice('life');
  const { populationOpen } = useSlice('shell');
  const { cmd } = useEngine();
  return (
    <div className="counters">
      <Button
        className="counter"
        selected={populationOpen}
        tip={{ title: t('topbar.people.tip'), desc: t('topbar.people.desc') }}
        onClick={() => cmd.togglePopulation()}
      >
        <Icon id="human" />
        <Counter value={people} />
      </Button>
      <Button
        className="counter"
        selected={populationOpen}
        tip={{ title: t('topbar.animals.tip'), desc: t('topbar.animals.desc') }}
        onClick={() => cmd.togglePopulation()}
      >
        <Icon id="paw" />
        <Counter value={animals} />
      </Button>
      <span className="counter counter-trees" {...tipProps({ title: t('topbar.trees.tip'), desc: t('topbar.trees.desc') })}>
        <Icon id="tree" />
        <Counter value={trees} />
      </span>
    </div>
  );
}

function ViewControls() {
  const { settingsOpen, mapMenuOpen, sectionOpen, kingdomsOpen, chronicleOpen, controlsOpen, fullscreen } = useSlice('shell');
  const { mapMode } = useSlice('view');
  const { cmd } = useEngine();
  const expanded = fullscreen !== 'off';
  return (
    <>
      <IconButton
        icon="crown"
        selected={kingdomsOpen}
        tip={{ title: t('topbar.kingdoms.tip'), desc: t('topbar.kingdoms.desc'), cap: HOTKEYS.kingdoms.cap }}
        onClick={() => cmd.toggleKingdoms()}
      />
      <IconButton
        icon="scroll"
        selected={chronicleOpen}
        tip={{ title: t('topbar.chronicle.tip'), desc: t('topbar.chronicle.desc'), cap: HOTKEYS.chronicle.cap }}
        onClick={() => cmd.reader.toggle()}
      />
      <IconButton
        icon="map"
        selected={mapMenuOpen || mapMode !== 'terrain'}
        tip={{ title: t('topbar.map.tip'), desc: t('topbar.map.desc'), cap: HOTKEYS.mapNext.cap }}
        onClick={() => cmd.toggleMapMenu()}
      />
      <IconButton
        icon="section"
        selected={sectionOpen}
        tip={{ title: t('section.tip'), desc: t('section.desc'), cap: HOTKEYS.section.cap }}
        onClick={() => cmd.toggleSection()}
      />
      <IconButton
        icon="settings"
        selected={settingsOpen}
        tip={{ title: t('topbar.settings.tip'), desc: t('topbar.settings.desc') }}
        onClick={() => cmd.toggleSettings()}
      />
      <IconButton
        icon="help"
        selected={controlsOpen}
        tip={{ title: t('topbar.controls.tip'), desc: t('topbar.controls.desc'), cap: HOTKEYS.controls.cap }}
        onClick={() => cmd.toggleControls()}
      />
      <IconButton
        icon={expanded ? 'windowed' : 'fullscreen'}
        selected={expanded}
        tip={
          expanded
            ? { title: t('topbar.windowed.tip'), desc: t('topbar.windowed.desc'), cap: HOTKEYS.close.cap }
            : { title: t('topbar.fullscreen.tip'), desc: t('topbar.fullscreen.desc') }
        }
        onClick={() => cmd.toggleFullscreen()}
      />
    </>
  );
}
