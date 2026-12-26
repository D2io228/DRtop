import type { FaithSign, RaceKey, ThemeKey } from '../config';

/** Syllables of a language. Names are put together from them, so every culture sounds like itself. */
export interface Tongue {
  /** First and last syllables of the names of women and men. */
  start: readonly string[];
  female: readonly string[];
  male: readonly string[];
  /** Beginnings and ends of the names of places. */
  place: readonly string[];
  town: readonly string[];
  /** Ends of the name of a whole people: "Oakfolk". */
  people: readonly string[];
  /** How a kingdom calls itself; {name} is a place. */
  realm: readonly string[];
}

/** Families of languages. A culture takes a part of one of them and makes it its own (`culture/Tongues`). */
export const TONGUES: Record<RaceKey, readonly Tongue[]> = {
  human: [
    {
      start: ['Al', 'Ber', 'Ced', 'Ed', 'Gar', 'Har', 'Is', 'Jo', 'Ka', 'Leo', 'Mar', 'Nor', 'Os', 'Ro', 'Tom', 'Wil', 'Em', 'Hen', 'Lu', 'Ag'],
      female: ['anne', 'lyn', 'a', 'issa', 'wen', 'etta', 'ine', 'elle', 'ria', 'ola'],
      male: ['ric', 'win', 'mund', 'bert', 'an', 'ard', 'wald', 'in', 'on', 'as'],
      place: ['Oak', 'Mill', 'Stone', 'Ash', 'King', 'Red', 'White', 'North', 'Wheat', 'Bridge', 'Fair', 'Lang', 'Wind', 'Hart', 'Elm', 'Crow', 'Swan', 'Thorn', 'High', 'Clear'],
      town: ['ford', 'ham', 'ton', 'bury', 'field', 'wick', 'stead', 'brook', 'gate', 'mere', 'haven', 'dale', 'well', 'ley'],
      people: ['folk', 'ings', 'ers', 'men'],
      realm: ['Kingdom of {name}', '{name}', 'Realm of {name}', 'Crown of {name}'],
    },
    {
      start: ['Vit', 'Mir', 'Bor', 'Dra', 'Yar', 'Sta', 'Rad', 'Lub', 'Kaz', 'Zden', 'Ves', 'Mil', 'Dob', 'Slav', 'Bran', 'Tes', 'Nad', 'Zor'],
      female: ['ka', 'ena', 'islava', 'ina', 'ana', 'usha', 'ela', 'omira', 'ya', 'inka'],
      male: ['islav', 'ek', 'omir', 'an', 'ko', 'or', 'oslav', 'ik', 'imir', 'ush'],
      place: ['Vel', 'Star', 'Novi', 'Bel', 'Gora', 'Brez', 'Kras', 'Dub', 'Lip', 'Vod', 'Zlat', 'Rad', 'Tarn', 'Mora', 'Bor', 'Svet', 'Kam', 'Vish'],
      town: ['grad', 'ova', 'itsa', 'mir', 'polye', 'brod', 'dol', 'itz', 'most', 'gorod', 'ets', 'vets'],
      people: ['ani', 'avi', 'ichi', 'yane'],
      realm: ['Lands of {name}', '{name}', 'Kingdom of {name}', 'League of {name}'],
    },
    {
      start: ['Aure', 'Bel', 'Cat', 'Dom', 'Emi', 'Fab', 'Giu', 'Luc', 'Mar', 'Oct', 'Ren', 'Sal', 'Ser', 'Tib', 'Val', 'Viv', 'Cor', 'Per'],
      female: ['ia', 'ina', 'etta', 'ella', 'iana', 'ora', 'isa', 'enza', 'ara', 'essa'],
      male: ['io', 'ius', 'ano', 'enzo', 'iero', 'ando', 'etto', 'ino', 'eo', 'ero'],
      place: ['Mont', 'Val', 'Port', 'Bel', 'Aqua', 'San', 'Cor', 'Tor', 'Ripa', 'Camp', 'Fer', 'Luc', 'Mar', 'Ros', 'Vent', 'Pal', 'Cast', 'Ver'],
      town: ['ona', 'alta', 'enza', 'avia', 'ello', 'ara', 'etto', 'ina', 'erno', 'ola', 'anto', 'ezia'],
      people: ['ani', 'ini', 'esi', 'ori'],
      realm: ['Crown of {name}', '{name}', 'Republic of {name}', 'Dominion of {name}'],
    },
  ],
  elf: [
    {
      start: ['Ae', 'Cal', 'Ela', 'Fae', 'Gal', 'Ili', 'Lia', 'Lo', 'Mae', 'Nim', 'Ori', 'Syl', 'Thae', 'Va', 'Yri', 'Eri', 'Sae', 'Ha'],
      female: ['riel', 'wen', 'lith', 'nia', 'thea', 'ssa', 'lune', 'mira', 'viel', 'anor'],
      male: ['dir', 'ron', 'las', 'thir', 'mir', 'rion', 'dan', 'nor', 'thas', 'vael'],
      place: ['Lore', 'Sil', 'Ael', 'Myr', 'Tha', 'Ely', 'Cael', 'Ny', 'Ith', 'Vey', 'Ser', 'Ola', 'Fen', 'Lia', 'Ara', 'Eny'],
      town: ['lorien', 'thil', 'nora', 'vale', 'mere', 'lune', 'wyn', 'seth', 'dell', 'riel', 'anor', 'eth'],
      people: ['ari', 'ethil', 'indar', 'orin'],
      realm: ['Court of {name}', '{name}', 'Groves of {name}', 'Circle of {name}'],
    },
    {
      start: ['Aino', 'Ilma', 'Kai', 'Lumi', 'Oja', 'Tuo', 'Vei', 'Sora', 'Mieli', 'Hal', 'Ruo', 'Eli', 'Pai', 'Jou', 'Suvi', 'Tai'],
      female: ['kki', 'tar', 'lia', 'nna', 'vi', 'ra', 'sa', 'ina', 'nelle', 'ja'],
      male: ['nen', 'ri', 'mo', 'kko', 'vo', 'ro', 'to', 'las', 'ni', 'mies'],
      place: ['Kuu', 'Lehto', 'Hopea', 'Tuuli', 'Vesi', 'Salo', 'Lumi', 'Ruska', 'Usva', 'Koivu', 'Suo', 'Tahti', 'Joki', 'Metsa', 'Hilla', 'Valo'],
      town: ['la', 'lampi', 'niemi', 'salmi', 'maa', 'ranta', 'vuori', 'linna', 'koski', 'saari', 'korpi', 'lahti'],
      people: ['laiset', 'lais', 'vaki', 'set'],
      realm: ['Woods of {name}', '{name}', 'Song of {name}', 'Circle of {name}'],
    },
    {
      start: ['Xi', 'Quel', 'Zae', 'Ash', 'Ish', 'Shae', 'Vyr', 'Kess', 'Naeth', 'Tyr', 'Es', 'Ryn', 'Ues', 'Lyr', 'Drae', 'Phae'],
      female: ['shara', 'ith', 'essa', 'yra', 'ael', 'andra', 'ishe', 'une', 'eis', 'alys'],
      male: ['aris', 'ion', 'eth', 'yn', 'ash', 'orin', 'ael', 'isar', 'eron', 'ux'],
      place: ['Quel', 'Shan', 'Xil', 'Ash', 'Vyr', 'Zan', 'Isk', 'Tel', 'Nael', 'Syr', 'Eth', 'Ryl', 'Kesh', 'Os', 'Phar', 'Dra'],
      town: ['thalas', 'andar', 'essar', 'ishan', 'ara', 'ithil', 'aneth', 'orel', 'ys', 'andria', 'ador', 'ieth'],
      people: ['ari', 'ishi', 'arai', 'eth'],
      realm: ['Veil of {name}', '{name}', 'Court of {name}', 'Spires of {name}'],
    },
  ],
  dwarf: [
    {
      start: ['Bal', 'Bom', 'Dor', 'Dur', 'Gim', 'Grun', 'Hal', 'Kor', 'Mog', 'Nor', 'Ock', 'Rag', 'Thra', 'Tor', 'Ulf', 'Bru', 'Kaz', 'Stor'],
      female: ['a', 'hild', 'dis', 'runa', 'gret', 'ina', 'vi', 'dra', 'beth', 'ga'],
      male: ['in', 'ek', 'dan', 'grim', 'rik', 'nar', 'bur', 'li', 'gar', 'mund'],
      place: ['Khaz', 'Dun', 'Grim', 'Bar', 'Kar', 'Thor', 'Mor', 'Gund', 'Zar', 'Bel', 'Keld', 'Nor', 'Iron', 'Deep', 'Gold', 'Anvil'],
      town: ['dum', 'garn', 'heim', 'rak', 'hold', 'delve', 'gard', 'forge', 'dal', 'mar', 'grund', 'barrow'],
      people: ['ungs', 'kin', 'beards', 'ar'],
      realm: ['Hold of {name}', '{name}', 'Halls of {name}', 'Clans of {name}'],
    },
    {
      start: ['Snor', 'Skal', 'Hrod', 'Fjal', 'Ein', 'Odd', 'Thek', 'Vig', 'Bjar', 'Sig', 'Orm', 'Hlod', 'Ragn', 'Stein', 'Gud', 'Tjor'],
      female: ['rid', 'veig', 'hild', 'borg', 'dis', 'unn', 'laug', 'ny', 'run', 'a'],
      male: ['ri', 'kel', 'var', 'leif', 'nir', 'mar', 'geir', 'olf', 'stein', 'i'],
      place: ['Berg', 'Hammar', 'Stein', 'Skal', 'Hrim', 'Silf', 'Myrk', 'Eld', 'Jarn', 'Troll', 'Ulf', 'Svart', 'Rauth', 'Fell', 'Holm', 'Kopar'],
      town: ['vik', 'fjell', 'borg', 'stad', 'hall', 'gruve', 'skog', 'nes', 'sund', 'tind', 'vard', 'by'],
      people: ['ings', 'jar', 'menn', 'drengir'],
      realm: ['Jarldom of {name}', '{name}', 'Halls of {name}', 'Oath of {name}'],
    },
    {
      start: ['Zan', 'Kheb', 'Nar', 'Azar', 'Bez', 'Dum', 'Ghim', 'Izz', 'Kub', 'Mez', 'Shad', 'Tar', 'Ur', 'Zig', 'Gab', 'Nib'],
      female: ['ila', 'ura', 'azi', 'enna', 'isha', 'una', 'eth', 'ima', 'ala', 'uri'],
      male: ['uk', 'azar', 'un', 'ibal', 'im', 'ur', 'ezzar', 'ash', 'umur', 'ak'],
      place: ['Ak', 'Zig', 'Nip', 'Bab', 'Kish', 'Lag', 'Uru', 'Mar', 'Shad', 'Tel', 'Ghur', 'Azu', 'Dur', 'Khor', 'Ebl', 'Nim'],
      town: ['uzad', 'kad', 'urat', 'gash', 'ila', 'zagar', 'uma', 'badur', 'rukh', 'abad', 'num', 'izir'],
      people: ['im', 'adi', 'uri', 'azi'],
      realm: ['Vaults of {name}', '{name}', 'Throne of {name}', 'Seven Gates of {name}'],
    },
  ],
  orc: [
    {
      start: ['Az', 'Bru', 'Dug', 'Gor', 'Grish', 'Kra', 'Lug', 'Mog', 'Naz', 'Og', 'Rok', 'Shag', 'Thok', 'Ur', 'Vrag', 'Zug', 'Hur', 'Sna'],
      female: ['ga', 'sha', 'ka', 'ra', 'zha', 'nak', 'dra', 'ush', 'ma', 'tha'],
      male: ['bul', 'dush', 'gash', 'nak', 'rok', 'tar', 'mok', 'zog', 'lag', 'uk'],
      place: ['Gor', 'Krag', 'Urg', 'Zog', 'Mok', 'Grom', 'Skar', 'Drak', 'Bone', 'Skull', 'Thrak', 'Nar', 'Vol', 'Ghaz', 'Rag', 'Shak'],
      town: ['gar', 'nok', 'dush', 'mar', 'grad', 'zar', 'tusk', 'gul', 'rok', 'thar', 'hak', 'fang'],
      people: ['kai', 'uruk', 'zai', 'nash'],
      realm: ['Horde of {name}', '{name}', 'Tribes of {name}', 'Fist of {name}'],
    },
    {
      start: ['Tem', 'Bor', 'Cha', 'Ogo', 'Sub', 'Jel', 'Kha', 'Mun', 'Bat', 'Tog', 'Ara', 'Gan', 'Yes', 'Nog', 'Dol', 'Oyu'],
      female: ['gerel', 'tuya', 'mei', 'khun', 'una', 'gai', 'chin', 'rel', 'aya', 'sar'],
      male: ['ujin', 'tai', 'gei', 'dai', 'bolod', 'ukh', 'chi', 'khan', 'tor', 'ur'],
      place: ['Kara', 'Ulan', 'Tor', 'Bai', 'Khen', 'Dzu', 'Alt', 'Tama', 'Nogo', 'Suk', 'Ord', 'Gob', 'Tuul', 'Zav', 'Yeke', 'Uvs'],
      town: ['korum', 'bator', 'gol', 'khot', 'tei', 'ordos', 'nuur', 'dag', 'tala', 'sum', 'khan', 'bulag'],
      people: ['gut', 'chin', 'jid', 'ait'],
      realm: ['Khanate of {name}', '{name}', 'Banners of {name}', 'Riders of {name}'],
    },
    {
      start: ['Ixa', 'Tla', 'Coa', 'Hui', 'Xo', 'Ma', 'Teo', 'Ahu', 'Quet', 'Nahu', 'Cuau', 'Toz', 'Yao', 'Izel', 'Chal', 'Pax'],
      female: ['xochi', 'tli', 'ca', 'nen', 'pilli', 'yatl', 'tzin', 'cue', 'lla', 'chi'],
      male: ['huatl', 'coatl', 'tec', 'pan', 'mitl', 'zoma', 'tzal', 'yotl', 'can', 'xoc'],
      place: ['Teno', 'Chapa', 'Tzin', 'Xala', 'Mixi', 'Tula', 'Coa', 'Tepe', 'Ocel', 'Zaca', 'Azca', 'Huex', 'Mala', 'Texo', 'Cuix', 'Yaca'],
      town: ['titlan', 'pan', 'tepec', 'can', 'co', 'tlan', 'huacan', 'cingo', 'calco', 'milco', 'apan', 'tla'],
      people: ['teca', 'huaque', 'tin', 'meca'],
      realm: ['Blood of {name}', '{name}', 'Drums of {name}', 'Sun of {name}'],
    },
  ],
};

