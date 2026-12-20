import { z } from 'zod';
import { Ext, HexColor, Id, Year } from './common';

/**
 * An era skin: how the game looks in a span of years. Pure presentation data, read by the UI only.
 * The weekly hub is drawn by one set of components; the skin chooses fonts, colours, texture, the
 * trade paper's name and which variant each panel uses (a 1985 corkboard vs a 2015 tracker).
 * The opening-weekend event layer reads the `event` block, so it changes with the era too.
 *
 * Packs add or replace skins in eras.json. The skin whose `years` contain the current year is used;
 * if none does, the nearest one.
 */

const FontFamily = z.string().min(1);

export const EraSkin = z.object({
  id: Id,
  name: z.string().min(1),
  /** First and last year this skin covers, inclusive. */
  years: z.tuple([Year, Year]),
  fonts: z.object({
    /** Trade paper nameplate and big numbers. */
    masthead: FontFamily,
    /** Condensed headline face: banners, labels, tables. */
    headline: FontFamily,
    /** Running text. */
    body: FontFamily,
    /** Typewritten memos, ledgers, index cards. */
    note: FontFamily,
    /** Handwriting on the slate board. */
    hand: FontFamily,
  }),
  /**
   * Font files this skin brings, relative to the pack folder (put them under images/fonts/).
   * Families named in `fonts` or `event.fonts` that are not listed here fall back to the next font in the stack.
   */
  fontFiles: z.array(z.object({
    family: z.string().min(1),
    path: z.string().min(1),
    weight: z.string().default('400'),
    style: z.enum(['normal', 'italic']).default('normal'),
  })).default([]),
  palette: z.object({
    /** What the desk sits on (wood, carpet, glass). */
    ground: HexColor,
    groundDark: HexColor,
    paper: HexColor,
    ink: HexColor,
    accent: HexColor,
    mute: HexColor,
    good: HexColor,
    bad: HexColor,
    /** Slate board surface and the nameplate metal. */
    board: HexColor,
    brass: HexColor,
  }),
  texture: z.enum(['newsprint', 'clean']).default('newsprint'),
  /** Heading case for labels and banners. */
  case: z.enum(['uppercase', 'none']).default('uppercase'),
  trade: z.object({
    name: z.string().min(1),
    /** "Weekend box office" chart heading. */
    chartTitle: z.string().default('Weekend box office'),
    price: z.string().default(''),
    /** The gossip column's name. */
    gossipTitle: z.string().default('The Whisper'),
  }),
  panels: z.object({
    heat: z.object({ label: z.string(), style: z.enum(['dial', 'trend']) }),
    inbox: z.object({ label: z.string(), style: z.enum(['memos', 'email']) }),
    slate: z.object({ label: z.string(), style: z.enum(['cork', 'tracker']) }),
    ticker: z.object({ label: z.string() }),
  }),
  /** Crowd heat zones, lowest first (five names). */
  heatZones: z.array(z.object({ name: z.string(), color: HexColor })).length(5),
  /** Era words the UI drops into text: { homeVideo: "cassette" }. */
  words: z.record(z.string(), z.string()).default({}),
  /**
   * The opening-weekend event layer: a pay-per-view card for the main event.
   * Its own fonts and colours, so a 1985 card is neon and chrome and a 2015 one can be a streaming promo.
   */
  event: z.object({
    title: z.string().default('Opening Weekend'),
    fonts: z.object({ display: FontFamily, title: FontFamily, label: FontFamily, readout: FontFamily }),
    palette: z.object({ bg: HexColor, bgDeep: HexColor, glow: HexColor, glow2: HexColor, ink: HexColor, home: HexColor, away: HexColor }),
    /** Background treatment: a perspective grid and scan lines (1980s), or none. */
    grid: z.boolean().default(true),
    scanlines: z.boolean().default(true),
    /** What the crowd meter is called, e.g. "Crowd reaction". */
    meterLabel: z.string().default('Crowd reaction'),
    /** Rivalry callout heading, e.g. "Bad blood". */
    feudLabel: z.string().default('Rivalry'),
  }),
  ext: Ext,
});
export type EraSkin = z.infer<typeof EraSkin>;

/** The skin for a year: the one whose span contains it, else the nearest. */
export function skinForYear<T extends { years: [number, number] }>(skins: readonly T[], year: number): T | undefined {
  let best: T | undefined;
  let bestGap = Infinity;
  for (const s of skins) {
    const gap = year < s.years[0] ? s.years[0] - year : year > s.years[1] ? year - s.years[1] : 0;
    if (gap < bestGap) { best = s; bestGap = gap; }
  }
  return best;
}
