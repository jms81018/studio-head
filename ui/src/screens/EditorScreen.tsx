import { useGame } from '../game/store';
import { Pick, ScenarioChanges } from './ScenarioEditor';
import { useEffect, useMemo, useState } from 'react';
import {
  Film, CreditRole, ACTOR_HIDDEN, ACTOR_STATS, BRAND_AXES, Character, CHARACTER_STATUS, CareerCurve, DIRECTOR_HIDDEN, DIRECTOR_STATS, EDITABLE, Gender, PROPERTY_KINDS,
  checkMod, checkRecord, editedDatabase, usesOf, RightsHolder, GossipSource, type Scenario, editedRecord, editModFiles, getPath, isChanged, isEditMod, loadPacks, modIssues, modSize, newEditMod,
  actorFee, contextFor, defaultBalance, directorFee, personStatsAt, newRecordId, putRecord, readEditMod, renameEditMod, resetField, revertRecord, setPath,
  type Actor, type Director, type Database, type EditMod, type Editable, type FieldIssue, type LoadResult,
} from '../../../engine';
import { MOD_DIR_PREFIX } from '../../../platform/desktop/bridge';
import { askText } from '../components/AskDialog';
import { openFolder } from '../components/FolderButtons';
import { browserModZip } from '../platform/browserMods';
import { isDesktop, latestPackSource, writeEditMod } from '../platform/desktop';
import { assetUrl } from '../platform/globPackSource';

/**
 * Database editor (main menu). Edits never touch a pack the editor didn't make: they go into an
 * edit mod (engine/content/editMod.ts). Every field changed from base is marked, with a button
 * to put it back.
 */

type Rec = Record<string, unknown>;
type Kind = 'text' | 'area' | 'lines' | 'int' | 'number' | 'money' | 'enum' | 'color' | 'bool' | 'tags';
interface Field { path: string; label: string; kind: Kind; options?: readonly (string | [string, string])[]; optional?: boolean; hint?: string; min?: number; max?: number }
interface Section { title: string; fields?: Field[]; hidden?: boolean; genres?: string; iconic?: boolean; jobs?: boolean; credits?: boolean; changes?: boolean; portrait?: boolean; note?: (r: Rec) => string }

const TABS: [Editable, string][] = [['actors', 'Actors'], ['directors', 'Directors'], ['executives', 'Producers and executives'], ['studios', 'Studios'], ['properties', 'Source material'], ['characters', 'Characters'], ['rights_holders', 'Rights holders'], ['franchises', 'Franchises'], ['critics', 'Critics'], ['gossip_sources', 'Gossip'], ['films', 'Films'], ['scenarios', 'Scenarios']];
const stat = (group: string, keys: readonly string[], min = 1): Field[] => keys.map((k) => ({ path: `${group}.${k}`, label: k.replace(/([A-Z])/g, ' $1').toLowerCase(), kind: 'int', min, max: 100 }));
const profile = (withSignature: boolean): Field[] => [
  { path: 'ext.profile.specialty', label: 'specialty', kind: 'text', optional: true },
  ...(withSignature ? [{ path: 'ext.profile.signature', label: 'signature', kind: 'text', optional: true } as Field] : []),
  { path: 'ext.profile.reputation', label: 'reputation', kind: 'text', optional: true },
];

function personSections(stats: readonly string[], hidden: readonly string[]): Section[] {
  return [
    { title: 'Who', portrait: true, fields: [
      { path: 'name.first', label: 'first name', kind: 'text' }, { path: 'name.last', label: 'last name', kind: 'text' },
      { path: 'name.billing', label: 'billing name', kind: 'text', optional: true, hint: 'a mononym on posters' },
      { path: 'gender', label: 'gender', kind: 'enum', options: Gender.options }, { path: 'nationality', label: 'nationality', kind: 'text', hint: 'two or three letters' },
      { path: 'birthYear', label: 'born', kind: 'int' }, { path: 'debutYear', label: 'debut', kind: 'int', hint: 'not hireable before this year' },
      { path: 'tags', label: 'persona tags', kind: 'tags', hint: 'comma separated: wholesome, edgy, action hero…' },
    ] },
    { title: 'Career and fee', fields: [
      { path: 'career.curve', label: 'career curve', kind: 'enum', options: CareerCurve.options },
      { path: 'career.peakAge', label: 'peak age', kind: 'int', optional: true, hint: 'blank: the curve decides' },
      { path: 'career.retireAge', label: 'retires at', kind: 'int', optional: true, hint: 'records can’t be deleted: set this to retire someone' },
      { path: 'salary.base', label: 'fee at peak ($M)', kind: 'money', hint: 'in the pack’s own dollars' },
    ] },
    { title: 'Stats at their career peak', fields: stat('stats', stats) },
    { title: 'Hidden stats', hidden: true, fields: stat('hidden', hidden) },
    { title: 'Genre comfort', genres: 'genres' },
    { title: 'Profile', fields: [{ path: 'bio', label: 'bio', kind: 'area' }, ...profile(true)] },
  ];
}

