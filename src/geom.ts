export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 2つの矩形が重なっているか。 */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
