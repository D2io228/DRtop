import { useState } from 'react';
import { HOTKEYS, RACES } from '../engine/config';
import type { KingdomsSlice } from '../engine/snapshot';
import { t } from '../engine/strings';
import type { KingdomRow, KingdomView } from '../inspect/kingdom';
import type { RelationView } from '../inspect/relations';
import type { PastWarView, WarView } from '../inspect/war';
import { Banner } from './Banner';
import { Button, IconButton } from './Button';
import { useEngine, useSlice } from './engine';
import { Government, Part } from './Government';
import { Icon } from './Icon';
import { Row } from './InspectorPanel';
import { Sum, Why } from './Items';
import { tipProps } from './Tooltip';
import { usePresence } from './usePresence';
import { Armies, PastWars, Wars } from './Wars';

/** All kingdoms, or one of them with its throne, its relations and its cities. */
export function KingdomsPanel() {
  const { kingdomsOpen } = useSlice('shell');
  const kingdoms = useSlice('kingdoms');
  const { mounted, closing } = usePresence(kingdomsOpen);
  // Its last contents stay while it slides out.
  const [last, setLast] = useState<KingdomsSlice | null>(null);
  if (kingdoms && kingdoms !== last) setLast(kingdoms);
  const shown = kingdoms ?? last;
  if (!mounted || !shown) return null;
  return (
    <aside className="panel panel-major inspector kingdoms" aria-label={t('kingdoms.title')} data-closing={closing || undefined}>
      {shown.open ? <Detail view={shown.open} /> : <List rows={shown.rows} wars={shown.wars} past={shown.past} />}
    </aside>
  );
}

function Close() {
  const { cmd } = useEngine();
  return (
    <IconButton
      icon="close"
      tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.close.cap }}
      onClick={() => cmd.toggleKingdoms()}
    />
  );
}

function List({ rows, wars, past }: { rows: readonly KingdomRow[]; wars: readonly WarView[]; past: readonly PastWarView[] }) {
  return (
    <>
      <header className="inspector-head">
        <span className="inspector-icon">
          <Icon id="crown" />
        </span>
        <div className="inspector-names">
          <h2 className="panel-title">{t('kingdoms.title')}</h2>
        </div>
        <Close />
      </header>
      <div className="inspector-body">
        {rows.length === 0 && <p className="kingdoms-none">{t('kingdoms.none')}</p>}
        <Wars wars={wars} />
        <ul className="kingdoms-rows">
          {rows.map((row) => (
            <Entry key={row.id} row={row} />
          ))}
        </ul>
        <PastWars wars={past} />
      </div>
    </>
  );
}

const people = (n: number): string => (n === 1 ? t('legend.political.person') : t('legend.political.people', { n: n.toLocaleString('en') }));
const cities = (n: number): string => (n === 1 ? t('legend.political.city') : t('legend.political.cities', { n }));

function Entry({ row }: { row: KingdomRow }) {
  const { cmd } = useEngine();
  const { id, name, race, color, ruler, wars, might } = row;
  return (
    <li>
      <Button className="kingdoms-row" tip={{ title: t('kingdoms.open', { name }), desc: t('kingdoms.open.desc') }} onClick={() => cmd.openKingdom(id)}>
        <Banner color={color} />
        <Icon id={RACES[race].key} />
        <span className="kingdoms-names">
          <span className="kingdoms-name">
            {name}
            {wars > 0 && <span className="kingdoms-war">{t('kingdoms.war')}</span>}
          </span>
          <span className="kingdoms-note">{ruler}</span>
          <span className="kingdoms-note">{t('kingdoms.city.row', { rank: cities(row.cities), people: people(row.people) })}</span>
        </span>
        <span className="kingdoms-might" {...tipProps({ title: `${might.label}: ${might.sum}`, items: might.items })}>
          <Icon id="swords" />
          {might.sum}
        </span>
      </Button>
    </li>
  );
}

