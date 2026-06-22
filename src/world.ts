import { COLS, ROWS, TILE } from './constants';
import type { Dir } from './constants';

export const Tile = {
  GRASS: 0,
  TREE: 1,
  ROCK: 2,
  WATER: 3,
  SAND: 4,
  FLOWER: 5,
  FLOOR: 6,
  DWALL: 7, // ダンジョン壁
  DFLOOR: 8, // ダンジョン床
  CRACK: 9, // 爆破できるひび割れ壁
  LOCK: 10, // 鍵付き扉
  CAVE: 11, // ダンジョン入口
  STAIRS: 12, // 階段（外へ）
} as const;
export type TileType = (typeof Tile)[keyof typeof Tile];

const SOLID = new Set<number>([
  Tile.TREE,
  Tile.ROCK,
  Tile.WATER,
  Tile.DWALL,
  Tile.CRACK,
  Tile.LOCK,
]);
export function isSolidTile(t: number): boolean {
  return SOLID.has(t);
}

const CHAR_TO_TILE: Record<string, TileType> = {
  '.': Tile.GRASS,
  T: Tile.TREE,
  R: Tile.ROCK,
  W: Tile.WATER,
  S: Tile.SAND,
  F: Tile.FLOWER,
  D: Tile.FLOOR,
  '#': Tile.DWALL,
  ',': Tile.DFLOOR,
  C: Tile.CRACK,
  L: Tile.LOCK,
  O: Tile.CAVE,
  '>': Tile.STAIRS,
  ' ': Tile.GRASS,
};

export type EnemyKind = 'slime' | 'octorok';
export interface Spawn {
  kind: EnemyKind;
  tx: number;
  ty: number;
}

export type ChestItem = 'bombs' | 'bow' | 'key' | 'triforce';
export interface ChestDef {
  tx: number;
  ty: number;
  item: ChestItem;
}

export interface Warp {
  toCol: number;
  toRow: number;
  tx: number;
  ty: number;
}

type RoomKind = 'overworld' | 'dungeon';

interface RoomDef {
  kind: RoomKind;
  openings: Partial<Record<Dir, boolean>>;
  lockedOpenings?: Dir[];
  crackedOpenings?: Dir[];
  features: string[];
  spawns: Spawn[];
  chests?: ChestDef[];
}

export interface RoomData {
  tiles: number[][];
  spawns: Spawn[];
  chests: ChestDef[];
  kind: RoomKind;
}

// 出入口の位置（縦は列、横は行）。隣接ルーム同士で一致させる。
const V_OPEN = [7, 8]; // up / down
const H_OPEN = [5, 6]; // left / right

function buildRoom(def: RoomDef): number[][] {
  const base = def.kind === 'dungeon' ? Tile.DFLOOR : Tile.GRASS;
  const wall = def.kind === 'dungeon' ? Tile.DWALL : Tile.TREE;
  const tiles: number[][] = [];
  for (let y = 0; y < ROWS; y++) {
    const row: number[] = [];
    for (let x = 0; x < COLS; x++) {
      const border = x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1;
      row.push(border ? wall : base);
    }
    tiles.push(row);
  }
  // 内装オーバーレイ適用。
  for (let y = 0; y < ROWS; y++) {
    const line = def.features[y] ?? '';
    for (let x = 0; x < COLS; x++) {
      const ch = line[x];
      if (ch && ch !== ' ') tiles[y][x] = CHAR_TO_TILE[ch] ?? base;
    }
  }
  // 開口部を彫る。
  const carve = (cells: Array<[number, number]>) => {
    for (const [x, y] of cells) tiles[y][x] = base;
  };
  if (def.openings.up) carve(V_OPEN.map((c) => [c, 0]));
  if (def.openings.down) carve(V_OPEN.map((c) => [c, ROWS - 1]));
  if (def.openings.left) carve(H_OPEN.map((r) => [0, r]));
  if (def.openings.right) carve(H_OPEN.map((r) => [COLS - 1, r]));
  // 鍵付き扉・爆破壁を開口部に配置。
  const place = (dirs: Dir[] | undefined, tile: number) => {
    for (const d of dirs ?? []) {
      if (d === 'up') V_OPEN.forEach((c) => (tiles[0][c] = tile));
      else if (d === 'down') V_OPEN.forEach((c) => (tiles[ROWS - 1][c] = tile));
      else if (d === 'left') H_OPEN.forEach((r) => (tiles[r][0] = tile));
      else H_OPEN.forEach((r) => (tiles[r][COLS - 1] = tile));
    }
  };
  place(def.lockedOpenings, Tile.LOCK);
  place(def.crackedOpenings, Tile.CRACK);
  return tiles;
}

