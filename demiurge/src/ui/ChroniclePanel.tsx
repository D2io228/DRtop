import { useState } from 'react';
import { CALLINGS, HOTKEYS, RACES } from '../engine/config';
import type { ChronicleSlice } from '../engine/snapshot';
import { t } from '../engine/strings';
import type { AgeGroup, Fact, RealmStoryRow, StoryView } from '../inspect/story';
import { TOPICS, type Span, type TaleLine, type TopicId } from '../inspect/tales';
import type { IconId } from '../render/icons';
import { Arms } from './Arms';
import { Banner } from './Banner';
import { Button, IconButton } from './Button';
import { useEngine, useSlice } from './engine';
import { Icon } from './Icon';
import { Family, LegendFilters, LegendRows } from './Legends';
import { Portrait } from './Portrait';
import { usePresence } from './usePresence';

const TOPIC_ICONS: Record<TopicId, IconId> = { war: 'swords', crown: 'crown', city: 'house', faith: 'revelation', folk: 'laurel', doom: 'fire' };

/** The world tells its story: age by age, or as the tale of one kingdom, city, person … */
export function ChroniclePanel() {
  const { chronicleOpen } = useSlice('shell');
  const chronicle = useSlice('chronicle');
  const { mounted, closing } = usePresence(chronicleOpen);
  // Its last contents stay while it slides out.
  const [last, setLast] = useState<ChronicleSlice | null>(null);
  if (chronicle && chronicle !== last) setLast(chronicle);
  const shown = chronicle ?? last;
  if (!mounted || !shown) return null;
  const { story, tab } = shown;
  return (
    <aside className="panel panel-major inspector chronicle" aria-label={t('chronicle.title')} data-closing={closing || undefined}>
      {story ? <StoryHead story={story} /> : <Head age={shown.age} />}
      <div className="chronicle-tools">
        {!story && <Tabs tab={tab} />}
        {(story || tab === 'world') && <Filters of={shown} />}
        {!story && tab === 'legends' && <LegendFilters of={shown} />}
      </div>
      {story ? <Story of={shown} story={story} /> : tab === 'world' ? <World of={shown} /> : tab === 'realms' ? <Realms rows={shown.realms} /> : <Legends of={shown} />}
    </aside>
  );
}

function Close() {
  const { cmd } = useEngine();
  return <IconButton icon="close" tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.close.cap }} onClick={() => cmd.reader.toggle()} />;
}

function Head({ age }: { age: string }) {
  return (
    <header className="inspector-head">
      <span className="inspector-icon">
        <Icon id="scroll" />
      </span>
      <div className="inspector-names">
        <h2 className="panel-title">{t('chronicle.title')}</h2>
        <p className="inspector-subtitle">{age}</p>
      </div>
      <Close />
    </header>
  );
}

function StoryHead({ story: { name, subtitle, icon, arms, color } }: { story: StoryView }) {
  const { cmd } = useEngine();
  return (
    <header className="inspector-head chronicle-head">
      <IconButton icon="back" tip={{ title: t('chronicle.back'), desc: t('chronicle.back.desc') }} onClick={() => cmd.reader.back()} />
      <span className="inspector-icon chronicle-sign">
        {color > 0 && <Banner color={color} />}
        {arms ? <Arms of={arms} /> : <Icon id={icon} />}
      </span>
      <div className="inspector-names">
        <h2 className="panel-title">{name}</h2>
        {subtitle !== '' && <p className="inspector-subtitle">{subtitle}</p>}
      </div>
      <Close />
    </header>
  );
}

function Tabs({ tab }: { tab: ChronicleSlice['tab'] }) {
  const { cmd } = useEngine();
  return (
    <div className="chronicle-tabs" role="tablist" aria-label={t('chronicle.title')}>
      {(['world', 'realms', 'legends'] as const).map((id) => (
        <Button key={id} tab className="chronicle-choice" selected={tab === id} tip={{ title: t(`chronicle.${id}`), desc: t(`chronicle.${id}.desc`) }} onClick={() => cmd.reader.setTab(id)}>
          {t(`chronicle.${id}`)}
        </Button>
      ))}
    </div>
  );
}

