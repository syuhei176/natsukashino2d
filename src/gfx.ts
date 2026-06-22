import { TILE } from './constants';
import type { Dir } from './constants';

export type Ctx = CanvasRenderingContext2D;

/** レトロ配色パレット。 */
export const PAL = {
  grass: '#5ab552',
  grassDark: '#4a9a44',
  grassLight: '#79c46a',
  tree: '#2f8f3e',
  treeDark: '#1f6e2c',
  trunk: '#7a4a25',
  rock: '#9aa0ad',
  rockDark: '#6e7480',
  rockLight: '#c2c7d0',
  water: '#3b6fd6',
  waterDark: '#2a55b0',
  waterFoam: '#8fb4ff',
  sand: '#d8c38a',
  sandDark: '#c2a96a',
  flowerRed: '#e8453c',
  flowerYellow: '#f2d24b',
  // hero
  tunic: '#2f9e44',
  tunicDark: '#23823a',
  skin: '#f2c79b',
  hat: '#37b24d',
  boot: '#5a3a1e',
  // sword
  blade: '#e7edf7',
  bladeEdge: '#9fb0cc',
  hilt: '#caa227',
  // enemies
  slime: '#c64fd0',
  slimeDark: '#9a32a6',
  octo: '#e8703a',
  octoDark: '#bf5223',
  eye: '#1a1a28',
  // items
  heart: '#ff5d6c',
  heartDark: '#c63d4a',
  rupeeGreen: '#46d17a',
  rupeeDark: '#1f9e54',
  key: '#f2d24b',
  keyDark: '#c9a227',
  bomb: '#2b2f3a',
  bombHi: '#525a6b',
  fuse: '#caa227',
  spark: '#ffd866',
  chestWood: '#9a5a2b',
  chestLid: '#7a4420',
  chestGold: '#f2d24b',
  // dungeon
  dwall: '#5a5470',
  dwallDark: '#3c3850',
  dwallLight: '#736c8c',
  dfloor: '#3a3650',
  dfloorDark: '#2c2940',
  crack: '#2c2940',
  flash: '#ffe9a8',
  explosion: '#ff7a33',
} as const;

/** 整数座標のドット塗り。 */
export function px(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** 座標に基づく決定的な擬似乱数（タイル装飾のちらつき防止）。 */
function hash(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

export function drawGrass(ctx: Ctx, gx: number, gy: number, tx: number, ty: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.grass);
  // 位置依存の草の斑点。
  const h = hash(tx, ty);
  px(ctx, (gx + 3 + h * 6) | 0, gy + 4, 2, 1, PAL.grassDark);
  px(ctx, gx + 9, gy + 10 - ((h * 3) | 0), 2, 1, PAL.grassLight);
  px(ctx, gx + 6, gy + 13, 1, 1, PAL.grassDark);
}

export function drawSand(ctx: Ctx, gx: number, gy: number, tx: number, ty: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.sand);
  const h = hash(tx, ty);
  px(ctx, gx + 2 + ((h * 8) | 0), gy + 5, 2, 1, PAL.sandDark);
  px(ctx, gx + 10, gy + 11, 2, 1, PAL.sandDark);
}

export function drawTree(ctx: Ctx, gx: number, gy: number): void {
  // 草の上に茂みの木。
  px(ctx, gx, gy, TILE, TILE, PAL.grass);
  px(ctx, gx + 6, gy + 11, 4, 4, PAL.trunk);
  px(ctx, gx + 3, gy + 1, 10, 11, PAL.tree);
  px(ctx, gx + 2, gy + 3, 12, 7, PAL.tree);
  px(ctx, gx + 4, gy + 2, 3, 3, PAL.treeDark);
  px(ctx, gx + 9, gy + 6, 3, 3, PAL.treeDark);
  px(ctx, gx + 5, gy + 7, 2, 2, PAL.treeDark);
}

export function drawRock(ctx: Ctx, gx: number, gy: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.grass);
  px(ctx, gx + 2, gy + 4, 12, 9, PAL.rock);
  px(ctx, gx + 3, gy + 3, 10, 2, PAL.rock);
  px(ctx, gx + 2, gy + 11, 12, 2, PAL.rockDark);
  px(ctx, gx + 4, gy + 5, 3, 2, PAL.rockLight);
  px(ctx, gx + 9, gy + 6, 2, 2, PAL.rockDark);
}

export function drawWater(ctx: Ctx, gx: number, gy: number, t: number, tx: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.water);
  px(ctx, gx, gy, TILE, 3, PAL.waterDark);
  // ゆっくり流れる白波。
  const phase = (t * 0.04 + tx * 1.3) % (Math.PI * 2);
  const wy = gy + 7 + Math.sin(phase) * 2;
  px(ctx, gx + 2, wy, 5, 1, PAL.waterFoam);
  px(ctx, gx + 9, wy + 3, 4, 1, PAL.waterFoam);
}

