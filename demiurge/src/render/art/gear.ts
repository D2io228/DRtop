import type { GoodKey, JobKey, RampId } from '../../engine/config';

type Rows = readonly string[];

/** One way to hold something: the picture, and the pixel of it that lies in the hand. */
export interface Grip {
  readonly rows: Rows;
  readonly x: number;
  readonly y: number;
}

/** Ways to hold a tool, in atlas order. */
export const HOLD = { carry: 0, raise: 1, strike: 2, aim: 3 } as const;

/**
 * Tools facing right: '1'-'5' the working end, 'A'-'E' the handle. Colors of the working end
 * depend on what the makers know; `ramp` is for tools that never change.
 */
export interface ToolArt {
  readonly ramp?: RampId;
  readonly handle: RampId;
  /** Carried on the back, behind the body. */
  readonly slung?: true;
  readonly holds: readonly [carry: Grip, raise: Grip, strike: Grip, aim: Grip];
}

export const grip = (x: number, y: number, ...rows: string[]): Grip => ({ rows, x, y });

const AXE_UP = grip(1, 5, '.B34.', '.B344', '.B.3.', '.B...', '.C...', '.C...');
const HOE_UP = grip(0, 5, 'B343', 'B..3', 'B...', 'B...', 'C...', 'C...');
const HAMMER_UP = grip(2, 5, '.3343', '.3444', '..B..', '..B..', '..C..', '..C..');
const BASKET = grip(2, 0, '..D..', '.C.C.', 'CDCDC', 'BCDCB', '.BCB.');
const BOW = grip(2, 3, '.CD..', '.4.D.', '4...C', '4...C', '4...C', '.4.D.', '.CD..');
const BOW_DRAWN = grip(5, 3, '...CD.', '..4..D', '.4...C', '5AAAAC', '.4...C', '..4..D', '...CD.');
const ROD = grip(2, 5, 'C.....', '.C....', '..C...', '...C..', '....C.', '.....C');
const ROD_OUT = grip(0, 6, '......D', '.....D4', '....C.4', '...C..4', '..C...4', '.B....4', 'B.....4', '......4', '......4', '......3');

const PICK_UP = grip(2, 5, '.343.', '4.B.4', '..B..', '..B..', '..C..', '..C..');
const STAFF = grip(0, 5, '4', '3', 'E', 'D', 'D', 'D', 'D', 'C');
const SLEDGE_UP = grip(1, 4, '3444', '2333', '.B..', '.C..', '.C..');

const BOOK = grip(0, 1, '2332', '2442', '2332', 'EDED');
const READING = grip(1, 2, '.22.22.', 'EED2EED', 'DED2EDE', 'EED2EED', '2222222');

const SCEPTER = grip(0, 2, '5', 'D', '4', '4');

const BUCKET = grip(2, 0, '..C..', '.C.C.', 'D454D', 'BCCCB', '.BCB.');
const POURING = grip(0, 1, '..BC.', 'CCCB4', '..CB5', '...43');

/** A staff with a crook, as shepherds carry it. */
const CROOK = grip(1, 5, '.34.', '4..3', '4...', '.D..', '.E..', '.D..', '.D..', '.C..');
const CROOK_HIGH = grip(1, 6, '.34.', '4..3', '4...', '.D..', '.E..', '.D..', '.D..', '.C..');

export const TOOL_ART: Partial<Record<JobKey | 'bucket', ToolArt>> = {
  bucket: { ramp: 'shallow', handle: 'plank', holds: [BUCKET, BUCKET, POURING, BUCKET] },
  gatherer: { ramp: 'thatch', handle: 'thatch', holds: [BASKET, BASKET, BASKET, BASKET] },
  farmer: { handle: 'bark', holds: [HOE_UP, HOE_UP, grip(0, 0, 'C....', '.C...', '..B..', '...B.', '..343', '..3..'), HOE_UP] },
  woodcutter: { handle: 'bark', holds: [AXE_UP, AXE_UP, grip(0, 0, 'CCBB.', '..344', '..343', '...4.'), AXE_UP] },
  builder: { handle: 'bark', holds: [HAMMER_UP, HAMMER_UP, grip(0, 1, '...33', 'CCB34', '...44', '...3.'), HAMMER_UP] },
  hunter: { ramp: 'bone', handle: 'timber', slung: true, holds: [BOW, BOW, BOW, BOW_DRAWN] },
  miner: { handle: 'bark', holds: [PICK_UP, PICK_UP, grip(0, 1, '...43', 'CCB34', '....3', '....4'), PICK_UP] },
  smith: { ramp: 'iron', handle: 'timber', holds: [SLEDGE_UP, SLEDGE_UP, grip(0, 1, '...34', 'CCB34', '...34'), SLEDGE_UP] },
  trader: { ramp: 'gold', handle: 'plank', holds: [STAFF, STAFF, STAFF, STAFF] },
  scholar: { ramp: 'danger', handle: 'marble', holds: [BOOK, BOOK, BOOK, READING] },
  priest: { ramp: 'gold', handle: 'linen', holds: [CROOK, CROOK_HIGH, CROOK_HIGH, CROOK_HIGH] },
  ruler: { ramp: 'gold', handle: 'danger', holds: [SCEPTER, SCEPTER, SCEPTER, SCEPTER] },
  fisher: { ramp: 'foam', handle: 'plank', slung: true, holds: [ROD, ROD, ROD, ROD_OUT] },
};

