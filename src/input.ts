import type { Dir } from './constants';

/**
 * キーボード入力を集約する。押下状態の保持に加え、
 * 「このフレームで押された瞬間」のエッジ検出も提供する。
 */
export class Input {
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      // ゲームで使うキーはページスクロール等を抑止する。
      if (HANDLED_CODES.has(e.code)) e.preventDefault();
      if (!this.down.has(e.code)) this.pressedThisFrame.add(e.code);
      this.down.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    // フォーカスを失ったら全キーを離した扱いにする（押しっぱなしバグ防止）。
    window.addEventListener('blur', () => {
      this.down.clear();
      this.pressedThisFrame.clear();
    });
  }

  /** 現在押されている方向（複数キー時は最後の判定を優先せず素直に合成）。 */
  moveDir(): { x: number; y: number } {
    let x = 0;
    let y = 0;
    if (this.isDown(KEYS.up)) y -= 1;
    if (this.isDown(KEYS.down)) y += 1;
    if (this.isDown(KEYS.left)) x -= 1;
    if (this.isDown(KEYS.right)) x += 1;
    return { x, y };
  }

  /** 押されている方向のうち、フェイシング決定に使う代表方向。 */
  facing(): Dir | null {
    if (this.isDown(KEYS.up)) return 'up';
    if (this.isDown(KEYS.down)) return 'down';
    if (this.isDown(KEYS.left)) return 'left';
    if (this.isDown(KEYS.right)) return 'right';
    return null;
  }

  attackPressed(): boolean {
    return this.wasPressed(KEYS.attack);
  }

  subAttackPressed(): boolean {
    return this.wasPressed(KEYS.sub);
  }

  switchPressed(): boolean {
    return this.wasPressed(KEYS.switch);
  }

  mutePressed(): boolean {
    return this.wasPressed(KEYS.mute);
  }

  restartPressed(): boolean {
    return this.wasPressed(KEYS.restart);
  }

  startPressed(): boolean {
    return this.wasPressed(KEYS.attack) || this.wasPressed(KEYS.restart);
  }

  /** フレーム終端で呼び、エッジ検出用の集合をクリアする。 */
  endFrame(): void {
    this.pressedThisFrame.clear();
  }

  private isDown(codes: readonly string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  private wasPressed(codes: readonly string[]): boolean {
    return codes.some((c) => this.pressedThisFrame.has(c));
  }
}

const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  attack: ['KeyZ', 'KeyJ', 'Space'],
  sub: ['KeyX', 'KeyK'],
  switch: ['KeyC', 'ShiftLeft', 'ShiftRight'],
  mute: ['KeyM'],
  restart: ['KeyR'],
} as const;

const HANDLED_CODES = new Set<string>(Object.values(KEYS).flat());
