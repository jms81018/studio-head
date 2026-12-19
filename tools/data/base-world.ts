/**
 * Hand-written parts of the base universe, used once by tools/data/build-base.ts to write the
 * base pack. Everything here is original and fictional. After the build, the JSON files in
 * packs/base are the source of truth; edit them directly.
 */

// ─── Studios (the 3 sample studios stay as they are; these 9 join them) ─────

export const NEW_STUDIOS = [
  {
    id: 'base:studio.gilded_mile', name: 'Gilded Mile Pictures', shortName: 'Gilded Mile', founded: 1919, tier: 'major',
    colors: { primary: '#7a1f2b', secondary: '#e8c66a' },
    bio: 'The oldest lot on the boulevard. Family pictures, holiday musicals and a mascot older than most of its executives.',
    cash: 210000000, prestige: 62, distribution: { domestic: 88, international: 80 },
    brand: { familyFriendly: 88, prestige: 55, edgy: 8, blockbuster: 70 },
    genreSpecialties: { 'base:genre.comedy': 8, 'base:genre.fantasy': 10, 'base:genre.animation': 6 },
  },
  {
    id: 'base:studio.redwood_crown', name: 'Redwood Crown Studios', shortName: 'Redwood Crown', founded: 1928, tier: 'major',
    colors: { primary: '#2f4a2c', secondary: '#d9a441' },
    bio: 'Big guns, bigger budgets. Still licking its wounds from a 1981 comic book picture nobody asks about.',
    cash: 190000000, prestige: 50, distribution: { domestic: 82, international: 84 },
    brand: { familyFriendly: 40, prestige: 40, edgy: 45, blockbuster: 88 },
    genreSpecialties: { 'base:genre.action': 14, 'base:genre.scifi': 8, 'base:genre.thriller': 5 },
  },
  {
    id: 'base:studio.copperline', name: 'Copperline Animation', shortName: 'Copperline', founded: 1937, tier: 'mini_major',
    colors: { primary: '#b5562b', secondary: '#f4e1c1' },
    bio: 'Hand-drawn features from a converted dairy in the valley. Every cel is signed; every deadline is late.',
    cash: 70000000, prestige: 64, distribution: { domestic: 62, international: 58 },
    brand: { familyFriendly: 95, prestige: 60, edgy: 3, blockbuster: 45 },
    genreSpecialties: { 'base:genre.animation': 18, 'base:genre.fantasy': 6 },
  },
  {
    id: 'base:studio.juniper_hill', name: 'Juniper Hill Pictures', shortName: 'Juniper Hill', founded: 1946, tier: 'mini_major',
    colors: { primary: '#3f6f8f', secondary: '#f2d0a4' },
    bio: 'Romantic comedies, small-town weddings and the best craft services in town. Critics call it cozy; accountants call it reliable.',
    cash: 75000000, prestige: 52, distribution: { domestic: 66, international: 48 },
    brand: { familyFriendly: 70, prestige: 45, edgy: 12, blockbuster: 30 },
    genreSpecialties: { 'base:genre.comedy': 12, 'base:genre.romance': 14 },
  },
  {
    id: 'base:studio.orbit_ninety', name: 'Orbit Ninety', shortName: 'Orbit Ninety', founded: 1968, tier: 'mini_major',
    colors: { primary: '#1b1b3a', secondary: '#7fd1d8' },
    bio: 'Founded by two model makers after a moon-landing party. Spaceships, dragons and an effects shop rivals rent by the week.',
    cash: 85000000, prestige: 48, distribution: { domestic: 64, international: 66 },
    brand: { familyFriendly: 50, prestige: 40, edgy: 35, blockbuster: 72 },
    genreSpecialties: { 'base:genre.scifi': 16, 'base:genre.fantasy': 10 },
  },
  {
    id: 'base:studio.kestrel_rock', name: 'Kestrel Rock Entertainment', shortName: 'Kestrel Rock', founded: 1972, tier: 'mini_major',
    colors: { primary: '#3a3a3a', secondary: '#e2552d' },
    bio: 'Lean thrillers shot on location in four countries, financed by presales and nerve.',
    cash: 65000000, prestige: 44, distribution: { domestic: 55, international: 78 },
    brand: { familyFriendly: 20, prestige: 35, edgy: 65, blockbuster: 50 },
    genreSpecialties: { 'base:genre.thriller': 14, 'base:genre.action': 8 },
  },
  {
    id: 'base:studio.sable_finch', name: 'Sable & Finch', shortName: 'Sable & Finch', founded: 1974, tier: 'indie',
    colors: { primary: '#2b2b2b', secondary: '#d8cfc0' },
    bio: 'Two former critics who decided to make the films they kept asking for. Festival darlings, thin margins.',
    cash: 28000000, prestige: 74, distribution: { domestic: 38, international: 34 },
    brand: { familyFriendly: 25, prestige: 90, edgy: 55, blockbuster: 5 },
    genreSpecialties: { 'base:genre.drama': 16, 'base:genre.romance': 6 },
  },
  {
    id: 'base:studio.midnight_reel', name: 'Midnight Reel Pictures', shortName: 'Midnight Reel', founded: 1966, tier: 'indie',
    colors: { primary: '#111111', secondary: '#b81d24' },
    bio: 'Drive-in horror on drive-in budgets. Owns a fog machine, a lake and the rights to a very persistent gravedigger.',
    cash: 22000000, prestige: 30, distribution: { domestic: 46, international: 40 },
    brand: { familyFriendly: 5, prestige: 20, edgy: 85, blockbuster: 20 },
    genreSpecialties: { 'base:genre.horror': 18, 'base:genre.thriller': 5 },
  },
  {
    id: 'base:studio.cobblestone', name: 'Cobblestone Films', shortName: 'Cobblestone', founded: 1977, tier: 'indie',
    colors: { primary: '#5b4636', secondary: '#f0c419' },
    bio: 'Scrappy comedies from a former college radio crew. Loud, cheap and occasionally brilliant.',
    cash: 18000000, prestige: 38, distribution: { domestic: 42, international: 26 },
    brand: { familyFriendly: 30, prestige: 30, edgy: 70, blockbuster: 15 },
    genreSpecialties: { 'base:genre.comedy': 14 },
  },
] as const;

