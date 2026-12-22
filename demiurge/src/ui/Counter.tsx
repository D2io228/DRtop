import { useEffect, useRef } from 'react';
import { COUNTER_MS } from '../engine/config';
import { useSlice } from './engine';

/** A number that runs to its new value instead of jumping. */
export function Counter({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const { reduceMotion } = useSlice('settings');

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const from = shown.current;
    const write = (n: number): void => {
      shown.current = n;
      element.textContent = Math.round(n).toLocaleString('en');
    };
    if (reduceMotion || from === value) {
      write(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (now: number): void => {
      const t = Math.min(1, Math.max(0, now - start) / COUNTER_MS);
      write(from + (value - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  // React never touches the text again: the effect above owns it.
  return <span className="counter-value" ref={ref} />;
}
