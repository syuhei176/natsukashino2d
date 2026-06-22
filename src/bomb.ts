import { drawBomb, drawExplosion } from './gfx';
import type { Ctx } from './gfx';
import type { Rect } from './geom';

const FUSE_TIME = 1.5; // 秒
const BOOM_TIME = 0.4;
export const BOMB_DAMAGE = 3;
const RADIUS = 22; // 爆風半径(px)

export class Bomb {
  x: number;
  y: number;
  private fuse = FUSE_TIME;
  private boom = 0;
  exploded = false; // 爆発済み（ダメージ適用後）
  done = false;

  constructor(cx: number, cy: number) {
    this.x = cx;
    this.y = cy;
  }

  get exploding(): boolean {
    return this.boom > 0;
  }

  /** 爆発した瞬間に true を返す（1回だけ）。 */
  update(dt: number): boolean {
    if (this.boom > 0) {
      this.boom -= dt;
      if (this.boom <= 0) this.done = true;
      return false;
    }
    this.fuse -= dt;
    if (this.fuse <= 0 && !this.exploded) {
      this.exploded = true;
      this.boom = BOOM_TIME;
      return true;
    }
    return false;
  }

  /** 爆風の当たり矩形（中心±半径）。 */
  blastRect(): Rect {
    return { x: this.x - RADIUS, y: this.y - RADIUS, w: RADIUS * 2, h: RADIUS * 2 };
  }

  get radius(): number {
    return RADIUS;
  }

  draw(ctx: Ctx, offX: number, offY: number): void {
    if (this.boom > 0) {
      const t = 1 - this.boom / BOOM_TIME;
      drawExplosion(ctx, this.x + offX, this.y + offY, t, RADIUS);
    } else {
      const fuseT = 1 - this.fuse / FUSE_TIME;
      drawBomb(ctx, this.x - 8 + offX, this.y - 8 + offY, fuseT);
    }
  }
}
