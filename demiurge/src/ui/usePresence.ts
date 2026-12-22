import { useEffect, useState } from 'react';
import { PANEL_MS } from '../engine/config';

/** Keeps a panel mounted while its closing animation plays. */
export function usePresence(open: boolean): { mounted: boolean; closing: boolean } {
  const [lingering, setLingering] = useState(open);
  if (open && !lingering) setLingering(true);

  useEffect(() => {
    if (open || !lingering) return;
    const timer = window.setTimeout(() => setLingering(false), PANEL_MS);
    return () => clearTimeout(timer);
  }, [open, lingering]);

  return { mounted: open || lingering, closing: !open };
}
