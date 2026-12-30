import { atlasOf } from '../inspect/atlas';
import { legendRow, notable, type Lives } from '../inspect/legends';
import { statsOf } from '../inspect/stats';
import { realmStories, storyLines, storyOf, worldStory } from '../inspect/story';
import { inOrder, topicOf, TOPICS, type TaleLine, type TopicId } from '../inspect/tales';
import type { Subject } from '../chronicle/Subjects';
import { yearOf } from './Calendar';
import { CALLINGS, CHRONICLE, LEGENDS, SLOW_TICK, type Calling, type SplitKey } from './config';
import { t } from './strings';
import type { Game } from './Game';
import { NO_PANEL } from './Commands';
import type { Sim } from './Sim';
import type { ChronicleSlice } from './snapshot';

export type ChronicleTab = ChronicleSlice['tab'];

/** What the player reads in the Chronicle, and how. */
export class Reader {
  private tab: ChronicleTab = 'world';
  /** 1 = everything, 2 = notable, 3 = historic. A story is short enough to be read whole. */
  private weight = { world: 2, story: 1 };
  private topics: readonly TopicId[] = TOPICS;
  /** The world is read from its end, a story from its beginning. */
  private latest = { world: true, story: false };
  /** Which of the notable people are listed. */
  private lives: Lives = 'all';
  private callings: readonly Calling[] = CALLINGS;
  /** What the numbers are divided by, and how many years they look back. */
  private split: SplitKey = 'realms';
  private span = 0;
  private shown = 1;
  /** The moment the atlas is opened at, null = today; and does it turn its pages by itself? */
  private moment: number | null = null;
  private playing = false;
  /** Stories that lie on top of each other, the open one last. */
  private path: readonly Subject[] = [];
  /** What was read last, and what it was read from. */
  private page: { readonly stamp: string; readonly slice: ChronicleSlice } | null = null;

  constructor(private readonly g: Game) {}

  /** A new world has no past. */
  reset(): void {
    this.path = [];
    this.shown = 1;
    this.page = null;
    this.moment = null;
    this.playing = false;
  }

  toggle(): void {
    const { store } = this.g;
    store.patch('shell', { ...NO_PANEL, chronicleOpen: !store.get().shell.chronicleOpen });
    this.g.publishSoon();
  }

  /** Opens the story of the world, wherever the reader was. */
  show(): void {
    this.g.store.patch('shell', { ...NO_PANEL, chronicleOpen: true });
    this.setTab('world');
  }

  /** Opens the story of somebody or something, on top of what is being read. */
  open(of: Subject): void {
    const { store } = this.g;
    const last = this.path.at(-1);
    if (!store.get().shell.chronicleOpen) {
      this.path = [];
      store.patch('shell', { ...NO_PANEL, chronicleOpen: true });
    }
    if (!last || this.path.length === 0 || last.to !== of.to || last.id !== of.id) this.turn({ path: [...this.path, of] });
  }

  back(): void {
    this.turn({ path: this.path.slice(0, -1) });
  }

  setTab(tab: ChronicleTab): void {
    this.tab = tab;
    this.turn({ path: [] });
  }

  setWeight(weight: number): void {
    this.weight = this.path.length > 0 ? { ...this.weight, story: weight } : { ...this.weight, world: weight };
    this.turn({});
  }

  toggleTopic(topic: TopicId): void {
    const rest = TOPICS.filter((one) => (one === topic) !== this.topics.includes(one));
    // Nobody wants to read nothing: hiding the last topic shows all of them again.
    this.topics = rest.length === 0 ? TOPICS : rest;
    this.turn({});
  }

  setLives(lives: Lives): void {
    this.lives = lives;
    this.turn({});
  }

  toggleCalling(calling: Calling): void {
    const rest = CALLINGS.filter((one) => (one === calling) !== this.callings.includes(one));
    this.callings = rest.length === 0 ? CALLINGS : rest;
    this.turn({});
  }

  setSplit(split: SplitKey): void {
    this.split = split;
    this.turn({});
  }

  setSpan(span: number): void {
    this.span = span;
    this.turn({});
  }

  /** Opens a page of the atlas by its number. */
  leaf(at: number): void {
    this.playing = false;
    this.browse(at);
    this.turn({});
  }

