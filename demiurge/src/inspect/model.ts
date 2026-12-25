import type { StrKey } from '../engine/strings';
import type { IconId } from '../render/icons';

/** Good, middling or bad news: the color of a bar. */
export type Tone = 'good' | 'fair' | 'bad' | 'plain';

/** The name of somebody whose own record opens with a click. */
export interface PersonLink {
  /** Number of the record. */
  id: number;
  name: string;
  /** No longer alive. */
  gone: boolean;
}

export interface InspectorRow {
  label: string;
  value: string;
  /** People instead of a value. */
  links?: PersonLink[];
  /** 0..1 */
  bar?: number;
  tone?: Tone;
  /** The reason, in one sentence. */
  why?: string;
}

/** Actions the interface can offer; `Commands.inspectorAction` carries them out. */
export type InspectorActionId = 'follow' | 'flyTo' | 'ruler' | 'realm';

/** Whatever can be looked at describes itself like this; the Inspector shows any of them. */
export interface InspectorModel {
  /** Changes when another thing is shown. */
  key: string;
  title: string;
  subtitle?: string;
  icon?: IconId;
  sections: Array<{ label: string; rows: InspectorRow[] }>;
  actions: Array<{ id: InspectorActionId; labelKey: StrKey; descKey: StrKey; active?: boolean }>;
}
