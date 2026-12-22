import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Game } from '../engine/Game';
import type { UiSnapshot } from '../engine/snapshot';

export const EngineContext = createContext<Game | null>(null);

export function useEngine(): Game {
  const game = useContext(EngineContext);
  if (!game) throw new Error('useEngine must be used inside EngineContext');
  return game;
}

/** Subscribes to one slice; the component re-renders only when that slice changes. */
export function useSlice<K extends keyof UiSnapshot>(key: K): UiSnapshot[K] {
  const { store } = useEngine();
  return useSyncExternalStore(store.subscribe, () => store.get()[key]);
}