// ─── Rights holders ─────────────────────────────────────────────────────────

export const RIGHTS_HOLDERS = [
  { id: 'base:holder.lodestar', name: 'Lodestar Comics', kind: 'publisher', founded: 1952, temperament: 'protective', fidelityDemand: 70,
    description: "Port Meridian's comic house. Still angry about the 1981 Third Rail film." },
  { id: 'base:holder.sorensen', name: 'Mabel Sorensen', kind: 'author', founded: 1961, temperament: 'collaborative', fidelityDemand: 55,
    description: 'Author of the Lantern Fox picture books. Writes to every studio that adapts her, in green ink.' },
  { id: 'base:holder.calder_estate', name: 'The Ione Calder Estate', kind: 'estate', founded: 1971, temperament: 'protective', fidelityDemand: 85,
    description: "Guards the late novelist's work fiercely. Has turned down three studios and a famous director." },
  { id: 'base:holder.abernathy_life_rights', name: 'Captain Ruth Abernathy (life rights)', kind: 'life_rights', founded: 1977, temperament: 'hands_off', fidelityDemand: 40,
    description: 'The ferry captain from the Port Ardent rescue. Wants it told straight; doesn’t want to be played by a pop singer.' },
  { id: 'base:holder.quasar', name: 'Quasar Arcade Works', kind: 'game_company', founded: 1976, temperament: 'mercenary', fidelityDemand: 20,
    description: 'Coin-op makers riding a hit cabinet. Will license anything that keeps quarters coming.' },
] as const;

// ─── Characters ─────────────────────────────────────────────────────────────

export const NEW_CHARACTERS = [
  // Lodestar Comics
  { id: 'base:character.third_rail', name: 'Third Rail', propertyId: 'base:property.third_rail', archetype: 'hero', popularity: 72,
    traits: ['brooding', 'working_class', 'action'], playingAge: { min: 24, max: 42 }, firstAppearance: 1963,
    description: 'Theo Marsh, night-shift subway engineer, charged by the third rail. Keeps the tunnels under Port Meridian lit.' },
  { id: 'base:character.old_cass', name: 'Old Cass', propertyId: 'base:property.third_rail', archetype: 'mentor', popularity: 64,
    traits: ['gruff', 'wise'], playingAge: { min: 60, max: 80 }, firstAppearance: 1963,
    description: 'Retired signalman who trained Theo. Fans consider him the heart of the book.' },
  { id: 'base:character.madame_vellum', name: 'Madame Vellum', propertyId: 'base:property.sixty_four', archetype: 'villain', popularity: 61,
    traits: ['elegant', 'cruel'], playingAge: { min: 38, max: 65 }, firstAppearance: 1979,
    description: 'Crime boss who folds contracts into weapons. Nobody signs anything in Port Meridian without reading it twice.' },
  { id: 'base:character.sixty_four', name: 'Sixty-Four', propertyId: 'base:property.sixty_four', archetype: 'antihero', popularity: 58,
    traits: ['wisecracking', 'cunning'], playingAge: { min: 26, max: 45 }, firstAppearance: 1979,
    description: 'Tobias Quell, ex-con chess hustler who sees three moves ahead. Named for the squares on the board.' },
  { id: 'base:character.nightdial', name: 'Nightdial', propertyId: 'base:property.nightdial', archetype: 'hero', popularity: 55,
    traits: ['witty', 'empathic'], playingAge: { min: 22, max: 40 }, firstAppearance: 1971,
    description: 'Juno Reyes, late-night radio host who hears the city’s thoughts as interference.' },
  { id: 'base:character.agnes_pell', name: 'Agnes Pell', propertyId: 'base:property.hollowmoor', archetype: 'other', popularity: 50,
    traits: ['haunted', 'stoic'], playingAge: { min: 40, max: 70 }, firstAppearance: 1958,
    description: 'Keeper of the Hollowmoor light, writing down the things the tide brings in.' },
  { id: 'base:character.the_cartographer', name: 'The Cartographer', propertyId: 'base:property.late_watch', archetype: 'villain', popularity: 66,
    traits: ['cerebral', 'menacing'], playingAge: { min: 35, max: 70 }, firstAppearance: 1981,
    description: 'Redraws Port Meridian’s map overnight. Streets vanish; so do the people on them.' },
  // The Gravedigger's Daughter (Midnight Reel original)
  { id: 'base:character.lottie_graves', name: 'Lottie Graves', propertyId: 'base:property.gravediggers_daughter', archetype: 'hero', popularity: 57,
    traits: ['resourceful', 'final_girl'], playingAge: { min: 17, max: 32 }, firstAppearance: 1977,
    description: 'The groundskeeper’s daughter who keeps surviving, and keeps getting angrier about it.' },
  { id: 'base:character.the_sexton', name: 'The Sexton', propertyId: 'base:property.gravediggers_daughter', archetype: 'villain', popularity: 62,
    traits: ['silent', 'relentless'], playingAge: { min: 30, max: 70 }, firstAppearance: 1977,
    description: 'He rings the bell before every death. Died in part two. Back in part three.' },
  // The Lantern Fox (novel)
  { id: 'base:character.fen', name: 'Fen', propertyId: 'base:property.lantern_fox', archetype: 'hero', popularity: 68,
    traits: ['curious', 'brave'], firstAppearance: 1961,
    description: 'A young fox who carries a lantern through the Wildwood to find her way home.' },
  { id: 'base:character.owl_magistrate', name: 'The Owl Magistrate', propertyId: 'base:property.lantern_fox', archetype: 'mentor', popularity: 52,
    traits: ['pompous', 'kind'], firstAppearance: 1961,
    description: 'Judge of the Wildwood, fond of long sentences in both senses.' },
] as const;

