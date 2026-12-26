import { t } from '../engine/strings';
import type { Span } from '../inspect/tales';
import { Button } from './Button';
import { useEngine } from './engine';

/** Punctuation right after a name stays on the same line as the name. */
const POINT = /^[.,;:]/;

/** Text in which every name opens its own story. */
export function Sentence({ spans }: { spans: readonly Span[] }) {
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
