import { TITLES } from '../engine/config';
import type { Sim } from '../engine/Sim';
import { t } from '../engine/strings';
import { lives, type Person } from '../folk/Person';
import type { PersonLink } from './model';

/** "the Realm of Elmfield", but "Elmfield". */
export const realmName = (name: string): string => (/^\S+( \S+)? of /.test(name) ? t('name.the', { name }) : name);

/** "the Bold". */
export const epithetOf = (title: number): string => t(`epithet.${TITLES[title].key}`);

/** "Berlyn Mardell", or "Berlyn the Bold": what others call somebody. */
export const fullName = ({ name, surname, title }: Person): string => (title < 0 ? (surname === '' ? name : t('person.named', { name, surname })) : t('person.styled', { name, title: epithetOf(title) }));

/** A link to one person; nothing when nobody remembers them. */
export function personLinks(s: Sim, id: number): PersonLink[] | undefined {
  const p = s.folk.get(id);
  return p ? [{ id, name: fullName(p), gone: !lives(p) }] : undefined;
}

/** The same by the number of the record; `name` = what is left of somebody nobody remembers. */
export function nameById(s: Sim, id: number, name: string): string {
  const p = s.folk.get(id);
  return p ? fullName(p) : name;
}
