import { realmStories, storyLines, storyOf, worldStory } from '../inspect/story';
import { inOrder, topicOf, TOPICS, type TaleLine, type TopicId } from '../inspect/tales';
import type { Subject } from '../chronicle/Subjects';
import { yearOf } from './Calendar';
import { CHRONICLE } from './config';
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
  private shown: number = CHRONICLE.page;
  /** Stories that lie on top of each other, the open one last. */
  private path: readonly Subject[] = [];
  /** What was read last, and what it was read from. */
  private page: { readonly stamp: string; readonly slice: ChronicleSlice } | null = null;

  constructor(private readonly g: Game) {}

  /** A new world has no past. */
  reset(): void {
    this.path = [];
    this.shown = CHRONICLE.page;
    this.page = null;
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

  toggleOrder(): void {
    const { world, story } = this.latest;
    this.latest = this.path.length > 0 ? { world, story: !story } : { world: !world, story };
    this.turn({});
  }

  more(): void {
    this.shown += CHRONICLE.page;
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
    const { chronicle, tick } = s;
    const stamp = [chronicle.version, Math.floor(tick / CHRONICLE.every), this.tab, this.weight.world, this.weight.story, this.topics.join(), this.latest.world, this.latest.story, this.shown, ...this.path.map(({ to, id }) => to + id)].join('|');
    if (this.page?.stamp === stamp) return this.page.slice;
    const slice = this.read(s);
    this.page = { stamp, slice };
    return slice;
  }

  private turn({ path = this.path }: { path?: readonly Subject[] }): void {
    this.path = path;
    this.shown = CHRONICLE.page;
    this.g.publishSoon();
  }

  private read(s: Sim): ChronicleSlice {
    const { tab, topics, path, shown } = this;
    const of = path.at(-1);
    const weight = of ? this.weight.story : this.weight.world;
    const latest = of ? this.latest.story : this.latest.world;
    const { now } = s.chronicle.ages;
    const base = { tab, age: t('chronicle.age.now', { name: now.name, n: yearOf(now.since) }), weight, topics, latest, depth: path.length, story: null, lines: [], groups: [], realms: [], left: 0 };
    const cut = <T>(list: readonly T[]): T[] => (latest ? list.toReversed() : list).slice(0, shown);
    if (of) {
      const lines: readonly TaleLine[] = storyLines(s, of).filter((line) => line.weight >= weight);
      return { ...base, story: storyOf(s, of), lines: cut(lines), left: Math.max(0, lines.length - shown) };
    }
    if (tab === 'realms') return { ...base, realms: realmStories(s) };
    const entries = inOrder(s.chronicle.entries.filter((entry) => entry.type !== 'age.begun' && entry.weight >= weight && topics.includes(topicOf(entry.type))));
    return { ...base, groups: worldStory(s, cut(entries)), left: Math.max(0, entries.length - shown) };
  }
}