export function drawFlower(ctx: Ctx, gx: number, gy: number, tx: number, ty: number): void {
  drawGrass(ctx, gx, gy, tx, ty);
  const red = hash(tx + 5, ty + 9) > 0.5;
  const c = red ? PAL.flowerRed : PAL.flowerYellow;
  px(ctx, gx + 6, gy + 5, 2, 2, c);
  px(ctx, gx + 5, gy + 6, 1, 1, c);
  px(ctx, gx + 8, gy + 6, 1, 1, c);
  px(ctx, gx + 11, gy + 9, 2, 2, c);
}

/**
 * ヒーローを (ox, oy) を16x16セルの左上として描画する。
 * frame は歩行フレーム(0/1)、flashは被弾点滅。
 */
export function drawHero(
  ctx: Ctx,
  ox: number,
  oy: number,
  dir: Dir,
  frame: number,
  flash: boolean
): void {
  if (flash) return; // 点滅中はこのフレーム描画しない（明滅表現）。
  const tunic = PAL.tunic;
  const tunicDark = PAL.tunicDark;
  const skin = PAL.skin;
  const hat = PAL.hat;
  const boot = PAL.boot;
  const legSwap = frame === 1;

  // 影。
  px(ctx, ox + 3, oy + 15, 10, 1, 'rgba(0,0,0,0.25)');

  if (dir === 'down') {
    px(ctx, ox + 4, oy + 1, 8, 4, hat); // 帽子
    px(ctx, ox + 5, oy, 6, 1, hat);
    px(ctx, ox + 5, oy + 5, 6, 3, skin); // 顔
    px(ctx, ox + 6, oy + 6, 1, 1, PAL.eye);
    px(ctx, ox + 9, oy + 6, 1, 1, PAL.eye);
    px(ctx, ox + 4, oy + 8, 8, 5, tunic); // 胴
    px(ctx, ox + 4, oy + 11, 8, 1, tunicDark);
    px(ctx, ox + 3, oy + 9, 1, 3, skin); // 腕
    px(ctx, ox + 12, oy + 9, 1, 3, skin);
    px(ctx, ox + 4 + (legSwap ? 1 : 0), oy + 13, 3, 3, boot); // 足
    px(ctx, ox + 9 - (legSwap ? 1 : 0), oy + 13, 3, 3, boot);
  } else if (dir === 'up') {
    px(ctx, ox + 4, oy + 1, 8, 4, hat);
    px(ctx, ox + 5, oy, 6, 1, hat);
    px(ctx, ox + 5, oy + 5, 6, 3, hat); // 後頭部も帽子
    px(ctx, ox + 4, oy + 8, 8, 5, tunic);
    px(ctx, ox + 4, oy + 11, 8, 1, tunicDark);
    px(ctx, ox + 3, oy + 9, 1, 3, skin);
    px(ctx, ox + 12, oy + 9, 1, 3, skin);
    px(ctx, ox + 4 + (legSwap ? 1 : 0), oy + 13, 3, 3, boot);
    px(ctx, ox + 9 - (legSwap ? 1 : 0), oy + 13, 3, 3, boot);
  } else {
    // left / right （rightを基準に、leftは反転座標で描く）
    const flip = dir === 'left';
    const fx = (lx: number, w: number) => (flip ? ox + 16 - lx - w : ox + lx);
    px(ctx, fx(4, 8), oy + 1, 8, 4, hat);
    px(ctx, fx(4, 7), oy, 7, 1, hat);
    px(ctx, fx(6, 5), oy + 5, 5, 3, skin); // 横顔
    px(ctx, fx(9, 1), oy + 6, 1, 1, PAL.eye); // 目（前方）
    px(ctx, fx(5, 7), oy + 8, 7, 5, tunic);
    px(ctx, fx(5, 7), oy + 11, 7, 1, tunicDark);
    px(ctx, fx(8, 2), oy + 9, 2, 3, skin); // 前腕
    px(ctx, fx(5 + (legSwap ? 1 : 0), 3), oy + 13, 3, 3, boot);
    px(ctx, fx(8 - (legSwap ? 1 : 0), 3), oy + 13, 3, 3, boot);
  }
}