  /** Lets the atlas turn its pages, from the first one if it is at the end. */
  togglePlay(): void {
    this.playing = !this.playing;
    if (this.playing && this.moment === null) this.browse(0);
    this.turn({});
  }

  private browse(at: number): void {
    const plates = this.g.sim?.chronicle.atlas.plates ?? [];
    this.moment = at >= plates.length - 1 ? null : plates[Math.max(0, at)].tick;
  }

  /** The next page, as long as the atlas is being played. */
  private advance(s: Sim): void {
    if (!this.playing) return;
    if (this.tab !== 'atlas' || this.path.length > 0 || this.moment === null) this.playing = false;
    else this.browse(s.chronicle.atlas.at(this.moment) + 1);
    if (this.moment === null) this.playing = false;
  }

  toggleOrder(): void {
    const { world, story } = this.latest;
    this.latest = this.path.length > 0 ? { world, story: !story } : { world: !world, story };
    this.turn({});
  }

  more(): void {
    this.shown++;
    this.g.publishSoon();
  }

  /** Leaves the Chronicle for the page of what the open story is about. */
  visit(): void {
    const of = this.path.at(-1);
    if (!of) return;
    const { store, cmd, selection, sim } = this.g;
    store.patch('shell', { chronicleOpen: false });
    if (of.to !== 'dragon') return cmd.openLink(of.id, of.to);
    const dragon = sim?.dragons.list.find(({ id }) => id === of.id);
    if (!sim || !dragon) return;
    selection.behold(sim, dragon);
    cmd.flyTo(dragon.x, dragon.y);
  }

  slice(s: Sim): ChronicleSlice {
    this.advance(s);
    const { chronicle, tick } = s;
    // Numbers are read off the living world, so they grow old faster than stories.
    const every = this.tab === 'stats' && this.path.length === 0 ? SLOW_TICK : CHRONICLE.every;
    const stamp = [this.moment, this.playing, chronicle.version, Math.floor(tick / every), s.ecology.people, this.split, this.span, this.tab, this.weight.world, this.weight.story, this.topics.join(), this.latest.world, this.latest.story, this.lives, this.callings.join(), this.shown, ...this.path.map(({ to, id }) => to + id)].join('|');
    if (this.page?.stamp === stamp) return this.page.slice;
    const slice = this.read(s);
    this.page = { stamp, slice };
    return slice;
  }

  private turn({ path = this.path }: { path?: readonly Subject[] }): void {
    this.path = path;
    this.shown = 1;
    this.g.publishSoon();
  }

  private read(s: Sim): ChronicleSlice {
    const { tab, topics, path, lives, callings } = this;
    const shown = this.shown * CHRONICLE.page;
    const of = path.at(-1);
    const weight = of ? this.weight.story : this.weight.world;
    const latest = of ? this.latest.story : this.latest.world;
    const { now } = s.chronicle.ages;
    const base = { tab, age: t('chronicle.age.now', { name: now.name, n: yearOf(now.since) }), weight, topics, latest, depth: path.length, story: null, lines: [], groups: [], realms: [], legends: [], lives, callings, stats: null, atlas: null, left: 0 };
    const cut = <T>(list: readonly T[]): T[] => (latest ? list.toReversed() : list).slice(0, shown);
    if (of) {
      const lines: readonly TaleLine[] = storyLines(s, of).filter((line) => line.weight >= weight);
      return { ...base, story: storyOf(s, of), lines: cut(lines), left: Math.max(0, lines.length - shown) };
    }
    if (tab === 'realms') return { ...base, realms: realmStories(s) };
    if (tab === 'legends') {
      const people = notable(s, lives, callings);
      const most = this.shown * LEGENDS.page;
      return { ...base, legends: people.slice(0, most).map((p) => legendRow(s, p)), left: Math.max(0, people.length - most) };
    }
    if (tab === 'atlas') return { ...base, atlas: atlasOf(s, this.split, this.moment, this.playing) };
    if (tab === 'stats') return { ...base, stats: statsOf(s, this.split, this.span) };
    const entries = inOrder(s.chronicle.entries.filter((entry) => entry.type !== 'age.begun' && entry.weight >= weight && topics.includes(topicOf(entry.type))));
    return { ...base, groups: worldStory(s, cut(entries)), left: Math.max(0, entries.length - shown) };
  }
}
