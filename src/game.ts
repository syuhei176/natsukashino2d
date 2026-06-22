import { CANVAS_H, CANVAS_W, COLS, HUD_H, ROWS, SCALE, TILE, VIEW_H, VIEW_W } from './constants';
import type { Dir } from './constants';
import { BOMB_DAMAGE, Bomb } from './bomb';
import { Chest } from './chest';
import { Enemy } from './enemy';
import {
  PAL,
  drawBombIcon,
  drawBowIcon,
  drawCave,
  drawCrackedWall,
  drawDungeonFloor,
  drawDungeonWall,
  drawFlower,
  drawGrass,
  drawHeartDrop,
  drawHeartIcon,
  drawKey,
  drawLockedDoor,
  drawRock,
  drawRupee,
  drawSand,
  drawStairs,
  drawTree,
  drawWater,
} from './gfx';
import type { Ctx } from './gfx';
import { rectsOverlap } from './geom';
import { Input } from './input';
import { Overworld } from './overworld';
import { MAX_HEALTH, Player } from './player';
import { Projectile } from './projectile';
import { Sound } from './sound';
import { DUNGEON_ENTRANCE, Tile, World } from './world';
import type { RoomData } from './world';

const SWORD_DAMAGE = 1;
const ARROW_DAMAGE = 2;
const ROCK_DAMAGE = 2;
const TRANSITION_TIME = 0.45;
const WARP_FLASH = 0.32;
const WARP_COOLDOWN = 0.5;

type State = 'title' | 'play' | 'transition' | 'dead' | 'win';
type Layer = 'overworld' | 'dungeon';
type PickupType = 'heart' | 'rupee';

interface Pickup {
  type: PickupType;
  x: number;
  y: number;
  life: number;
}

interface Transition {
  dir: Dir;
  from: number[][];
  to: number[][];
  toCol: number;
  toRow: number;
  p: number;
  px0: number;
  py0: number;
  ex: number;
  ey: number;
}

interface ReturnPoint {
  col: number;
  row: number;
  tx: number;
  ty: number;
}

export class Game {
  private ctx: Ctx;
  private input = new Input();
  private world = new World();
  private overworld = new Overworld(1);
  private sound = new Sound();

  private state: State = 'title';
  private layer: Layer = 'overworld';
  private seed = 1;
  private col = 0;
  private row = 0;
  private tiles: number[][];
  private player: Player;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private bombs: Bomb[] = [];
  private chests: Chest[] = [];
  private pickups: Pickup[] = [];
  private cleared = new Set<string>();
  private openedChests = new Set<string>();
  private transition: Transition | null = null;
  private returnPoint: ReturnPoint | null = null;
  private flashTimer = 0;
  private warpCooldown = 0;