function sectionsFor(c: Editable, db: Database): Section[] {
  if (c === 'actors') return personSections(ACTOR_STATS, ACTOR_HIDDEN);
  if (c === 'directors') return personSections(DIRECTOR_STATS, DIRECTOR_HIDDEN);
  if (c === 'executives') {
    return [
      { title: 'Who', portrait: true, fields: [
        { path: 'name.first', label: 'first name', kind: 'text' }, { path: 'name.last', label: 'last name', kind: 'text' },
        { path: 'gender', label: 'gender', kind: 'enum', options: Gender.options }, { path: 'nationality', label: 'nationality', kind: 'text', hint: 'two or three letters' },
        { path: 'birthYear', label: 'born', kind: 'int' }, { path: 'debutYear', label: 'first year in the business', kind: 'int' },
        { path: 'retireYear', label: 'last year in it', kind: 'int', optional: true, hint: 'records can’t be deleted: set this to retire someone' },
        { path: 'roles', label: 'roles', kind: 'tags', hint: 'producer, executive or both' },
      ] },
      { title: 'Studio jobs', jobs: true },
      { title: 'Known for', genres: 'genres', note: () => 'Words only: nothing is calculated from these.' },
      { title: 'Profile', fields: [{ path: 'bio', label: 'bio', kind: 'area' }] },
    ];
  }
  if (c === 'studios') {
    return [
      { title: 'Studio', fields: [
        { path: 'name', label: 'name', kind: 'text' }, { path: 'shortName', label: 'short name', kind: 'text' },
        { path: 'founded', label: 'founded', kind: 'int' }, { path: 'tier', label: 'tier', kind: 'enum', options: ['major', 'mini_major', 'indie'] },
        { path: 'playable', label: 'playable', kind: 'bool' },
        { path: 'colors.primary', label: 'primary colour', kind: 'color' }, { path: 'colors.secondary', label: 'secondary colour', kind: 'color' },
      ] },
      { title: 'Money and standing', fields: [
        { path: 'cash', label: 'starting cash ($M, 1985)', kind: 'money' }, { path: 'prestige', label: 'prestige', kind: 'int', min: 0, max: 100 },
        { path: 'distribution.domestic', label: 'domestic reach', kind: 'int', min: 0, max: 100 },
        { path: 'distribution.international', label: 'international reach', kind: 'int', min: 0, max: 100 },
      ] },
      { title: 'Brand', fields: stat('brand', BRAND_AXES, 0) },
      { title: 'Genre specialties', genres: 'genreSpecialties' },
      { title: 'Profile', fields: [{ path: 'bio', label: 'bio', kind: 'area' }, ...profile(false)] },
    ];
  }
  if (c === 'characters') {
    return [
      { title: 'Character', fields: [
        { path: 'name', label: 'name', kind: 'text' }, { path: 'archetype', label: 'type', kind: 'enum', options: Character.shape.archetype.options },
        { path: 'gender', label: 'written for', kind: 'enum', options: ['male', 'female'], optional: true, hint: 'blank: anyone' },
        { path: 'propertyId', label: 'comes from', kind: 'enum', optional: true, options: Object.values(db.properties).map((p) => [p.id, p.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])), hint: 'decides who owns them; blank: nobody' },
        { path: 'firstAppearance', label: 'first appeared', kind: 'int', optional: true, hint: 'not in the pool before this year' },
        { path: 'startState.status', label: 'when a game starts', kind: 'enum', options: CHARACTER_STATUS },
      ] },
      { title: 'On screen', fields: [
        { path: 'popularity', label: 'popularity', kind: 'int', min: 0, max: 100 }, { path: 'playingAge.min', label: 'youngest playing age', kind: 'int', optional: true, min: 0, max: 120 }, { path: 'playingAge.max', label: 'oldest playing age', kind: 'int', optional: true, min: 0, max: 120 },
        { path: 'traits', label: 'traits', kind: 'tags', hint: 'comma separated: stoic, soldier…' },
      ] },
      { title: 'Description', fields: [{ path: 'description', label: 'description', kind: 'area' }] },
    ];
  }
  if (c === 'scenarios') return [
    { title: 'Scenario', fields: [
      { path: 'name', label: 'name', kind: 'text' }, { path: 'about', label: 'about', kind: 'area', hint: 'what a player reads at New Game' },
      { path: 'startYear', label: 'start year', kind: 'int', optional: true, hint: 'blank: the universe’s first year' },
    ] },
    { title: 'What goes differently', changes: true },
  ];
  if (c === 'films') {
    const by = (t: Record<string, { id: string; name: string }>) => Object.values(t).map((x) => [x.id, x.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
    return [
      { title: 'Film', fields: [
        { path: 'title', label: 'title', kind: 'text' }, { path: 'studioId', label: 'released by', kind: 'enum', options: by(db.studios) },
        { path: 'year', label: 'year', kind: 'int' }, { path: 'week', label: 'week of the year', kind: 'int', optional: true, min: 1, max: 52 },
        { path: 'genre', label: 'genre', kind: 'enum', options: by(db.genres) }, { path: 'rating', label: 'rating', kind: 'enum', options: Film.shape.rating.options },
        { path: 'minutes', label: 'running time', kind: 'int', optional: true, min: 20, max: 600, hint: 'minutes; blank: the genre’s usual' },
        { path: 'franchiseId', label: 'franchise', kind: 'enum', optional: true, options: by(db.franchises) }, { path: 'propertyId', label: 'based on', kind: 'enum', optional: true, options: by(db.properties) },
        { path: 'tagline', label: 'tagline', kind: 'text', optional: true },
      ] },
      { title: 'Results', fields: [
        { path: 'budget', label: 'budget ($M)', kind: 'money', hint: 'in the film’s own year’s dollars' }, { path: 'opening', label: 'opening weekend ($M)', kind: 'money', optional: true },
        { path: 'gross.domestic', label: 'domestic gross ($M)', kind: 'money' }, { path: 'gross.international', label: 'international gross ($M)', kind: 'money' },
        { path: 'criticScore', label: 'critics', kind: 'int', min: 0, max: 100 }, { path: 'audienceScore', label: 'audiences', kind: 'int', min: 0, max: 100 },
      ], note: () => 'This is the past: records, filmographies and series are worked out from it when a new game starts.' },
      { title: 'Cast and director', credits: true },
    ];
  }
  if (c === 'rights_holders') return [
    { title: 'Rights holder', fields: [
      { path: 'name', label: 'name', kind: 'text' }, { path: 'kind', label: 'kind', kind: 'enum', options: RightsHolder.shape.kind.options },
      { path: 'founded', label: 'founded', kind: 'int', optional: true },
      { path: 'temperament', label: 'temperament', kind: 'enum', options: RightsHolder.shape.temperament.unwrap().options, hint: 'protective: cares about fidelity · mercenary: about money' },
      { path: 'fidelityDemand', label: 'pushes back on changes', kind: 'int', min: 0, max: 100 },
    ] },
    { title: 'Description', fields: [{ path: 'description', label: 'description', kind: 'area' }] },
  ];
  if (c === 'franchises') return [
    { title: 'Franchise', fields: [
      { path: 'name', label: 'name', kind: 'text' },
      { path: 'ownerStudioId', label: 'owned by', kind: 'enum', options: Object.values(db.studios).map((s) => [s.id, s.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])) },
      { path: 'genre', label: 'genre', kind: 'enum', options: Object.values(db.genres).map((g) => [g.id, g.name] as [string, string]) },
      { path: 'foundedYear', label: 'began in', kind: 'int' }, { path: 'fanbase', label: 'fanbase', kind: 'int', min: 0, max: 100 },
      { path: 'propertyId', label: 'based on', kind: 'enum', optional: true, options: Object.values(db.properties).map((p) => [p.id, p.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])) },
    ] },
    { title: 'Description', fields: [{ path: 'description', label: 'description', kind: 'area' }] },
  ];
  if (c === 'critics') return [
    { title: 'Critic', fields: [
      { path: 'name', label: 'name', kind: 'text' }, { path: 'outlet', label: 'outlet', kind: 'text' },
      { path: 'activeFrom', label: 'reviews from', kind: 'int' }, { path: 'activeUntil', label: 'until', kind: 'int', optional: true, hint: 'records can’t be deleted: set this to retire someone' },
    ] },
    { title: 'How they score', fields: [
      { path: 'harshness', label: 'added to every score', kind: 'int', min: -50, max: 50, hint: 'below zero: harsh' }, { path: 'influence', label: 'influence', kind: 'number', min: 0.1, max: 3, hint: '1 is ordinary' },
      { path: 'volatility', label: 'mood swings', kind: 'int', min: 0, max: 30 },
      ...([['auteur', 'bold directors'], ['spectacle', 'spectacle'], ['starVehicle', 'star vehicles'], ['boldCasting', 'brave casting'], ['family', 'family films']] as const).map(([k, label]) => ({ path: `tastes.${k}`, label, kind: 'int', min: -50, max: 50 } as Field)),
    ] },
    { title: 'Genres they like or don’t', genres: 'genreBias' },
    { title: 'Their own review lines', fields: ([['rave', 'loved it'], ['positive', 'liked it'], ['mixed', 'in two minds'], ['pan', 'hated it']] as const).map(([k, label]) => ({ path: `quotes.${k}`, label, kind: 'lines' } as Field)),
      note: () => 'One line each. {title} stands for the film, {director} for its director and {lead} for its lead. Where a box is empty, the shared lines are used.' },
    { title: 'Profile', fields: [{ path: 'bio', label: 'bio', kind: 'area' }] },
  ];
  if (c === 'gossip_sources') return [
    { title: 'Source', fields: [
      { path: 'name', label: 'name', kind: 'text' }, { path: 'outlet', label: 'outlet', kind: 'text' },
      { path: 'activeFrom', label: 'writes from', kind: 'int' }, { path: 'activeUntil', label: 'until', kind: 'int', optional: true, hint: 'records can’t be deleted: set this to retire someone' },
      { path: 'beats', label: 'writes about', kind: 'tags', hint: GossipSource.shape.beats.element.options.join(', ') },
    ] },
    { title: 'Reliability', hidden: true, fields: [{ path: 'reliability', label: 'how often they are right', kind: 'int', min: 0, max: 100 }, { path: 'fixed', label: 'never drifts', kind: 'bool' }] },
    { title: 'Profile', fields: [{ path: 'bio', label: 'bio', kind: 'area' }] },
  ];
  const holders: [string, string][] = [
    ...Object.values(db.rights_holders).map((h) => [h.id, h.name] as [string, string]),
    ...Object.values(db.studios).map((s) => [s.id, `${s.name} (studio)`] as [string, string]),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  return [
    { title: 'Property', fields: [
      { path: 'name', label: 'name', kind: 'text' }, { path: 'kind', label: 'kind', kind: 'enum', options: PROPERTY_KINDS },
      { path: 'holderId', label: 'rights holder', kind: 'enum', options: holders }, { path: 'firstYear', label: 'first published', kind: 'int' },
    ] },
    { title: 'Fans and standing', fields: [
      { path: 'fanbase.size', label: 'fanbase size', kind: 'int', min: 0, max: 100 }, { path: 'fanbase.intensity', label: 'fanbase intensity', kind: 'int', min: 0, max: 100 },
      { path: 'awareness', label: 'public awareness', kind: 'int', min: 0, max: 100 }, { path: 'prestige', label: 'prestige', kind: 'int', min: 0, max: 100 },
      { path: 'continuityStrictness', label: 'continuity strictness', kind: 'int', min: 0, max: 100 },
    ] },
    { title: 'Hidden', hidden: true, fields: [{ path: 'sourceQuality', label: 'source quality', kind: 'int', min: 0, max: 100 }] },
    { title: 'Genres', genres: 'genres' },
    { title: 'Sacred elements', iconic: true },
    { title: 'Description', fields: [{ path: 'description', label: 'description', kind: 'area' }],
      note: (r) => `${(r.characters as unknown[] | undefined)?.length ?? 0} characters, ${(r.arcs as unknown[] | undefined)?.length ?? 0} arcs and the popularity curve are edited in the pack's JSON files for now.` },
  ];
}

