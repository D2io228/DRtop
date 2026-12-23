import type { RaceKey } from '../config';

/** Syllables of a language. Names are put together from them, so every people sounds like itself. */
export interface Tongue {
  /** First and last syllables of the names of women and men. */
  start: readonly string[];
  female: readonly string[];
  male: readonly string[];
  /** Beginnings and ends of the names of places. */
  place: readonly string[];
  town: readonly string[];
  /** How a kingdom calls itself; {name} is a place. */
  realm: readonly string[];
}

export const TONGUES: Record<RaceKey, Tongue> = {
  human: {
    start: ['Al', 'Ber', 'Ced', 'Ed', 'Gar', 'Har', 'Is', 'Jo', 'Ka', 'Leo', 'Mar', 'Nor', 'Os', 'Ro', 'Tom', 'Wil', 'Em', 'Hen', 'Lu', 'Ag'],
    female: ['anne', 'lyn', 'a', 'issa', 'wen', 'etta', 'ine', 'elle', 'ria', 'ola'],
    male: ['ric', 'win', 'mund', 'bert', 'an', 'ard', 'wald', 'in', 'on', 'as'],
    place: ['Oak', 'Mill', 'Stone', 'Ash', 'King', 'Red', 'White', 'North', 'Wheat', 'Bridge', 'Fair', 'Lang', 'Wind', 'Hart', 'Elm', 'Crow', 'Swan', 'Thorn', 'High', 'Clear'],
    town: ['ford', 'ham', 'ton', 'bury', 'field', 'wick', 'stead', 'brook', 'gate', 'mere', 'haven', 'dale', 'well', 'ley'],
    realm: ['Kingdom of {name}', '{name}', 'Realm of {name}', 'Crown of {name}'],
  },
  elf: {
    start: ['Ae', 'Cal', 'Ela', 'Fae', 'Gal', 'Ili', 'Lia', 'Lo', 'Mae', 'Nim', 'Ori', 'Syl', 'Thae', 'Va', 'Yri', 'Eri', 'Sae', 'Ha'],
    female: ['riel', 'wen', 'lith', 'nia', 'thea', 'ssa', 'lune', 'mira', 'viel', 'anor'],
    male: ['dir', 'ron', 'las', 'thir', 'mir', 'rion', 'dan', 'nor', 'thas', 'vael'],
    place: ['Lore', 'Sil', 'Ael', 'Myr', 'Tha', 'Ely', 'Cael', 'Ny', 'Ith', 'Vey', 'Ser', 'Ola', 'Fen', 'Lia', 'Ara', 'Eny'],
    town: ['lorien', 'thil', 'nora', 'vale', 'mere', 'lune', 'wyn', 'seth', 'dell', 'riel', 'anor', 'eth'],
    realm: ['Court of {name}', '{name}', 'Groves of {name}', 'Circle of {name}'],
  },
  dwarf: {
    start: ['Bal', 'Bom', 'Dor', 'Dur', 'Gim', 'Grun', 'Hal', 'Kor', 'Mog', 'Nor', 'Ock', 'Rag', 'Thra', 'Tor', 'Ulf', 'Bru', 'Kaz', 'Stor'],
    female: ['a', 'hild', 'dis', 'runa', 'gret', 'ina', 'vi', 'dra', 'beth', 'ga'],
    male: ['in', 'ek', 'dan', 'grim', 'rik', 'nar', 'bur', 'li', 'gar', 'mund'],
    place: ['Khaz', 'Dun', 'Grim', 'Bar', 'Kar', 'Thor', 'Mor', 'Gund', 'Zar', 'Bel', 'Keld', 'Nor', 'Iron', 'Deep', 'Gold', 'Anvil'],
    town: ['dum', 'garn', 'heim', 'rak', 'hold', 'delve', 'gard', 'forge', 'dal', 'mar', 'grund', 'barrow'],
    realm: ['Hold of {name}', '{name}', 'Halls of {name}', 'Clans of {name}'],
  },
  orc: {
    start: ['Az', 'Bru', 'Dug', 'Gor', 'Grish', 'Kra', 'Lug', 'Mog', 'Naz', 'Og', 'Rok', 'Shag', 'Thok', 'Ur', 'Vrag', 'Zug', 'Hur', 'Sna'],
    female: ['ga', 'sha', 'ka', 'ra', 'zha', 'nak', 'dra', 'ush', 'ma', 'tha'],
    male: ['bul', 'dush', 'gash', 'nak', 'rok', 'tar', 'mok', 'zog', 'lag', 'uk'],
    place: ['Gor', 'Krag', 'Urg', 'Zog', 'Mok', 'Grom', 'Skar', 'Drak', 'Bone', 'Skull', 'Thrak', 'Nar', 'Vol', 'Ghaz', 'Rag', 'Shak'],
    town: ['gar', 'nok', 'dush', 'mar', 'grad', 'zar', 'tusk', 'gul', 'rok', 'thar', 'hak', 'fang'],
    realm: ['Horde of {name}', '{name}', 'Tribes of {name}', 'Fist of {name}'],
  },
};