/** Extra fields for the 3 existing Ironclad characters. */
export const IRONCLAD_CHARACTER_PATCH: Record<string, object> = {
  'base:character.jack_harrow': { propertyId: 'base:property.ironclad', traits: ['stoic', 'action', 'soldier'], playingAge: { min: 28, max: 50 }, firstAppearance: 1979 },
  'base:character.mara_voss': { propertyId: 'base:property.ironclad', traits: ['wisecracking', 'pilot'], playingAge: { min: 22, max: 42 }, firstAppearance: 1982,
    startState: { status: 'alive', relationships: [{ characterId: 'base:character.jack_harrow', kind: 'ally', strength: 60 }] } },
  'base:character.general_kessler': { propertyId: 'base:property.ironclad', traits: ['menacing', 'commander'], playingAge: { min: 40, max: 70 }, firstAppearance: 1979,
    startState: { status: 'alive', relationships: [{ characterId: 'base:character.jack_harrow', kind: 'enemy', strength: 85 }] } },
};

// ─── Arcs ───────────────────────────────────────────────────────────────────

export const ARCS = [
  { id: 'base:arc.the_long_dark', name: 'The Long Dark', propertyId: 'base:property.third_rail', characters: ['base:character.third_rail', 'base:character.old_cass'],
    beats: ['base:beat.plot_twist'], fanDemand: 78, scale: 'one_film', description: 'A citywide blackout drains Theo’s charge. Old Cass has to teach him to work in the dark.' },
  { id: 'base:arc.first_spark', name: 'First Spark', propertyId: 'base:property.third_rail', characters: ['base:character.third_rail', 'base:character.old_cass'],
    fanDemand: 60, scale: 'one_film', description: 'The origin: the storm, the third rail, the signalman who found him.' },
  { id: 'base:arc.vellum_ledger', name: 'The Vellum Ledger', propertyId: 'base:property.sixty_four', characters: ['base:character.sixty_four', 'base:character.madame_vellum'],
    beats: ['base:beat.villain_reveal'], fanDemand: 70, scale: 'one_film', description: 'Sixty-Four plays a game of chess against a woman who never loses a contract.' },
  { id: 'base:arc.dead_air', name: 'Dead Air', propertyId: 'base:property.nightdial', characters: ['base:character.nightdial'],
    fanDemand: 55, scale: 'one_film', description: 'Juno’s station goes silent, and so does every thought in the city but one.' },
  { id: 'base:arc.tide_ledger', name: 'The Tide Ledger', propertyId: 'base:property.hollowmoor', characters: ['base:character.agnes_pell'],
    fanDemand: 48, scale: 'one_film', description: 'Seven entries from the keeper’s ledger, each worse than the last.' },
  { id: 'base:arc.cartographer_war', name: 'The Cartographer War', propertyId: 'base:property.late_watch',
    characters: ['base:character.third_rail', 'base:character.sixty_four', 'base:character.nightdial', 'base:character.agnes_pell', 'base:character.the_cartographer', 'base:character.old_cass'],
    beats: ['base:beat.major_death'], fanDemand: 90, scale: 'event', description: 'The city’s map is redrawn and the four meet for the first time. Old Cass doesn’t make it.' },
  { id: 'base:arc.steel_winter', name: 'Steel Winter', propertyId: 'base:property.ironclad', characters: ['base:character.jack_harrow', 'base:character.general_kessler'],
    fanDemand: 66, scale: 'one_film', description: 'Kessler’s last stand in the frozen Free Zone. The arc fans expected from part three.' },
] as const;

