import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { HOTKEYS } from '../engine/config';
import type { ErrorEntry } from '../engine/Diagnostics';
import { t } from '../engine/strings';
import { Button, IconButton } from './Button';
import { useEngine, useSlice } from './engine';
import { usePresence } from './usePresence';

/** Distance from the end within which the log keeps following new lines. */
const STICKY_PX = 24;

export function DevConsole() {
  const { consoleOpen } = useSlice('shell');
  const { mounted, closing } = usePresence(consoleOpen);
  return mounted ? <Body closing={closing} /> : null;
}

function Body({ closing }: { closing: boolean }) {
  const errors = useSlice('errors');
  const { cmd } = useEngine();
  return (
    <section className="panel panel-major console" aria-label={t('console.title')} data-closing={closing || undefined}>
      <header className="panel-head">
        <h2 className="panel-title">{t('console.title')}</h2>
        <IconButton
          icon="close"
          tip={{ title: t('common.close'), desc: t('common.close.desc'), cap: HOTKEYS.console.cap }}
          onClick={() => cmd.toggleConsole()}
        />
      </header>
      <div className="console-main">
        <Log />
        {errors.length > 0 && <Errors errors={errors} />}
      </div>
      <Prompt closing={closing} />
    </section>
  );
}

function Log() {
  const lines = useSlice('consoleLines');
  const logRef = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  useLayoutEffect(() => {
    const log = logRef.current;
    if (log && following.current) log.scrollTop = log.scrollHeight;
  }, [lines]);
  return (
    <div
      className="console-log"
      ref={logRef}
      role="log"
      aria-label={t('console.log')}
      tabIndex={0}
      onScroll={({ currentTarget: log }) => {
        following.current = log.scrollHeight - log.scrollTop - log.clientHeight < STICKY_PX;
      }}
    >
      {lines.map((line) => (
        <div key={line.id} className="console-line" data-tone={line.tone}>
          {line.text}
        </div>
      ))}
    </div>
  );
}

function Errors({ errors }: { errors: readonly ErrorEntry[] }) {
  const { cmd } = useEngine();
  return (
    <div className="console-errors">
      <h3 className="panel-group">{t('console.errors', { n: errors.length })}</h3>
      {errors.toReversed().map((error) => (
        <article key={error.id} className="console-error">
          <div className="console-error-head">
            <strong>{error.source}</strong>
            <span>{t('console.errorCount', { n: error.count })}</span>
            <span>{t('console.errorTick', { tick: error.tick })}</span>
          </div>
          <p className="console-error-text">{error.message}</p>
          <Button
            tip={{ title: t('console.copyError'), desc: t('console.copyError.desc') }}
            onClick={() => cmd.copyError(error.id)}
          >
            {t('console.copyError')}
          </Button>
        </article>
      ))}
    </div>
  );
}

function Prompt({ closing }: { closing: boolean }) {
  const { cmd, console: log } = useEngine();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  /** Steps back in the history; 0 is the line being typed. */
  const [back, setBack] = useState(0);

  /** While the console slides shut, the keys belong to the game again. */
  useLayoutEffect(() => {
    if (closing) input.current?.blur();
    else input.current?.focus();
  }, [closing]);

  const submit = (): void => {
    cmd.runConsole(text);
    setText('');
    setBack(0);
  };
  const recall = (steps: number): void => {
    const next = Math.max(0, Math.min(log.history.length, steps));
    setBack(next);
    setText(next === 0 ? '' : (log.history.at(-next) ?? ''));
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) submit();
    else if (event.code === 'ArrowUp') recall(back + 1);
    else if (event.code === 'ArrowDown') recall(back - 1);
    else if (event.code === 'Tab' && text !== '') setText(cmd.completeConsole(text));
    else return;
    event.preventDefault();
  };

  return (
    <div className="console-prompt">
      <span className="console-caret" aria-hidden />
      <input
        ref={input}
        className="console-input"
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={t('console.placeholder')}
        aria-label={t('console.input')}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
    </div>
  );
}
