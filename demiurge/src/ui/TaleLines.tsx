import { useState } from 'react';
import { t } from '../engine/strings';
import type { TaleLine } from '../inspect/tales';
import { Button, IconButton } from './Button';
import { useEngine } from './engine';
import { Icon } from './Icon';
import { Answer } from './Items';
import { Sentence } from './Sentence';

/** What happened, line by line; a date stands where it changes. */
export function Lines({ lines }: { lines: readonly TaleLine[] }) {
  return (
    <ol className="chronicle-lines">
      {lines.map((line, k) => (
        <Line key={line.key} line={line} dated={line.when !== lines[k - 1]?.when} />
      ))}
    </ol>
  );
}

/** One thing that happened. The icon flies there, names in the sentence open their own stories, and whoever asks why is told. */
function Line({ line: { icon, tone, weight, when, spans, at, why }, dated }: { line: TaleLine; dated: boolean }) {
  const { cmd } = useEngine();
  const [asked, setAsked] = useState(false);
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
          <Sentence spans={spans} />{' '}
          {why && (
            <Button className="chronicle-why" expanded={asked} tip={{ title: t('because.why'), desc: t('because.why.desc') }} onClick={() => setAsked(!asked)}>
              {t('because.why')}
            </Button>
          )}
        </p>
        {why && asked && <Answer of={why} />}
      </div>
    </li>
  );
}
