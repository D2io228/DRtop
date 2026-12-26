import type { Arms as ArmsOf } from '../inspect/model';
import { ARMS_SIZE, armsUrls, sealUrls } from '../render/Arms';

/** The coat of arms of a house, or the seal of a faith. */
export function Arms({ of: { seed, race, sign, branch = false } }: { of: ArmsOf }) {
  const { url2x, url4x } = sign === undefined ? armsUrls(seed, race) : sealUrls(seed, sign, branch);
  return <img className="icon arms" src={url2x} srcSet={`${url2x} 1x, ${url4x} 2x`} width={ARMS_SIZE * 2} height={ARMS_SIZE * 2} alt="" draggable={false} />;
}