// ─── Properties ─────────────────────────────────────────────────────────────

const comic = { kind: 'comic_series', holderId: 'base:holder.lodestar' } as const;

export const PROPERTIES = [
  { id: 'base:property.third_rail', name: 'Third Rail', ...comic, firstYear: 1963,
    popularity: { 1963: 45, 1975: 70, 1985: 62, 1995: 50 }, fanbase: { size: 55, intensity: 80 }, awareness: 60, prestige: 45, sourceQuality: 72,
    genres: { 'base:genre.action': 10, 'base:genre.fantasy': 6 }, continuityStrictness: 75,
    characters: ['base:character.third_rail', 'base:character.old_cass'], arcs: ['base:arc.first_spark', 'base:arc.the_long_dark'],
    iconic: [
      { id: 'origin', label: 'Charged by the third rail in a Meridian subway storm', sacredness: 70, kind: 'origin' },
      { id: 'mentor', label: 'Old Cass, the retired signalman who trains him', sacredness: 62, kind: 'character' },
      { id: 'watch', label: "Old Cass's stopped signalman's watch", sacredness: 45, kind: 'item' },
      { id: 'night_shift', label: 'He still works the night shift', sacredness: 35, kind: 'trait' },
      { id: 'port_meridian', label: 'Set in Port Meridian', sacredness: 30, kind: 'setting' },
    ],
    startingRights: [{ studioId: 'base:studio.redwood_crown', kind: 'license', from: 1979, until: 1987, useItOrLoseItYears: 6 }],
    description: 'Lodestar’s flagship since 1963. The 1981 film changed his origin and fans still bring it up.' },
  { id: 'base:property.sixty_four', name: 'Sixty-Four', ...comic, firstYear: 1979,
    popularity: { 1979: 30, 1985: 52, 1992: 60 }, fanbase: { size: 30, intensity: 85 }, awareness: 25, prestige: 55, sourceQuality: 76,
    genres: { 'base:genre.thriller': 10, 'base:genre.action': 4 }, continuityStrictness: 70,
    characters: ['base:character.sixty_four', 'base:character.madame_vellum'], arcs: ['base:arc.vellum_ledger'],
    iconic: [
      { id: 'three_moves', label: 'Sees three moves ahead, never four', sacredness: 65, kind: 'trait' },
      { id: 'ex_con', label: 'Did six years upstate for a con he didn’t pull', sacredness: 50, kind: 'origin' },
      { id: 'vellum', label: 'Madame Vellum as his nemesis', sacredness: 55, kind: 'character' },
    ],
    description: 'A small, fierce readership and the best-reviewed book Lodestar publishes.' },
  { id: 'base:property.nightdial', name: 'Nightdial', ...comic, firstYear: 1971,
    popularity: { 1971: 40, 1980: 55, 1990: 48 }, fanbase: { size: 38, intensity: 60 }, awareness: 32, prestige: 50, sourceQuality: 64,
    genres: { 'base:genre.thriller': 6, 'base:genre.drama': 6 }, continuityStrictness: 60,
    characters: ['base:character.nightdial'], arcs: ['base:arc.dead_air'],
    iconic: [
      { id: 'radio', label: 'Hears thoughts as radio interference', sacredness: 70, kind: 'origin' },
      { id: 'late_show', label: 'Hosts the 2 a.m. call-in show', sacredness: 45, kind: 'trait' },
    ],
    description: 'Lodestar’s quiet, talky book. Beloved by insomniacs.' },
  { id: 'base:property.hollowmoor', name: 'Hollowmoor', ...comic, firstYear: 1958,
    popularity: { 1958: 55, 1970: 45, 1980: 50, 1990: 42 }, fanbase: { size: 28, intensity: 70 }, awareness: 35, prestige: 68, sourceQuality: 78,
    genres: { 'base:genre.horror': 14, 'base:genre.drama': 4 }, continuityStrictness: 40,
    characters: ['base:character.agnes_pell'], arcs: ['base:arc.tide_ledger'],
    iconic: [
      { id: 'ledger', label: 'Told as entries in the keeper’s ledger', sacredness: 60, kind: 'tone' },
      { id: 'light', label: 'The lighthouse at Hollowmoor', sacredness: 55, kind: 'setting' },
    ],
    description: 'A horror anthology older than the company’s superheroes, and the one critics respect.' },
  { id: 'base:property.late_watch', name: 'The Late Watch', ...comic, firstYear: 1981,
    popularity: { 1981: 50, 1985: 58, 1995: 55 }, fanbase: { size: 50, intensity: 75 }, awareness: 30, prestige: 40, sourceQuality: 68,
    genres: { 'base:genre.action': 10, 'base:genre.fantasy': 8 }, continuityStrictness: 85,
    characters: ['base:character.the_cartographer'], arcs: ['base:arc.cartographer_war'],
    iconic: [
      { id: 'team_up', label: 'Lodestar’s heroes teaming up at night', sacredness: 60, kind: 'other' },
      { id: 'cartographer', label: 'The Cartographer redrawing the city', sacredness: 65, kind: 'character' },
    ],
    description: 'The team book. Every Lodestar hero, one villain, and a map that won’t stay still.' },
  { id: 'base:property.ironclad', name: 'Ironclad', kind: 'original', holderId: 'base:studio.ninth_circle', firstYear: 1979,
    popularity: { 1979: 60, 1982: 70, 1985: 66 }, fanbase: { size: 68, intensity: 55 }, awareness: 70, prestige: 30, sourceQuality: 55,
    genres: { 'base:genre.action': 14 }, continuityStrictness: 35,
    characters: ['base:character.jack_harrow', 'base:character.mara_voss', 'base:character.general_kessler'], arcs: ['base:arc.steel_winter'],
    iconic: [
      { id: 'armor', label: 'Harrow’s battered red powered armor', sacredness: 60, kind: 'item' },
      { id: 'few_words', label: 'Harrow says almost nothing', sacredness: 40, kind: 'trait' },
    ],
    startingRights: [{ studioId: 'base:studio.ninth_circle', kind: 'owned', from: 1979 }],
    description: 'Ninth Circle’s own franchise: armored ex-marine versus the private armies of a crumbling near-future America.' },
  { id: 'base:property.gravediggers_daughter', name: "The Gravedigger's Daughter", kind: 'original', holderId: 'base:studio.midnight_reel', firstYear: 1977,
    popularity: { 1977: 40, 1980: 55, 1984: 45 }, fanbase: { size: 35, intensity: 65 }, awareness: 40, prestige: 15, sourceQuality: 45,
    genres: { 'base:genre.horror': 16 }, continuityStrictness: 20,
    characters: ['base:character.lottie_graves', 'base:character.the_sexton'],
    iconic: [
      { id: 'bell', label: 'The bell rings before every death', sacredness: 70, kind: 'item' },
      { id: 'cemetery', label: 'St. Agatha’s cemetery', sacredness: 40, kind: 'setting' },
    ],
    startingRights: [{ studioId: 'base:studio.midnight_reel', kind: 'owned', from: 1977 }],
    description: 'Midnight Reel’s cash cow. Three films, two Lotties and one villain who won’t stay buried.' },
  { id: 'base:property.lantern_fox', name: 'The Lantern Fox', kind: 'novel_series', holderId: 'base:holder.sorensen', firstYear: 1961,
    popularity: { 1961: 50, 1975: 62, 1983: 70, 1995: 60 }, fanbase: { size: 60, intensity: 45 }, awareness: 65, prestige: 60, sourceQuality: 74,
    genres: { 'base:genre.animation': 14, 'base:genre.fantasy': 8 }, continuityStrictness: 30,
    characters: ['base:character.fen', 'base:character.owl_magistrate'],
    iconic: [
      { id: 'lantern', label: 'Fen’s lantern, which never goes out', sacredness: 65, kind: 'item' },
      { id: 'wildwood', label: 'The Wildwood', sacredness: 45, kind: 'setting' },
    ],
    startingRights: [{ studioId: 'base:studio.lanternlight', kind: 'license', from: 1981, until: 1991, useItOrLoseItYears: 5 }],
    description: 'Picture books every child of the sixties grew up with. Lanternlight’s 1983 film was a hit.' },
  { id: 'base:property.salt_orchard', name: 'The Salt Orchard', kind: 'novel', holderId: 'base:holder.calder_estate', firstYear: 1968,
    popularity: { 1968: 55, 1985: 48 }, fanbase: { size: 30, intensity: 60 }, awareness: 45, prestige: 88, sourceQuality: 90,
    genres: { 'base:genre.drama': 16, 'base:genre.romance': 6 }, continuityStrictness: 10,
    iconic: [
      { id: 'ending', label: 'The orchard burns and nobody is saved', sacredness: 80, kind: 'ending' },
      { id: 'voice', label: 'Told by the youngest sister, looking back', sacredness: 55, kind: 'tone' },
    ],
    description: 'A prize-winning novel about three sisters and a failing farm on the coast. Never filmed; the estate keeps saying no.' },
  { id: 'base:property.port_ardent', name: 'The Port Ardent Rescue', kind: 'true_story', holderId: 'base:holder.abernathy_life_rights', firstYear: 1977,
    popularity: { 1977: 70, 1985: 40 }, fanbase: { size: 20, intensity: 30 }, awareness: 50, prestige: 70, sourceQuality: 70,
    genres: { 'base:genre.drama': 12, 'base:genre.thriller': 8 }, continuityStrictness: 5,
    iconic: [
      { id: 'captain', label: 'Captain Abernathy went back for the last eleven', sacredness: 75, kind: 'character' },
      { id: 'storm', label: 'The November storm of 1977', sacredness: 50, kind: 'setting' },
    ],
    description: 'A ferry captain who made four trips into a storm. The kind of story studios option and then forget.' },
  { id: 'base:property.moon_miner', name: 'Moon Miner', kind: 'game', holderId: 'base:holder.quasar', firstYear: 1981,
    popularity: { 1981: 60, 1983: 75, 1986: 45, 1990: 25 }, fanbase: { size: 50, intensity: 35 }, awareness: 70, prestige: 10, sourceQuality: 25,
    genres: { 'base:genre.scifi': 12, 'base:genre.comedy': 4 }, continuityStrictness: 10,
    iconic: [
      { id: 'drill', label: 'The little drill buggy', sacredness: 40, kind: 'item' },
    ],
    description: 'The arcade cabinet in every pizza parlor. There is no story; that hasn’t stopped anyone pitching one.' },
] as const;