  private time = 0;
  private last = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    canvas.style.width = `${CANVAS_W * SCALE}px`;
    canvas.style.height = `${CANVAS_H * SCALE}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;

    this.tiles = this.overworld.getChunk(0, 0).tiles;
    this.player = new Player(VIEW_W / 2 - 6, VIEW_H / 2 - 6);
  }

  start(): void {
    requestAnimationFrame((t) => this.loop(t));
  }

  private loop(now: number): void {
    if (this.last === 0) this.last = now;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.frame(dt);
    requestAnimationFrame((t) => this.loop(t));
  }

  private frame(dt: number): void {
    this.time += dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.warpCooldown > 0) this.warpCooldown -= dt;
    this.update(dt);
    this.render();
    this.input.endFrame();
  }

  /** テスト/検証用フック（ヘッドレスでrAFが止まるため手動ステップ実行）。 */
  debugStep(frames: number, dt = 1 / 60): void {
    for (let i = 0; i < frames; i++) this.frame(dt);
  }

  private newGame(): void {
    this.sound.resume();
    this.seed = (Math.floor(Math.random() * 0xffffffff) || 1) >>> 0;
    this.overworld.reset(this.seed);
    this.world.reset();
    this.cleared.clear();
    this.openedChests.clear();
    this.layer = 'overworld';
    this.col = 0;
    this.row = 0;
    this.returnPoint = null;
    this.warpCooldown = 0;
    this.tiles = this.getRoomData(0, 0).tiles;
    const spot = Overworld.findWalkable(this.tiles, Math.floor(COLS / 2), Math.floor(ROWS / 2));
    this.player = new Player(spot.tx * TILE + 2, spot.ty * TILE + 2);
    this.enterRoom();
    this.state = 'play';
    this.sound.startBgm();
  }

  private getRoomData(col: number, row: number): RoomData {
    return this.layer === 'overworld'
      ? this.overworld.getChunk(col, row)
      : this.world.getRoom(col, row);
  }

  private hasNeighbor(col: number, row: number): boolean {
    return this.layer === 'overworld' ? true : this.world.has(col, row);
  }

  /** 現在の部屋の敵・宝箱を読み込み、その場限りのエンティティを初期化する。 */
  private enterRoom(): void {
    const room = this.getRoomData(this.col, this.row);
    const key = `${this.layer},${this.col},${this.row}`;
    // 地上は毎回（決定論的に）湧く。ダンジョンは一度倒したら湧かない。
    const spawn = this.layer === 'overworld' || !this.cleared.has(key);
    this.enemies = spawn ? room.spawns.map((s) => new Enemy(s.kind, s.tx, s.ty)) : [];
    this.chests = room.chests.map((c) => {
      const chest = new Chest(c.tx, c.ty, c.item);
      if (this.openedChests.has(`${key},${c.tx},${c.ty}`)) chest.open = true;
      return chest;
    });
    this.projectiles = [];
    this.bombs = [];
    this.pickups = [];
  }

  private update(dt: number): void {
    if (this.input.mutePressed()) this.sound.toggleMute();
    switch (this.state) {
      case 'title':
        if (this.input.startPressed()) this.newGame();
        return;
      case 'dead':
      case 'win':
        if (this.input.restartPressed() || this.input.attackPressed()) this.newGame();
        return;
      case 'transition':
        this.updateTransition(dt);
        return;
      case 'play':
        this.updatePlay(dt);
        return;
    }
  }

  private updateTransition(dt: number): void {
    const tr = this.transition;
    if (!tr) return;
    tr.p += dt / TRANSITION_TIME;
    if (tr.p >= 1) {
      this.col = tr.toCol;
      this.row = tr.toRow;
      this.tiles = tr.to;
      this.player.x = tr.ex;
      this.player.y = tr.ey;
      this.enterRoom();
      this.transition = null;
      this.state = 'play';
    }
  }

  private updatePlay(dt: number): void {
    if (this.input.restartPressed()) {
      this.newGame();
      return;
    }
    if (this.input.switchPressed()) this.player.cycleEquip();
    if (this.input.subAttackPressed()) this.useSubItem();

    this.player.update(dt, this.input, this.tiles);

    const hb = this.player.attackHitbox();
    if (hb) {
      const pc = this.player.center();
      for (const e of this.enemies) {
        if (!e.dead && rectsOverlap(hb, e.rect())) {
          this.sound.enemyHit();
          if (e.takeHit(SWORD_DAMAGE, pc)) this.onEnemyKilled(e);
        }
      }
    }

    for (const e of this.enemies) {
      if (e.dead) continue;
      e.update(dt, this.player, this.tiles, (cx, cy, dir) => this.spawnRock(cx, cy, dir));
      if (!this.player.invincible && rectsOverlap(this.player.rect(), e.rect())) {
        this.player.hit(e.contactDamage(), e.center());
        this.sound.hurt();
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    this.updateProjectiles(dt);
    this.updateBombs(dt);
    this.updateChests();
    this.tryUnlockDoor();
    this.updatePickups(dt);
    this.checkRoomCleared();

    if (this.player.hasEmblem) {
      this.sound.stopBgm();
      this.state = 'win';
      return;
    }
    if (!this.player.alive) {
      this.sound.stopBgm();
      this.sound.die();
      this.state = 'dead';
      return;
    }

    this.checkWarp();
    this.checkRoomExit();
  }

  private useSubItem(): void {
    const p = this.player;
    if (p.equipped === 'bow' && p.arrows > 0 && !p.attacking) {
      p.arrows--;
      const c = p.center();
      this.projectiles.push(
        new Projectile(c.x - 3, c.y - 3, p.dir, 'player', 'arrow', ARROW_DAMAGE)
      );
      this.sound.arrow();
    } else if (
      p.equipped === 'bomb' &&
      p.bombs > 0 &&
      this.bombs.filter((b) => !b.done).length < 2
    ) {
      p.bombs--;
      const c = p.center();
      this.bombs.push(new Bomb(c.x, c.y));
    }
  }

  private spawnRock(cx: number, cy: number, dir: Dir): void {
    this.projectiles.push(new Projectile(cx - 3, cy - 3, dir, 'enemy', 'rock', ROCK_DAMAGE));
  }

  private updateProjectiles(dt: number): void {
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      pr.update(dt, this.tiles);
      if (!pr.alive) continue;
      if (pr.owner === 'enemy') {
        if (!this.player.invincible && rectsOverlap(pr.rect(), this.player.rect())) {
          this.player.hit(pr.damage, { x: pr.x, y: pr.y });
          this.sound.hurt();
          pr.alive = false;
        }
      } else {
        for (const e of this.enemies) {
          if (!e.dead && rectsOverlap(pr.rect(), e.rect())) {
            this.sound.enemyHit();
            if (e.takeHit(pr.damage, { x: pr.x, y: pr.y })) this.onEnemyKilled(e);
            pr.alive = false;
            break;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => pr.alive);
  }

  private updateBombs(dt: number): void {
    for (const b of this.bombs) {
      if (b.update(dt)) this.explode(b);
    }
    this.bombs = this.bombs.filter((b) => !b.done);
  }

  private explode(b: Bomb): void {
    this.sound.bomb();
    const blast = b.blastRect();
    const center = { x: b.x, y: b.y };
    for (const e of this.enemies) {
      if (!e.dead && rectsOverlap(blast, e.rect())) {
        if (e.takeHit(BOMB_DAMAGE, center)) this.onEnemyKilled(e);
      }
    }
    if (!this.player.invincible && rectsOverlap(blast, this.player.rect())) {
      this.player.hit(1, center);
      this.sound.hurt();
    }
    let broke = false;
    const tx0 = Math.floor(blast.x / TILE);
    const tx1 = Math.floor((blast.x + blast.w) / TILE);
    const ty0 = Math.floor(blast.y / TILE);
    const ty1 = Math.floor((blast.y + blast.h) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (ty >= 0 && ty < this.tiles.length && tx >= 0 && tx < this.tiles[ty].length) {
          if (this.tiles[ty][tx] === Tile.CRACK) {
            this.tiles[ty][tx] = Tile.DFLOOR;
            broke = true;
          }
        }
      }
    }
    if (broke) this.sound.secret();
  }

  private updateChests(): void {
    const pr = this.player.rect();
    for (const chest of this.chests) {
      if (chest.open || !rectsOverlap(pr, chest.rect())) continue;
      chest.open = true;
      this.openedChests.add(
        `${this.layer},${this.col},${this.row},${chest.x / TILE},${chest.y / TILE}`
      );
      this.grantChest(chest.item);
    }
  }

  private grantChest(item: Chest['item']): void {
    const p = this.player;
    if (item === 'bombs') {
      p.hasBombBag = true;
      p.bombs += 6;
      p.equipped ??= 'bomb';
      this.sound.chest();
    } else if (item === 'bow') {
      p.hasBow = true;
      p.arrows += 12;
      p.equipped ??= 'bow';
      this.sound.chest();
    } else if (item === 'key') {
      p.keys += 1;
      this.sound.chest();
    } else {
      p.hasEmblem = true; // 勇者の証 → クリア
    }
  }

  /** 向いている先が鍵付き扉なら、鍵を消費して開ける。 */
  private tryUnlockDoor(): void {
    if (this.player.keys <= 0) return;
    const { tx, ty } = this.player.frontTile();
    if (ty < 0 || ty >= this.tiles.length || tx < 0 || tx >= this.tiles[0].length) return;
    if (this.tiles[ty][tx] !== Tile.LOCK) return;
    this.player.keys--;
    for (let y = 0; y < this.tiles.length; y++) {
      for (let x = 0; x < this.tiles[y].length; x++) {
        if (this.tiles[y][x] === Tile.LOCK) this.tiles[y][x] = Tile.DFLOOR;
      }
    }
    this.sound.door();
  }

  private updatePickups(dt: number): void {
    const pr = this.player.rect();
    for (const p of this.pickups) {
      p.life -= dt;
      if (p.life > 0 && rectsOverlap(pr, { x: p.x + 3, y: p.y + 3, w: 10, h: 10 })) {
        if (p.type === 'heart') {
          this.player.heal(2);
          this.sound.pickup();
        } else {
          this.player.rupees += 1;
          this.sound.rupee();
        }
        p.life = 0;
      }
    }
    this.pickups = this.pickups.filter((p) => p.life > 0);
  }

  private onEnemyKilled(e: Enemy): void {
    this.sound.enemyDie();
    const roll = Math.random();
    const c = e.center();
    if (roll < 0.32) {
      this.pickups.push({ type: 'heart', x: c.x - 8, y: c.y - 8, life: 8 });
    } else if (roll < 0.62) {
      this.pickups.push({ type: 'rupee', x: c.x - 8, y: c.y - 8, life: 8 });
    }
  }

  /** ダンジョンの部屋を初制覇したら報酬ハート。地上（無限）は対象外。 */
  private checkRoomCleared(): void {
    if (this.layer !== 'dungeon') return;
    const key = `${this.layer},${this.col},${this.row}`;
    if (this.cleared.has(key)) return;
    const room = this.world.getRoom(this.col, this.row);
    if (room.spawns.length > 0 && this.enemies.length === 0) {
      this.cleared.add(key);
      this.pickups.push({ type: 'heart', x: VIEW_W / 2 - 8, y: VIEW_H / 2 - 8, life: 12 });
    }
  }

  private placePlayerAtTile(tx: number, ty: number): void {
    this.player.x = tx * TILE + (TILE - this.player.w) / 2;
    this.player.y = ty * TILE + (TILE - this.player.h) / 2;
  }

  /** 洞窟（地上→ダンジョン）／階段（ダンジョン→地上）のワープ。 */
  private checkWarp(): void {
    if (this.warpCooldown > 0) return;
    const c = this.player.center();
    const tx = Math.floor(c.x / TILE);
    const ty = Math.floor(c.y / TILE);
    const t = this.tiles[ty]?.[tx];

    if (this.layer === 'overworld' && t === Tile.CAVE) {
      this.returnPoint = { col: this.col, row: this.row, tx, ty };
      this.layer = 'dungeon';
      this.col = DUNGEON_ENTRANCE.col;
      this.row = DUNGEON_ENTRANCE.row;
      this.tiles = this.getRoomData(this.col, this.row).tiles;
      this.placePlayerAtTile(DUNGEON_ENTRANCE.tx, DUNGEON_ENTRANCE.ty);
      this.afterWarp();
    } else if (this.layer === 'dungeon' && t === Tile.STAIRS) {
      const rp = this.returnPoint ?? { col: 0, row: 0, tx: 8, ty: 5 };
      this.layer = 'overworld';
      this.col = rp.col;
      this.row = rp.row;
      this.tiles = this.getRoomData(this.col, this.row).tiles;
      const spot = Overworld.findWalkable(this.tiles, rp.tx, rp.ty);
      this.placePlayerAtTile(spot.tx, spot.ty);
      this.afterWarp();
    }
  }

  private afterWarp(): void {
    this.enterRoom();
    this.flashTimer = WARP_FLASH;
    this.warpCooldown = WARP_COOLDOWN;
    this.sound.door();
  }

  private checkRoomExit(): void {
    const mv = this.input.moveDir();
    const p = this.player;
    if (mv.x > 0 && p.x + p.w >= VIEW_W - 1 && this.hasNeighbor(this.col + 1, this.row)) {
      this.beginTransition('right');
    } else if (mv.x < 0 && p.x <= 1 && this.hasNeighbor(this.col - 1, this.row)) {
      this.beginTransition('left');
    } else if (mv.y > 0 && p.y + p.h >= VIEW_H - 1 && this.hasNeighbor(this.col, this.row + 1)) {
      this.beginTransition('down');
    } else if (mv.y < 0 && p.y <= 1 && this.hasNeighbor(this.col, this.row - 1)) {
      this.beginTransition('up');
    }
  }

  private beginTransition(dir: Dir): void {
    const p = this.player;
    let toCol = this.col;
    let toRow = this.row;
    let ex = p.x;
    let ey = p.y;
    if (dir === 'right') {
      toCol++;
      ex = 1;
    } else if (dir === 'left') {
      toCol--;
      ex = VIEW_W - p.w - 1;
    } else if (dir === 'down') {
      toRow++;
      ey = 1;
    } else {
      toRow--;
      ey = VIEW_H - p.h - 1;
    }
    p.dir = dir;
    this.transition = {
      dir,
      from: this.tiles,
      to: this.getRoomData(toCol, toRow).tiles,
      toCol,
      toRow,
      p: 0,
      px0: p.x,
      py0: p.y,
      ex,
      ey,
    };
    this.state = 'transition';
  }

  // ---- 描画 ----
  private render(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (this.state === 'title') {
      this.drawTitle();
      return;
    }

    if (this.state === 'transition' && this.transition) {
      this.drawTransition();
    } else {
      this.drawRoom(this.tiles, 0, HUD_H);
      for (const chest of this.chests) chest.draw(ctx, 0, HUD_H);
      this.drawPickups(0, HUD_H);
      for (const e of this.enemies) e.draw(ctx, 0, HUD_H);
      for (const pr of this.projectiles) pr.draw(ctx, 0, HUD_H);
      this.player.draw(ctx, 0, HUD_H);
      for (const b of this.bombs) b.draw(ctx, 0, HUD_H);
    }

    if (this.flashTimer > 0) {
      ctx.fillStyle = `rgba(0,0,0,${(this.flashTimer / WARP_FLASH) * 0.85})`;
      ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H);
    }

    this.drawHud();

    if (this.state === 'dead') this.drawOverlay('YOU DIED', '#ff6b6b', 'Rキー / Zキーでリトライ');
    if (this.state === 'win')
      this.drawOverlay(
        'QUEST COMPLETE!',
        '#ffe066',
        `勇者の証を手にした！ ルピー: ${this.player.rupees}`
      );
  }

  private drawTransition(): void {
    const tr = this.transition!;
    const p = tr.p;
    let fromX = 0;
    let fromY = HUD_H;
    let toX = 0;
    let toY = HUD_H;
    if (tr.dir === 'right') {
      fromX = -p * VIEW_W;
      toX = (1 - p) * VIEW_W;
    } else if (tr.dir === 'left') {
      fromX = p * VIEW_W;
      toX = -(1 - p) * VIEW_W;
    } else if (tr.dir === 'down') {
      fromY = HUD_H - p * VIEW_H;
      toY = HUD_H + (1 - p) * VIEW_H;
    } else {
      fromY = HUD_H + p * VIEW_H;
      toY = HUD_H - (1 - p) * VIEW_H;
    }
    this.drawRoom(tr.from, fromX, fromY);
    this.drawRoom(tr.to, toX, toY);
    const sx = tr.px0 + (tr.ex - tr.px0) * p;
    const sy = tr.py0 + (tr.ey - tr.py0) * p;
    this.player.draw(this.ctx, sx - this.player.x, sy - this.player.y + HUD_H);
  }

  private drawRoom(tiles: number[][], offX: number, offY: number): void {
    const ctx = this.ctx;
    for (let ty = 0; ty < tiles.length; ty++) {
      for (let tx = 0; tx < tiles[ty].length; tx++) {
        const gx = tx * TILE + offX;
        const gy = ty * TILE + offY;
        switch (tiles[ty][tx]) {
          case Tile.TREE:
            drawTree(ctx, gx, gy);
            break;
          case Tile.ROCK:
            drawRock(ctx, gx, gy);
            break;
          case Tile.WATER:
            drawWater(ctx, gx, gy, this.time * 60, tx);
            break;
          case Tile.SAND:
            drawSand(ctx, gx, gy, tx, ty);
            break;
          case Tile.FLOWER:
            drawFlower(ctx, gx, gy, tx, ty);
            break;
          case Tile.DWALL:
            drawDungeonWall(ctx, gx, gy);
            break;
          case Tile.DFLOOR:
          case Tile.FLOOR:
            drawDungeonFloor(ctx, gx, gy);
            break;
          case Tile.CRACK:
            drawCrackedWall(ctx, gx, gy);
            break;
          case Tile.LOCK:
            drawLockedDoor(ctx, gx, gy);
            break;
          case Tile.CAVE:
            drawCave(ctx, gx, gy);
            break;
          case Tile.STAIRS:
            drawStairs(ctx, gx, gy);
            break;
          default:
            drawGrass(ctx, gx, gy, tx, ty);
        }
      }
    }
  }

  private drawPickups(offX: number, offY: number): void {
    const ctx = this.ctx;
    for (const p of this.pickups) {
      if (p.life < 2 && Math.floor(p.life * 8) % 2 === 0) continue;
      const bob = Math.sin(this.time * 6 + p.x) * 1.5;
      const ox = p.x + offX;
      const oy = p.y + offY + bob;
      if (p.type === 'heart') drawHeartDrop(ctx, ox, oy);
      else drawRupee(ctx, ox, oy);
    }
  }

  private drawHud(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#16162a';
    ctx.fillRect(0, 0, CANVAS_W, HUD_H);
    ctx.fillStyle = '#2a2a45';
    ctx.fillRect(0, HUD_H - 2, CANVAS_W, 2);

    for (let i = 0; i < MAX_HEALTH / 2; i++) {
      const h = this.player.health;
      let kind: 'full' | 'half' | 'empty' = 'empty';
      if (h >= (i + 1) * 2) kind = 'full';
      else if (h === i * 2 + 1) kind = 'half';
      drawHeartIcon(ctx, 6 + i * 10, 6, kind);
    }

    ctx.font = '8px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const midY = HUD_H / 2 + 1;

    // 現在地（無限の手応えを伝える座標表示）。
    ctx.fillStyle = '#6f6f96';
    const where = this.layer === 'dungeon' ? 'DUNGEON' : `(${this.col},${this.row})`;
    ctx.fillText(where, 42, midY);

    // 装備中サブアイテム。
    const slotX = 96;
    ctx.fillStyle = '#0e0e1c';
    ctx.fillRect(slotX, 5, 14, 14);
    ctx.strokeStyle = '#3a3a5a';
    ctx.strokeRect(slotX + 0.5, 5.5, 13, 13);
    const p = this.player;
    if (p.equipped === 'bomb') {
      drawBombIcon(ctx, slotX + 3, 7);
      ctx.fillStyle = '#cfd3e8';
      ctx.fillText(`${p.bombs}`, slotX + 17, midY);
    } else if (p.equipped === 'bow') {
      drawBowIcon(ctx, slotX + 3, 7);
      ctx.fillStyle = '#cfd3e8';
      ctx.fillText(`${p.arrows}`, slotX + 17, midY);
    }

    drawKey(ctx, 150, 6);
    ctx.fillStyle = PAL.key;
    ctx.fillText(`x${p.keys}`, 162, midY);

    drawRupee(ctx, CANVAS_W - 56, 4);
    ctx.fillStyle = PAL.rupeeGreen;
    ctx.fillText(`x${p.rupees}`, CANVAS_W - 42, midY);
  }

  private drawTitle(): void {
    const ctx = this.ctx;
    this.drawRoom(this.overworld.getChunk(0, 0).tiles, 0, HUD_H);
    ctx.fillStyle = 'rgba(8,8,20,0.72)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('ちいさな勇者の伝説', CANVAS_W / 2, CANVAS_H / 2 - 24);
    ctx.fillStyle = '#9ad1ff';
    ctx.font = '9px monospace';
    ctx.fillText('無限に広がる見下ろし2Dアクション', CANVAS_W / 2, CANVAS_H / 2 - 2);
    ctx.fillStyle = this.time % 1 < 0.6 ? '#ffffff' : '#888';
    ctx.font = '10px monospace';
    ctx.fillText('PRESS Z / SPACE', CANVAS_W / 2, CANVAS_H / 2 + 22);
    ctx.fillStyle = '#7a7a96';
    ctx.font = '8px monospace';
    ctx.fillText('世界を歩き 洞窟の『勇者の証』を探せ', CANVAS_W / 2, CANVAS_H / 2 + 40);
    ctx.fillStyle = '#5a5a78';
    ctx.fillText('剣Z  道具X  持替C  音M', CANVAS_W / 2, CANVAS_H / 2 + 54);
  }

  private drawOverlay(title: string, color: string, sub: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8,8,20,0.7)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold 18px monospace';
    ctx.fillText(title, CANVAS_W / 2, CANVAS_H / 2 - 8);
    ctx.fillStyle = '#cfd3e8';
    ctx.font = '8px monospace';
    ctx.fillText(sub, CANVAS_W / 2, CANVAS_H / 2 + 16);
  }
}
