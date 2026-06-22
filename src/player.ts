import { DIR_VEC, TILE } from './constants';
import type { Dir } from './constants';
import { drawHero, drawSword } from './gfx';
import type { Ctx } from './gfx';
import type { Input } from './input';
import { World } from './world';
import type { Rect } from './geom';

const SPEED = 78; // px/sec
const HERO_W = 12;
const HERO_H = 12;
const ATTACK_DURATION = 0.2; // 秒
const ATTACK_REACH = 14; // 剣の届く長さ(px)
const ATTACK_THICK = 12;
const INVINCIBLE_TIME = 1.0; // 被弾後の無敵秒数
const KNOCKBACK_SPEED = 130;
const KNOCKBACK_TIME = 0.18;
export const MAX_HEALTH = 6; // 半ハート単位（=3ハート）

export type SubItem = 'bomb' | 'bow';

export class Player {
  x: number;
  y: number;
  readonly w = HERO_W;
  readonly h = HERO_H;
  dir: Dir = 'down';
  health = MAX_HEALTH;
  rupees = 0;
  alive = true;

  // インベントリ
  bombs = 0;
  arrows = 0;
  keys = 0;
  hasBow = false;
  hasBombBag = false;
  hasTriforce = false;
  equipped: SubItem | null = null;

  private attackTimer = 0;
  private invincibleTimer = 0;
  private knockTimer = 0;
  private knockX = 0;
  private knockY = 0;
  private walkAnim = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  get attacking(): boolean {
    return this.attackTimer > 0;
  }

  get invincible(): boolean {
    return this.invincibleTimer > 0;
  }

  /** 被弾点滅の表示可否（trueの瞬間は描画しない）。 */
  private get flashHidden(): boolean {
    return this.invincibleTimer > 0 && Math.floor(this.invincibleTimer * 12) % 2 === 0;
  }

  center(): { x: number; y: number } {
    return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
  }

  rect(): Rect {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  update(dt: number, input: Input, tiles: number[][]): void {
    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;

    // 攻撃開始（ノックバック・攻撃中は不可）。
    if (input.attackPressed() && this.attackTimer <= 0 && this.knockTimer <= 0) {
      this.attackTimer = ATTACK_DURATION;
    }

    if (this.knockTimer > 0) {
      this.knockTimer -= dt;
      this.moveAxis(this.knockX * dt, 0, tiles);
      this.moveAxis(0, this.knockY * dt, tiles);
      return;
    }

    // 攻撃中は足を止める（クラシックな挙動）。
    if (this.attackTimer > 0) return;

    const mv = input.moveDir();
    const face = input.facing();
    if (face) this.dir = face;

    let dx = mv.x;
    let dy = mv.y;
    if (dx !== 0 && dy !== 0) {
      // 斜め移動の正規化。
      const inv = 1 / Math.sqrt(2);
      dx *= inv;
      dy *= inv;
    }
    if (dx !== 0 || dy !== 0) {
      this.moveAxis(dx * SPEED * dt, 0, tiles);
      this.moveAxis(0, dy * SPEED * dt, tiles);
      this.walkAnim += dt * 8;
    } else {
      this.walkAnim = 0;
    }
  }

  /** X か Y のどちらか一方だけ動かして壁で止める（壁ずり用）。 */
  private moveAxis(dx: number, dy: number, tiles: number[][]): void {
    if (dx === 0 && dy === 0) return;
    const nx = this.x + dx;
    const ny = this.y + dy;
    if (!World.rectHitsSolid(tiles, nx, ny, this.w, this.h)) {
      this.x = nx;
      this.y = ny;
    }
  }

  /** 攻撃中に有効な剣の当たり判定（無効時はnull）。 */
  attackHitbox(): Rect | null {
    if (this.attackTimer <= 0) return null;
    const progress = 1 - this.attackTimer / ATTACK_DURATION;
    if (progress < 0.1 || progress > 0.75) return null;
    const c = this.center();
    const v = DIR_VEC[this.dir];
    if (v.x !== 0) {
      const x = v.x > 0 ? c.x : c.x - ATTACK_REACH;
      return { x, y: c.y - ATTACK_THICK / 2, w: ATTACK_REACH, h: ATTACK_THICK };
    }
    const y = v.y > 0 ? c.y : c.y - ATTACK_REACH;
    return { x: c.x - ATTACK_THICK / 2, y, w: ATTACK_THICK, h: ATTACK_REACH };
  }

  /** ダメージを受ける。fromは加害者の中心座標（ノックバック方向算出用）。 */
  hit(amount: number, from: { x: number; y: number }): void {
    if (this.invincibleTimer > 0 || !this.alive) return;
    this.health = Math.max(0, this.health - amount);
    this.invincibleTimer = INVINCIBLE_TIME;
    const c = this.center();
    const ang = Math.atan2(c.y - from.y, c.x - from.x);
    this.knockX = Math.cos(ang) * KNOCKBACK_SPEED;
    this.knockY = Math.sin(ang) * KNOCKBACK_SPEED;
    this.knockTimer = KNOCKBACK_TIME;
    if (this.health <= 0) this.alive = false;
  }

  heal(amount: number): void {
    this.health = Math.min(MAX_HEALTH, this.health + amount);
  }

  /** 向いている先の隣接タイル座標（扉の解錠判定用）。 */
  frontTile(): { tx: number; ty: number } {
    const c = this.center();
    const v = DIR_VEC[this.dir];
    return {
      tx: Math.floor((c.x + v.x * (this.w / 2 + 2)) / TILE),
      ty: Math.floor((c.y + v.y * (this.h / 2 + 2)) / TILE),
    };
  }

  /** 所持しているサブアイテムを循環で切り替える。 */
  cycleEquip(): void {
    const owned: SubItem[] = [];
    if (this.hasBombBag) owned.push('bomb');
    if (this.hasBow) owned.push('bow');
    if (owned.length === 0) return;
    const idx = this.equipped ? owned.indexOf(this.equipped) : -1;
    this.equipped = owned[(idx + 1) % owned.length];
  }

  /** 画面オフセット(offX, offY)を加味して描画する。 */
  draw(ctx: Ctx, offX: number, offY: number): void {
    const ox = this.x - 2 + offX;
    const oy = this.y - 4 + offY;
    const frame = Math.floor(this.walkAnim) % 2;
    drawHero(ctx, ox, oy, this.dir, frame, this.flashHidden);
    if (this.attacking && !this.flashHidden) {
      const progress = 1 - this.attackTimer / ATTACK_DURATION;
      drawSword(ctx, ox, oy, this.dir, progress);
    }
  }
}
