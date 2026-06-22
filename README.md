# ⚔ MINI ZELDA

昔のゼルダ風、見下ろし型（トップダウン）の2Dアクションゲーム。
Vite + TypeScript + Canvas 2D で実装。スプライト・効果音・BGM すべて外部アセットなしで生成しています。

🎮 **プレイ:** https://syuhei176.github.io/natsukashino2d/

## 遊び方

| 操作                 | キー                  |
| -------------------- | --------------------- |
| 移動                 | `↑ ↓ ← →` / `W A S D` |
| 剣を振る             | `Z` / `J` / `Space`   |
| サブアイテム使用     | `X` / `K`             |
| サブアイテム持ち替え | `C` / `Shift`         |
| ミュート切替         | `M`                   |
| リスタート           | `R`                   |

### 目的

地上（2×2の草原）を探索し、`1,1` の部屋にある**洞窟**からダンジョンへ。
ダンジョンの最奥でトライフォースの宝箱を開ければクリアです。

- **剣**で敵を倒す（スライム＝跳ねて追尾 / オクトロック＝徘徊＆投石）。
- **宝箱**から爆弾・弓・鍵が手に入る。
- **爆弾**でひび割れた壁を破壊、**弓**で遠距離攻撃、**鍵**で鍵付き扉を開ける。
- 倒した敵はハートやルピーを落とすことがある。

## 開発

```bash
pnpm install
pnpm dev            # 開発サーバー起動
pnpm build          # 本番ビルド（dist/）
pnpm quality-check  # lint + format:check + type-check
```

GitHub へ push すると GitHub Actions（`.github/workflows/deploy.yml`）が自動でビルドし、
GitHub Pages へデプロイします。

## 構成

| ファイル            | 役割                                                     |
| ------------------- | -------------------------------------------------------- |
| `src/constants.ts`  | タイル/画面サイズなどの定数                              |
| `src/input.ts`      | キーボード入力（押下＋エッジ検出）                       |
| `src/gfx.ts`        | レトロなピクセルアートの手続き的描画                     |
| `src/sound.ts`      | WebAudio による効果音・BGM 合成                          |
| `src/world.ts`      | タイルマップ・複数ルーム・ダンジョン・ワープ・衝突       |
| `src/player.ts`     | プレイヤー（移動・剣・無敵・ノックバック・インベントリ） |
| `src/enemy.ts`      | 敵（スライム / オクトロック＝投石）                      |
| `src/projectile.ts` | 弾（敵の投石・プレイヤーの矢）                           |
| `src/bomb.ts`       | 爆弾（導火線・爆発・爆風）                               |
| `src/chest.ts`      | 宝箱                                                     |
| `src/game.ts`       | ゲームループ・状態管理・ルーム遷移・HUD                  |
| `src/main.ts`       | エントリポイント                                         |

> `window.__game` はヘッドレス検証用のデバッグフックです（`game.debugStep(frames)` で手動ステップ実行）。
