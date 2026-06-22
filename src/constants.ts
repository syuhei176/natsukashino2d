/** 論理1タイルのピクセルサイズ。 */
export const TILE = 16;

/** 1画面（ルーム）のタイル数。クラシックゼルダ風の横長画面。 */
export const COLS = 16;
export const ROWS = 11;

/** 上部のHUD（ハート等）の高さ（論理ピクセル）。 */
export const HUD_H = 24;

/** プレイフィールドの論理サイズ。 */
export const VIEW_W = COLS * TILE; // 256
export const VIEW_H = ROWS * TILE; // 176

/** キャンバス内部解像度。表示はCSSで整数倍に拡大する。 */
export const CANVAS_W = VIEW_W; // 256
export const CANVAS_H = HUD_H + VIEW_H; // 200

/** 表示倍率（CSSピクセルへの拡大率）。 */
export const SCALE = 3;

export type Dir = 'up' | 'down' | 'left' | 'right';

/** 方向→単位ベクトル。 */
export const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