/** 剣の斬撃を方向に応じて描画する。heroOx/Oy はヒーローセル左上。 */
export function drawSword(ctx: Ctx, ox: number, oy: number, dir: Dir, progress: number): void {
  // progress 0..1。0.5付近で最も伸びる。
  const reach = Math.sin(progress * Math.PI); // 0→1→0
  const len = 4 + reach * 9;
  const blade = PAL.blade;
  const edge = PAL.bladeEdge;
  const hilt = PAL.hilt;
  const cx = ox + 8;
  const cy = oy + 8;
  if (dir === 'up') {
    px(ctx, cx - 1, cy - len, 2, len, blade);
    px(ctx, cx, cy - len, 1, len, edge);
    px(ctx, cx - 2, cy - 2, 5, 2, hilt);
  } else if (dir === 'down') {
    px(ctx, cx - 1, cy, 2, len, blade);
    px(ctx, cx, cy, 1, len, edge);
    px(ctx, cx - 2, cy, 5, 2, hilt);
  } else if (dir === 'right') {
    px(ctx, cx, cy - 1, len, 2, blade);
    px(ctx, cx, cy, len, 1, edge);
    px(ctx, cx, cy - 2, 2, 5, hilt);
  } else {
    px(ctx, cx - len, cy - 1, len, 2, blade);
    px(ctx, cx - len, cy, len, 1, edge);
    px(ctx, cx - 2, cy - 2, 2, 5, hilt);
  }
}

/** スライム敵。bob は上下の弾み(0..1)。 */
export function drawSlime(ctx: Ctx, ox: number, oy: number, bob: number, flash: boolean): void {
  const body = flash ? '#ffffff' : PAL.slime;
  const dark = flash ? '#ffffff' : PAL.slimeDark;
  const squish = Math.sin(bob * Math.PI); // つぶれ具合
  const h = 9 + squish * 2;
  const top = oy + 16 - h - 1;
  px(ctx, ox + 3, oy + 15, 10, 1, 'rgba(0,0,0,0.25)');
  px(ctx, ox + 2, top + 2, 12, h - 2, body);
  px(ctx, ox + 3, top, 10, 3, body);
  px(ctx, ox + 2, oy + 14, 12, 1, dark);
  px(ctx, ox + 5, top + 3, 2, 2, PAL.eye);
  px(ctx, ox + 9, top + 3, 2, 2, PAL.eye);
}

/** 投石する敵（スピッター）。dir で向きを表現。 */
export function drawSpitter(ctx: Ctx, ox: number, oy: number, dir: Dir, flash: boolean): void {
  const body = flash ? '#ffffff' : PAL.octo;
  const dark = flash ? '#ffffff' : PAL.octoDark;
  px(ctx, ox + 3, oy + 15, 10, 1, 'rgba(0,0,0,0.25)');
  px(ctx, ox + 3, oy + 4, 10, 9, body);
  px(ctx, ox + 4, oy + 3, 8, 1, body);
  px(ctx, ox + 3, oy + 11, 10, 2, dark);
  // 足（タコ脚）
  px(ctx, ox + 3, oy + 13, 2, 2, dark);
  px(ctx, ox + 7, oy + 13, 2, 2, dark);
  px(ctx, ox + 11, oy + 13, 2, 2, dark);
  // 目を向きに応じて配置。
  const ex = dir === 'left' ? 4 : dir === 'right' ? 8 : 5;
  const ey = dir === 'up' ? 5 : 6;
  px(ctx, ox + ex, oy + ey, 2, 2, PAL.eye);
  px(ctx, ox + ex + 4, oy + ey, 2, 2, PAL.eye);
}

/** ハート（フィールド上のドロップ用、8x8目安）。 */
export function drawHeartIcon(
  ctx: Ctx,
  x: number,
  y: number,
  kind: 'full' | 'half' | 'empty'
): void {
  const r = PAL.heart;
  const d = PAL.heartDark;
  const shape = (color: string, w: number) => {
    // 7x6 のハート。
    px(ctx, x + 1, y + 1, 2, 1, color);
    px(ctx, x + 4, y + 1, 2, 1, color);
    px(ctx, x, y + 2, Math.min(7, w), 2, color);
    px(ctx, x + 1, y + 4, Math.min(5, Math.max(0, w - 1)), 1, color);
    px(ctx, x + 2, y + 5, Math.min(3, Math.max(0, w - 2)), 1, color);
  };
  px(ctx, x, y, 7, 6, 'rgba(0,0,0,0)');
  if (kind === 'empty') {
    shape(d, 7);
  } else if (kind === 'half') {
    shape(d, 7);
    shape(r, 3);
  } else {
    shape(r, 7);
  }
}

/** フィールド上のハートドロップ。 */
export function drawHeartDrop(ctx: Ctx, ox: number, oy: number): void {
  drawHeartIcon(ctx, ox + 5, oy + 5, 'full');
}

