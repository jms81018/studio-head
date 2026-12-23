import { useEffect, useMemo, type ReactNode } from 'react';
import { skinForYear, type EraSkin } from '../../../engine';
import { useGame } from '../game/store';
import { assetUrl } from '../platform/globPackSource';

/** The era skin for the game's current year (1985 before a game starts). */
export function useSkin(): EraSkin | undefined {
  const eras = useGame((s) => s.base?.db.eras);
  const year = useGame((s) => s.save?.date.year ?? 1985);
  return useMemo(() => skinForYear(Object.values(eras ?? {}), year), [eras, year]);
}

const FORMAT: Record<string, string> = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' };

/** @font-face rules for the fonts an era brings in its pack: the generated posters are set in them. */
function FontFaces({ skin }: { skin: EraSkin }) {
  const css = useMemo(() => skin.fontFiles.map((f) => {
    const url = assetUrl(f.path);
    if (!url) return '';
    const ext = f.path.split('.').pop()!.toLowerCase();
    return `@font-face{font-family:'${f.family.replace(/'/g, '')}';src:url(${JSON.stringify(url)}) format('${FORMAT[ext] ?? 'woff2'}');font-weight:${f.weight};font-style:${f.style};font-display:swap}`;
  }).join('\n'), [skin]);
  // Fetch every face up front: a poster must not open in fallback fonts.
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts) return;
    const t = setTimeout(() => {
      for (const f of skin.fontFiles) void document.fonts.load(`${f.style} ${f.weight} 16px '${f.family.replace(/'/g, '')}'`).catch(() => undefined);
    }, 0);
    return () => clearTimeout(t);
  }, [css, skin]);
  return <style>{css}</style>;
}

/**
 * Everything inside can draw the era's posters. The look of the screens themselves is one system
 * (design/app.css); an era skin supplies its words (trade paper, gossip column, heat zones) and poster fonts.
 */
export function SkinScope({ children, className = '' }: { children: ReactNode; className?: string }) {
  const skin = useSkin();
  return (
    <div className={`sh ${className}`}>
      {skin && <FontFaces skin={skin} />}
      {children}
    </div>
  );
}