// ---- ワールド定義（2x2 の地上 + 別座標のダンジョン） ----
const ROOM_DEFS: Record<string, RoomDef> = {
  '0,0': {
    kind: 'overworld',
    openings: { right: true, down: true },
    features: [
      '                ',
      '                ',
      '    TT     RR   ',
      '    TT          ',
      '          FF    ',
      '                ',
      '     RR         ',
      '                ',
      '       WW       ',
      '       WW       ',
      '                ',
    ],
    spawns: [
      { kind: 'slime', tx: 11, ty: 3 },
      { kind: 'octorok', tx: 4, ty: 7 },
    ],
  },
  '1,0': {
    kind: 'overworld',
    openings: { left: true, down: true },
    features: [
      '                ',
      '                ',
      '   RR      RR   ',
      '                ',
      '      WWWW      ',
      '      WWWW      ',
      '      WWWW      ',
      '                ',
      '   FF       FF  ',
      '                ',
      '                ',
    ],
    spawns: [
      { kind: 'octorok', tx: 3, ty: 8 },
      { kind: 'octorok', tx: 12, ty: 8 },
      { kind: 'slime', tx: 12, ty: 2 },
    ],
  },
  '0,1': {
    kind: 'overworld',
    openings: { up: true, right: true },
    features: [
      '                ',
      '   T   T   T    ',
      '                ',
      '  RR    RR      ',
      '        RR      ',
      '                ',
      '     RR    RR   ',
      '                ',
      '   T   T   T    ',
      '                ',
      '                ',
    ],
    spawns: [
      { kind: 'slime', tx: 4, ty: 5 },
      { kind: 'slime', tx: 11, ty: 5 },
      { kind: 'octorok', tx: 8, ty: 9 },
    ],
  },
  '1,1': {
    kind: 'overworld',
    openings: { up: true, left: true },
    features: [
      '                ',
      '    FF  O FF    ',
      '                ',
      '   T        T   ',
      '                ',
      '                ',
      '                ',
      '   T        T   ',
      '                ',
      '    FF    FF    ',
      '                ',
    ],
    spawns: [
      { kind: 'octorok', tx: 5, ty: 5 },
      { kind: 'slime', tx: 11, ty: 6 },
    ],
  },
  // ---- ダンジョン ----
  '10,11': {
    kind: 'dungeon',
    openings: { up: true },
    features: [
      '                ',
      ' #            # ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '        >       ',
      '                ',
    ],
    spawns: [{ kind: 'octorok', tx: 4, ty: 7 }],
    chests: [{ tx: 4, ty: 4, item: 'bombs' }],
  },
  '10,10': {
    kind: 'dungeon',
    openings: { up: true, down: true, right: true },
    lockedOpenings: ['up'],
    crackedOpenings: ['right'],
    features: [
      '                ',
      ' #            # ',
      '                ',
      '   #        #   ',
      '                ',
      '                ',
      '                ',
      '   #        #   ',
      '                ',
      ' #            # ',
      '                ',
    ],
    spawns: [
      { kind: 'slime', tx: 5, ty: 4 },
      { kind: 'octorok', tx: 10, ty: 6 },
      { kind: 'slime', tx: 6, ty: 7 },
    ],
    chests: [{ tx: 8, ty: 5, item: 'key' }],
  },
  '10,9': {
    kind: 'dungeon',
    openings: { down: true },
    features: [
      '                ',
      '  ##        ##  ',
      '  #          #  ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '  #          #  ',
      '  ##        ##  ',
      '                ',
    ],
    spawns: [{ kind: 'octorok', tx: 4, ty: 4 }],
    chests: [{ tx: 8, ty: 4, item: 'triforce' }],
  },
  '11,10': {
    kind: 'dungeon',
    openings: { left: true },
    features: [
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
      '                ',
    ],
    spawns: [{ kind: 'slime', tx: 11, ty: 5 }],
    chests: [{ tx: 8, ty: 5, item: 'bow' }],
  },
};

/** 入口/階段のワープ先（ルーム単位）。 */
const WARPS: Record<string, Warp> = {
  '1,1': { toCol: 10, toRow: 11, tx: 8, ty: 8 }, // 洞窟→ダンジョン入口
  '10,11': { toCol: 1, toRow: 1, tx: 8, ty: 3 }, // 階段→地上
};

export class World {
  private cache = new Map<string, RoomData>();

  /** 新規ゲーム時にルームの変化（開いた扉・壊した壁）を破棄する。 */
  reset(): void {
    this.cache.clear();
  }

  has(col: number, row: number): boolean {
    return ROOM_DEFS[`${col},${row}`] !== undefined;
  }

  warpAt(col: number, row: number): Warp | null {
    return WARPS[`${col},${row}`] ?? null;
  }

  getRoom(col: number, row: number): RoomData {
    const key = `${col},${row}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const def = ROOM_DEFS[key];
    const data: RoomData = def
      ? { tiles: buildRoom(def), spawns: def.spawns, chests: def.chests ?? [], kind: def.kind }
      : {
          tiles: buildRoom({ kind: 'overworld', openings: {}, features: [], spawns: [] }),
          spawns: [],
          chests: [],
          kind: 'overworld',
        };
    this.cache.set(key, data);
    return data;
  }

  /** 指定ルームのタイルを書き換える（扉の解錠・壁の破壊）。 */
  setTile(col: number, row: number, tx: number, ty: number, tile: number): void {
    const room = this.getRoom(col, row);
    if (ty >= 0 && ty < ROWS && tx >= 0 && tx < COLS) room.tiles[ty][tx] = tile;
  }

  /** ピクセル矩形が固定タイルに重なるか判定する。 */
  static rectHitsSolid(tiles: number[][], x: number, y: number, w: number, h: number): boolean {
    const x0 = Math.floor(x / TILE);
    const x1 = Math.floor((x + w - 1) / TILE);
    const y0 = Math.floor(y / TILE);
    const y1 = Math.floor((y + h - 1) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true; // 場外は壁扱い
        if (isSolidTile(tiles[ty][tx])) return true;
      }
    }
    return false;
  }
}
