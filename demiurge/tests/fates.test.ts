import { describe, expect, it } from 'vitest';
import type { City } from '../src/civ/City';
import type { Kingdom } from '../src/civ/Kingdoms';
import { FIRST_RACE, CITY, FATES, HOSTS, JOB, RELATION, TICKS_PER_YEAR, TRAITS, yearsToTicks } from '../src/engine/config';
import type { Sim } from '../src/engine/Sim';
import { kingdomView } from '../src/inspect/kingdom';
import { describePerson } from '../src/inspect/person';
import { traitsOf } from '../src/realm/Character';
import { heroesOf, patronOf, summon } from '../src/realm/Heroes';
import { sumOf, opinions, opinionOf } from '../src/realm/Opinions';
import { weighLoyalty } from '../src/realm/Loyalty';
import { mightOf } from '../src/realm/Might';
import { rulerOf, swayOf } from '../src/realm/Rulers';
import { claimants } from '../src/realm/Succession';
import { STATE } from '../src/sim/Creatures';
import { moraleOf } from '../src/war/Morale';
import { god } from './god';
import { courts, flat, run, temper, town } from './worlds';

const living = (s: Sim, c: City): number[] => c.members.filter((i) => s.animals.pool.alive[i] === 1 && s.animals.pool.state[i] !== STATE.dead);
const seat = (s: Sim, k: Kingdom): City => s.cities.get(k.capital) as City;

describe('Madness', () => {
  it('turns people of one city against each other, spares children, and ends by itself', () => {
    const s = flat();
    const c = town(s, 24);
    const { pool } = s.animals;
    const child = c.members[5];
    pool.age[child] = 4;
    const { people } = s.fates.madden(s, 100, 103, 9);
    expect(people).toBeGreaterThan(10);
    expect(pool.mad[child]).toBe(0);
    const before = living(s, c).length;
    run(s, 200);
    expect(living(s, c).some((i) => pool.hurtAt[i] > 0)).toBe(true);
    run(s, yearsToTicks(FATES.madness.lasts * 1.3));
    // Only a ruler stays mad for longer, and does not fight in the streets.
    expect(s.fates.mad.every((handle) => pool.job[pool.resolve(handle)] === JOB.ruler)).toBe(true);
    expect(s.fates.frenzy).toBe(false);
    const after = living(s, c).length;
    expect(after).toBeLessThan(before);
    expect(after).toBeGreaterThan(0);
  });

  it('is healed by a blessing', () => {
    const s = flat();
    town(s, 20);
    s.fates.madden(s, 100, 103, 9);
    expect(s.fates.mad.length).toBeGreaterThan(5);
    s.auras.cast(s, 1, 100, 103, 14);
    expect(s.fates.mad.length).toBe(0);
    s.fates.tick(s);
    expect(s.fates.frenzy).toBe(false);
  });

  it('makes a ruler dangerous to everybody, but does not send them into the streets', () => {
    const { s, a, b } = courts(0, 1);
    const i = rulerOf(s, a);
    const { pool } = s.animals;
    const trust = opinionOf(s, b, a);
    const { thrones } = s.fates.madden(s, pool.x[i], pool.y[i], 0.1);
    expect(thrones).toEqual([a]);
    const mad = TRAITS.findIndex(({ key }) => key === 'mad');
    expect(a.ruler?.traits).toContain(mad);
    expect(swayOf(a, 'war')).toBeGreaterThan(0.2);
    expect(opinionOf(s, b, a)).toBeLessThan(trust);
    expect(kingdomView(s, a).ruler.some(({ label }) => label === 'Mad')).toBe(true);
    expect(s.people.mind.consider(s, i)).not.toBe(10);
    pool.mad[i] = s.tick;
    s.fates.tick(s);
    expect(a.ruler?.traits).not.toContain(mad);
  });
});

