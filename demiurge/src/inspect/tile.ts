import { BANDS, BIOME, BIOMES, CLIMATE, CLIMATE_TABLE, RESOURCES, ROAD, ROAD_KEYS, ROADS, SEA, STAGE, TREES, VEGETATION, WATER } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { yearly } from '../civ/Traffic';
import { t, type StrKey } from '../engine/strings';
import type { IconId } from '../render/icons';
import { FRUIT } from '../sim/Vegetation';
import { landHeight, toMeters, type World } from '../world/World';
import { stageVisits } from '../world/Woods';
import { airRows, cropRows, grassWeather } from './air';
import { weatherRows } from './weather';
import { fateSection } from './fate';
import { dateOf } from './course';
import { fieldAt } from '../war/Battlefield';
import { inLair } from '../dragon/Dragon';
import { groundRows, seaRows } from './hydrosphere';
import { crustRows, riverRows } from './planet';
import { slopeSections } from './slopes';
import { earthRows } from './earth';
import { perilRows } from './perils';
import { iceRows } from './ice';
import { loadRows } from './loads';
import { dikeRows } from './water';
import { ditchRows } from './canals';
import { tempestSections } from './tempest';
import { basaltReason, upheavalSections } from './upheaval';
import type { InspectorModel, InspectorRow, Tone } from './model';

const STAGES = Object.entries(STAGE) as Array<[keyof typeof STAGE, number]>;
const stageKey = (stage: number): keyof typeof STAGE => STAGES.find(([, value]) => value === stage)?.[0] ?? 'none';

const ICONS: Record<(typeof BIOMES)[number]['key'], IconId> = {
  none: 'inspect', deepOcean: 'deepOcean', ocean: 'deepOcean', shallows: 'shallowWater', lake: 'shallowWater', beach: 'sand',
  desert: 'sand', savanna: 'grass', grassland: 'grass', forest: 'tree', jungle: 'tree', swamp: 'plantForest', taiga: 'plantForest',
  tundra: 'snow', snow: 'snow', hills: 'hills', mountains: 'mountain', peaks: 'mountain', soil: 'soil', crater: 'meteor', ashland: 'dragon', basalt: 'basalt',
};

export const percent = (share: number): string => t('inspect.percent', { n: Math.round(share * 100) });
export const tone = (share: number): Tone => (share > 0.55 ? 'good' : share > 0.25 ? 'fair' : 'bad');
const whole = (n: number): string => Math.round(n).toLocaleString('en');
const degrees = (n: number): string => String(Math.round(n)).replace('-', '−');
export const years = (n: number): string =>
  n < 1 ? t('inspect.months') : Math.round(n) === 1 ? t('inspect.year') : t('inspect.years', { n: Math.round(n) });