// ─── Universes ──────────────────────────────────────────────────────────────

export const UNIVERSES = [
  { id: 'base:universe.lodestar', name: 'The Lodestar Universe', ownerId: 'base:holder.lodestar',
    properties: ['base:property.third_rail', 'base:property.sixty_four', 'base:property.nightdial', 'base:property.hollowmoor', 'base:property.late_watch'],
    continuityStrictness: 75,
    continuities: [{ id: 'main', name: 'Lodestar canon' }, { id: 'film_1981', name: 'The 1981 film', startYear: 1981 }],
    facts: [
      { subject: 'base:character.old_cass', property: 'status', value: 'alive' },
      { subject: 'base:character.third_rail', property: 'secret identity', value: 'Theo Marsh' },
      { subject: 'base:character.sixty_four', property: 'enemy of', value: 'Madame Vellum' },
    ],
    description: 'Port Meridian at night: Lodestar’s heroes share one city and one long continuity.' },
  { id: 'base:universe.ironclad', name: 'Ironclad', ownerId: 'base:studio.ninth_circle',
    franchises: ['base:franchise.ironclad'], properties: ['base:property.ironclad'], continuityStrictness: 35,
    description: 'Ninth Circle’s armored near-future America.' },
] as const;

// ─── Franchise films with character castings (pre-1985) ─────────────────────
// Existing films get their universe data patched in; new ones are generated with casts chosen
// by the generator (`cast` lists the roles to fill, by character).