/** What people carry on their backs: '1'-'5' the goods themselves, 'A'-'E' their wrapping. */
export interface LoadArt {
  readonly wrap: RampId;
  readonly rows: Rows;
}

export const LOAD_ART: Partial<Record<GoodKey, LoadArt>> = {
  grain: { wrap: 'linen', rows: ['..4.4.', '.4343.', '.BCCB.', 'BCDDCB', 'BCDDDB', 'ABCCCB', '.ABBB.'] },
  meat: { wrap: 'bone', rows: ['.DE...', '..D34.', '.23443', '.23343', '..2232', '...22.'] },
  fish: { wrap: 'bark', rows: ['..BB..', '.3.4..', '.34.4.', '234.34', '23..34', '.2..3.'] },
  berries: { wrap: 'thatch', rows: ['.3.43.', '343434', 'CDCDCD', 'BCDCDC', '.BCBC.'] },
  wood: { wrap: 'plank', rows: ['.23333DE.', '122222CD.', '.23333DE.', '122222CD.', '.111111..'] },
  ore: { wrap: 'bark', rows: ['..43..', '.34243', '243432', 'BCDCDB', 'ABCDCA', '.ABBA.'] },
  gold: { wrap: 'linen', rows: ['..4...', '.4534.', '345454', 'BCDDCB', 'ABCDCB', '.ABBB.'] },
  tools: { wrap: 'plank', rows: ['34..43', '3B..B3', '.C34C.', '.CB4C.', 'ABCCBA', '.ABBA.'] },
  weapons: { wrap: 'bark', rows: ['.5..5.', '.4.54.', '.4.44.', '.3.43.', 'ABCBCA', '.BCBC.', '.ABBA.'] },
  stone: { wrap: 'linen', rows: ['.4443.', '344433', '343322', '333222', 'ABBBBA'] },
  bread: { wrap: 'thatch', rows: ['..444.', '.43434', '434343', 'CDCDCD', 'BCDCDC', '.BCBC.'] },
  flour: { wrap: 'linen', rows: ['..CC..', '.BCCB.', 'BCDDCB', '4CDDC4', '34BB43', '.3333.'] },
  boards: { wrap: 'bark', rows: ['444444444', '222222222', '4B44444B4', '2B22222B2', '333333333'] },
  furniture: { wrap: 'bark', rows: ['4.....', '3.....', '44444.', '33333.', '3...3.', '2...2.'] },
  wool: { wrap: 'linen', rows: ['.4444.', '444344', 'B4343B', 'BCDDCB', '.BBBB.'] },
  cloth: { wrap: 'bark', rows: ['.4444.', '344443', '3B33B3', '2B22B2', '.2222.'] },
  clay: { wrap: 'thatch', rows: ['..33..', '.3443.', 'CDCDCD', 'BCDCDC', '.BCBC.'] },
  pottery: { wrap: 'thatch', rows: ['.33.33', '.11.11', '344344', '233233', 'BCDCDC', '.BCBC.'] },
  grapes: { wrap: 'thatch', rows: ['.4.34.', '343434', '434343', 'CDCDCD', 'BCDCDC', '.BCBC.'] },
  wine: { wrap: 'iron', rows: ['.3443.', 'CDDDDC', '234432', '234432', 'BCCCCB', '.1221.'] },
  hides: { wrap: 'bark', rows: ['4.44.4', '344443', '3B33B3', '233332', '2.22.2'] },
  horses: { wrap: 'timber', rows: ['.3443.', '4C..C4', '3C..C3', '.3CC3.', '..22..'] },
  carts: { wrap: 'timber', rows: ['.4444.', '4C33C4', '43CC34', '4C33C4', '.2222.'] },
  leather: { wrap: 'plank', rows: ['.4444.', '4B33B4', '3B22B3', '233332', '.1111.'] },
};
