import { BIOMES, ERAS, GOODS, HOTKEYS, MAP_MODE_IDS, RACES, RESOURCES, SCALES, TRADE_MAP, type MapModeId, type ScaleId } from '../engine/config';
import type { Stance } from '../engine/snapshot';
import { t } from '../engine/strings';
import { FORCE_COLORS } from '../render/ForceMaps';
import { cultureColor, FAITHLESS_COLOR } from '../render/MindMap';
import { BIOME_COLORS, FISH_COLOR, RESOURCE_COLORS } from '../render/MapModes';
import { kingdomRamp } from '../render/Palette';
import { STANCE_COLORS } from '../render/RelationMap';
import { CLOSED_COLOR, goodColor } from '../render/TradeMap';
import { Arms } from './Arms';
import { Button, IconButton, Keycap } from './Button';
import { useEngine, useSlice } from './engine';
import { tipProps } from './Tooltip';
import { usePresence } from './usePresence';

export function MapModeMenu() {
  const { mapMenuOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(mapMenuOpen);
  return mounted ? <Menu closing={closing} /> : null;
}

function Menu({ closing }: { closing: boolean }) {
  const { mapMode } = useSlice('view');
  const { cmd } = useEngine();
  return (
    <aside className="panel map-menu" aria-label={t('topbar.map.tip')} data-closing={closing || undefined}>
      <header className="panel-head">
        <h2 className="panel-title">{t('topbar.map.tip')}</h2>
        <span className="map-menu-caps">
          <Keycap>{HOTKEYS.mapNext.cap}</Keycap>
          <Keycap>{HOTKEYS.mapBack.cap}</Keycap>
        </span>
      </header>
      <div role="radiogroup" aria-label={t('topbar.map.tip')}>
        {MAP_MODE_IDS.map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={mode === mapMode}
            className="map-menu-item"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => cmd.setMapMode(mode)}
          >
            <span className="map-menu-name">{t(`mode.${mode}`)}</span>
            <span className="map-menu-desc">{t(`mode.${mode}.desc`)}</span>
          </button>
        ))}
      </div>
    </aside>
  );
}

/** Only while a thematic map is on: the terrain explains itself. */
export function MapLegend() {
  const { mapMode } = useSlice('view');
  const { mounted, closing } = usePresence(mapMode !== 'terrain');
  const { cmd } = useEngine();
  if (!mounted) return null;
  return (
    <aside className="panel legend" aria-label={t('legend.label')} data-closing={closing || undefined}>
      <header className="legend-head">
        <h2 className="legend-title">{t(`mode.${mapMode}`)}</h2>
        <IconButton
          icon="close"
          className="legend-close"
          tip={{ title: t('common.close'), desc: t('mode.terrain.desc') }}
          onClick={() => cmd.setMapMode('terrain')}
        />
      </header>
      <LegendBody mode={mapMode} />
    </aside>
  );
}

function LegendBody({ mode }: { mode: MapModeId }) {
  switch (mode) {
    case 'terrain':
      return null;
    case 'biomes':
      return (
        <ul className="legend-swatches" data-dense>
          {BIOMES.map((b, i) => i > 0 && <Swatch key={b.key} color={BIOME_COLORS[i]} label={t(`biome.${b.key}`)} />)}
        </ul>
      );
    case 'resources':
      return (
        <ul className="legend-swatches">
          {RESOURCES.map((r, i) => i > 0 && <Swatch key={r.key} color={RESOURCE_COLORS[i]} label={t(`resource.${r.key}`)} />)}
          <Swatch color={FISH_COLOR} label={t('resource.fish')} />
        </ul>
      );
    case 'elevation':
      return <Scale id={mode} marks={[-6000, 0, 4800]} format={(v) => t('legend.meters', { value: v.toLocaleString('en') })} />;
    case 'temperature':
      return <Scale id={mode} marks={[-30, 0, 36]} format={(v) => t('legend.celsius', { value: v })} />;
    case 'sites':
      return <Sites />;
    case 'political':
      return <Realms />;
    case 'relations':
      return <Relations />;
    case 'cultures':
      return <Cultures />;
    case 'faiths':
      return <Faiths />;
    case 'trade':
      return <Trade />;
    case 'wind':
      return <Scale id={mode} marks={[0, 0.75, 1.6]} format={(v) => t(v === 0 ? 'legend.wind.calm' : v < 1 ? 'legend.wind.strong' : 'legend.wind.storm')} />;
    case 'waters':
      return <Waters />;
    case 'dangers':
      return <Dangers />;
    case 'life':
      return <Scale id={mode} marks={[0, 0.5, 1]} format={(v) => t(v === 0 ? 'legend.life.none' : v === 1 ? 'legend.life.many' : 'legend.life.some')} />;
    default:
      return <Scale id={mode} marks={[0, 0.5, 1]} format={(v) => t('legend.percent', { value: v * 100 })} />;
  }
}