/** Rows the list draws at once: the 2008 mod has thousands of films. */
const LIST_MOST = 300;
const nameOfRec = (c: Editable, r: Rec): string => {
  if (c === 'actors' || c === 'directors' || c === 'executives') {
    const n = r.name as { first?: string; last?: string; billing?: string } | undefined;
    return n?.billing || `${n?.first ?? ''} ${n?.last ?? ''}`.trim() || String(r.id);
  }
  return String(r.name ?? r.title ?? r.id);
};
const SORT_KEY: Record<Editable, [string, string]> = { actors: ['stats.draw', 'draw now'], directors: ['stats.vision', 'vision now'], executives: ['debutYear', 'debut'], studios: ['prestige', 'prestige'], properties: ['fanbase.size', 'fans'], characters: ['popularity', 'popularity'], rights_holders: ['fidelityDemand', 'demand'], franchises: ['fanbase', 'fans'], critics: ['activeFrom', 'first year'], gossip_sources: ['activeFrom', 'first year'], films: ['year', 'year'], scenarios: ['startYear', 'start year'] };

const fmt = (f: Field | undefined, v: unknown): string => {
  if (v === undefined || v === null || v === '') return 'blank';
  if (f?.kind === 'money') return `$${(Number(v) / 1e6).toFixed(2)}M`;
  if (Array.isArray(v)) return v.length ? (typeof v[0] === 'object' ? `${v.length} items` : v.join(', ')) : 'none';
  if (typeof v === 'object') return Object.entries(v as Rec).map(([k, x]) => `${k.split('.').pop()} ${x}`).join(', ') || 'none';
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  const s = String(v);
  return s.length > 40 ? s.slice(0, 38) + '…' : s;
};

