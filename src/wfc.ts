/**
 * Wave Function Collapse（タイル型・4近傍）。
 * 手本マップ（学習データ）から「隣接できるタイルの組」と「出現頻度」を抽出し、
 * その規則に整合するタイルマップを確率的に生成する“事例から学ぶ”PCG。
 */

// 方向: 0=上, 1=右, 2=下, 3=左
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];
const OPP = [2, 3, 0, 1];

export interface WfcModel {
  tiles: number[];
  weight: Map<number, number>;
  /** allowed[dir].get(a) = 方向dirでaの隣に置けるタイル集合。 */
  allowed: Array<Map<number, Set<number>>>;
}

/** 手本マップから隣接規則と重みを学習する。 */
export function learnModel(sample: number[][]): WfcModel {
  const weight = new Map<number, number>();
  const allowed: Array<Map<number, Set<number>>> = [new Map(), new Map(), new Map(), new Map()];
  const h = sample.length;
  const w = sample[0].length;

  const add = (dir: number, a: number, b: number) => {
    let set = allowed[dir].get(a);
    if (!set) {
      set = new Set();
      allowed[dir].set(a, set);
    }
    set.add(b);
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = sample[y][x];
      weight.set(a, (weight.get(a) ?? 0) + 1);
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d];
        const ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const b = sample[ny][nx];
        add(d, a, b);
        add(OPP[d], b, a);
      }
    }
  }

  return { tiles: [...weight.keys()], weight, allowed };
}

/** 決定論的な擬似乱数（mulberry32）。 */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 32bit 整数ハッシュ（座標→シード）。 */
export function hashCoords(...nums: number[]): number {
  let h = 2166136261;
  for (const n of nums) {
    h ^= n | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

class Contradiction extends Error {}

// ====== 重なりモデル（Overlapping WFC） ======
// N×Nのパターンを手本から学習し、局所構造（森・湖などの塊）を再現する。

export interface OverlapModel {
  n: number;
  patterns: number[][]; // 各 n*n（行優先）
  weights: number[];
  adj: Array<Array<Set<number>>>; // adj[dir][i] = 方向dirで隣に置けるパターン集合
  byCenter: Map<number, number[]>; // 左上タイル → パターン番号
}

function flipH(s: number[][]): number[][] {
  return s.map((row) => [...row].reverse());
}
function flipV(s: number[][]): number[][] {
  return [...s].reverse();
}

/** パターンbをaの右(dx=1)または下(dy=1)に置けるか（重なり一致）。 */
function compatible(a: number[], b: number[], n: number, dx: number, dy: number): boolean {
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const ax = x + dx;
      const ay = y + dy;
      if (ax >= 0 && ax < n && ay >= 0 && ay < n) {
        if (a[ay * n + ax] !== b[y * n + x]) return false;
      }
    }
  }
  return true;
}

export function learnOverlap(sample: number[][], n: number): OverlapModel {
  const sheets = [sample, flipH(sample), flipV(sample), flipH(flipV(sample))];
  const index = new Map<string, number>();
  const patterns: number[][] = [];
  const weights: number[] = [];
  for (const sh of sheets) {
    const h = sh.length;
    const w = sh[0].length;
    for (let y = 0; y + n <= h; y++) {
      for (let x = 0; x + n <= w; x++) {
        const pat: number[] = [];
        for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) pat.push(sh[y + dy][x + dx]);
        const key = pat.join(',');
        let id = index.get(key);
        if (id === undefined) {
          id = patterns.length;
          index.set(key, id);
          patterns.push(pat);
          weights.push(0);
        }
        weights[id]++;
      }
    }
  }

  const P = patterns.length;
  const adj: Array<Array<Set<number>>> = [0, 1, 2, 3].map(() =>
    patterns.map(() => new Set<number>())
  );
  for (let i = 0; i < P; i++) {
    for (let j = 0; j < P; j++) {
      if (compatible(patterns[i], patterns[j], n, 1, 0)) adj[1][i].add(j); // 右
      if (compatible(patterns[i], patterns[j], n, 0, 1)) adj[2][i].add(j); // 下
    }
  }
  for (let i = 0; i < P; i++) {
    for (const j of adj[1][i]) adj[3][j].add(i); // 左 = 右の逆
    for (const j of adj[2][i]) adj[0][j].add(i); // 上 = 下の逆
  }

  const byCenter = new Map<number, number[]>();
  for (let i = 0; i < P; i++) {
    const t = patterns[i][0];
    if (!byCenter.has(t)) byCenter.set(t, []);
    byCenter.get(t)!.push(i);
  }
  return { n, patterns, weights, adj, byCenter };
}

