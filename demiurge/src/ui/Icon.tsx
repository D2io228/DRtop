import { ICON_SIZE, type IconId } from '../render/icons';
import { iconUrls } from '../render/IconSheet';

/** Interface art pixels are always two CSS pixels wide. */
const SIZE = ICON_SIZE * 2;

export function Icon({ id }: { id: IconId }) {
  const { url2x, url4x } = iconUrls(id);
  return (
    <img
      className="icon"
      src={url2x}
      srcSet={`${url2x} 1x, ${url4x} 2x`}
      width={SIZE}
      height={SIZE}
      alt=""
      draggable={false}
    />
  );
}