/** A blank record to start a new one from. */
function template(c: Editable, id: string, name: string, db: Database): Rec {
  const [first, ...rest] = name.trim().split(/\s+/);
  const block = (keys: readonly string[], v: number) => Object.fromEntries(keys.map((k) => [k, v]));
  if (c === 'actors' || c === 'directors') {
    return {
      id, name: { first: first || 'New', last: rest.join(' ') || 'Person' }, gender: 'female', birthYear: 1958, debutYear: 1982, nationality: 'US', bio: '',
      career: { curve: 'steady' }, salary: { base: c === 'actors' ? 250000 : 400000 }, genres: {}, tags: [],
      stats: block(c === 'actors' ? ACTOR_STATS : DIRECTOR_STATS, 45), hidden: block(c === 'actors' ? ACTOR_HIDDEN : DIRECTOR_HIDDEN, 50),
    };
  }
  if (c === 'executives') {
    return { id, name: { first: first || 'New', last: rest.join(' ') || 'Person' }, gender: 'female', birthYear: 1945, debutYear: 1970, nationality: 'US', bio: '', roles: ['producer'], jobs: [], genres: {} };
  }
  if (c === 'studios') {
    return {
      id, name, shortName: name.split(/\s+/)[0] ?? name, founded: 1980, tier: 'indie', playable: true, colors: { primary: '#2b4c7e', secondary: '#e8c547' },
      bio: '', cash: 45000000, prestige: 40, distribution: { domestic: 40, international: 25 }, brand: block(BRAND_AXES, 40), genreSpecialties: {},
    };
  }
  if (c === 'scenarios') return { id, name, about: '', changes: [] };
  if (c === 'films') return { id, title: name, year: 1980, studioId: Object.keys(db.studios)[0], genre: Object.keys(db.genres)[0], rating: 'PG', budget: 5e6, gross: { domestic: 8e6, international: 3e6 }, criticScore: 55, audienceScore: 60, credits: [] };
  if (c === 'rights_holders') return { id, name, kind: 'publisher', temperament: 'mercenary', fidelityDemand: 50, description: '' };
  if (c === 'franchises') return { id, name, ownerStudioId: Object.keys(db.studios)[0], genre: Object.keys(db.genres)[0], foundedYear: 1980, fanbase: 30, description: '' };
  if (c === 'critics') return { id, name, outlet: 'A newspaper', bio: '', activeFrom: 1975, harshness: 0, influence: 1, genreBias: {}, tastes: { auteur: 0, spectacle: 0, starVehicle: 0, boldCasting: 0, family: 0 }, volatility: 7 };
  if (c === 'gossip_sources') return { id, name, outlet: 'A newspaper', bio: '', activeFrom: 1975, reliability: 60, fixed: false, beats: ['sets', 'casting'], intros: [] };
  if (c === 'characters') return { id, name, archetype: 'hero', popularity: 20, traits: [], playingAge: { min: 25, max: 50 }, startState: { status: 'alive', relationships: [] }, description: '' };
  return {
    id, name, kind: 'comic_series', holderId: Object.keys(db.rights_holders)[0] ?? Object.keys(db.studios)[0], firstYear: 1975, popularity: {},
    fanbase: { size: 30, intensity: 50 }, awareness: 30, prestige: 50, sourceQuality: 50, genres: {}, characters: [], arcs: [], iconic: [],
    continuityStrictness: 50, startingRights: [], description: '',
  };
}

interface Props { res: LoadResult; onBack: () => void; onSaved: () => Promise<void> }

