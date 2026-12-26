import { DRAGON, TICKS_PER_YEAR } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { isAlive, MOOD, type Dragon } from '../dragon/Dragon';
import type { InspectorModel, InspectorRow, Tone } from './model';
import { followActions } from './creature';
import { percent, years } from './tile';
import { personLinks } from './names';

/** Cities and kingdoms shown at most. */
const RAIDS = 4;
const FOES = 3;

const health = (share: number): Tone => (share > 0.66 ? 'good' : share > DRAGON.weak ? 'fair' : 'bad');

/** The two weightiest reasons for a flight, in words. */
const because = (d: Dragon): string =>
  t('dragon.because', { reasons: [...d.reasons].filter(({ points }) => points > 0).sort((a, b) => b.points - a.points).slice(0, 2).map(({ key, points }) => `${t(`dragon.aim.${key}`)} +${Math.round(points)}`).join(', ') });

/** What it is doing, and why. */
function doing(s: Sim, d: Dragon): { value: string; why?: string } {
  const city = s.cities.get(d.city)?.name ?? '';
  switch (d.mood) {
    case MOOD.arrive:
      return { value: t('dragon.arrive'), why: t('dragon.arrive.why') };
    case MOOD.rest:
      return { value: t('dragon.rest'), why: t(d.health < 1 ? 'dragon.rest.heals' : 'dragon.rest.why') };
    case MOOD.raid:
      return { value: t('dragon.raid', { city }), why: because(d) };
    case MOOD.burn:
      return city === '' ? { value: t('dragon.burn.lair'), why: t('dragon.burn.lair.why') } : { value: t('dragon.burn', { city }), why: because(d) };
    case MOOD.hunt:
      return { value: t('dragon.hunt'), why: because(d) };
    case MOOD.feast:
      return { value: t('dragon.feast') };
    case MOOD.home:
      return { value: t('dragon.home'), why: d.loot >= 1 ? t('dragon.home.loot', { gold: Math.round(d.loot) }) : t(d.health < DRAGON.weak ? 'dragon.home.hurt' : 'dragon.home.why') };
    case MOOD.guard:
      return { value: t('dragon.guard'), why: t('dragon.guard.why') };
    case MOOD.fall:
      return { value: t('dragon.fall') };
    default:
      return { value: t('dragon.dead') };
  }
}

/** Everything there is to know about a dragon, or about its bones. */
export function describeDragon(s: Sim, d: Dragon, following: boolean): InspectorModel {
  const alive = isAlive(d);
  const now: InspectorRow[] = [{ label: t('inspect.doing'), ...doing(s, d) }];
  if (alive) {
    now.push(
      { label: t('inspect.health'), value: percent(d.health), bar: d.health, tone: health(d.health), why: t('inspect.dragon.health.why', { weak: Math.round(DRAGON.weak * 100) }) },
      { label: t('inspect.dragon.hunger'), value: percent(d.hunger), bar: d.hunger, tone: 'plain', why: t('inspect.dragon.hunger.why') },
    );
  } else {
    now.push({ label: t('inspect.dragon.slayer'), value: d.slayer === '' ? t('inspect.dragon.slayer.sky') : s.folk.get(d.slayerId) ? '' : d.slayer, links: personLinks(s, d.slayerId), why: d.slayerRealm === '' ? undefined : t('inspect.dragon.slayer.why', { realm: d.slayerRealm }) });
  }
  const gold = Math.round(d.hoard);
  now.push({ label: t('inspect.dragon.hoard'), value: t('inspect.dragon.hoard.gold', { n: gold }), why: t(alive ? 'inspect.dragon.hoard.why' : gold > 0 ? 'inspect.dragon.hoard.dead' : 'inspect.dragon.hoard.gone') });
  const sections: InspectorModel['sections'] = [
    { label: t('inspect.dragon.state'), rows: now },
    {
      label: t('inspect.dragon.record'),
      rows: [
        { label: t('inspect.dragon.people'), value: String(d.people) },
        { label: t('inspect.dragon.houses'), value: String(d.houses) },
        { label: t('inspect.dragon.beasts'), value: String(d.beasts) },
        { label: t('inspect.dragon.since'), value: years((s.tick - d.since) / TICKS_PER_YEAR) },
      ],
    },
  ];
  if (d.raids.length > 0) {
    sections.push({
      label: t('inspect.dragon.raids'),
      rows: d.raids.slice(-RAIDS).reverse().map((raid) => ({
        label: raid.name, value: t('inspect.dragon.raid', { people: raid.people }), why: t('inspect.dragon.raid.why', { years: years((s.tick - raid.at) / TICKS_PER_YEAR), houses: raid.houses }),
      })),
    });
  }
  const { anger: need } = DRAGON.hunt;
  const foes = [...d.anger].map(([id, n]) => ({ realm: s.kingdoms.get(id), n })).filter(({ realm, n }) => realm && n >= 1).sort((a, b) => b.n - a.n).slice(0, FOES);
  if (alive && foes.length > 0) {
    sections.push({
      label: t('inspect.dragon.anger'),
      rows: foes.map(({ realm, n }) => ({ label: realm?.name ?? '', value: t('inspect.dragon.anger.of', { n: Math.round(n), need }), bar: Math.min(1, n / need), tone: n >= need ? 'bad' : 'plain', why: t('inspect.dragon.anger.why', { need }) })),
    });
  }
  return {
    key: `dragon ${d.id}`, title: d.name, subtitle: t(alive ? 'inspect.dragon' : 'inspect.dragon.dead'), icon: 'dragon', sections,
    actions: followActions(following),
  };
}