export const EXISTING_FILM_PATCH: Record<string, object> = {
  'base:film.ironclad': {
    propertyId: 'base:property.ironclad', universeId: 'base:universe.ironclad', continuity: 'main', timeline: 2003,
    setups: [{ id: 'kessler_lives', kind: 'sequel_setup', target: 'base:character.general_kessler', strength: 60, note: 'Kessler escapes over the wall.' }],
    facts: [{ subject: 'base:character.general_kessler', property: 'status', value: 'alive' }],
  },
  'base:film.ironclad_ii': {
    propertyId: 'base:property.ironclad', universeId: 'base:universe.ironclad', continuity: 'main', timeline: 2005,
    links: [{ kind: 'sequel_of', filmId: 'base:film.ironclad' }],
    paysOff: ['base:film.ironclad#kessler_lives'],
    setups: [{ id: 'steel_winter', kind: 'post_credits', target: 'base:arc.steel_winter', strength: 55, note: 'Kessler, alive, in the snow.' }],
    facts: [{ subject: 'base:character.mara_voss', property: 'ally of', value: 'Jack Harrow' }],
  },
  'base:film.the_lantern_fox': {
    propertyId: 'base:property.lantern_fox',
    setups: [{ id: 'fen_returns', kind: 'sequel_setup', target: 'base:property.lantern_fox', strength: 45, note: 'Fen sees a second light across the river.' }],
  },
};

export interface FranchiseFilmSpec {
  id: string;
  title: string;
  year: number;
  week: number;
  studioId: string;
  genre: string;
  rating: 'G' | 'PG' | 'PG-13' | 'R';
  /** Budget scope relative to a typical film of the genre. */
  scope: number;
  /** Rough quality the film should land at (critic score centre). */
  quality: number;
  /** Roles by character; `actor` pins a specific person, otherwise the generator casts by fit. */
  cast: { characterId?: string; role: 'lead' | 'supporting' | 'cameo'; actor?: string; ageMin?: number; ageMax?: number; gender?: 'male' | 'female' }[];
  franchiseId?: string;
  propertyId: string;
  universeId?: string;
  continuity?: string;
  timeline?: number | string;
  links?: { kind: string; filmId: string }[];
  arcIds?: string[];
  setups?: { id: string; kind: string; target?: string; strength: number; note: string }[];
  paysOff?: string[];
  facts?: { subject: string; property: string; value: string | number | boolean }[];
  tagline?: string;
}

export const NEW_FRANCHISES = [
  { id: 'base:franchise.gravediggers_daughter', name: "The Gravedigger's Daughter", ownerStudioId: 'base:studio.midnight_reel', genre: 'base:genre.horror',
    foundedYear: 1977, fanbase: 42, propertyId: 'base:property.gravediggers_daughter',
    description: 'Midnight Reel’s horror series: a cemetery, a bell and a villain who keeps coming back.' },
] as const;