export function EditorScreen({ res, onBack, onSaved }: Props) {
  const editMods = res.packs.filter((p) => p.status === 'loaded' && isEditMod(p.manifest) && p.dir.startsWith(MOD_DIR_PREFIX));
  const { universes, switchUniverse } = useGame();
  const home = { id: res.universe?.id ?? 'base', currencyYear: res.currencyYears[res.universe?.id ?? 'base'] ?? 1985 };
  const newMod = () => newEditMod('My edits', 'me', res.packs.map((p) => p.manifest.id), home);
  const [mod, setMod] = useState<EditMod | null>(null);
  /** On disk (or in the browser's storage) already: false until the first save. */
  const [stored, setStored] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [base, setBase] = useState<Database | null>(null);
  const [tab, setTab] = useState<Editable>('actors');
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [sortByStat, setSortByStat] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [images, setImages] = useState<Record<string, Uint8Array>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /** What the pack checker said when last asked; cleared by any edit. */
  const [checked, setChecked] = useState<ReturnType<typeof checkMod> | null>(null);
  const [uses, setUses] = useState<{ of: string; list: ReturnType<typeof usesOf> } | null>(null);

  // Open the first edit mod, or start an unsaved one.
  useEffect(() => {
    if (mod) return;
    const first = editMods[0];
    if (first) void open(first.dir);
    else setMod(newMod());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The database without this mod: what "changed from base" compares with.
  const modId = mod?.manifest.id;
  useEffect(() => {
    if (!modId) return;
    const loaded = res.packs.filter((p) => p.status === 'loaded').map((p) => p.manifest.id);
    if (!loaded.includes(modId)) { setBase(res.db); return; }
    let live = true;
    setBase(null);
    void loadPacks(latestPackSource(), { enabled: loaded.filter((id) => id !== modId), universe: res.universe?.id }).then((r) => { if (live) setBase(r.db); });
    return () => { live = false; };
  }, [res, modId]);

  async function open(sourceDir: string) {
    try {
      setMod(await readEditMod(latestPackSource(), sourceDir));
      setStored(true); setDirty(false); setImages({}); setSel(null);
    } catch (e) {
      setNote(`Couldn't open that mod: ${(e as Error).message}`);
    }
  }
  const confirmLeave = () => !dirty || confirm('You have unsaved edits. Leave without saving them?');

  const ctx = useMemo(() => contextFor(res, defaultBalance), [res]);
  const startYear = res.universe?.rules?.startYear ?? 1985;
  const edited = useMemo(() => (mod && base ? editedDatabase(mod, base) : undefined), [mod, base]);
  const people = useMemo(() => {
    const by = (t: Record<string, Actor | Director>) => Object.values(t).map((p) => [p.id, nameOfRec('actors', p as unknown as Rec)] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
    return { actors: edited ? by(edited.actors) : [], directors: edited ? by(edited.directors) : [] };
  }, [edited]);
  const issues = useMemo(() => (mod && base ? modIssues(mod, base) : []), [mod, base]);
  const previews = useMemo(() => Object.fromEntries(Object.entries(images).map(([p, b]) => [p, URL.createObjectURL(new Blob([b as BlobPart]))])), [images]);
  useEffect(() => () => { for (const u of Object.values(previews)) URL.revokeObjectURL(u); }, [previews]);
  if (!mod || !base || !edited) return <div className="menu-page"><p>Loading the database…</p></div>;

  // Packs store people at their career peak. The list shows them as they are when a game starts, so a newcomer doesn't look like a star.
  const nowOf = (rec: unknown) => {
    if (tab !== 'actors' && tab !== 'directors') return undefined;
    const p = rec as Actor & Director;
    const date = { year: Math.max(startYear, p.debutYear), week: 1 };
    try {
      return { year: date.year, stats: personStatsAt(ctx.cfg, p, date).stats, fee: tab === 'actors' ? actorFee(ctx, p, 'lead', date) : directorFee(ctx, p, date) };
    } catch {
      return undefined; // a half-typed field
    }
  };
  const table = { ...(base[tab] as Record<string, Rec>), ...mod.added[tab] };
  const rows = Object.values(table)
    .map((r) => {
      const rec = mod.patches[String(r.id)] ? editedRecord(mod, base, tab, String(r.id)) : r;
      const now = nowOf(rec)?.stats[SORT_KEY[tab][0].split('.')[1]!];
      return { id: String(r.id), name: nameOfRec(tab, r), key: Math.round(now ?? Number(getPath(rec, SORT_KEY[tab][0]) ?? 0)) };
    })
    .filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (sortByStat ? b.key - a.key : 0) || a.name.localeCompare(b.name));
  const current = sel ? editedRecord(mod, base, tab, sel) : undefined;
  const own = !!(sel && mod.added[tab][sel]);
  const baseRec = sel ? (base[tab] as Record<string, Rec>)[sel] : undefined;
  const recIssues: FieldIssue[] = current ? checkRecord(tab, current) : [];
  const size = modSize(mod);

  const change = (next: EditMod) => { setMod(next); setDirty(true); setNote(null); setChecked(null); setUses(null); };
  const setField = (path: string, value: unknown) => {
    if (!current) return;
    const next = JSON.parse(JSON.stringify(current)) as Rec;
    setPath(next, path, value);
    change(putRecord(mod, base, tab, next));
  };
  const reset = (path: string) => sel && change(resetField(mod, base, tab, sel, path));

  const addRecord = async (from?: Rec) => {
    const what = TABS.find(([c]) => c === tab)![1].toLowerCase().replace(/^critics$/, 'critic').replace(/^gossip$/, 'gossip source').replace(/s$/, '').replace('producers and executive', 'producer or executive');
    const name = await askText(from ? `Name of the copy` : `Name of the new ${what}`, from ? `${nameOfRec(tab, from)} copy` : '', from ? 'Duplicate' : 'Create');
    if (!name) return;
    const id = newRecordId(mod, base, tab, name);
    let rec = from ? { ...JSON.parse(JSON.stringify(from)) as Rec, id } : template(tab, id, name, base);
    if (from) {
      if (tab === 'actors' || tab === 'directors' || tab === 'executives') {
        const [first, ...rest] = name.trim().split(/\s+/);
        rec = { ...rec, name: { first: first ?? 'New', last: rest.join(' ') || 'Person' } };
        delete rec.portrait;
      } else rec = tab === 'films' ? { ...rec, title: name } : { ...rec, name };
    }
    change(putRecord(mod, base, tab, rec));
    setSel(id);
  };

  async function save() {
    if (!mod || !base) return;
    let m = mod;
    if (!stored) {
      const name = await askText(isDesktop ? 'Name this mod. It is saved as its own folder in your mods folder.' : 'Name this mod. It is kept in this browser.', mod.manifest.name, 'Save mod');
      if (!name) return;
      const taken = res.packs.flatMap((p) => [p.manifest.id, p.dir.replace(MOD_DIR_PREFIX, '')]);
      m = renameEditMod(mod, name, mod.manifest.author, taken);
      // The mod's own records take its new id prefix (portrait paths are relative to the mod, so they follow).
      if (sel && mod.added[tab][sel]) setSel(sel.replace(`${mod.manifest.id}:`, `${m.manifest.id}:`));
    }
    setBusy('Saving…');
    try {
      await writeEditMod(m.dir, editModFiles(m), images);
      setMod(m); setStored(true); setDirty(false); setImages({});
      setNote(isDesktop ? `Saved to Mods/${m.dir}. New games use it from now on.` : `Saved in this browser as "${m.manifest.name}". New games use it from now on.`);
      await onSaved();
    } catch (e) {
      setNote(`Couldn't save: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    const bytes = await browserModZip(mod!.dir);
    if (!bytes) return;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${mod!.dir}.zip`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function pickPortrait() {
    if (!current) return;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 5 * 1024 * 1024) { setNote('Portraits must be under 5 MB.'); return; }
      const ext = f.type === 'image/png' ? 'png' : f.type === 'image/webp' ? 'webp' : 'jpg';
      const slug = String(current.id).split('.').slice(1).join('_').replace(/[^a-z0-9_]/g, '_');
      const path = `images/${tab}/${slug}.${ext}`;
      const bytes = new Uint8Array(await f.arrayBuffer());
      setImages((m) => ({ ...m, [path]: bytes }));
      setField('portrait', path);
    };
    input.click();
  }
  const portraitUrl = (() => {
    const p = current?.portrait as string | undefined;
    if (!p) return undefined;
    if (previews[p]) return previews[p];
    return p.startsWith('images/') ? assetUrl(`${MOD_DIR_PREFIX}${mod.dir}/${p}`) : assetUrl(p);
  })();

  const issueAt = (path: string) => recIssues.filter((i) => i.path === path || i.path.startsWith(path + '.')).map((i) => i.message).join('; ');
  const Mark = ({ path, field }: { path: string; field?: Field }) => {
    if (own || !sel || !isChanged(mod, sel, path)) return null;
    return (
      <span className="ed-mark">
        <span className="ed-dot" title="Changed from base">changed</span>
        <button type="button" className="ed-reset" onClick={() => reset(path)} title="Put back the base value">reset to base ({fmt(field, getPath(baseRec, path))})</button>
      </span>
    );
  };

  const input = (f: Field) => {
    const v = getPath(current, f.path);
    const set = (x: unknown) => setField(f.path, x);
    const num = (s: string) => (s === '' ? undefined : Number(s));
    switch (f.kind) {
      case 'area': return <textarea rows={3} value={String(v ?? '')} onChange={(e) => set(e.target.value)} />;
      // Kept until you leave the field, so new lines can be typed freely.
      case 'lines': { const shown = ((v as string[] | undefined) ?? []).join('\n'); return <textarea key={shown} rows={3} defaultValue={shown} onBlur={(e) => { if (e.target.value !== shown) set(e.target.value.split('\n').map((t) => t.trim()).filter(Boolean)); }} />; }
      case 'number': return <input type="number" step="0.1" min={f.min} max={f.max} value={v === undefined ? '' : Number(v)} onChange={(e) => set(num(e.target.value))} />;
      case 'int': return <input type="number" min={f.min} max={f.max} value={v === undefined ? '' : Number(v)} onChange={(e) => set(num(e.target.value))} />;
      case 'money': return <input type="number" step="0.05" min={0} value={v === undefined ? '' : Number(v) / 1e6} onChange={(e) => set(e.target.value === '' ? undefined : Math.round(Number(e.target.value) * 1e6))} />;
      case 'bool': return <input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} />;
      case 'color': return <span className="ed-color"><input type="color" value={String(v ?? '#000000')} onChange={(e) => set(e.target.value)} /><code>{String(v ?? '')}</code></span>;
      // Kept until you leave the field, so commas and spaces can be typed freely.
      case 'tags': { const shown = ((v as string[] | undefined) ?? []).join(', ').replace(/_/g, ' '); return <input key={shown} type="text" defaultValue={shown} onBlur={(e) => { if (e.target.value !== shown) set(e.target.value.split(',').map((t) => t.trim().replace(/\s+/g, '_')).filter(Boolean)); }} />; }
      case 'enum': return (
        <select value={String(v ?? '')} onChange={(e) => set(f.optional && e.target.value === '' ? undefined : e.target.value)}>
          {f.optional && <option value="">—</option>}
          {f.options!.map((o) => { const [val, label] = Array.isArray(o) ? o : [o, o.replace(/_/g, ' ')]; return <option key={val} value={val}>{label}</option>; })}
        </select>
      );
      default: return <input type="text" value={String(v ?? '')} onChange={(e) => set(f.optional && e.target.value === '' ? undefined : e.target.value)} />;
    }
  };

  const genreRows = (key: string) => {
    const map = (current?.[key] ?? {}) as Record<string, number>;
    return (
      <div className="ed-genres">
        {Object.values(base.genres).map((g) => {
          const path = `${key}.${g.id}`;
          const v = map[g.id];
          return (
            <label key={g.id} className={`ed-field small${issueAt(path) ? ' bad' : ''}`}>
              <span className="ed-label">{g.name}<Mark path={path} /></span>
              <input type="number" min={-50} max={50} placeholder="—" value={v ?? ''}
                onChange={(e) => {
                  const next = { ...map };
                  if (e.target.value === '') delete next[g.id]; else next[g.id] = Number(e.target.value);
                  setField(key, next);
                }} />
              {issueAt(path) && <em className="ed-err">{issueAt(path)}</em>}
            </label>
          );
        })}
      </div>
    );
  };

  const jobRows = () => {
    const list = (current?.jobs ?? []) as { studioId: string; title: string; from: number; to?: number }[];
    const put = (next: typeof list) => setField('jobs', next);
    const edit = (i: number, patch: Partial<(typeof list)[number]>) => put(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
      <div className="ed-iconic">
        <Mark path="jobs" />
        <table className="ig-films">
          <thead><tr><th>Studio</th><th>Title</th><th>From</th><th>To</th><th /></tr></thead>
          <tbody>
            {list.map((j, i) => (
              <tr key={i}>
                <td><select value={j.studioId} onChange={(e) => edit(i, { studioId: e.target.value })}>{Object.values(base.studios).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></td>
                <td><input type="text" value={j.title} onChange={(e) => edit(i, { title: e.target.value })} /></td>
                <td><input type="number" value={j.from} onChange={(e) => edit(i, { from: Number(e.target.value) })} /></td>
                <td><input type="number" placeholder="still" value={j.to ?? ''} onChange={(e) => { const { to: _, ...rest } = j; put(list.map((x, k) => (k === i ? (e.target.value ? { ...rest, to: Number(e.target.value) } : rest) : x))); }} /></td>
                <td><button type="button" className="ed-reset" onClick={() => put(list.filter((_, k) => k !== i))}>remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="ed-reset" onClick={() => put([...list, { studioId: Object.keys(base.studios)[0]!, title: 'President', from: startYear }])}>+ add a job</button>
        {issueAt('jobs') && <em className="ed-err">{issueAt('jobs')}</em>}
      </div>
    );
  };

  const creditRows = () => {
    const list = (current?.credits ?? []) as { personId: string; role: string; characterId?: string; as?: string }[];
    const put = (next: typeof list) => setField('credits', next);
    const edit = (i: number, patch: Partial<(typeof list)[number]>) => put(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
      <div className="ed-iconic ed-credits">
        <Mark path="credits" />
        <table className="ig-films">
          <thead><tr><th>Job</th><th>Who</th><th>Plays</th><th /></tr></thead>
          <tbody>
            {list.map((x, i) => (
              <tr key={i}>
                <td><select aria-label="Job" value={x.role} onChange={(e) => edit(i, { role: e.target.value })}>{CreditRole.options.map((r) => <option key={r} value={r}>{r.replace('_', '-')}</option>)}</select></td>
                <td><Pick label="Who" value={x.personId || undefined} options={x.role === 'director' ? people.directors : people.actors} onPick={(personId) => edit(i, { personId })} /></td>
                <td>{x.role !== 'director' && <input type="text" aria-label="Plays" placeholder={x.characterId ? edited.characters[x.characterId]?.name : 'nobody by name'} value={x.as ?? ''} onChange={(e) => { const { as: _, ...rest } = x; put(list.map((y, k) => (k === i ? (e.target.value ? { ...rest, as: e.target.value } : rest) : y))); }} />}</td>
                <td><button type="button" className="ed-reset" onClick={() => put(list.filter((_, k) => k !== i))}>remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="ed-reset" onClick={() => put([...list, { personId: '', role: list.some((x) => x.role === 'lead') ? 'supporting' : 'lead' }])}>+ add someone</button>
        {issueAt('credits') && <em className="ed-err">{list.some((x) => !x.personId) ? 'Pick who it is.' : issueAt('credits')}</em>}
      </div>
    );
  };

  const iconicRows = () => {
    const list = (current?.iconic ?? []) as { id: string; label: string; sacredness: number; kind: string }[];
    const put = (next: typeof list) => setField('iconic', next);
    return (
      <div className="ed-iconic">
        <Mark path="iconic" />
        <table className="ig-films">
          <thead><tr><th>Element</th><th>Sacredness</th><th>Kind</th><th /></tr></thead>
          <tbody>
            {list.map((el, i) => (
              <tr key={i}>
                <td><input type="text" value={el.label} onChange={(e) => put(list.map((x, j) => (j === i ? { ...x, label: e.target.value, id: x.id || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') } : x)))} /></td>
                <td><input type="number" min={0} max={100} value={el.sacredness} onChange={(e) => put(list.map((x, j) => (j === i ? { ...x, sacredness: Number(e.target.value) } : x)))} /></td>
                <td><select value={el.kind} onChange={(e) => put(list.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))}>
                  {['origin', 'ending', 'character', 'trait', 'tone', 'setting', 'item', 'other'].map((k) => <option key={k}>{k}</option>)}
                </select></td>
                <td><button type="button" className="ed-reset" onClick={() => put(list.filter((_, j) => j !== i))}>remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="ed-reset" onClick={() => put([...list, { id: `element_${list.length + 1}`, label: 'New element', sacredness: 50, kind: 'other' }])}>+ add an element</button>
        {issueAt('iconic') && <em className="ed-err">{issueAt('iconic')}</em>}
      </div>
    );
  };

  return (
    <div className="menu-page editor">
      <div className="menu-head">
        <h1>Database editor</h1>
        <button className="h-btn ghost" onClick={() => confirmLeave() && onBack()}>Back to the menu</button>
      </div>

      <div className="ed-bar">
        {universes.length > 1 && (
          <label>Universe
            <select value={home.id} onChange={(e) => { if (confirmLeave()) void switchUniverse?.(e.target.value); }}>
              {universes.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        )}
        <label>Editing
          <select value={stored ? `${MOD_DIR_PREFIX}${mod.dir}` : ''} onChange={(e) => {
            if (!confirmLeave()) return;
            if (e.target.value === '__new') { setMod(newMod()); setStored(false); setDirty(false); setSel(null); }
            else void open(e.target.value);
          }}>
            {!stored && <option value="">{mod.manifest.name} (not saved yet)</option>}
            {editMods.map((p) => <option key={p.dir} value={p.dir}>{p.manifest.name} · Mods/{p.dir.slice(MOD_DIR_PREFIX.length)}</option>)}
            <option value="__new">New edit mod…</option>
          </select>
        </label>
        <span className="sub">{size.patched} changed · {size.added} new{dirty ? ' · unsaved edits' : ''}</span>
        <span className="ed-bar-actions">
          {isDesktop && <button className="h-btn ghost" onClick={() => openFolder('mods')}>Open mods folder</button>}
          {!isDesktop && stored && <button className="h-btn ghost" onClick={() => void download()} title="Unzip into a desktop build's Mods folder">Download as zip</button>}
          <button className="h-btn ghost" title="Looks for links to things that don’t exist and changes that do nothing" onClick={() => setChecked(checkMod(mod, base))}>Check my mod</button>
          <button className="h-btn sim" disabled={!dirty || issues.length > 0 || !!busy} onClick={() => void save()}>{busy ?? 'Save mod'}</button>
        </span>
      </div>
      <p className="sub ed-explain">
        The game’s own packs are never changed. Edits are saved as a mod {isDesktop ? <>in <code>Documents/Studio Head/Mods/{mod.dir}</code></> : 'in this browser'}; a change to an existing record stores only the fields you changed.
        {issues.length > 0 && <b className="ed-err"> {issues.length} record{issues.length === 1 ? ' has' : 's have'} problems to fix before saving: {issues.slice(0, 4).map((i) => <button key={i.id} className="link" onClick={() => { setTab(i.collection); setSel(i.id); }}>{nameOfRec(i.collection, editedRecord(mod, base, i.collection, i.id) ?? { id: i.id })}</button>)}</b>}
      </p>
      {note && <p className="ed-note" role="status">{note}</p>}
      {checked && <div className="ed-note ed-checked" role="status">
        {checked.length ? <><b>{checked.length} thing{checked.length === 1 ? '' : 's'} to look at</b><ul>{checked.slice(0, 12).map((i, n) => <li key={n}><button className="link" onClick={() => { setTab(i.collection); setSel(i.id); }}>{nameOfRec(i.collection, editedRecord(mod, base, i.collection, i.id) ?? { id: i.id })}</button>: {i.message}{i.severity === 'warning' ? ' (only a warning)' : ''}</li>)}</ul></> : 'No problems found in this mod.'}
      </div>}

      <nav className="subnav ed-tabs">
        {TABS.map(([c, label]) => <button key={c} className={tab === c ? 'on' : ''} onClick={() => { setTab(c); setSel(null); }}>{label}</button>)}
      </nav>

      <div className="ed-grid">
        <aside className="ed-list">
          <div className="ed-list-tools">
            <input type="search" placeholder="Search names" value={q} onChange={(e) => setQ(e.target.value)} />
            <label className="sub"><input type="checkbox" checked={sortByStat} onChange={(e) => setSortByStat(e.target.checked)} /> by {SORT_KEY[tab][1]}</label>
          </div>
          <ul>
            {rows.slice(0, LIST_MOST).map((r) => (
              <li key={r.id}>
                <button className={sel === r.id ? 'on' : ''} onClick={() => setSel(r.id)}>
                  <span>{r.name}</span>
                  <span className="ed-tags">
                    {mod.added[tab][r.id] ? <i className="new">new</i> : mod.patches[r.id] ? <i>edited</i> : null}
                    <small>{r.key || ''}</small>
                  </span>
                </button>
              </li>
            ))}
            {rows.length > LIST_MOST && <li className="sub">{rows.length - LIST_MOST} more. Search to find them.</li>}
          </ul>
          <div className="ed-list-actions">
            <button className="h-btn ghost" onClick={() => void addRecord()}>New</button>
            <button className="h-btn ghost" disabled={!current} onClick={() => current && void addRecord(current)}>Duplicate</button>
          </div>
        </aside>

        <section className="ed-form">
          {!current && <p className="sub">Pick a record on the left, or press New. {EDITABLE.length} kinds of records can be edited.{tab === 'scenarios' && ' A scenario is a different starting point: who played whom, what got made, who owns what. Players pick it at New Game.'}</p>}
          {current && (
            <>
              <div className="ed-form-head">
                <h2>{nameOfRec(tab, current)}</h2>
                <code className="sub">{sel}</code>
                {own ? <span className="ed-badge">new in this mod</span> : <span className="sub">from {res.origins[sel!]?.owner ?? 'base'}</span>}
                <button className="h-btn ghost" onClick={() => setUses(uses?.of === sel ? null : { of: sel!, list: usesOf(edited, sel!) })}>Where is it used?</button>
                <button className="h-btn ghost" disabled={!own && !mod.patches[sel!]} onClick={() => { if (sel && confirm(own ? 'Remove this new record from the mod?' : 'Put every field of this record back to base?')) { change(revertRecord(mod, tab, sel)); if (own) setSel(null); } }}>
                  {own ? 'Remove from mod' : 'Revert this record'}
                </button>
              </div>
              {uses?.of === sel && <div className="ed-uses">{uses.list.length ? <>Used by {uses.list.length === 200 ? 'at least 200' : uses.list.length}: {uses.list.slice(0, 40).map((u, n) => { const to = TABS.find(([c]) => c === u.collection)?.[0]; return <span key={n}>{n > 0 && ' · '}{to ? <button className="link" onClick={() => { setTab(to); setSel(u.id); }}>{u.name}</button> : u.name} <span className="sub">{u.collection.replace(/_/g, ' ')}</span></span>; })}{uses.list.length > 40 && ' …'}</> : 'Nothing else mentions it.'}</div>}
              {(tab === 'actors' || tab === 'directors') && (() => {
                const n = nowOf(current);
                return n && (
                  <p className="ed-now">
                    <b>{n.year > startYear ? `Arrives in ${n.year}` : `In ${n.year}`}:</b> {tab === 'actors' ? `draw ${Math.round(n.stats.draw ?? 0)}` : `vision ${Math.round(n.stats.vision ?? 0)}`}, asks ${(n.fee / 1e6).toFixed(2)}M.
                    {' '}The numbers below are their career peak{res.universe?.rules ? ', which each save shuffles for newcomers' : ''}.
                  </p>
                );
              })()}
              {sectionsFor(tab, base).map((s) => (
                <fieldset key={s.title} className={`ed-section${s.hidden ? ' hidden-stats' : ''}`}>
                  <legend>{s.title}</legend>
                  {s.hidden && !showHidden ? (
                    <p className="sub">Hidden values are the truth the game keeps from you and lets you discover through results. Looking spoils that for {tab === 'properties' ? 'this property' : tab === 'gossip_sources' ? 'this source' : 'this person'}.{' '}
                      <button className="link" onClick={() => setShowHidden(true)}>Show hidden values</button></p>
                  ) : (
                    <>
                      {s.portrait && (
                        <div className="ed-portrait">
                          {portraitUrl ? <img src={portraitUrl} alt="" /> : <span className="ed-noportrait">no portrait: a placeholder is drawn</span>}
                          <button type="button" className="ed-reset" onClick={() => void pickPortrait()}>Choose a portrait…</button>
                          <Mark path="portrait" />
                        </div>
                      )}
                      {s.fields && (
                        <div className="ed-fields">
                          {s.fields.map((f) => (
                            <label key={f.path} className={`ed-field${f.kind === 'area' || f.kind === 'lines' ? ' wide' : ''}${issueAt(f.path) ? ' bad' : ''}${!own && isChanged(mod, sel!, f.path) ? ' changed' : ''}`}>
                              <span className="ed-label">{f.label}<Mark path={f.path} field={f} /></span>
                              {input(f)}
                              {issueAt(f.path) ? <em className="ed-err">{issueAt(f.path)}</em> : f.hint && <em className="sub">{f.hint}</em>}
                            </label>
                          ))}
                        </div>
                      )}
                      {s.genres && genreRows(s.genres)}
                      {s.iconic && iconicRows()}
                      {s.jobs && jobRows()}
                      {s.credits && creditRows()}
                      {s.changes && <><Mark path="changes" /><ScenarioChanges key={sel!} ctx={ctx} db={edited} mod={mod} base={base} id={sel!} year={Number(current.startYear ?? startYear)} changes={(current.changes ?? []) as Scenario['changes']} onChange={(next) => setField('changes', next)} />{issueAt('changes') && !((current.changes as unknown[] | undefined)?.length) && <em className="ed-err">Add at least one change before saving.</em>}</>}
                      {s.note && <p className="sub">{s.note(current)}</p>}
                    </>
                  )}
                </fieldset>
              ))}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
