import { useEffect, useMemo, type CSSProperties, type ReactNode } from 'react';
import { skinForYear, type EraSkin } from '../../../engine';
import { useGame } from '../game/store';
import { assetUrl } from '../platform/globPackSource';
import './design.css';

/** The era skin for the game's current year (1985 before a game starts). */
export function useSkin(): EraSkin | undefined {
  const eras = useGame((s) => s.base?.db.eras);
  const year = useGame((s) => s.save?.date.year ?? 1985);
  return useMemo(() => skinForYear(Object.values(eras ?? {}), year), [eras, year]);
}

/** The skin as CSS variables: every component reads colours and fonts from these. */
export function skinVars(s: EraSkin): CSSProperties {
  const p = s.palette;
  const e = s.event;
  return {
    '--f-mast': s.fonts.masthead, '--f-head': s.fonts.headline, '--f-body': s.fonts.body, '--f-note': s.fonts.note, '--f-hand': s.fonts.hand,
    '--ground': p.ground, '--ground-dark': p.groundDark, '--paper': p.paper, '--ink': p.ink, '--accent': p.accent, '--mute': p.mute,
    '--good': p.good, '--bad': p.bad, '--board': p.board, '--brass': p.brass, '--case': s.case,
    '--ev-bg': e.palette.bg, '--ev-deep': e.palette.bgDeep, '--ev-glow': e.palette.glow, '--ev-glow2': e.palette.glow2, '--ev-ink': e.palette.ink,
    '--ev-home': e.palette.home, '--ev-away': e.palette.away,
    '--ev-display': e.fonts.display, '--ev-title': e.fonts.title, '--ev-label': e.fonts.label, '--ev-readout': e.fonts.readout,
  } as CSSProperties;
}

const FORMAT: Record<string, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' };

/** @font-face rules for the fonts a skin brings in its pack. */
function FontFaces({ skin }: { skin: EraSkin }) {
  const css = useMemo(() => skin.fontFiles.map((f) => {
    const url = assetUrl(f.path);
    if (!url) return '';
    const ext = f.path.split('.').pop()!.toLowerCase();
    return `@font-face{font-family:'${f.family.replace(/'/g, '')}';src:url(${JSON.stringify(url)}) format('${FORMAT[ext] ?? 'woff2'}');font-weight:${f.weight};font-style:${f.style};font-display:swap}`;
  }).join('\n'), [skin]);
  // Fetch every face up front: the event layer must not open in fallback fonts.
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    const t = setTimeout(() => {
      for (const f of skin.fontFiles) void document.fonts.load(`${f.style} ${f.weight} 16px '${f.family.replace(/'/g, '')}'`).catch(() => undefined);
    }, 0);
    return () => clearTimeout(t);
  }, [css, skin]);
  return <style>{css}</style>;
}

/** Everything inside takes the era skin's look. */
export function SkinScope({ children, className = '' }: { children: ReactNode; className?: string }) {
  const skin = useSkin();
  return (
    <div className={`sh ${className}`} style={skin ? skinVars(skin) : undefined}>
      {skin && <FontFaces skin={skin} />}
      {children}
    </div>
  );
}
