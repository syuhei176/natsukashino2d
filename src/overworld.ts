import { COLS, ROWS } from './constants';
import { generate, generateOverlap, hashCoords, learnModel, learnOverlap } from './wfc';
import type { OverlapModel, WfcModel } from './wfc';
import { Tile, isSolidTile } from './world';
import type { EnemyKind, RoomData, Spawn } from './world';

const { GRASS, TREE, ROCK, WATER, SAND, FLOWER, CAVE } = Tile;

// WFCの学習データ（手本マップ）。森・湖（砂の岸）・岩場・花畑・砂地を含む。
// 草が各地形と隣接するように配置し、草を「万能の継ぎ手」にしておく。
const SAMPLE_SRC = [
  'TTTT...RRRR...TTT...',
  'TTTTT..RRRRR..TTTT..',
  'TTTT...RRRR...TTT...',
  '.TT.....RR.....T....',
  '.....SSS....FFFF....',
  '...WWWWWS...FFFFFF..',
  '..WWWWWWS...FFFFFF..',
  '..WWWWWWS....FFFF...',
  '...WWWWS.....FF.....',
  '....SSS.............',
  '.RRR.....TTTT...RR..',
  'RRRRR...TTTTTT.RRRR.',
  '.RRR....TTTTTT..RR..',
  '.........TTTT.......',
  '..FFF.....WWWW......',
  '..FFFF...WWWWWW.....',
];

const CHAR: Record<string, number> = {
  '.': GRASS,
  T: TREE,
  R: ROCK,
  W: WATER,
  S: SAND,
  F: FLOWER,
};

function buildSample(): number[][] {
  const width = Math.max(...SAMPLE_SRC.map((r) => r.length));
  return SAMPLE_SRC.map((line) => {
    const row: number[] = [];
    for (let x = 0; x < width; x++) row.push(CHAR[line[x] ?? '.'] ?? GRASS);
    return row;
  });
}

// 継ぎ目（境界）に使う歩行可能タイル。草を厚めに、たまに砂・花。
// すべて互いに隣接可能なので、隣接チャンクの継ぎ目が常に整合する。
const CONNECTORS = [GRASS, GRASS, GRASS, GRASS, GRASS, SAND, FLOWER];

const CAVE_RARITY = 7; // この値で割り切れるチャンクに洞窟。

export class Overworld {
  private sample = buildSample();
  private overlap: OverlapModel = learnOverlap(this.sample, 3);
  private tiled: WfcModel = learnModel(this.sample); // フォールバック用
  private cache = new Map<string, RoomData>();
  private seed: number;

  constructor(seed: number) {
    this.seed = seed >>> 0;
    // 全面が草のパターンの重みを抑え、地形の塊を出やすくする。
    for (let i = 0; i < this.overlap.patterns.length; i++) {
      if (this.overlap.patterns[i].every((t) => t === GRASS)) this.overlap.weights[i] *= 0.3;
    }
  }

  reset(seed: number): void {
    this.seed = seed >>> 0;
    this.cache.clear();
  }

  // ---- 決定論的な境界（隣接チャンクと必ず一致する） ----
  private pickConnector(...salt: number[]): number {
    return CONNECTORS[hashCoords(this.seed, ...salt) % CONNECTORS.length];
  }

  /** 縦境界線 i（チャンク行 j）の ROWS 個のタイル。 */
  private vEdge(i: number, j: number): number[] {
    const col: number[] = [];
    for (let r = 0; r < ROWS; r++) {
      if (r === 0) col.push(this.corner(i, j));
      else if (r === ROWS - 1) col.push(this.corner(i, j + 1));
      else col.push(this.pickConnector(1, i, j, r));
    }
    return col;
  }

  /** 横境界線 j（チャンク列 i）の COLS 個のタイル。 */
  private hEdge(j: number, i: number): number[] {
    const row: number[] = [];
    for (let c = 0; c < COLS; c++) {
      if (c === 0) row.push(this.corner(i, j));
      else if (c === COLS - 1) row.push(this.corner(i + 1, j));
      else row.push(this.pickConnector(2, i, j, c));
    }
    return row;
  }

