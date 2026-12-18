import type { Actor, Director } from '../../../engine';
import { assetUrl } from '../platform/globPackSource';

const hues = [8, 28, 200, 260, 330, 160, 45, 285];

/** Actor/director portrait, or a generated initials placeholder when no image is supplied. */
export function Portrait({ person, size }: { person: Actor | Director; size: number }) {
  const url = assetUrl(person.portrait);
  const style = { width: size, height: size, fontSize: size * 0.4 };
  if (url) return <img className="portrait" src={url} style={style} alt="" />;
  let h = 0;
  for (const ch of person.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = hues[h % hues.length];
  return (
    <span className="portrait placeholder" style={{ ...style, background: `linear-gradient(135deg, hsl(${hue} 45% 38%), hsl(${hue} 45% 18%))` }}>
      {person.name.first[0]}{person.name.last[0]}
    </span>
  );
}