/** Sounds that change when people live apart for long: what children say instead of what their grandparents said. In pairs from and to. */
export const SHIFTS: ReadonlyArray<readonly [string, string]> = [
  ['th', 'd'], ['w', 'v'], ['f', 'v'], ['k', 'g'], ['oo', 'u'], ['ea', 'e'], ['sh', 's'], ['ai', 'e'], ['ll', 'l'], ['b', 'p'], ['d', 't'],
  ['a', 'o'], ['e', 'i'], ['u', 'o'], ['y', 'i'], ['c', 'k'], ['g', 'k'], ['r', 'l'], ['v', 'b'], ['s', 'z'], ['ae', 'e'], ['h', ''],
  ['o', 'u'], ['i', 'e'], ['z', 's'], ['p', 'f'], ['x', 'sh'], ['t', 'd'], ['au', 'o'], ['ei', 'i'], ['uu', 'u'], ['oa', 'o'], ['ck', 'k'],
  ['qu', 'k'], ['j', 'y'], ['ch', 'sh'], ['tz', 's'], ['an', 'en'], ['or', 'ur'], ['ar', 'er'], ['el', 'il'], ['nd', 'nn'], ['ld', 'll'],
  ['rn', 'nn'], ['gh', 'g'], ['kh', 'h'], ['rg', 'rk'], ['ie', 'i'], ['st', 'sk'], ['al', 'ol'], ['er', 'ar'], ['in', 'en'],
];