export const FRANCHISE_FILMS: FranchiseFilmSpec[] = [
  {
    id: 'base:film.hollowmoor_1978', title: 'Hollowmoor', year: 1978, week: 43, studioId: 'base:studio.midnight_reel', genre: 'base:genre.horror', rating: 'R',
    scope: 0.6, quality: 70, propertyId: 'base:property.hollowmoor', universeId: 'base:universe.lodestar', continuity: 'main', timeline: 1958,
    arcIds: ['base:arc.tide_ledger'],
    cast: [{ characterId: 'base:character.agnes_pell', role: 'lead', ageMin: 40, ageMax: 70, gender: 'female' }, { role: 'supporting' }],
    tagline: 'The tide keeps a ledger too.',
  },
  {
    id: 'base:film.third_rail_1981', title: 'Third Rail', year: 1981, week: 26, studioId: 'base:studio.redwood_crown', genre: 'base:genre.action', rating: 'PG',
    scope: 1.1, quality: 46, propertyId: 'base:property.third_rail', universeId: 'base:universe.lodestar', continuity: 'film_1981', timeline: 1981,
    arcIds: ['base:arc.first_spark'],
    cast: [
      { characterId: 'base:character.third_rail', role: 'lead', ageMin: 24, ageMax: 40, gender: 'male' },
      { role: 'supporting' },
    ],
    setups: [{ id: 'cartographer_tease', kind: 'post_credits', target: 'base:character.the_cartographer', strength: 30, note: 'A map with a street missing. Nobody came back to it.' }],
    facts: [
      { subject: 'base:character.third_rail', property: 'origin', value: 'lab accident (changed from the comic)' },
      { subject: 'base:character.old_cass', property: 'status', value: 'cut from the film' },
    ],
    tagline: 'Power under the city.',
  },
  {
    id: 'base:film.gravediggers_daughter', title: "The Gravedigger's Daughter", year: 1977, week: 44, studioId: 'base:studio.midnight_reel', genre: 'base:genre.horror', rating: 'R',
    scope: 0.5, quality: 68, franchiseId: 'base:franchise.gravediggers_daughter', propertyId: 'base:property.gravediggers_daughter', timeline: 1977,
    cast: [
      { characterId: 'base:character.lottie_graves', role: 'lead', ageMin: 18, ageMax: 26, gender: 'female' },
      { characterId: 'base:character.the_sexton', role: 'supporting', ageMin: 30, ageMax: 60, gender: 'male' },
    ],
    setups: [{ id: 'bell_rings_again', kind: 'sequel_setup', target: 'base:character.the_sexton', strength: 50, note: 'The bell rings once more after the credits.' }],
    tagline: 'Listen for the bell.',
  },
  {
    id: 'base:film.gravediggers_daughter_ii', title: "The Gravedigger's Daughter II: Last Rites", year: 1980, week: 43, studioId: 'base:studio.midnight_reel', genre: 'base:genre.horror', rating: 'R',
    scope: 0.6, quality: 60, franchiseId: 'base:franchise.gravediggers_daughter', propertyId: 'base:property.gravediggers_daughter', timeline: 1980,
    links: [{ kind: 'sequel_of', filmId: 'base:film.gravediggers_daughter' }], paysOff: ['base:film.gravediggers_daughter#bell_rings_again'],
    cast: [
      { characterId: 'base:character.lottie_graves', role: 'lead', actor: 'same' },
      { characterId: 'base:character.the_sexton', role: 'supporting', actor: 'same' },
    ],
    facts: [{ subject: 'base:character.the_sexton', property: 'status', value: 'dead' }],
    tagline: 'This time, she rings it.',
  },
  {
    id: 'base:film.gravediggers_daughter_iii', title: "The Gravedigger's Daughter III: Toll", year: 1983, week: 44, studioId: 'base:studio.midnight_reel', genre: 'base:genre.horror', rating: 'R',
    scope: 0.7, quality: 50, franchiseId: 'base:franchise.gravediggers_daughter', propertyId: 'base:property.gravediggers_daughter', timeline: 1983,
    links: [{ kind: 'sequel_of', filmId: 'base:film.gravediggers_daughter_ii' }],
    // The first Lottie wanted too much money: recast. The Sexton comes back from the dead.
    cast: [
      { characterId: 'base:character.lottie_graves', role: 'lead', actor: 'recast', ageMin: 20, ageMax: 30, gender: 'female' },
      { characterId: 'base:character.the_sexton', role: 'supporting', actor: 'same' },
    ],
    facts: [{ subject: 'base:character.the_sexton', property: 'status', value: 'alive (resurrected)' }],
    tagline: 'Dead men toll no lies.',
  },
];

// ─── Bios ───────────────────────────────────────────────────────────────────
// Short fragments combined by the generator: "<origin>. <known for>."

