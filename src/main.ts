import { Game } from './game';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('canvas#game が見つかりません');
}

const game = new Game(canvas);
game.start();

// デバッグ用フック（ヘッドレス環境での手動ステップ実行に使用）。
(window as unknown as { __game?: Game }).__game = game;