/** Everything there is to know about one tile, with reasons. */
export function describeTile(s: Sim, i: number): InspectorModel {
  const { world } = s;
  const deep = world.isDeep(i);
  const sections = deep
    ? [{ label: t('inspect.water'), rows: [...waterRows(s, i), ...seaRows(s, i)] }]
    : [
        { label: t('inspect.land'), rows: landRows(s, i) },
        { label: t('inspect.nature'), rows: natureRows(s, i) },
      ];
  sections.push({ label: t('inspect.deep'), rows: [...riverRows(s, i), ...groundRows(s, i), ...crustRows(s, i), ...perilRows(s, i)] });
  sections.push(...slopeSections(s, i));
  sections.push(...tempestSections(s, i));
  sections.push(...upheavalSections(s, i));
  sections.push(...fateSection(s, (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5));
  sections.push(...fieldSection(s, (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5));
  sections.push({ label: t('inspect.place'), rows: [ownerRow(s, i), ...placeRows(world, i)] });
  return {
    key: `tile ${i}`,
    title: t(`biome.${BIOMES[world.biome[i]].key}`),
    subtitle: biomeReason(s, i),
    icon: ICONS[BIOMES[world.biome[i]].key],
    sections,
    actions: [{ id: 'flyTo', labelKey: 'inspect.flyTo', descKey: 'inspect.flyTo.desc' }],
  };
}

/** The battle that was fought here, as long as something of it is left to see. */
function fieldSection({ battles }: Sim, x: number, y: number): InspectorModel['sections'] {
  const field = fieldAt(battles.fields, x, y);
  if (!field) return [];
  const { place, winner, loser, fallen, people, tick } = field;
  const why = t(fallen > 0 ? 'inspect.field.why' : 'inspect.field.why.none', { winner, loser, fallen, people });
  return [{ label: t('inspect.field'), rows: [{ label: t('inspect.field.battle', { place }), value: dateOf(tick), why }] }];
}

/** Why is it what it is? The same order in which `classify` decides. */
export function biomeReason(s: Sim, i: number): string {
  const { world, dragons } = s;
  const kind = world.water[i];
  if (kind === WATER.ocean) return t('why.sea');
  if (kind === WATER.lake) return t('why.lake');
  const painted = world.biomeOverride[i];
  if (painted === BIOME.ashland) return t('why.ashland');
  if (painted === BIOME.basalt) return basaltReason(s, i);
  if (painted === BIOME.crater) return t(inLair(dragons.list, (i % world.w) + 0.5, ((i / world.w) | 0) + 0.5) ? 'why.lair' : 'why.crater');
  if (painted !== 0) return t('why.painted');
  const biome = world.biome[i];
  if (biome === BIOME.beach) return t('why.beach');
  const meters = whole(toMeters(world.height[i]));
  const land = landHeight(world.height[i]);
  if (land > BANDS.hills) {
    const frozen = biome === BIOME.peaks || (biome === BIOME.snow && world.temperature[i] < CLIMATE_TABLE.polar);
    return t(frozen ? 'why.summit' : 'why.high', { n: meters });
  }
  return t('why.climate', {
    t: degrees(world.temperature[i]),
    m: Math.round(world.moistureAt(i) * 100),
    source: moistureSource(world, i),
  });
}

function moistureSource(world: World, i: number): string {
  if (world.wet[i] > 40) return t('why.source.rain');
  const fresh = Math.round(world.riverDistance[i]);
  if (fresh <= 1) return t('why.source.bank');
  if (fresh <= 12) return t('why.source.river', { n: fresh });
  return t(seaNearby(world, i) ? 'why.source.coast' : 'why.source.dry');
}

/** Looks in eight directions: enough to say "close to the sea". */
function seaNearby(world: World, i: number): boolean {
  const x = i % world.w;
  const y = (i / world.w) | 0;
  for (let d = 0; d < 8; d++) {
    const angle = (d * Math.PI) / 4;
    for (let r = 4; r <= 24; r += 4) {
      const j = world.at(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      if (j >= 0 && world.water[j] === WATER.ocean) return true;
    }
  }
  return false;
}

function temperatureRow(world: World, i: number): InspectorRow {
  const value = t('inspect.celsius', { n: degrees(world.temperature[i]) });
  const height = Math.max(0, toMeters(world.height[i]));
  const lost = Math.round((height * CLIMATE.lapsePerKm) / 1000);
  if (lost >= 4) return { label: t('inspect.temperature'), value, why: t('why.cold', { n: lost }) };
  const latitude = Math.abs((((i / world.w) | 0) + 0.5) / world.h - 0.5) * 2;
  const band = latitude > 0.7 ? 'cold' : latitude < 0.3 ? 'warm' : 'mild';
  return { label: t('inspect.temperature'), value, why: t(`why.latitude.${band}`) };
}

function waterRows(s: Sim, i: number): InspectorRow[] {
  const { world } = s;
  const depth = world.water[i] === WATER.lake ? toMeters(SEA) - toMeters(SEA - (world.level[i] - world.height[i])) : -toMeters(world.height[i]);
  const fish = world.fish[i] / 255;
  return [
    { label: t('inspect.depth'), value: t('inspect.meters', { n: whole(Math.max(1, depth)) }) },
    ...iceRows(s, i),
    ...loadRows(s, i),
    temperatureRow(world, i),
    ...airRows(s, i),
    ...weatherRows(s, i),
    { label: t('inspect.fishStock'), value: percent(fish), bar: fish, tone: tone(fish) },
  ];
}

/** The way on this tile, and how it came to be. */
function wayRow(world: World, i: number): InspectorRow {
  const level = world.road[i];
  const steps = Math.round(yearly(world, i));
  const bridge = world.water[i] === WATER.river;
  const pace = level === ROAD.path && bridge ? ROADS.ford : ROADS.pace[level];
  return {
    label: t('inspect.way'),
    value: t(bridge && level > 0 ? (level === ROAD.path ? 'way.ford' : 'way.bridge') : `way.${ROAD_KEYS[level]}`),
    why: level === ROAD.none ? t('why.way.trodden', { n: steps }) : t('why.way', { n: steps, pace: Math.round((pace - 1) * 100).toString().replace('-', '\u2212') }),
  };
}

function landRows(s: Sim, i: number): InspectorRow[] {
  const { world } = s;
  const moisture = world.moistureAt(i);
  const fertility = world.fertilityAt(i);
  const limit = world.grassLimit(i) / 255;
  const grass = Math.min(world.grass[i] / 255, 1);
  const rows: InspectorRow[] = [
    { label: t('inspect.elevation'), value: t('inspect.meters', { n: whole(toMeters(world.height[i])) }) },
    temperatureRow(world, i),
    ...airRows(s, i),
    ...weatherRows(s, i),
    { label: t('inspect.moisture'), value: percent(moisture), bar: moisture, tone: 'plain', why: capital(moistureSource(world, i)) },
    { label: t('inspect.fertility'), value: percent(fertility), bar: fertility, tone: tone(fertility) },
    { label: t('inspect.grass'), value: percent(grass), bar: grass, tone: limit < 0.02 ? 'plain' : tone(grass / limit), why: world.road[i] !== ROAD.none ? t('why.worn') : grassReason(s, i, grass, limit) },
  ];
  rows.push(...earthRows(s, i), ...cropRows(s, i), ...ditchRows(s, i), ...dikeRows(s, i));
  if (world.road[i] !== ROAD.none || yearly(world, i) >= 1) rows.push(wayRow(world, i));
  return rows;
}

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

function grassReason(s: Sim, i: number, grass: number, limit: number): string {
  if (limit < 0.02) return t('why.barren');
  if (grass > limit * 0.9) return t('why.full');
  return grassWeather(s, i, limit) ?? t(grass < limit * 0.4 ? 'why.grazed' : 'why.growing', { n: Math.round(limit * 100) });
}

function natureRows(s: Sim, i: number): InspectorRow[] {
  const { world } = s;
  const rows: InspectorRow[] = [];
  const stage = world.treeStage[i];
  if (stage !== STAGE.none) {
    const species = world.treeSpecies[i];
    const x = i % world.w;
    const y = (i / world.w) | 0;
    let visits = world.treeAge[i];
    // The age counts within one stage of life; add those it has already passed.
    if (stage <= STAGE.old) for (let k: number = STAGE.sapling; k < stage; k++) visits += stageVisits(species, k, x, y);
    const age = t('inspect.tree.age', { years: years(visits / VEGETATION.visitsPerYear) });
    rows.push({
      label: t('inspect.tree'),
      value: t('inspect.tree.value', { species: t(`tree.${TREES[species].key}`), stage: t(`treeStage.${stageKey(stage)}` as StrKey) }),
      why: stage > STAGE.old ? undefined : world.berries[i] === FRUIT.ripe ? t('inspect.tree.ripe') : capital(age),
    });
  } else rows.push({ label: t('inspect.tree'), value: t('tree.none') });
  const ore = world.resource[i];
  rows.push({
    label: t('inspect.resource'),
    value: ore === 0 ? t('inspect.resource.none') : t('inspect.resource.value', { name: t(`resource.${RESOURCES[ore].key}`), n: world.resourceAmount[i] }),
  });
  rows.push(fireRow(world, i));
  return rows;
}

function fireRow(world: World, i: number): InspectorRow {
  const label = t('inspect.fire');
  if (world.fire[i] !== 0) {
    return { label, value: t('inspect.fire.burning'), bar: world.fire[i] / 255, tone: 'bad', why: t('inspect.fire.fuel', { n: Math.round((world.fuel[i] / 255) * 100) }) };
  }
  if (world.ash[i] > 0) return { label, value: t('inspect.fire.ash'), why: t('inspect.fire.ash.why') };
  if (world.scorch[i] > 60) return { label, value: t('inspect.fire.scorched') };
  return { label, value: t(world.wet[i] > 60 ? 'inspect.fire.wet' : 'inspect.fire.none') };
}

/** The city that holds this tile, and its kingdom. */
function ownerRow(s: Sim, i: number): InspectorRow {
  const label = t('inspect.realm.owner');
  const city = s.cities.get(s.world.owner[i]);
  const realm = city && s.kingdoms.get(city.realm);
  if (!realm) return { label, value: t('inspect.realm.nobody'), why: t('inspect.realm.nobody.why') };
  return { label, value: city.name, why: s.kingdoms.isCapital(city) ? t('inspect.realm.capitalOf', { name: realm.name }) : `${realm.name}.` };
}

function placeRows(world: World, i: number): InspectorRow[] {
  const rows: InspectorRow[] = [];
  if (world.water[i] === WATER.river) {
    rows.push({
      label: t('inspect.river'),
      value: t('inspect.river.value', { n: whole(world.flow[i]) }),
      why: world.spring[i] !== 0 ? t('inspect.river.spring') : undefined,
    });
  }
  const id = world.landmass[i];
  const lake = id < 0 ? world.lakes[-id - 1] : undefined;
  if (lake && lake.name !== '') {
    rows.push({ label: t('inspect.landmass'), value: t('inspect.landmass.lake', { name: lake.name }), why: t('inspect.landmass.lakeSize', { n: whole(lake.tiles) }) });
  } else if (id > 0) {
    rows.push({ label: t('inspect.landmass'), value: t('inspect.landmass.value', { n: whole(world.landmassTiles[id - 1] ?? 1) }) });
  } else if (id === 0) rows.push({ label: t('inspect.landmass'), value: t('inspect.landmass.sea') });
  rows.push({ label: t('inspect.home'), value: t('inspect.at', { x: i % world.w, y: (i / world.w) | 0 }) });
  return rows;
}