/** ルピー（お金）。 */
export function drawRupee(ctx: Ctx, ox: number, oy: number): void {
  px(ctx, ox + 7, oy + 3, 2, 1, PAL.rupeeGreen);
  px(ctx, ox + 6, oy + 4, 4, 1, PAL.rupeeGreen);
  px(ctx, ox + 5, oy + 5, 6, 4, PAL.rupeeGreen);
  px(ctx, ox + 6, oy + 9, 4, 1, PAL.rupeeDark);
  px(ctx, ox + 7, oy + 10, 2, 1, PAL.rupeeDark);
  px(ctx, ox + 7, oy + 5, 1, 3, '#bdffd6');
}

/** 飛んでくる石（敵の投石、6x6目安）。 */
export function drawRockShot(ctx: Ctx, ox: number, oy: number): void {
  px(ctx, ox, oy + 1, 6, 4, PAL.rockDark);
  px(ctx, ox + 1, oy, 4, 5, PAL.rock);
  px(ctx, ox + 1, oy + 1, 2, 2, PAL.rockLight);
}

/** 矢（向きに応じて描画）。原点は弾の左上(6x6内)。 */
export function drawArrow(ctx: Ctx, ox: number, oy: number, dir: Dir): void {
  const shaft = PAL.trunk;
  const tip = PAL.rockLight;
  const cx = ox + 3;
  const cy = oy + 3;
  if (dir === 'left' || dir === 'right') {
    px(ctx, ox - 2, cy - 1, 10, 2, shaft);
    const hx = dir === 'right' ? ox + 7 : ox - 3;
    px(ctx, hx, cy - 1, 2, 2, tip);
  } else {
    px(ctx, cx - 1, oy - 2, 2, 10, shaft);
    const hy = dir === 'down' ? oy + 7 : oy - 3;
    px(ctx, cx - 1, hy, 2, 2, tip);
  }
}

/** 設置された爆弾（fuse 0..1 で点滅・点火表現）。 */
export function drawBomb(ctx: Ctx, ox: number, oy: number, fuseT: number): void {
  px(ctx, ox + 3, oy + 15, 10, 1, 'rgba(0,0,0,0.25)');
  const blink = fuseT > 0.6 && Math.floor(fuseT * 16) % 2 === 0;
  px(ctx, ox + 3, oy + 5, 10, 10, blink ? PAL.bombHi : PAL.bomb);
  px(ctx, ox + 4, oy + 4, 8, 2, blink ? PAL.bombHi : PAL.bomb);
  px(ctx, ox + 5, oy + 7, 2, 2, PAL.bombHi);
  // 導火線と火花。
  px(ctx, ox + 8, oy + 2, 1, 3, PAL.fuse);
  px(ctx, ox + 9, oy + 1, 2, 2, PAL.spark);
}

/** 爆発エフェクト。t は 0..1。中心(ox,oy)、半径方向に広がる。 */
export function drawExplosion(ctx: Ctx, ox: number, oy: number, t: number, radius: number): void {
  const r = radius * Math.sin(Math.min(1, t) * Math.PI);
  const colors = [PAL.flash, PAL.explosion, PAL.flowerYellow];
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + t * 3;
    const rr = r * (0.5 + 0.5 * ((i % 3) / 2));
    const x = ox + Math.cos(ang) * rr;
    const y = oy + Math.sin(ang) * rr;
    const s = 4 + (i % 3) * 2;
    px(ctx, x - s / 2, y - s / 2, s, s, colors[i % colors.length]);
  }
  px(ctx, ox - 3, oy - 3, 6, 6, PAL.flash);
}

/** 宝箱。 */
export function drawChest(ctx: Ctx, ox: number, oy: number, open: boolean): void {
  px(ctx, ox + 2, oy + 15, 12, 1, 'rgba(0,0,0,0.25)');
  px(ctx, ox + 2, oy + 7, 12, 7, PAL.chestWood);
  px(ctx, ox + 2, oy + 12, 12, 2, PAL.chestLid);
  if (open) {
    px(ctx, ox + 2, oy + 3, 12, 3, PAL.chestLid); // 開いた蓋
    px(ctx, ox + 4, oy + 8, 8, 4, '#1a1a28'); // 中の影
    px(ctx, ox + 7, oy + 9, 2, 2, PAL.chestGold);
  } else {
    px(ctx, ox + 2, oy + 4, 12, 4, PAL.chestLid);
    px(ctx, ox + 2, oy + 7, 12, 1, PAL.chestGold);
    px(ctx, ox + 7, oy + 6, 2, 3, PAL.chestGold); // 錠前
  }
}