/** How a faith calls itself: a form, a look, and the sign it stands for. */
export const FAITH_NAMES: { readonly forms: readonly string[]; readonly looks: readonly string[]; readonly words: Record<FaithSign, readonly string[]> } = {
  forms: ['Path of the {sign}', 'Children of the {sign}', 'Order of the {sign}', 'Faith of the {sign}', 'Keepers of the {sign}', 'Way of the {sign}', 'Church of the {sign}', 'Brethren of the {sign}'],
  looks: ['', '', 'Eternal', 'Silver', 'Hidden', 'First', 'White', 'Burning', 'Silent', 'Broken', 'Golden', 'Lonely'],
  words: {
    sun: ['Sun', 'Dawn', 'Morning'], moon: ['Moon', 'Night', 'Tide'], star: ['Star', 'Seven Stars', 'Heavens'], flame: ['Flame', 'Ember', 'Hearth'], tree: ['Oak', 'Root', 'Leaf'], river: ['River', 'Spring', 'Rain'],
    mountain: ['Mountain', 'Stone', 'Summit'], eye: ['Eye', 'Gaze', 'Watcher'], hand: ['Hand', 'Palm', 'Maker'], wheel: ['Wheel', 'Circle', 'Turning'], raven: ['Raven', 'Wing', 'Feather'], horn: ['Horn', 'Bull', 'Herd'],
  },
};