function overlapOnce(
  model: OverlapModel,
  w: number,
  h: number,
  rng: () => number,
  fixed?: (x: number, y: number) => number | undefined
): number[][] {
  const P = model.patterns.length;
  const all = new Set<number>();
  for (let i = 0; i < P; i++) all.add(i);

  const cells: Set<number>[] = [];
  const idx = (x: number, y: number) => y * w + x;
  const stack: number[] = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const f = fixed?.(x, y);
      if (f !== undefined) {
        const allowed = model.byCenter.get(f) ?? [];
        cells.push(new Set(allowed));
        stack.push(idx(x, y));
      } else {
        cells.push(new Set(all));
      }
    }
  }

  const propagate = () => {
    while (stack.length) {
      const ci = stack.pop()!;
      const cx = ci % w;
      const cy = (ci / w) | 0;
      const opts = cells[ci];
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = idx(nx, ny);
        const nOpts = cells[ni];
        if (nOpts.size === 0) continue;
        const supported = new Set<number>();
        for (const a of opts) for (const b of model.adj[d][a]) supported.add(b);
        let changed = false;
        for (const b of [...nOpts]) {
          if (!supported.has(b)) {
            nOpts.delete(b);
            changed = true;
          }
        }
        if (changed) {
          if (nOpts.size === 0) throw new Contradiction();
          stack.push(ni);
        }
      }
    }
  };

  propagate();

  for (;;) {
    let best = -1;
    let bestCount = Infinity;
    for (let i = 0; i < cells.length; i++) {
      const n = cells[i].size;
      // ランダム微小ノイズでタイ分散（塊が偏らないように）。
      if (n > 1) {
        const e = n + rng() * 0.5;
        if (e < bestCount) {
          bestCount = e;
          best = i;
        }
      }
    }
    if (best === -1) break;

    const opts = [...cells[best]];
    let total = 0;
    for (const t of opts) total += model.weights[t];
    let r = rng() * total;
    let chosen = opts[opts.length - 1];
    for (const t of opts) {
      r -= model.weights[t];
      if (r <= 0) {
        chosen = t;
        break;
      }
    }
    cells[best] = new Set([chosen]);
    stack.push(best);
    propagate();
  }

  const out: number[][] = [];
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 0; x < w; x++) {
      const pat = cells[idx(x, y)].values().next().value as number;
      row.push(model.patterns[pat][0]);
    }
    out.push(row);
  }
  return out;
}

/** 重なりモデルで生成。失敗が続けば例外（呼び出し側でタイル型へフォールバック）。 */
export function generateOverlap(
  model: OverlapModel,
  w: number,
  h: number,
  seed: number,
  fixed?: (x: number, y: number) => number | undefined,
  attempts = 18
): number[][] {
  for (let a = 0; a < attempts; a++) {
    try {
      return overlapOnce(model, w, h, makeRng((seed ^ (a * 0x9e3779b1)) >>> 0), fixed);
    } catch {
      // 矛盾。次のシードで再試行。
    }
  }
  throw new Contradiction();
}

/**
 * WFCで W×H のタイルマップを1回生成する（矛盾時は例外）。
 * fixed(x,y) が値を返すセルはそのタイルに固定する（境界の固定に使う）。
 */
function collapseOnce(
  model: WfcModel,
  w: number,
  h: number,
  rng: () => number,
  fixed?: (x: number, y: number) => number | undefined
): number[][] {
  const tiles = model.tiles;
  const cells: Set<number>[] = [];
  for (let i = 0; i < w * h; i++) cells.push(new Set(tiles));

  const idx = (x: number, y: number) => y * w + x;
  const stack: number[] = [];

  // 固定セルを適用。
  if (fixed) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const f = fixed(x, y);
        if (f !== undefined) {
          cells[idx(x, y)] = new Set([f]);
          stack.push(idx(x, y));
        }
      }
    }
  }

  const propagate = () => {
    while (stack.length) {
      const ci = stack.pop()!;
      const cx = ci % w;
      const cy = (ci / w) | 0;
      const opts = cells[ci];
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d];
        const ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = idx(nx, ny);
        const nOpts = cells[ni];
        if (nOpts.size === 0) continue;
        // この方向で、現セルのいずれかの選択肢が許す隣接タイル集合。
        const supported = new Set<number>();
        for (const a of opts) {
          const set = model.allowed[d].get(a);
          if (set) for (const b of set) supported.add(b);
        }
        let changed = false;
        for (const b of [...nOpts]) {
          if (!supported.has(b)) {
            nOpts.delete(b);
            changed = true;
          }
        }
        if (changed) {
          if (nOpts.size === 0) throw new Contradiction();
          stack.push(ni);
        }
      }
    }
  };

  propagate();

  // 観測ループ：最小エントロピーのセルを選んで確定→伝播。
  for (;;) {
    let best = -1;
    let bestCount = Infinity;
    for (let i = 0; i < cells.length; i++) {
      const n = cells[i].size;
      if (n > 1 && n < bestCount) {
        bestCount = n;
        best = i;
      }
    }
    if (best === -1) break; // 全確定

    // 重み付きでひとつに確定。
    const opts = [...cells[best]];
    let total = 0;
    for (const t of opts) total += model.weight.get(t) ?? 1;
    let r = rng() * total;
    let chosen = opts[opts.length - 1];
    for (const t of opts) {
      r -= model.weight.get(t) ?? 1;
      if (r <= 0) {
        chosen = t;
        break;
      }
    }
    cells[best] = new Set([chosen]);
    stack.push(best);
    propagate();
  }

  const out: number[][] = [];
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 0; x < w; x++) {
      const s = cells[idx(x, y)];
      row.push(s.values().next().value as number);
    }
    out.push(row);
  }
  return out;
}

/**
 * 生成のリトライ付きラッパ。矛盾が続く場合は fallback タイルで埋めて必ず返す。
 */
export function generate(
  model: WfcModel,
  w: number,
  h: number,
  seed: number,
  fallback: number,
  fixed?: (x: number, y: number) => number | undefined,
  attempts = 12
): number[][] {
  for (let a = 0; a < attempts; a++) {
    try {
      return collapseOnce(model, w, h, makeRng((seed ^ (a * 0x9e3779b1)) >>> 0), fixed);
    } catch {
      // 矛盾。次のシードで再試行。
    }
  }
  // 全失敗時：固定セルは尊重しつつ残りを fallback で埋める。
  const out: number[][] = [];
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 0; x < w; x++) row.push(fixed?.(x, y) ?? fallback);
    out.push(row);
  }
  return out;
}
