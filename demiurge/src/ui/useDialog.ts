import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), [tabindex="0"]';

/**
 * A modal box takes the keyboard while it is open: Tab goes around inside it, and afterwards the
 * focus returns to where it was.
 */
export function useDialog(): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const before = document.activeElement;
    box.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.code !== 'Tab') return;
      const all = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const at = all.findIndex((element) => element === document.activeElement);
      const next = event.shiftKey ? (at <= 0 ? all.length - 1 : at - 1) : (at + 1) % all.length;
      event.preventDefault();
      all[next]?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return ref;
}
