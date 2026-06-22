import { TILE } from './constants';
import type { Dir } from './constants';
import { drawOctorok, drawSlime } from './gfx';
import type { Ctx } from './gfx';
import type { Rect } from './geom';
import { World } from './world';
import type { EnemyKind } from './world';
import type { Player } from './player';

const E_W = 12;
const E_H = 12;
const HIT_FLASH = 0.18;
const HIT_INVINCIBLE = 0.25;
const KNOCK_SPEED = 150;
const KNOCK_TIME = 0.16;

interface Stats {
  hp: number;
  speed: number;
  touchDamage: number; // 半ハート単位
}
const STATS: Record<EnemyKind, Stats> = {
  slime: { hp: 2, speed: 60, touchDamage: 1 },
  octorok: { hp: 2, speed: 46, touchDamage: 2 },
};

export class Enemy {
  x: number;
  y: number;
  readonly w = E_W;
  readonly h = E_H;
  readonly kind: EnemyKind;
  hp: number;
  dead = false;
  dir: Dir = 'down';

  private speed: number;
  private touchDamage: number;
  private flashTimer = 0;
  private invincibleTimer = 0;
  private knockTimer = 0;
  private knockX = 0;
  private knockY = 0;

  // 行動タイマー
  private actionTimer = 0;
  private hopProgress = 0; // スライム用 0..1
  private hopping = false;
  private moveX = 0;
  private moveY = 0;
  private shootTimer = 1.5 + Math.random() * 2; // オクトロックの投石間隔

  constructor(kind: EnemyKind, tx: number, ty: number) {
    this.kind = kind;
    this.x = tx * TILE + (TILE - E_W) / 2;
    this.y = ty * TILE + (TILE - E_H) / 2;
    const s = STATS[kind];
    this.hp = s.hp;
    this.speed = s.speed;
    this.touchDamage = s.touchDamage;
    this.actionTimer = 0.3 + Math.random() * 0.6;
  }

  get flash(): boolean {
    return this.flashTimer > 0;
  }

  rect(): Rect {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  center(): { x: number; y: number } {
    return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
  }

  update(
    dt: number,
    player: Player,
    tiles: number[][],
    onShoot?: (cx: number, cy: number, dir: Dir) => void
  ): void {
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;

    if (this.knockTimer > 0) {
      this.knockTimer -= dt;
      this.moveAxis(this.knockX * dt, 0, tiles);
      this.moveAxis(0, this.knockY * dt, tiles);
      return;
    }

    if (this.kind === 'slime') this.updateSlime(dt, player, tiles);
    else this.updateOctorok(dt, tiles, onShoot);
  }

  private updateSlime(dt: number, player: Player, tiles: number[][]): void {
    this.actionTimer -= dt;
    if (this.hopping) {
      this.hopProgress += dt / 0.45;
      if (this.hopProgress >= 1) {
        this.hopping = false;
        this.hopProgress = 0;
        this.actionTimer = 0.4 + Math.random() * 0.5;
      } else {
        this.moveAxis(this.moveX * this.speed * dt, 0, tiles);
        this.moveAxis(0, this.moveY * this.speed * dt, tiles);
      }
      return;
    }
    if (this.actionTimer <= 0) {
      // プレイヤー方向へ、ややランダムに跳ねる。
      const c = this.center();
      const pc = player.center();
      const ang = Math.atan2(pc.y - c.y, pc.x - c.x) + (Math.random() - 0.5) * 1.2;
      this.moveX = Math.cos(ang);
      this.moveY = Math.sin(ang);
      this.hopping = true;
      this.hopProgress = 0;
    }
  }

  private updateOctorok(
    dt: number,
    tiles: number[][],
    onShoot?: (cx: number, cy: number, dir: Dir) => void
  ): void {
    this.actionTimer -= dt;
    if (this.actionTimer <= 0 || (this.moveX === 0 && this.moveY === 0)) {
      this.pickDirection();
    }
    const beforeX = this.x;
    const beforeY = this.y;
    this.moveAxis(this.moveX * this.speed * dt, 0, tiles);
    this.moveAxis(0, this.moveY * this.speed * dt, tiles);
    // 壁にぶつかって進めなければ方向転換。
    if (this.x === beforeX && this.y === beforeY) this.pickDirection();

    // 一定間隔で向いている方向へ投石。
    this.shootTimer -= dt;
    if (this.shootTimer <= 0 && onShoot) {
      const c = this.center();
      onShoot(c.x, c.y, this.dir);
      this.shootTimer = 1.8 + Math.random() * 2;
    }
  }

  private pickDirection(): void {
    const dirs: Array<[number, number, Dir]> = [
      [1, 0, 'right'],
      [-1, 0, 'left'],
      [0, 1, 'down'],
      [0, -1, 'up'],
    ];
    const [mx, my, d] = dirs[Math.floor(Math.random() * dirs.length)];
    this.moveX = mx;
    this.moveY = my;
    this.dir = d;
    this.actionTimer = 0.7 + Math.random() * 1.0;
  }

  private moveAxis(dx: number, dy: number, tiles: number[][]): void {
    if (dx === 0 && dy === 0) return;
    const nx = this.x + dx;
    const ny = this.y + dy;
    if (!World.rectHitsSolid(tiles, nx, ny, this.w, this.h)) {
      this.x = nx;
      this.y = ny;
    }
  }

  /** 剣ヒット。撃破したら true。 */
  takeHit(damage: number, from: { x: number; y: number }): boolean {
    if (this.invincibleTimer > 0 || this.dead) return false;
    this.hp -= damage;
    this.flashTimer = HIT_FLASH;
    this.invincibleTimer = HIT_INVINCIBLE;
    const c = this.center();
    const ang = Math.atan2(c.y - from.y, c.x - from.x);
    this.knockX = Math.cos(ang) * KNOCK_SPEED;
    this.knockY = Math.sin(ang) * KNOCK_SPEED;
    this.knockTimer = KNOCK_TIME;
    if (this.hp <= 0) {
      this.dead = true;
      return true;
    }
    return false;
  }

  contactDamage(): number {
    return this.touchDamage;
  }

  draw(ctx: Ctx, offX: number, offY: number): void {
    const ox = this.x - 2 + offX;
    const oy = this.y - 4 + offY;
    if (this.kind === 'slime') {
      const bob = this.hopping ? this.hopProgress : 0;
      drawSlime(ctx, ox, oy, bob, this.flash);
    } else {
      drawOctorok(ctx, ox, oy, this.dir, this.flash);
    }
  }
}
