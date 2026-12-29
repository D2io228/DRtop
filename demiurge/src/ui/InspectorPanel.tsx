import { useState } from 'react';
import { HOTKEYS } from '../engine/config';
import { t } from '../engine/strings';
import type { InspectorActionId, InspectorModel, InspectorRow, PersonLink } from '../inspect/model';
import type { IconId } from '../render/icons';
import { Arms } from './Arms';
import { Button, IconButton, Keycap } from './Button';
import { useEngine, useSlice } from './engine';
import { FamilyTree } from './FamilyTree';
import { Icon } from './Icon';
import { Portrait } from './Portrait';
import { usePresence } from './usePresence';

/** Shows any InspectorModel: it knows nothing about tiles, animals or whatever comes later. */
export function InspectorPanel() {
  const model = useSlice('inspector');
  const { settingsOpen, mapMenuOpen, populationOpen, kingdomsOpen, chronicleOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(model !== null && !settingsOpen && !mapMenuOpen && !populationOpen && !kingdomsOpen && !chronicleOpen);
  // Its last contents stay while it slides out.
  const [last, setLast] = useState<InspectorModel | null>(null);
  if (model && model !== last) setLast(model);
  const shown = model ?? last;
  return mounted && shown ? <Inspector model={shown} closing={closing} /> : null;
}

const ACTION_ICONS: Record<InspectorActionId, IconId> = { follow: 'follow', flyTo: 'goTo', ruler: 'crown', realm: 'globe', story: 'scroll', tradeMap: 'caravan' };

function Inspector({ model, closing }: { model: InspectorModel; closing: boolean }) {
  const { cmd } = useEngine();
  return (
    <aside className="panel panel-major inspector" aria-label={t('inspect.label')} data-closing={closing || undefined}>
      <header className="inspector-head">
        {model.likeness ? (
          <Portrait of={model.likeness} />
        ) : model.arms ? (
          <span className="inspector-icon">
            <Arms of={model.arms} />
          </span>
        ) : model.icon && (
          <span className="inspector-icon">
            <Icon id={model.icon} />
          </span>
        )}
        <div className="inspector-names">
          <h2 className="panel-title">{model.title}</h2>
          {model.subtitle && <p className="inspector-subtitle">{model.subtitle}</p>}
        </div>
        <IconButton
          icon="close"
          tip={{ title: t('common.close'), desc: t('inspect.close.desc'), cap: HOTKEYS.close.cap }}
          onClick={() => cmd.closeInspector()}
        />
      </header>
      <div className="inspector-body" key={model.key}>
        {model.sections.map((section) => (
          <section key={section.label}>
            <h3 className="panel-group">{section.label}</h3>
            <dl>
              {section.rows.map((row, k) => (
                <Row key={k} row={row} />
              ))}
            </dl>
            {section.tree && section.tree.length > 0 && <FamilyTree rows={section.tree} />}
          </section>
        ))}
      </div>
      {model.actions.length > 0 && (
      <footer className="inspector-actions">
        {model.actions.map(({ id, labelKey, descKey, active }) => {
          const cap = id === 'follow' ? HOTKEYS.follow.cap : undefined;
          const tip = { title: t(labelKey), desc: t(descKey), cap };
          if (id === 'story') return <IconButton key={id} icon="scroll" tip={tip} onClick={() => cmd.inspectorAction(id)} />;
          return (
            <Button key={id} selected={active} tip={tip} onClick={() => cmd.inspectorAction(id)}>
              <Icon id={ACTION_ICONS[id]} />
              {t(labelKey)}
              {cap && <Keycap>{cap}</Keycap>}
            </Button>
          );
        })}
      </footer>
      )}
    </aside>
  );
}

const LINK_TIPS = { person: 'inspect.link.desc', city: 'inspect.link.city.desc', culture: 'inspect.link.culture.desc', house: 'inspect.link.house.desc', realm: 'inspect.link.realm.desc', faith: 'legend.faiths.tip', plague: 'inspect.link.plague.desc', route: 'inspect.link.route.desc', line: 'inspect.link.line.desc' } as const;

/** Names that lead to whatever bears them. */
export function Names({ links }: { links: PersonLink[] }) {
  const { cmd } = useEngine();
  return links.map(({ id, name, gone, to = 'person' }) => (
    <Button key={id} className="person-link" selected={undefined} tip={{ title: name, desc: t(gone && to === 'person' ? 'inspect.link.gone' : LINK_TIPS[to]) }} onClick={() => cmd.openLink(id, to)}>
      <span data-gone={gone || undefined}>{name}</span>
    </Button>
  ));
}

export function Row({ row: { label, value, links, arms, bar, tone, why } }: { row: InspectorRow }) {
  return (
    <div className="inspector-row">
      <dt>{label}</dt>
      <dd className="inspector-value">
        {arms && <Arms of={arms} />}
        {links && <Names links={links} />}
        {links && value !== '' ? <span className="link-more">{value}</span> : value}
      </dd>
      {bar !== undefined && (
        <dd className="inspector-bar" data-tone={tone ?? 'plain'} aria-hidden="true">
          <span style={{ transform: `scaleX(${bar.toFixed(3)})` }} />
        </dd>
      )}
      {why && <dd className="inspector-why">{why}</dd>}
    </div>
  );
}
