/*
 * One sample week, shared by every mockup so the directions can be compared on the same content.
 * Sample content: people and films are from the base pack or invented for the mockup.
 * The 2015 week is the same moment of a long save, thirty years on.
 */
(function () {
  const P = (name, gender, birthYear) => ({ name, gender, birthYear });
  const people = {
    cole: { ...P('Cole Brannigan', 'male', 1948), look: { style: 'mullet', beard: 'stubble', hair: '#4a2f1d', skin: '#dfa983' } }, tamsin: P('Tamsin Greer', 'female', 1955), sterling: { ...P('Sterling Ashby', 'male', 1950), look: { style: 'feather', beard: 'none', hair: '#c99a55', mouth: 'smile' } },
    june: P('June Okafor', 'female', 1963), rex: P('Rex Calloway', 'male', 1940), mickey: P('Mickey Szabo', 'male', 1962),
    nadia: P('Nadia Kowalczyk', 'female', 1960), agent: P('Marty Fein', 'male', 1938), chair: P('Lorna Vasquez-Hale', 'female', 1929),
    writer: P('Lena Marsh', 'female', 1956), kai: P('Kai Moreno', 'male', 1989), ava: P('Ava Lindqvist', 'female', 1991), dev: P('Devika Rao', 'female', 1986),
  };

  const w1985 = {
    year: 1985, week: 21, dateLong: 'Friday, May 24, 1985', dateShort: 'Fri May 24 1985', weekend: 'Memorial Day weekend',
    studio: { name: 'Ninth Circle Films', short: 'Ninth Circle', colors: ['#111111', '#c8102e'], cash: '$61.4M', prestige: 42, board: 64, rank: '4th of 12 by market share' },
    trade: { name: 'The Reel Ledger', issue: 'Vol. LXII, No. 104', price: '50¢' },
    event: {
      name: 'Memorial Day Mayhem', date: 'Opens Friday, May 24', heat: 72, heatWord: 'Buzzing',
      heatParts: [['Trailer in theaters', 18], ['Casting buzz', 14], ['TV spots', 21], ['Press tour', 9], ['Calloway leak', -4]],
      split: 'Young men lean Redline 58 to 42. Families break for Starfall.',
      home: { title: "Kowalski's Redline", studio: 'Ninth Circle Films', genre: 'action', rating: 'R', tagline: 'One cop. One city. No brakes.', director: 'Viktor Allard',
        cast: [people.cole, people.tamsin, people.mickey], budget: '$14.0M', screens: '1,412', tracking: '$9.4M', hype: 72, star: 'Cole Brannigan', starDraw: 82, color: '#c8102e' },
      away: { title: 'Starfall Protocol', studio: 'Silver Harbor Pictures', genre: 'sci-fi', rating: 'PG', tagline: 'The sky is not the limit.', director: 'Rosa Kincaid',
        cast: [people.sterling, people.june], budget: '$22.5M', screens: '1,880', tracking: '$11.2M', hype: 81, star: 'Sterling Ashby', starDraw: 80, color: '#7d93c4' },
      feud: {
        title: 'The Harbor feud', record: 'Silver Harbor leads 2–1',
        line: 'Silver Harbor moved Starfall Protocol up two weeks to open on top of you.',
        quote: ['“We don’t schedule around anybody.”', 'Silver Harbor chief Walt Pruett'],
        bouts: [['Jun 1982', 'Ironclad II: Steel Rain', '$9.3M', 'Sapphire Coast', '$6.1M', 'win'], ['Mar 1984', 'Spring Break Sabotage', '$6.4M', 'Debutante', '$6.9M', 'loss'], ['Jun 1984', 'Velocity Seven', '$5.2M', 'Blue Meridian', '$7.9M', 'loss']],
      },
    },
    headlines: [
      { h: 'Harbor moves ‘Starfall’ into Ninth Circle’s path', d: 'Holiday weekend becomes a two-picture brawl as Silver Harbor jumps its space spectacle forward two weeks.', big: true },
      { h: 'Brannigan wants a piece of the back end', d: 'Agent Marty Fein says the Redline star “won’t work for scale on a sequel he built.”' },
      { h: 'Calloway talk-show slip spoils ‘Glass Harbor’ finale', d: 'Veteran actor gives away the last reel on late-night TV. Ninth Circle declines comment.' },
      { h: 'Lanternlight’s ‘Sugar Coast’ sweetens family market', d: 'Animated musical opens second with $5.9M, a studio best.' },
      { h: 'Video rentals pass $2 billion', d: 'Store count doubles in two years; studios eye cassette prices.' },
      { h: 'Vance: ‘Starfall’ the year’s shiniest toy', d: 'Harriet Vance gives it three stars and one warning.' },
    ],
    ticker: ['STARFALL ADDS 220 SCREENS', 'REDLINE SNEAKS SCORE 81 WITH TEST CROWDS', 'KINCAID SIGNS TWO-PICTURE DEAL AT HARBOR', 'PARAGON-WARD OFFERS BRANNIGAN $2M FOR ‘IRON SAINT’', 'VHS PRICE WAR: $79.95 TO $59.95', 'BELLWEATHER CUTS FALL SLATE TO THREE'],
    chartTitle: 'Weekend box office, May 17–19',
    chart: [
      [1, '1', 'Night Shift at Crowley’s 2', 'Ninth Circle', 6.82, -31, 1204, 19.4, 2, true],
      [2, 'new', 'Sugar Coast', 'Lanternlight', 5.91, null, 1530, 5.9, 1],
      [3, '2', 'Hard Target Zero', 'Paragon-Ward', 4.40, -38, 1388, 27.1, 3],
      [4, '3', 'The Garnet Affair', 'Silver Harbor', 3.12, -22, 980, 14.0, 3],
      [5, 'new', 'Mall Rats of Dorado County', 'Crescent', 2.75, null, 1102, 2.8, 1],
      [6, '4', 'Lighthouse Kid', 'Lanternlight', 2.10, -19, 1010, 31.8, 6],
      [7, '5', 'Cold Spring', 'Bellweather', 1.64, -35, 860, 9.9, 4],
      [8, '7', 'Ransom Beach', 'Halcyon', 1.21, -24, 702, 12.6, 5],
      [9, '6', 'Paper Tigers', 'Kestrel', 0.98, -41, 655, 8.1, 4],
      [10, '8', 'Ashes of August', 'Silver Harbor', 0.71, -29, 412, 15.3, 7],
    ],
    money: (m) => `$${m.toFixed(2)}M`,
    slate: [
      { stage: 'Development', title: 'Thornwood: Second Night', genre: 'Horror', note: 'Script B− · needs a director', grade: 'B−' },
      { stage: 'Development', title: 'Ice Station Omega', genre: 'Sci-fi', note: 'Offered: $640K, exclusive to Friday', grade: 'B+', offer: true },
      { stage: 'Pre-production', title: 'Deadline at Dawn', genre: 'Thriller', note: 'Teddy Brennan directing · lead: Nadia Kowalczyk busy until Sept', grade: 'C+', warn: true },
      { stage: 'Shooting', title: 'Brass Knuckle Sunday', genre: 'Comedy', note: 'Week 6 of 9 · on schedule · Mickey Szabo', progress: 0.66 },
      { stage: 'Post', title: 'Glass Harbor', genre: 'Drama', note: 'Test screening 71 · ending leaked', progress: 0.85, warn: true },
      { stage: 'Opening', title: "Kowalski's Redline", genre: 'Action', note: 'Fri May 24 · 1,412 screens', hot: true },
    ],
    inbox: [
      { kind: 'demand', from: people.agent, role: 'Agent for Cole Brannigan', subject: 'Five points or he walks', body: 'Cole wants 5 points of the back end on any Redline sequel. Paragon-Ward has a $2M offer on his desk.', due: 'Answer by Monday', actions: ['Agree', 'Counter at 3', 'Let him walk'], urgent: true },
      { kind: 'leak', from: people.rex, role: 'Glass Harbor, supporting', subject: 'Calloway spoiled the ending', body: 'He told a talk-show host how Glass Harbor ends. Hype −4. Some say the curiosity sells tickets.', actions: ['Deny it', 'Lean in', 'Pull him from the press tour'] },
      { kind: 'board', from: people.chair, role: 'Chair of the board', subject: 'Redline has to open', body: 'If Redline trails Starfall by more than $3M, we talk about your slate.', meter: ['Board patience', 64] },
      { kind: 'offer', from: people.writer, role: 'Writer', subject: 'Ice Station Omega', body: 'Sci-fi, coverage B+. $640K, yours exclusively until Friday.', actions: ['Buy it', 'Pass'] },
      { kind: 'fans', from: null, role: 'Fan mail', subject: 'Fans cheer Tamsin Greer casting', body: '312 letters this week. Hype +3 for Redline.' },
    ],
  };

  // Thirty years on: same studio, same feud, the business changed around them.
  const w2015 = {
    ...w1985, year: 2015, week: 21, dateLong: 'Friday, May 22, 2015', dateShort: 'Fri May 22 2015', weekend: 'Memorial Day weekend',
    studio: { ...w1985.studio, cash: '$412M', prestige: 57, board: 71, rank: '3rd of 12 by market share' },
    trade: { name: 'Ledger', issue: 'ledger.com', price: '' },
    event: {
      ...w1985.event, name: 'Memorial Day Mayhem', date: 'Thursday previews from 7pm', heat: 81, heatWord: 'Hot',
      heatParts: [['Trailer views (48M)', 22], ['Social mentions', 19], ['Casting reaction', 12], ['Fan event', 11], ['Set leak', -3]],
      split: 'Under-25s lean Redline 61 to 39 online. Families break for Starfall.',
      home: { ...w1985.event.home, title: 'Redline: Legacy', rating: 'PG-13', cast: [people.kai, people.cole, people.dev], budget: '$165M', screens: '4,102', tracking: '$74M', hype: 81, star: 'Kai Moreno', starDraw: 77, tagline: 'Every legend has an heir.' },
      away: { ...w1985.event.away, title: 'Starfall: Origins', cast: [people.ava, people.june], budget: '$190M', screens: '4,288', tracking: '$81M', hype: 84, star: 'Ava Lindqvist', starDraw: 79, rating: 'PG-13', tagline: 'Before the stars fell.' },
      feud: { ...w1985.event.feud, record: 'Silver Harbor leads 19–17', line: 'Thirty years on, Harbor dated Starfall: Origins against you again.', quote: ['“It’s tradition at this point.”', 'Silver Harbor CEO Nina Pruett'] },
    },
    headlines: [
      { h: 'Redline vs Starfall, round 37', d: 'Two legacy sequels, one holiday weekend, $355M in combined budgets.', big: true },
      { h: 'Brannigan, 67, returns for one last ride', d: 'The original Redline star hands the wheel to Kai Moreno.' },
      { h: 'Set photos leak from ‘Redline’ reshoots', d: 'Drone shots of the finale spread online overnight.' },
      { h: 'Streaming deal talks heat up', d: 'Studios weigh shorter windows as subscriptions climb.' },
      { h: 'China opening could top domestic', d: 'International now 68% of Redline’s projected total.' },
      { h: 'Vance: ‘Origins’ is a toy box with no toys', d: 'Two stars from the Ledger’s longest-serving critic.' },
    ],
    ticker: ['REDLINE THURSDAY PREVIEWS: $5.1M', 'STARFALL TRAILER HITS 52M VIEWS', '#REDLINELEGACY TRENDING WORLDWIDE', 'DVD SALES DOWN 11% YEAR ON YEAR', 'HARBOR UNVEILS SHARED-UNIVERSE PLAN'],
    chartTitle: 'Weekend box office, May 15–17',
    chart: [
      [1, '1', 'Crowley’s: Night Shift', 'Ninth Circle', 38.2, -51, 3988, 121.4, 2, true],
      [2, 'new', 'Sugar Coast 3', 'Lanternlight', 34.6, null, 4011, 34.6, 1],
      [3, '2', 'Zero Hour', 'Paragon-Ward', 21.9, -44, 3610, 176.3, 3],
      [4, '3', 'The Garnet Files', 'Silver Harbor', 12.4, -38, 3102, 61.9, 3],
      [5, 'new', 'Mall Rats Reunion', 'Crescent', 9.1, null, 2840, 9.1, 1],
      [6, '4', 'Lighthouse', 'Lanternlight', 6.6, -29, 2533, 88.0, 5],
      [7, '5', 'Cold Spring', 'Bellweather', 4.2, -46, 2210, 31.5, 4],
      [8, '7', 'Ransom', 'Halcyon', 2.9, -33, 1650, 40.2, 6],
      [9, '6', 'Paper Tigers', 'Kestrel', 2.1, -52, 1408, 22.7, 4],
      [10, '8', 'August', 'Silver Harbor', 1.4, -39, 830, 17.8, 7],
    ],
    money: (m) => `$${m.toFixed(1)}M`,
    inbox: [
      { ...w1985.inbox[0], from: people.agent, subject: 'Re: Kai Moreno sequel option', body: 'Kai wants approval of the director on Redline 2 and a share of streaming revenue. Two rival offers are in.' },
      { ...w1985.inbox[1], from: people.kai, role: 'Redline: Legacy, lead', subject: 'Set photos are everywhere', body: 'Drone shots of the finale leaked overnight. Hype −3; the trailer comments are on fire.' },
      { ...w1985.inbox[2] },
      { ...w1985.inbox[3], body: 'Sci-fi, coverage B+. $4.1M, exclusive until Friday. Two streamers are circling.' },
      { kind: 'fans', from: null, role: 'Social', subject: '#RedlineLegacy is trending', body: '1.2M mentions this week. Hype +5.' },
    ],
  };

  window.WEEK = { w1985, w2015, people };
})();