function Sites() {
  const { race } = useSlice('view');
  return (
    <>
      <Scale id="sites" marks={[0, 0.5, 1]} format={(v) => t(v === 0 ? 'legend.sites.poor' : v === 1 ? 'legend.sites.good' : 'legend.sites.fair')} />
      <p className="legend-note">{t('legend.sites.for', { people: t(`species.${RACES[race].key}.many`) })}</p>
    </>
  );
}

function Waters() {
  return (
    <>
      <Scale id="soak" of="waters" marks={[0, 1]} format={(v) => t(v === 0 ? 'legend.waters.dry' : 'legend.waters.full')} />
      <Scale id="waves" of="waters" marks={[0, 1.5]} format={(v) => t(v === 0 ? 'legend.waters.calm' : 'legend.waters.wild')} />
      <ul className="legend-swatches">
        <Swatch color={FORCE_COLORS.river} label={t('legend.waters.river')} />
        <Swatch color={FORCE_COLORS.risen} label={t('legend.waters.risen')} />
        <Swatch color={FORCE_COLORS.flood} label={t('legend.waters.flood')} />
      </ul>
    </>
  );
}

function Dangers() {
  return (
    <>
      <ul className="legend-swatches">
        <Swatch color={FORCE_COLORS.gives} label={t('legend.dangers.gives')} />
        <Swatch color={FORCE_COLORS.near} label={t('legend.dangers.near')} />
        <Swatch color={FORCE_COLORS.plain} label={t('legend.dangers.plain')} />
        <Swatch color={FORCE_COLORS.coast} label={t('legend.dangers.coast')} />
      </ul>
      <p className="legend-note">{t('legend.dangers.note')}</p>
    </>
  );
}

/** Kingdoms named in the legend; the rest are counted. */
const NAMED = 8;

function Realms() {
  const realms = useSlice('realms');
  if (realms.length === 0) return <p className="legend-note">{t('legend.political.none')}</p>;
  return (
    <>
      <ul className="legend-swatches legend-realms">
        {realms.slice(0, NAMED).map(({ id, name, color, cities, people, era }) => (
          <li key={id}>
            <span className="legend-swatch" style={{ background: kingdomRamp(color - 1).hex[2] }} />
            <span>{name}</span>
            <span className="legend-count">
              {t('legend.political.row', {
                era: t(`era.${ERAS[era].key}`),
                ...countOf(cities, people),
              })}
            </span>
          </li>
        ))}
      </ul>
      {realms.length > NAMED && <p className="legend-note">{t('legend.political.more', { n: realms.length - NAMED })}</p>}
    </>
  );
}

const countOf = (cities: number, people: number) => ({
  cities: cities === 1 ? t('legend.political.city') : t('legend.political.cities', { n: cities }),
  people: people === 1 ? t('legend.political.person') : t('legend.political.people', { n: people.toLocaleString('en') }),
});

/** Every name opens what is known about its culture. */
function Cultures() {
  const cultures = useSlice('cultures');
  const { cmd } = useEngine();
  if (cultures.length === 0) return <p className="legend-note">{t('legend.cultures.none')}</p>;
  return (
    <>
      <ul className="legend-swatches legend-realms">
        {cultures.slice(0, NAMED).map(({ id, name, race, cities, people }) => (
          <li key={id}>
            <span className="legend-swatch" style={{ background: cultureColor(id) }} />
            <Button className="person-link" tip={{ title: t('culture.name', { name }), desc: t('legend.cultures.tip') }} onClick={() => cmd.openLink(id, 'culture')}>
              <span>{name}</span>
            </Button>
            <span className="legend-count">{t('legend.cultures.row', { race: t(`adjective.${RACES[race].key}`), ...countOf(cities, people) })}</span>
          </li>
        ))}
      </ul>
      {cultures.length > NAMED && <p className="legend-note">{t('legend.political.more', { n: cultures.length - NAMED })}</p>}
    </>
  );
}