describe('Discord and inspiration', () => {
  it('breaks a kingdom with its neighbors and with itself, until time heals it', () => {
    const { s, a, b } = courts(0, 0);
    const [before, theirs, loyal] = [opinionOf(s, a, b), opinionOf(s, b, a), seat(s, a).loyalty];
    s.fates.sow(s, a);
    expect(opinionOf(s, a, b)).toBeLessThan(before - 25);
    expect(opinionOf(s, b, a)).toBeLessThan(theirs - 25);
    expect(seat(s, a).loyalty).toBeLessThan(loyal);
    expect(weighLoyalty(s, a, seat(s, a)).find(({ key }) => key === 'discord')?.points).toBe(FATES.discord.loyalty);
    expect(kingdomView(s, a).state.some(({ label }) => label === 'Discord')).toBe(true);
    a.discord = 0.01;
    run(s, 40);
    expect(a.discord).toBe(0);
    expect(weighLoyalty(s, a, seat(s, a)).some(({ key }) => key === 'discord')).toBe(false);
  });

  it('fills a kingdom with fire: loyal, brave, strong, and no longer at odds with itself', () => {
    const { s, a, from } = courts(0, 0);
    from.jobs[JOB.soldier] = 12;
    s.fates.sow(s, a);
    const [aim, might] = [sumOf(weighLoyalty(s, a, seat(s, a))), mightOf(a)];
    s.fates.inspire(s, a);
    expect(a.discord).toBe(0);
    expect(sumOf(weighLoyalty(s, a, seat(s, a)))).toBeCloseTo(aim - FATES.discord.loyalty + FATES.inspire.loyalty, 0);
    expect(mightOf(a)).toBeCloseTo(might * FATES.inspire.might, 3);
    const view = kingdomView(s, a);
    expect(view.state.some(({ label }) => label === 'Inspired')).toBe(true);
    expect(view.might.items.some(({ label }) => label === 'Inspired by a god')).toBe(true);
    run(s, TICKS_PER_YEAR);
    expect(a.inspired).toBeCloseTo(FATES.inspire.lasts - 1, 1);
  });
});

describe('Force War and Force Peace', () => {
  it('takes the attacker first, then the victim, and can be taken back', () => {
    // Volunteers only, as the law has it at first: a smaller town could not send anybody.
    const { s, a, b, from, to } = courts(0, 2, 40, 32);
    s.diplomacy.bind(s, a, b, RELATION.alliance);
    const g = god(s);
    g.use('forceWar');
    g.hover(from.x + 4, from.y + 2);
    expect(g.powers.preview).toMatchObject({ shape: 'realm', realm: a.id, from: 0, valid: true });
    g.stroke([[from.x + 4, from.y + 2]]);
    g.hover(to.x + 4, to.y + 2);
    expect(g.powers.preview).toMatchObject({ realm: b.id, from: a.id, valid: true });
    // Another power forgets the choice, and so does a second click on the same land.
    g.use('discord');
    g.use('forceWar');
    g.hover(to.x + 4, to.y + 2);
    expect(g.powers.preview.from).toBe(0);
    g.stroke([[from.x + 4, from.y + 2]]);
    g.stroke([[from.x + 5, from.y + 2]]);
    expect(s.wars.list.length).toBe(0);
    g.stroke([[from.x + 4, from.y + 2]]);
    g.stroke([[to.x + 4, to.y + 2]]);
    const [war] = s.wars.list;
    expect(war).toMatchObject({ cause: 'divine', goal: 'land', prize: to.id });
    expect(war.parties.map(({ kingdom }) => kingdom)).toEqual([a.id, b.id]);
    expect(s.diplomacy.relation(a.id, b.id)).toBe(RELATION.war);
    // They fight already: nothing more to do.
    g.stroke([[from.x + 4, from.y + 2]]);
    g.hover(to.x + 4, to.y + 2);
    expect(g.powers.preview.valid).toBe(false);
  });

  it('ends all wars of a kingdom without a winner, whoever holds what', () => {
    const { s, a, b, from, to } = courts(0, 2);
    const g = god(s);
    g.use('forcePeace');
    g.hover(from.x + 4, from.y + 2);
    expect(g.powers.preview.valid).toBe(false);
    s.fates.incite(s, a, b);
    s.wars.hold(s, to, a.id);
    s.wars.mark(a.id, b.id, 'battle', 3);
    g.stroke([[from.x + 4, from.y + 2]]);
    expect(s.wars.list.length).toBe(0);
    expect(s.diplomacy.relation(a.id, b.id)).toBe(RELATION.truce);
    expect(s.diplomacy.bond(a.id, b.id)?.lord).toBe(0);
    expect(to.held).toBe(0);
    expect(to.realm).toBe(b.id);
  });
});