  private corner(i: number, j: number): number {
    return this.pickConnector(3, i, j);
  }

  getChunk(cx: number, cy: number): RoomData {
    const key = `${cx},${cy}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const cseed = hashCoords(this.seed, cx, cy);
    let tiles: number[][];
    try {
      // 重なりモデルで内部を自由生成（森・湖などの塊が出る）。境界拘束なしで矛盾しにくい。
      tiles = generateOverlap(this.overlap, COLS, ROWS, cseed);
    } catch {
      tiles = generate(this.tiled, COLS, ROWS, cseed, GRASS);
    }

    // 継ぎ目用の決定論的な境界リングを上書き（隣接チャンクと必ず一致）。
    const top = this.hEdge(cy, cx);
    const bottom = this.hEdge(cy + 1, cx);
    const left = this.vEdge(cx, cy);
    const right = this.vEdge(cx + 1, cy);
    for (let x = 0; x < COLS; x++) {
      tiles[0][x] = top[x];
      tiles[ROWS - 1][x] = bottom[x];
    }
    for (let y = 0; y < ROWS; y++) {
      tiles[y][0] = left[y];
      tiles[y][COLS - 1] = right[y];
    }

    this.placeCave(tiles, cx, cy);
    const spawns = this.makeSpawns(tiles, cx, cy);
    const data: RoomData = { tiles, spawns, chests: [], kind: 'overworld' };
    this.cache.set(key, data);
    return data;
  }

  /** 歩行可能タイルか（洞窟は踏めるが配置対象からは外す）。 */
  private static walkable(tiles: number[][], tx: number, ty: number): boolean {
    if (tx < 1 || ty < 1 || tx >= COLS - 1 || ty >= ROWS - 1) return false;
    return !isSolidTile(tiles[ty][tx]) && tiles[ty][tx] !== CAVE;
  }

  /** 目標タイル付近で歩行可能なタイルを決定論的に探す。 */
  static findWalkable(tiles: number[][], tx: number, ty: number): { tx: number; ty: number } {
    for (let radius = 0; radius < Math.max(COLS, ROWS); radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const x = tx + dx;
          const y = ty + dy;
          if (Overworld.walkable(tiles, x, y)) return { tx: x, ty: y };
        }
      }
    }
    return { tx: Math.floor(COLS / 2), ty: Math.floor(ROWS / 2) };
  }

  private placeCave(tiles: number[][], cx: number, cy: number): void {
    const guaranteed = cx === 0 && cy === 0;
    if (!guaranteed && hashCoords(this.seed, 9, cx, cy) % CAVE_RARITY !== 0) return;
    // 決定論的に内部の候補位置を選ぶ。
    const tx0 = 2 + (hashCoords(this.seed, 10, cx, cy) % (COLS - 4));
    const ty0 = 2 + (hashCoords(this.seed, 11, cx, cy) % (ROWS - 4));
    const spot = Overworld.findWalkable(tiles, tx0, ty0);
    tiles[spot.ty][spot.tx] = CAVE;
  }

  private makeSpawns(tiles: number[][], cx: number, cy: number): Spawn[] {
    // 開始チャンクは敵を控えめに。
    const max = cx === 0 && cy === 0 ? 1 : 3;
    const count = hashCoords(this.seed, 7, cx, cy) % (max + 1);
    const spawns: Spawn[] = [];
    for (let n = 0; n < count; n++) {
      const tx0 = 1 + (hashCoords(this.seed, 20 + n, cx, cy) % (COLS - 2));
      const ty0 = 1 + (hashCoords(this.seed, 40 + n, cx, cy) % (ROWS - 2));
      const spot = Overworld.findWalkable(tiles, tx0, ty0);
      if (tiles[spot.ty][spot.tx] === CAVE) continue;
      const kind: EnemyKind = hashCoords(this.seed, 60 + n, cx, cy) % 2 === 0 ? 'slime' : 'spitter';
      spawns.push({ kind, tx: spot.tx, ty: spot.ty });
    }
    return spawns;
  }
}
