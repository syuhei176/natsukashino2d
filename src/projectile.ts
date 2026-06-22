import type { Dir } from './constants';
import { DIR_VEC } from './constants';
import { drawArrow, drawRockShot } from './gfx';
import type { Ctx } from './gfx';
import type { Rect } from './geom';
import { World } from './world';

export type ProjectileOwner = 'enemy' | 'player';
export type ProjectileKind = 'rock' | 'arrow';

const SPEED: Record<ProjectileKind, number> = { rock: 88, arrow: 180 };
const SIZE = 6;

export class Projectile {
  x: number;
  y: number;
  private vx: number;
  private vy: number;
  readonly owner: ProjectileOwner;
  readonly kind: ProjectileKind;
  readonly dir: Dir;
  readonly damage: number;
  alive = true;
  private life = 2.2; // 秒

  constructor(
    x: number,
    y: number,
    dir: Dir,
    owner: ProjectileOwner,
    kind: ProjectileKind,
    damage: number
  ) {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.owner = owner;
    this.kind = kind;
    this.damage = damage;
    const v = DIR_VEC[dir];
    this.vx = v.x * SPEED[kind];
    this.vy = v.y * SPEED[kind];
  }

  rect(): Rect {
    return { x: this.x, y: this.y, w: SIZE, h: SIZE };
  }

  update(dt: number, tiles: number[][]): void {
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // 壁に当たったら消滅。
    if (World.rectHitsSolid(tiles, this.x, this.y, SIZE, SIZE)) this.alive = false;
  }

  draw(ctx: Ctx, offX: number, offY: number): void {
    const ox = this.x + offX;
    const oy = this.y + offY;
    if (this.kind === 'arrow') drawArrow(ctx, ox, oy, this.dir);
    else drawRockShot(ctx, ox, oy);
  }
}