describe('Heroes', () => {
  it('appear on the land of a city, three for one kingdom at most, and take up arms', () => {
    const { s, a, from } = courts(1, 3);
    const g = god(s);
    const { pool } = s.animals;
    g.use('hero');
    g.hover(5, 5);
    expect(g.powers.preview.valid).toBe(false);
    for (let n = 0; n < 5; n++) g.stroke([[from.x + 3 + n, from.y + 3]]);
    const heroes = heroesOf(s, a);
    expect(heroes.length).toBe(FATES.hero.most);
    expect(patronOf(s, from.x, from.y)).toBeNull();
    run(s, CITY.census * 2);
    for (const i of heroes) {
      expect(pool.job[i]).toBe(JOB.soldier);
      expect(pool.species[i]).toBe(FIRST_RACE + 1);
      expect(from.members).toContain(i);
      expect(describePerson(s, i, false).title).toMatch(/, Hero$/);
      expect(traitsOf(s, i).map((n) => TRAITS[n].key)).toContain('heroic');
    }
    expect(kingdomView(s, a).heroes.length).toBe(3);
    const ranked = claimants(s, a);
    expect(heroes).toContain(ranked.filter(({ heir }) => !heir)[0].i);
  });

  it('lead the armies of their kingdom, and beat many', () => {
    const { s, a, b, from } = courts(0, 0, 40, 40);
    temper(a, 'brave');
    from.jobs[JOB.soldier] = 0;
    const i = summon(s, from, from.x + 2, from.y + 2);
    run(s, CITY.census * 2);
    s.fates.incite(s, a, b);
    for (let n = 0; n < 60 && !s.armies.list.some(({ kingdom }) => kingdom === a.id); n++) run(s, 50);
    const army = s.armies.list.find(({ kingdom }) => kingdom === a.id);
    if (!army) throw new Error('nobody marches');
    expect(army.general).toBe(s.animals.pool.handle(i));
    expect(moraleOf(s, army).find(({ key }) => key === 'spirit')?.points).toBe(HOSTS[0].spirit * 100);
    s.fates.inspire(s, a);
    expect(moraleOf(s, army).find(({ key }) => key === 'inspired')?.points).toBe(FATES.inspire.morale);
    expect(kingdomView(s, a).heroes[0].note).toMatch(/^Leads the army against/);
  });

  it('hardly feel a blow, and are mourned by everybody', () => {
    const { s, from } = courts(0, 0);
    const heard: string[] = [];
    s.events.on('hero.fell', ({ data }) => heard.push(String(data?.realm)));
    const i = summon(s, from, from.x + 2, from.y + 2);
    const j = from.members[3];
    const { pool } = s.animals;
    pool.health[i] = pool.health[j] = 1;
    pool.frail[i] = pool.frail[j] = 0;
    s.animals.hurt(s, i, 0.2, 'slain');
    s.animals.hurt(s, j, 0.2, 'slain');
    expect(1 - pool.health[i]).toBeCloseTo((1 - pool.health[j]) * FATES.hero.harm, 3);
    s.animals.kill(s, i, 'slain');
    run(s, 10);
    expect(heard).toEqual([s.kingdoms.get(from.realm)?.name]);
    expect(s.fates.heroes.length).toBe(0);
  });

  it('nobody speaks of discord among those who have never met', () => {
    const { s, a, b } = courts(0, 0);
    a.met.clear();
    s.fates.sow(s, a);
    expect(opinions(s, b, a).some(({ key }) => key === 'discord')).toBe(false);
  });
});