/** 鍵アイコン（ドロップ・HUD兼用、9x9程度）。 */
export function drawKey(ctx: Ctx, ox: number, oy: number): void {
  px(ctx, ox + 3, oy + 2, 4, 4, PAL.key);
  px(ctx, ox + 4, oy + 3, 2, 2, PAL.keyDark);
  px(ctx, ox + 4, oy + 6, 2, 6, PAL.key);
  px(ctx, ox + 6, oy + 9, 3, 1, PAL.key);
  px(ctx, ox + 6, oy + 11, 2, 1, PAL.key);
}

/** 爆弾アイコン（HUD用）。 */
export function drawBombIcon(ctx: Ctx, ox: number, oy: number): void {
  px(ctx, ox + 1, oy + 4, 8, 7, PAL.bomb);
  px(ctx, ox + 2, oy + 3, 6, 2, PAL.bomb);
  px(ctx, ox + 2, oy + 5, 2, 2, PAL.bombHi);
  px(ctx, ox + 5, oy + 1, 1, 3, PAL.fuse);
  px(ctx, ox + 6, oy, 2, 2, PAL.spark);
}

/** 弓アイコン（HUD用）。 */
export function drawBowIcon(ctx: Ctx, ox: number, oy: number): void {
  px(ctx, ox + 2, oy + 1, 2, 10, PAL.trunk);
  px(ctx, ox + 1, oy + 2, 1, 8, PAL.chestGold);
  px(ctx, ox + 3, oy, 1, 12, PAL.rockLight); // 弦
  px(ctx, ox + 3, oy + 5, 6, 1, PAL.trunk); // 矢
  px(ctx, ox + 8, oy + 4, 2, 3, PAL.rockLight);
}

/** ダンジョンの床。 */
export function drawDungeonFloor(ctx: Ctx, gx: number, gy: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.dfloor);
  px(ctx, gx, gy, TILE, 1, PAL.dfloorDark);
  px(ctx, gx, gy, 1, TILE, PAL.dfloorDark);
  px(ctx, gx + 8, gy, 1, TILE, PAL.dfloorDark);
  px(ctx, gx, gy + 8, TILE, 1, PAL.dfloorDark);
}

/** ダンジョンの壁（ブロック）。 */
export function drawDungeonWall(ctx: Ctx, gx: number, gy: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.dwall);
  px(ctx, gx, gy, TILE, 2, PAL.dwallLight);
  px(ctx, gx, gy + TILE - 2, TILE, 2, PAL.dwallDark);
  px(ctx, gx + 7, gy, 2, TILE, PAL.dwallDark);
  px(ctx, gx, gy + 7, TILE, 1, PAL.dwallDark);
}

/** 爆破できるひび割れ壁。 */
export function drawCrackedWall(ctx: Ctx, gx: number, gy: number): void {
  drawDungeonWall(ctx, gx, gy);
  px(ctx, gx + 7, gy + 2, 1, 5, PAL.crack);
  px(ctx, gx + 5, gy + 5, 2, 1, PAL.crack);
  px(ctx, gx + 8, gy + 8, 1, 5, PAL.crack);
  px(ctx, gx + 9, gy + 11, 3, 1, PAL.crack);
}

/** 鍵付き扉（閉）。 */
export function drawLockedDoor(ctx: Ctx, gx: number, gy: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.dwallDark);
  px(ctx, gx + 2, gy + 1, 12, 14, PAL.chestLid);
  px(ctx, gx + 6, gy + 6, 4, 5, PAL.key);
  px(ctx, gx + 7, gy + 7, 2, 2, PAL.keyDark);
}

/** 洞窟/ダンジョン入口。 */
export function drawCave(ctx: Ctx, gx: number, gy: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.grass);
  px(ctx, gx + 1, gy + 2, 14, 13, PAL.rockDark);
  px(ctx, gx + 2, gy + 1, 12, 3, PAL.rock);
  px(ctx, gx + 5, gy + 6, 6, 9, '#0a0a14'); // 入口の闇
  px(ctx, gx + 3, gy + 5, 3, 2, PAL.rockLight);
}

/** 階段（ダンジョン→外/次階）。 */
export function drawStairs(ctx: Ctx, gx: number, gy: number): void {
  px(ctx, gx, gy, TILE, TILE, PAL.dfloorDark);
  for (let i = 0; i < 4; i++) {
    px(ctx, gx + 2, gy + 2 + i * 3, 12 - i * 2, 2, PAL.rockLight);
    px(ctx, gx + 2, gy + 4 + i * 3, 12 - i * 2, 1, PAL.rockDark);
  }
}
