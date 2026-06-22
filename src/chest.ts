import { TILE } from './constants';
import { drawChest } from './gfx';
import type { Ctx } from './gfx';
import type { Rect } from './geom';
import type { ChestItem } from './world';

export class Chest {
  readonly x: number;
  readonly y: number;
  readonly item: ChestItem;
  open = false;

  constructor(tx: number, ty: number, item: ChestItem) {
    this.x = tx * TILE;
    this.y = ty * TILE;
    this.item = item;
  }

  rect(): Rect {
    return { x: this.x, y: this.y, w: TILE, h: TILE };
  }

  draw(ctx: Ctx, offX: number, offY: number): void {
    drawChest(ctx, this.x + offX, this.y + offY, this.open);
  }
}