export const ORIGINS = [
  'Former high-school wrestling champ from Tulsa', 'Ex-Navy radio operator', 'Grew up above the family diner in Baltimore',
  'Discovered doing dinner theater in Phoenix', 'Left law school after one semester', 'Daughter of a Broadway lighting designer',
  'Son of a Detroit autoworker', 'Former rodeo clown', 'Once a backup singer for a touring gospel group', 'A Juilliard dropout',
  'Spent five years in soap operas', 'Got the first part by accident, delivering lunch to an audition', 'Former local weather girl',
  'Raised on a citrus farm outside Riverside', 'Ex-boxer with a nose that has been broken three times', 'A Chicago improv regular',
  'Started as a stunt double', 'Trained as a ballet dancer until a knee gave out', 'Former schoolteacher from Duluth',
  'Grew up on army bases on three continents', 'Came up through regional Shakespeare', 'A one-time child star of TV westerns',
  'Started in commercials for a mattress company', 'Former fashion model who wanted to be taken seriously',
  'Paid for drama school by tending bar', 'Toured as a stand-up for a decade before the first film', 'Ex-cop from Newark',
  'Grew up in a traveling circus family', 'Former radio DJ in Memphis', 'Studied architecture, never finished',
  'A Texas oilman’s youngest son', 'Daughter of a jazz pianist', 'Worked as a park ranger at Yosemite', 'Ex-minor-league catcher',
  'Former nightclub magician', 'Grew up in a fishing town in Maine', 'Spent the sixties in experimental theater',
  'Started out writing jokes for a late-night host', 'Former nurse who took an acting class on a dare', 'A summer-stock lifer',
  'Raised by a grandmother who ran a movie palace', 'Came to town on a Greyhound with forty dollars', 'Former Olympic hopeful in fencing',
  'A Golden Gloves finalist', 'Once sold encyclopedias door to door', 'Left the seminary for the stage', 'Former session guitarist',
  'Grew up in Brooklyn speaking three languages', 'Studied at a drama academy in London', 'Started as a puppeteer on a kids’ show',
];

export const KNOWN_FOR: Record<string, Record<'star' | 'name' | 'working' | 'newcomer', string[]>> = {
  action: {
    star: ['Box office muscle who does most of the stunts and all of the publicity', 'The man studios call when a picture needs to open', 'Sells tickets in forty countries without saying a word'],
    name: ['Reliable second lead in war pictures and car chases', 'Plays the hero’s best friend so well people forget the hero', 'The tough guy with a soft spot, in every picture'],
    working: ['Henchman number two in a dozen action films', 'Every studio’s favorite cop on the other end of the radio', 'Shows up, hits marks, never complains'],
    newcomer: ['A broad-shouldered newcomer agents are circling', 'Did one fight scene everyone talked about', 'Still waiting tables between stunt calls'],
  },
  comedy: {
    star: ['America’s favorite wisecracker, with a hit every summer', 'Can turn a thin script into a hit with one raised eyebrow', 'Comic timing so precise directors stop calling cut'],
    name: ['The funny best friend in every romantic comedy of the decade', 'A scene-stealer studios love and leads dread', 'Known for a catchphrase they now refuse to say'],
    working: ['Reliable bit player in other people’s comedies', 'Plays every flustered hotel clerk in town', 'Gets the laugh, rarely the credit'],
    newcomer: ['A sketch comic from the clubs with one great short film', 'Booked a sitcom pilot that never aired', 'Funny in rooms, untested on screen'],
  },
  drama: {
    star: ['Critics’ favorite with a shelf of nominations', 'The kind of actor directors write parts for', 'Intense, private and very expensive'],
    name: ['Brings gravity to every courtroom and kitchen table', 'Character actor of the decade, never a lead for long', 'Two great performances and a reputation for being difficult'],
    working: ['A face audiences know and a name they don’t', 'Plays doctors, lawyers and grieving widowers on demand', 'Quietly excellent in small parts'],
    newcomer: ['Fresh from a celebrated off-Broadway run', 'One festival film and a lot of buzz', 'A serious young talent still learning the camera'],
  },
  allround: {
    star: ['Can do anything, and usually does it in a hit', 'Moves between genres like they are rooms in the same house', 'A movie star in the old sense'],
    name: ['Versatile lead who never quite became a star', 'Works constantly, in everything', 'Equally at home in a chase or a heartbreak'],
    working: ['A dependable utility player for every studio', 'Fills whatever part the picture needs', 'Has played a cowboy, a cosmonaut and a cook in one year'],
    newcomer: ['Range to burn and no film credits yet', 'An all-rounder from repertory theater', 'Agents argue over what to cast them in'],
  },
};

export const DIRECTOR_BIOS: Record<string, string[]> = {
  auteur: ['Festival favorite who storyboards every frame and argues about all of them', 'Makes one personal film every three years; critics wait for each one',
    'A painter turned filmmaker with a famous temper', 'Shoots on real locations only, whatever the weather', 'Writes, directs and occasionally edits on a kitchen table'],
  craftsman: ['On time, on budget and never in the trades', 'A former editor who cuts in camera', 'Has made a film in every genre and a bad one in none',
    'The studio’s fixer when a production goes wrong', 'Quietly the best-liked director on any lot'],
  commercial: ['Knows what audiences want before they do', 'Directed three of the biggest openings of the decade', 'Came from commercials and still thinks in thirty seconds',
    'Never met a sequel they didn’t like', 'A crowd-pleaser critics love to hate'],
};