/** Every name opens what is known about its faith. */
function Faiths() {
  const faiths = useSlice('faiths');
  const { cmd } = useEngine();
  if (faiths.length === 0) return <p className="legend-note">{t('legend.faiths.none')}</p>;
  return (
    <ul className="legend-swatches legend-realms legend-faiths">
      {faiths.map(({ id, name, race, sign, branch, cities, people }) => (
        <li key={id} className="legend-faith">
          <Arms of={{ seed: id, race, sign, branch }} />
          <Button className="person-link" tip={{ title: name, desc: t('legend.faiths.tip') }} onClick={() => cmd.openLink(id, 'faith')}>
            <span>{name}</span>
          </Button>
          <span className="legend-count">{t('legend.faiths.row', countOf(cities, people))}</span>
        </li>
      ))}
      <Swatch color={FAITHLESS_COLOR} label={t('legend.faiths.faithless')} />
    </ul>
  );
}

/** The colors on the map, and the richest routes: every name opens its card. */
function Trade() {
  const routes = useSlice('routes');
  const { cmd } = useEngine();
  if (routes.length === 0) return <p className="legend-note legend-trade">{t('legend.trade.none')}</p>;
  return (
    <div className="legend-trade">
      <ul className="legend-swatches" data-dense>
        {GOODS.map(({ key }, g) => routes.some((r) => r.good === g && !r.closed) && <Swatch key={key} color={goodColor(g)} label={t(`good.${key}`)} />)}
        {routes.some((r) => r.closed) && <Swatch color={CLOSED_COLOR} label={t('legend.trade.closed')} />}
      </ul>
      <ul className="legend-swatches legend-realms legend-routes">
        {routes.slice(0, TRADE_MAP.rows).map(({ id, name, sea, closed, worth, good }) => (
          <li key={id}>
            <span className="legend-swatch" style={{ background: closed ? CLOSED_COLOR : goodColor(good) }} />
            <Button className="person-link" tip={{ title: name, desc: t('legend.trade.tip') }} onClick={() => cmd.openLink(id, 'route')}>
              <span>{name}</span>
            </Button>
            <span className="legend-count">{t(closed ? 'legend.trade.row.closed' : 'legend.trade.row', { way: t(sea ? 'legend.trade.sea' : 'legend.trade.land'), n: worth.toLocaleString('en') })}</span>
          </li>
        ))}
      </ul>
      {routes.length > TRADE_MAP.rows && <p className="legend-note">{t('legend.trade.more', { n: routes.length - TRADE_MAP.rows })}</p>}
      <p className="legend-note">{t('legend.trade.width')}</p>
    </div>
  );
}

/** Only what is on the map, in the order from friend to foe. */
function Relations() {
  const realms = useSlice('realms');
  const seer = realms.find(({ stance }) => stance === 'own');
  if (!seer) return <p className="legend-note">{t('kingdoms.none')}</p>;
  return (
    <>
      <ul className="legend-swatches" data-dense>
        {(Object.keys(STANCE_COLORS) as Stance[]).map(
          (stance) => realms.some((r) => r.stance === stance) && <Swatch key={stance} color={STANCE_COLORS[stance]} label={t(`relation.${stance}`)} />,
        )}
      </ul>
      <p className="legend-note">{t('legend.relations.for', { name: seer.name })}</p>
    </>
  );
}

function Swatch({ color, label }: { color: string; label: string }) {
  return (
    <li>
      <span className="legend-swatch" style={{ background: color }} />
      {label}
    </li>
  );
}

function Scale({ id, of, marks, format }: { id: ScaleId; of?: MapModeId; marks: number[]; format: (value: number) => string }) {
  const mode = of ?? (id as MapModeId);
  const stops: ReadonlyArray<readonly [number, string]> = SCALES[id];
  const from = stops[0][0];
  const span = stops[stops.length - 1][0] - from;
  const at = (value: number): string => `${(((value - from) / span) * 100).toFixed(1)}%`;
  return (
    <div className="legend-scale" {...tipProps({ title: t(`mode.${mode}`), desc: t(`mode.${mode}.desc`) })}>
      <div
        className="legend-bar"
        style={{ background: `linear-gradient(to right, ${stops.map(([v, c]) => `${c} ${at(v)}`).join(', ')})` }}
      />
      <div className="legend-marks">
        {marks.map((value) => (
          <span key={value} style={{ left: at(value) }}>
            {format(value)}
          </span>
        ))}
      </div>
    </div>
  );
}