/** What people call a sickness, and a night on which the graves open: a form with a gap, and what fills it. */
export const FEVER_NAMES: readonly [readonly string[], readonly string[]] = [
  ['Red {}', 'Black {}', 'Grey {}', 'Pale {}', 'Sweating {}', 'Winter {}', 'Blue {}', 'Weeping {}', 'Harvest {}', 'Silent {}'],
  ['Cough', 'Fever', 'Pox', 'Sickness', 'Chills', 'Ague', 'Breath', 'Shivers', 'Flux'],
];
export const RISING_NAMES: readonly [readonly string[], readonly string[]] = [
  ['Pale {}', 'Hollow {}', 'Grey {}', 'Restless {}', 'Silent {}', 'Cold {}', 'Nameless {}', 'Last {}'],
  ['Host', 'March', 'Waking', 'Procession', 'Legion', 'Crowd', 'Return'],
];

/** For kingdoms whose city has given its name to others before. */
export const SPARE_REALMS = ['Free City of {name}', 'Banner of {name}', 'Free Lands of {name}'] as const;

/** Kingdoms whose name is a plural: "the Halls of … were". */
export const MANY_REALMS = /^(the )?((Free )?Lands|Halls|Clans|Groves|Woods|Spires|Vaults|Seven Gates|Tribes|Banners|Riders|Drums) of /i;

