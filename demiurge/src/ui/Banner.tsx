import { kingdomRamp } from '../render/Palette';

/** The banner color of a kingdom. */
export function Banner({ color }: { color: number }) {
  return <span className="banner" style={{ background: kingdomRamp(color - 1).hex[2] }} />;
}
