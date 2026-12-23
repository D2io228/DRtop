/** Gifts and punishments of the gods. */
export const auras = {
  'power.fertility': 'Fertility',
  'power.fertility.desc': 'Twelve years of rich soil, full cradles and many young within the circle.',
  'power.bless': 'Bless',
  'power.bless.desc': 'Twelve years in which wounds close, work is light and blows hurt less. Lifts curses.',
  'power.curse': 'Curse',
  'power.curse.desc': 'Ten years of tired hands, empty cradles, barren soil and slow sickness. Breaks blessings.',
  'power.gift': 'Gift of Knowledge',
  'power.gift.desc': 'Click the land of a kingdom: it comes a good part of the way closer to its next age.',

  'aura.fertility': 'Fertility',
  'aura.fertility.why': 'Soil {soil} %. Children and young come {births} times as fast.',
  'aura.bless': 'Blessing',
  'aura.bless.why': 'Work {toil} %, harm {harm} %, blows {might} %. Wounds heal {heal} times as fast.',
  'aura.curse': 'Curse',
  'aura.curse.why': 'Work {toil} %, harm {harm} %, soil {soil} %, births {births} %. Nothing heals.',
  'aura.cancelled': 'Blessing and curse meet here, and neither works.',

  'inspect.fate': 'Hand of a god',
  'inspect.fate.years': '{years} more',
  'inspect.fate.share': '{share} of the people',
  'inspect.fate.city': '{years} more. {why}',

  'lesson.gift': 'Gift of a god',
  'inspect.lore.gift': 'A god has given {n} in the last year.',

  'label.fertility': 'Be fruitful!',
  'label.bless': 'Blessed',
  'label.curse': 'Cursed',
  'label.lifted.curse': 'The curse is lifted',
  'label.lifted.bless': 'The blessing is broken',
  'label.gift': '{name}: knowledge +{n}',

  'toast.aura.fertility': 'The fertile years of {city} are over',
  'toast.aura.bless': 'The blessing on {city} has faded',
  'toast.aura.curse': 'The curse on {city} has faded',
} as const;