function Detail({ view }: { view: KingdomView }) {
  const { cmd } = useEngine();
  const { mapMode } = useSlice('view');
  return (
    <>
      <header className="inspector-head kingdoms-head">
        <IconButton icon="back" tip={{ title: t('kingdoms.back'), desc: t('kingdoms.back.desc') }} onClick={() => cmd.openKingdom(0)} />
        <div className="inspector-names">
          <h2 className="panel-title">
            <Banner color={view.color} />
            {view.name}
          </h2>
          <p className="inspector-subtitle">{view.subtitle}</p>
        </div>
        <Close />
      </header>
      <div className="inspector-body" key={view.id}>
        <Wars wars={view.wars} />
        <Armies armies={view.armies} />
        <section>
          <h3 className="panel-group">{t('kingdoms.state')}</h3>
          <dl>
            {view.state.map((row) => (
              <Row key={row.label} row={row} />
            ))}
          </dl>
          <Why of={view.stability} />
          <Why of={view.might} />
        </section>
        <section>
          <h3 className="panel-group">{t('kingdoms.ruler')}</h3>
          <dl>
            {view.ruler.map((row) => (
              <Row key={row.label} row={row} />
            ))}
          </dl>
        </section>
        {view.government && <Government view={view.government} />}
        <Part title="realm.folk" rows={view.folk} />
        <Part title="realm.economy" rows={view.economy} />
        <Part title="realm.order" rows={view.order} />
        <Part title="inspect.science" rows={view.science} />
        {view.reigns.length > 0 && (
          <section>
            <h3 className="panel-group">{t('house.rulers')}</h3>
            <dl>
              {view.reigns.map((row, k) => (
                <Row key={k} row={row} />
              ))}
            </dl>
          </section>
        )}
        {view.heroes.length > 0 && (
          <section>
            <h3 className="panel-group">{t('kingdoms.heroes')}</h3>
            <ul className="kingdoms-rows">
              {view.heroes.map(({ handle, name, note }) => (
                <li key={handle}>
                  <Button className="kingdoms-row kingdoms-city" tip={{ title: t('kingdoms.heroes.tip', { name }), desc: t('kingdoms.heroes.desc') }} onClick={() => cmd.visitPerson(handle)}>
                    <span className="kingdoms-name">{name}</span>
                    <span className="kingdoms-note">{note}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h3 className="panel-group">{t('kingdoms.relations')}</h3>
          {view.relations.length === 0 && <p className="kingdoms-none">{t('kingdoms.relations.none')}</p>}
          <ul className="kingdoms-rows">
            {view.relations.map((relation) => (
              <Relation key={relation.id} view={relation} />
            ))}
          </ul>
        </section>
        <section>
          <h3 className="panel-group">{t('kingdoms.cities')}</h3>
          <ul className="kingdoms-rows">
            {view.cities.map((city) => (
              <li key={city.id}>
                <Button
                  className="kingdoms-row kingdoms-city"
                  tip={{ title: t('kingdoms.city.tip', { name: city.name }), desc: t('kingdoms.city.desc') }}
                  onClick={() => cmd.visitCity(city.id)}
                >
                  <span className="kingdoms-name">
                    {city.name}
                    <span className="kingdoms-loyalty" {...tipProps({ title: t('kingdoms.city.loyalty', { n: city.loyalty, to: city.mood.sum }), items: city.mood.items })}>
                      <Icon id="crown" />
                      <Sum tone={city.mood.tone}>{city.loyalty}</Sum>
                    </span>
                  </span>
                  <span className="kingdoms-note">{t('kingdoms.city.row', { rank: city.rank, people: people(city.people) })}</span>
                  {city.trouble && <span className="kingdoms-note kingdoms-trouble">{city.trouble}</span>}
                </Button>
              </li>
            ))}
          </ul>
        </section>
        <PastWars wars={view.past} />
      </div>
      <footer className="inspector-actions">
        <Button tip={{ title: t('inspect.flyTo'), desc: t('kingdoms.fly.desc') }} onClick={() => cmd.flyToKingdom(view.id)}>
          <Icon id="goTo" />
          {t('inspect.flyTo')}
        </Button>
        {view.crowned && (
          <Button tip={{ title: t('kingdoms.meet'), desc: t('kingdoms.meet.desc') }} onClick={() => cmd.visitRuler(view.id)}>
            <Icon id="crown" />
            {t('kingdoms.meet')}
          </Button>
        )}
        <IconButton
          icon="map"
          selected={mapMode === 'relations'}
          tip={{ title: t('kingdoms.map'), desc: t('kingdoms.map.desc') }}
          onClick={() => cmd.toggleRelationsMap()}
        />
        <IconButton icon="scroll" tip={{ title: t('chronicle.story'), desc: t('chronicle.story.desc') }} onClick={() => cmd.reader.open({ to: 'realm', id: view.id })} />
      </footer>
    </>
  );
}

/** One line per neighbor; a click shows everything behind its numbers. */
function Relation({ view }: { view: RelationView }) {
  const [open, setOpen] = useState(false);
  const { cmd } = useEngine();
  const { name } = view;
  return (
    <li className="relation" data-open={open || undefined}>
      <Button
        className="kingdoms-row relation-row"
        selected={open}
        tip={{ title: t(open ? 'kingdoms.relation.hide' : 'kingdoms.relation.show', { name }), desc: t('kingdoms.relation.desc') }}
        onClick={() => setOpen(!open)}
      >
        <Banner color={view.color} />
        <Icon id={RACES[view.race].key} />
        <span className="kingdoms-names">
          <span className="kingdoms-name">{name}</span>
          <span className="kingdoms-note" data-state={view.state}>
            {t(`relation.${view.state}`)}
          </span>
        </span>
        <span className="relation-sums">
          {view.opinions.map(({ label, sum, tone, items }) => (
            <span key={label} {...tipProps({ title: `${label}: ${sum}`, items })}>
              <Sum tone={tone}>{sum}</Sum>
            </span>
          ))}
        </span>
      </Button>
      {open && (
        <div className="relation-why">
          <p className="kingdoms-note">{view.why}</p>
          {[...view.opinions, ...view.next].map((of) => (
            <Why key={of.label} of={of} />
          ))}
          <Button className="relation-open" tip={{ title: t('kingdoms.open', { name }), desc: t('kingdoms.open.desc') }} onClick={() => cmd.openKingdom(view.id)}>
            {t('kingdoms.open', { name })}
          </Button>
        </div>
      )}
    </li>
  );
}