function Filters({ of: { weight, topics, latest, story } }: { of: ChronicleSlice }) {
  const { cmd } = useEngine();
  return (
    <div className="chronicle-filters">
      <div className="chronicle-group" role="group" aria-label={t('chronicle.weight')}>
        {([1, 2, 3] as const).map((least) => (
          <Button key={least} className="chronicle-choice" selected={weight === least} tip={{ title: t(`chronicle.weight.${least}`), desc: t(`chronicle.weight.${least}.desc`) }} onClick={() => cmd.reader.setWeight(least)}>
            {t(`chronicle.weight.${least}`)}
          </Button>
        ))}
      </div>
      <Button className="chronicle-choice chronicle-order" tip={{ title: t(latest ? 'chronicle.latest' : 'chronicle.oldest'), desc: t('chronicle.order.desc') }} onClick={() => cmd.reader.toggleOrder()}>
        {t(latest ? 'chronicle.latest' : 'chronicle.oldest')}
      </Button>
      {!story && (
        <div className="chronicle-group chronicle-topics" role="group" aria-label={t('chronicle.topics')}>
          {TOPICS.map((topic) => {
            const on = topics.includes(topic);
            return (
              <IconButton
                key={topic}
                icon={TOPIC_ICONS[topic]}
                selected={on}
                tip={{ title: t(on ? 'chronicle.topic.hide' : 'chronicle.topic.show', { topic: t(`chronicle.topic.${topic}`) }), desc: t(`chronicle.topic.${topic}.desc`) }}
                onClick={() => cmd.reader.toggleTopic(topic)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function World({ of: { groups, left, weight, topics } }: { of: ChronicleSlice }) {
  const all = weight === 1 && topics.length === TOPICS.length;
  return (
    <div className="inspector-body chronicle-body" key="world">
      {groups.length === 0 && <p className="kingdoms-none">{t(all ? 'chronicle.none' : 'chronicle.none.filter')}</p>}
      {groups.map((group) => (
        <Age key={group.key} group={group} />
      ))}
      <More left={left} />
    </div>
  );
}

function Age({ group: { name, span, why, lines } }: { group: AgeGroup }) {
  return (
    <section>
      <header className="chronicle-age">
        <Icon id="hourglass" />
        <h3 className="chronicle-age-name">{name}</h3>
        <span className="chronicle-age-span">{span}</span>
        {why !== '' && <p className="chronicle-age-why">{t('chronicle.age.why', { why })}</p>}
      </header>
      <Lines lines={lines} />
    </section>
  );
}

function Story({ of: { lines, left, weight }, story }: { of: ChronicleSlice; story: StoryView }) {
  const { cmd } = useEngine();
  const { to, id, facts, gone, page, card } = story;
  const visit = t(to === 'person' ? 'chronicle.visit.person' : 'chronicle.visit');
  return (
    <>
      <div className="inspector-body chronicle-body" key={`${to} ${id}`}>
        <div className="chronicle-card" data-face={card ? true : undefined}>
          {card && <Portrait of={card.likeness} large />}
          {facts.length > 0 && (
            <dl className="chronicle-facts">
              {facts.map((fact) => (
                <FactRow key={fact.label} fact={fact} />
              ))}
            </dl>
          )}
        </div>
        {card && <Family of={card} />}
        {lines.length === 0 && <p className="kingdoms-none">{t(weight === 1 ? 'chronicle.none.story' : 'chronicle.none.filter')}</p>}
        <Lines lines={lines} />
        <More left={left} />
      </div>
      {page && (
        <footer className="inspector-actions">
          <Button tip={{ title: visit, desc: t(gone ? 'chronicle.visit.gone.desc' : 'chronicle.visit.desc') }} onClick={() => cmd.reader.visit()}>
            <Icon id="inspect" />
            {visit}
          </Button>
        </footer>
      )}
    </>
  );
}

function FactRow({ fact: { label, spans, why } }: { fact: Fact }) {
  return (
    <div className="inspector-row">
      <dt>{label}</dt>
      <dd className="inspector-value chronicle-text">
        <Sentence spans={spans} />
      </dd>
      {why && <dd className="inspector-why">{why}</dd>}
    </div>
  );
}

function Lines({ lines }: { lines: readonly TaleLine[] }) {
  return (
    <ol className="chronicle-lines">
      {lines.map((line, k) => (
        <Line key={line.key} line={line} dated={line.when !== lines[k - 1]?.when} />
      ))}
    </ol>
  );
}

/** One thing that happened. The icon flies there; names in the sentence open their own stories. */
function Line({ line: { icon, tone, weight, when, spans, at }, dated }: { line: TaleLine; dated: boolean }) {
  const { cmd } = useEngine();
  return (
    <li className="chronicle-line" data-weight={weight} data-tone={tone}>
      {at ? (
        <IconButton icon={icon} className="chronicle-icon" tip={{ title: t('chronicle.fly'), desc: t('chronicle.fly.desc') }} onClick={() => cmd.flyTo(at.x, at.y)} />
      ) : (
        <span className="chronicle-icon">
          <Icon id={icon} />
        </span>
      )}
      <div className="chronicle-text">
        {dated && <time className="chronicle-when">{when}</time>}
        <p>
          <Sentence spans={spans} />
        </p>
      </div>
    </li>
  );
}

/** Punctuation right after a name stays on the same line as the name. */
const POINT = /^[.,;:]/;

function Sentence({ spans }: { spans: readonly Span[] }) {
  const { cmd } = useEngine();
  return spans.map((span, k) => {
    const [before, after] = [spans[k - 1], spans[k + 1]];
    if (typeof span === 'string') return typeof before === 'object' ? span.replace(POINT, '') : span;
    return (
      <span key={k} className="chronicle-name">
        <Button className="person-link" tip={{ title: span.text, desc: t('chronicle.link.desc') }} onClick={() => cmd.reader.open({ to: span.to, id: span.id })}>
          <span data-gone={span.gone || undefined}>{span.text}</span>
        </Button>
        {typeof after === 'string' && POINT.exec(after)?.[0]}
      </span>
    );
  });
}

function More({ left, desc = 'chronicle.more.desc' }: { left: number; desc?: 'chronicle.more.desc' | 'legends.more.desc' }) {
  const { cmd } = useEngine();
  if (left === 0) return null;
  return (
    <Button className="chronicle-more" tip={{ title: t('chronicle.more'), desc: t(desc, { left: left.toLocaleString('en') }) }} onClick={() => cmd.reader.more()}>
      {t('chronicle.more')}
    </Button>
  );
}

function Legends({ of: { legends, left, lives, callings } }: { of: ChronicleSlice }) {
  const all = lives === 'all' && callings.length === CALLINGS.length;
  return (
    <div className="inspector-body chronicle-body" key="legends">
      {legends.length === 0 && <p className="kingdoms-none">{t(all ? 'chronicle.none.legends' : 'chronicle.none.filter')}</p>}
      <LegendRows rows={legends} />
      <More left={left} desc="legends.more.desc" />
    </div>
  );
}

function Realms({ rows }: { rows: readonly RealmStoryRow[] }) {
  const { cmd } = useEngine();
  const list = (gone: boolean) => {
    const some = rows.filter((row) => row.gone === gone);
    if (some.length === 0) return null;
    return (
      <section>
        <h3 className="panel-group">{t(gone ? 'chronicle.gone' : 'chronicle.living')}</h3>
        <ul className="kingdoms-rows">
          {some.map(({ id, name, race, color, span, best }) => (
            <li key={id}>
              <Button className="kingdoms-row" tip={{ title: name, desc: t('chronicle.link.desc') }} onClick={() => cmd.reader.open({ to: 'realm', id })}>
                <Banner color={color} />
                <Icon id={RACES[race].key} />
                <span className="kingdoms-names">
                  <span className="kingdoms-name">{name}</span>
                  <span className="kingdoms-note">{span}</span>
                  <span className="kingdoms-note">{best}</span>
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </section>
    );
  };
  return (
    <div className="inspector-body chronicle-body" key="realms">
      {rows.length === 0 && <p className="kingdoms-none">{t('chronicle.none.realms')}</p>}
      {list(false)}
      {list(true)}
    </div>
  );
}
