import { absWeek, openIncidents, type PlaySave } from '../../../engine';

// Named here, not taken from the store, so tests can read this file without a browser.
type Phase = 'pitch' | 'director' | 'cast' | 'production' | 'story' | 'release';
type Goto = { kind: 'hub' } | { kind: 'greenlight' } | { kind: 'board' } | { kind: 'campaign'; productionId: string } | { kind: 'results'; filmId: string };

/**
 * The guide to a first film: one line about where the player is and what to do next. It is worked out from the game itself, never
 * from a script, so it can't fall out of step when the player wanders off, loads a save or does things in another order.
 */
export interface GuideStep {
  id: string;
  title: string;
  text: string;
  /** A button that goes where the text says. */
  go?: { label: string; view: Goto };
  /** What to outline on the page (a CSS selector). */
  point?: string;
  /** The last word: the guide ends here. */
  last?: true;
}

/** How long after the first film's final results the guide still has its last word. */
const LAST_WORD_WEEKS = 26;

const PHASES: Record<Phase, Omit<GuideStep, 'id'>> = {
  pitch: { title: 'Pick a script', text: 'The grade is a reader’s opinion, not the truth, and it is often a little off. For a first film, take something in a genre your studio is known for and that your cash covers several times over.', point: '.pitch' },
  director: { title: 'Hire a director', text: 'A weak director wastes a good script faster than a great one saves a bad one. Look for someone strong in this genre. Ranges like 40–60 are things you don’t know about them yet; you find out by working together.', point: 'table.pick' },
  cast: { title: 'Cast it', text: 'Stars sell tickets. The right fit makes the film better. They cost money, so you rarely get both. Choose your lead, then let “Cast the rest” suggest the others: keep the picks you like, or ask again.', point: 'table.pick' },
  production: { title: 'Set the budget', text: 'Close to normal is a safe start. Too little shows on screen, and past a point more buys very little. The outlook on the right moves with every choice.', point: 'aside.sheet' },
  story: { title: 'Shape the story', text: 'Choose the moments you care about and leave the rest to the writers. You can skip this completely.' },
  release: { title: 'Pick a weekend', text: 'Taller bars are busier seasons, and red means a crowded weekend. Compare the figure at which the film breaks even with what the outlook expects, then press Greenlight.', point: '.cal' },
};

/** The guide's word for this moment. Undefined: it has nothing to say, because the first film is behind them. */
export function guideStep(save: PlaySave, view: { kind: string }, phase: Phase): GuideStep | undefined {
  const now = absWeek(save.date), first = save.films[0];
  if (save.over) return undefined;
  if (first) {
    if (save.films.length > 1 || now - absWeek(first.release) > LAST_WORD_WEEKS) return undefined;
    return {
      id: 'done', last: true, title: `${first.profit >= 0 ? 'Your first film made money' : 'Your first film lost money'}`,
      text: `${first.profit >= 0 ? 'Not every one will.' : 'About a third of them do, even at well run studios.'} The results page says what worked and what didn’t. From here: keep two or three films going at once, watch the board’s goals, and read the gossip. Good luck.`,
      ...(first.id ? { go: { label: 'See why', view: { kind: 'results', filmId: first.id } as Goto } } : {}),
    };
  }
  if (view.kind === 'greenlight') return { id: phase, ...PHASES[phase] };
  if (view.kind === 'event') return { id: 'opening', title: 'Opening weekend', text: 'Friday’s estimate, the reviews, the weekend, then what it all did to you and your people. Critics and audiences are scored apart, and they often disagree. Step through it at your own pace.' };
  const mine = save.slate.filter((p) => !p.result);
  const trouble = mine.find((p) => openIncidents(save, p).length > 0);
  if (trouble) return { id: 'decide', title: 'Something needs you', text: `There is a decision to make on ‘${trouble.pitch.script.title}’, in the in-tray. Every answer costs something: money, time or quality. If you don’t choose within a week, the line producer does.`, ...(view.kind === 'hub' ? { point: '.h-choices' } : { go: { label: 'Go to the in-tray', view: { kind: 'hub' } } }) };
  if (!save.slate.length) return { id: 'start', title: 'Start here', text: 'You run a studio. Everything begins with a film: pick a script, a director, a cast and a date, and see if the world turns up.', go: { label: 'Greenlight a film', view: { kind: 'greenlight' } } };
  if (save.board && !save.board.goals.length && save.board.proposed.length) return { id: 'board', title: 'The board has goals', text: 'They propose four for the year and you may strike one. Drop the one you would least like to be judged on.', ...(view.kind === 'board' ? {} : { go: { label: 'Go to the board', view: { kind: 'board' } } }) };
  if (!mine.length) return { id: 'run', title: 'It is in theaters', text: 'How it holds from week to week shows whether people are telling their friends. The final results come when the run ends. Keep playing weeks.', point: '.cmd button.go' };
  const next = [...mine].sort((a, b) => absWeek(a.release) - absWeek(b.release))[0]!, weeks = absWeek(next.release) - now;
  if (view.kind === 'campaign') return { id: 'campaign', title: 'The campaign', text: 'You can still move the date, spend more, choose when the trailer runs and send people on a press tour. Charm sells a film; a loose tongue can spoil one.' };
  if (weeks <= 6) return { id: 'soon', title: weeks === 1 ? 'A week to go' : `${weeks} weeks to go`, text: `‘${next.pitch.script.title}’ is nearly out. This is the time for a press tour, if you want one.`, go: { label: 'Open the campaign', view: { kind: 'campaign', productionId: next.id } } };
  return { id: 'wait', title: 'It is in production', text: `‘${next.pitch.script.title}’ opens in ${weeks} weeks. “Sim until something needs me” plays the weeks and stops whenever there is something to decide. Meanwhile you can start another film, or look around.`, point: '.cmd button.go' };
}
