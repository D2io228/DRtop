/** Whoever grows too fast unites the others against them. */
export const COALITION = {
  every: 150,
  /** Share of all strength from which a crown is a menace; for every town taken by force within `years`, a share more; realms there must be. */
  share: 0.3,
  taken: 0.035,
  years: 14,
  realms: 4,
  /** Strength of an average crown a menace has to exceed so many times; it falls apart below this part of all that, but holds for some years at least and at most; and nobody starts anew for some years. */
  times: 1.9,
  over: 0.72,
  least: 4,
  lasts: 16,
  rest: 5,
  /** Points: against it at first, for the menace, for a bad opinion of it, for being its neighbor, for being its friend, for each other. */
  caution: -34,
  menace: 90,
  opinion: -0.4,
  near: 14,
  others: 0.15,
  /** For whoever is asked to march with the others, and for whoever thinks of attacking together. */
  call: 24,
  bold: 12,
  /** What a town that was taken by force costs at the peace, compared with any other. */
  back: 0.5,
} as const;

/** Trading towns that stand together, whoever wears their crowns. */
export const LEAGUE = {
  every: 150,
  /** Age, standing routes to towns of other crowns, and share of merchants it takes to think of it. */
  era: 3,
  routes: 1,
  people: 20,
  most: 9,
  /** Years without a route to another member after which a town is out. */
  apart: 5,
  /** Points for joining: against it at first, for each route to a member, for merchants in power, for a firm hand of the crown. */
  caution: -14,
  route: 13,
  merchants: 40,
  crown: -16,
  /** No tolls among members: what a journey is worth. */
  bonus: 1.45,
  /** Share of the town chest that goes into the common one each year, pay of the common guard per member, and share of robbers it drives away. */
  dues: 0.12,
  guard: 5,
  wards: 0.75,
  /** What a member gets in need: share of the chest, and the least there has to be. */
  help: 0.25,
  spare: 20,
  /** Years nobody trades with a crown that attacks one of them; what their freedom costs their crown in loyalty. */
  boycott: 5,
  free: -4,
  /** A league of one is none. */
  least: 2,
} as const;

export const LEAGUE_NAMES = {
  forms: ['League of {name}', '{name} League', 'Hansa of {name}', 'Merchants’ Bond of {name}', 'Free Towns of {name}'],
} as const;

/** Merchants who put their money together. */
export const COMPANY = {
  every: 150,
  era: 6,
  /** Routes a town needs, families who take part, coins each puts in at least, and share of what they have. */
  routes: 2,
  holders: [3, 7],
  least: 14,
  share: 0.35,
  /** Capital from which it is worth a charter. */
  capital: 60,
  most: 6,
  /** Profit of a year: share of the worth of its routes, its trading houses each, and what a robbed caravan or a lost ship costs. */
  profit: 0.12,
  post: 0.05,
  robbed: 14,
  halted: 6,
  /** What is paid out, and the share of the first capital below which it is bankrupt. */
  dividend: 0.4,
  broke: 0.3,
  /** Its people carry more, and pay less attention to habit. */
  bag: 1.25,
  /** Trading houses in foreign towns at most, and what one costs. */
  posts: 5,
  costs: 9,
} as const;

export const COMPANY_NAMES = {
  forms: ['{name} Company', 'Company of the {sea} Seas', '{name} and Partners', 'Merchant Adventurers of {name}', '{sea} Company of {name}'],
  seas: ['Northern', 'Eastern', 'Southern', 'Western', 'Far', 'Green', 'Golden'],
} as const;