/** What people call the time they have lived through; {} = a kingdom, a person, a dragon, a faith or a sickness. */
export const AGE_NAMES: Record<ThemeKey, readonly string[]> = {
  silence: ['The Silent Years', 'The Time Before Names', 'The Age of Beasts', 'The Years Nobody Counted'],
  dawn: ['The First Fires', 'The Dawn of Days', 'The Years of the First Fires', 'The Age of Beginnings'],
  war: ['The Wars of {}', 'The Red Years', 'The Years of the Sword', 'The March of {}', 'The Age of Banners', 'The Burning Years', 'The Years of Widows', 'The Iron Harvest', 'The War Years', 'The Age of Sieges'],
  plague: ['The Years of the {}', 'The Great Dying', 'The {}', 'The Empty Houses', 'The Years of Closed Doors'],
  undead: ['The Nights of the {}', 'The Walking Dark', 'The Years of Open Graves', 'The Time of the {}'],
  dragon: ['The Shadow of {}', 'The Years of {}', 'The Age of the Dragon', 'The Smoking Years', 'The Hunger of {}'],
  faith: ['The Age of Prophets', 'The Rise of the {}', 'The Great Awakening', 'The Years of Two Altars', 'The Age of Faith', 'The Time of the {}', 'The Years of Bells'],
  empire: ['The Age of {}', 'The Crown of {}', 'The Long Shadow of {}', 'The Glory of {}', 'The Years of One Throne', 'The High Days of {}'],
  peace: ['The Long Peace', 'The Quiet Years', 'The Golden Years', 'The Years of Open Gates', 'The Great Calm', 'The Years of Full Barns', 'The Green Years'],
  settlers: ['The Age of Settlers', 'The Wandering Years', 'The Years of New Roofs', 'The Great Spreading', 'The Age of Axes'],
  learning: ['The Age of Lamps', 'The Years of the Forge', 'The Age of Invention', 'The Bright Years', 'The Years of Open Books', 'The Wisdom of {}'],
  ruin: ['The Broken Crowns', 'The Time of Troubles', 'The Fall of {}', 'The Years of Rebellion', 'The Shattering', 'The Restless Years', 'The Age of Pretenders', 'The Bitter Years'],
  frost: ['The Long Winter', 'The White Years', 'The Years Without Summer', 'The Age of Ice', 'The Frozen Years'],
  famine: ['The Hungry Years', 'The Lean Years', 'The Years of Empty Stores', 'The Bare Fields', 'The Years of Thin Bread'],
  ruler: ['The Age of {}', 'The Long Reign of {}', 'The Years of {}', 'The Days of {}'],
};
