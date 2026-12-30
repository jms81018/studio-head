import type { Actor, Director, Executive } from '../../../engine';
import { assetUrl } from '../platform/globPackSource';

/** A small portrait for lists and tables, or their initials when there is no picture. */
export function Portrait({ person, size }: { person: Pick<Actor | Director | Executive, 'portrait' | 'name'>; size: number }) {
  const url = assetUrl(person.portrait);
  const style = { width: size, height: Math.round(size * 1.18), fontSize: size * 0.4 };
  if (url) return <img className="portrait" src={url} style={style} alt="" loading={size >= 36 ? 'eager' : 'lazy'} />;
  return <span className="portrait placeholder" style={style}>{person.name.first[0]}{person.name.last[0]}</span>;
}
