import type { StrKey } from '../engine/strings';
import type { Likeness } from '../folk/Guise';
import type { IconId } from '../render/icons';

/** Good, middling or bad news: the color of a bar. */
export type Tone = 'good' | 'fair' | 'bad' | 'plain';

/** A name that opens with a click: somebody's own record, a city, a culture. */
export interface PersonLink {
  /** Number of the record. */
  id: number;
  name: string;
  /** What it leads to; a person if nothing is said. */
  to?: LinkKind;
  /** No longer alive. */
  gone: boolean;
}

export type LinkKind = 'person' | 'city' | 'culture' | 'house' | 'realm' | 'faith' | 'plague' | 'route' | 'line';

/** What a coat of arms is drawn from, or the seal of a faith if there is a sign. */
export interface Arms {
  readonly seed: number;
  readonly race: number;
  readonly sign?: number;
  /** Broken away from another faith. */
  readonly branch?: boolean;
}

/** One member of a family; children follow their parent, one step deeper. */
export interface TreeRow {
  depth: number;
  person: PersonLink;
  spouse?: PersonLink;
  span: string;
  crowned: boolean;
  /** Children who are not shown. */
  more: number;
}

export interface InspectorRow {
  label: string;
  value: string;
  /** Names instead of a value, or in front of it. */
  links?: PersonLink[];
  arms?: Arms;
  /** 0..1 */
  bar?: number;
  tone?: Tone;
  /** The reason, in one sentence. */
  why?: string;
}

/** Actions the interface can offer; `Commands.inspectorAction` carries them out. */
export type InspectorActionId = 'follow' | 'flyTo' | 'ruler' | 'realm' | 'story' | 'tradeMap';

/** Whatever can be looked at describes itself like this; the Inspector shows any of them. */
export interface InspectorModel {
  /** Changes when another thing is shown. */
  key: string;
  title: string;
  subtitle?: string;
  icon?: IconId;
  arms?: Arms;
  /** Somebody with a face: their portrait instead of an icon. */
  likeness?: Likeness;
  sections: Array<{ label: string; rows: InspectorRow[]; tree?: TreeRow[] }>;
  actions: Array<{ id: InspectorActionId; labelKey: StrKey; descKey: StrKey; active?: boolean }>;
}
