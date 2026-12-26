import { PORTRAIT } from '../engine/config';
import type { Likeness } from '../folk/Guise';
import { portraitUrls } from '../render/Portraits';

/** Somebody as they look in the world, in front of a small scene. `large` = twice as big. */
export function Portrait({ of, large = false }: { of: Likeness; large?: boolean }) {
  const { url2x, url4x } = portraitUrls(of);
  const size = PORTRAIT.size * (large ? 4 : 2);
  return <img className="icon portrait" src={large ? url4x : url2x} srcSet={large ? undefined : `${url2x} 1x, ${url4x} 2x`} width={size} height={size} alt="" draggable={false} />;
}
