/**
 * WebAudio による効果音・BGM 合成。外部アセット不要。
 * AudioContext はユーザー操作（タイトルでの開始）後に生成する。
 */
type OscType = 'square' | 'triangle' | 'sawtooth' | 'sine';

// BGM メロディ（簡易シーケンサ用）。周波数(Hz)、0は休符。
const MELODY = [
  659, 0, 784, 880, 0, 784, 659, 587, 523, 0, 587, 659, 0, 659, 0, 0, 587, 659, 784, 880, 0, 784,
  659, 587, 523, 523, 0, 0, 0, 0, 0, 0,
];
const BASS = [
  131, 131, 0, 0, 196, 196, 0, 0, 165, 165, 0, 0, 196, 196, 0, 0, 131, 131, 0, 0, 196, 196, 0, 0,
  165, 165, 0, 0, 196, 98, 0, 0,
];
const BEAT = 0.16; // 1ステップの秒数

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  private bgmTimer: ReturnType<typeof setTimeout> | null = null;
  private step = 0;

  /** ユーザー操作後に呼び出して音声を有効化する。 */
  resume(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** 単音。slideTo指定で周波数を滑らせる。 */
  private blip(
    freq: number,
    dur: number,
    type: OscType,
    vol: number,
    slideTo?: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.now() + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo !== undefined)
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** ノイズバースト（爆発・被弾用）。 */
  private noise(dur: number, vol: number, cutoff: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.now();
    const frames = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, frames, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.2), t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ---- 効果音 ----
  sword(): void {
    this.blip(720, 0.12, 'square', 0.18, 1500);
  }
  arrow(): void {
    this.blip(1000, 0.1, 'triangle', 0.16, 400);
  }
  enemyHit(): void {
    this.blip(220, 0.08, 'square', 0.2, 120);
  }
  enemyDie(): void {
    this.blip(420, 0.18, 'square', 0.2, 60);
    this.noise(0.18, 0.15, 2000);
  }
  hurt(): void {
    this.blip(180, 0.25, 'sawtooth', 0.22, 80);
  }
  pickup(): void {
    this.blip(880, 0.07, 'square', 0.16);
    this.blip(1320, 0.09, 'square', 0.16, undefined, 0.07);
  }
  rupee(): void {
    this.blip(1175, 0.06, 'square', 0.14);
    this.blip(1568, 0.08, 'square', 0.14, undefined, 0.06);
  }
  bomb(): void {
    this.noise(0.5, 0.4, 1200);
    this.blip(90, 0.45, 'square', 0.25, 40);
  }
  door(): void {
    this.blip(330, 0.15, 'square', 0.18, 220);
  }
  chest(): void {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.blip(f, 0.14, 'square', 0.18, undefined, i * 0.12)
    );
  }
  secret(): void {
    [659, 988, 1319].forEach((f, i) => this.blip(f, 0.12, 'square', 0.16, undefined, i * 0.1));
  }
  win(): void {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.blip(f, 0.22, 'square', 0.2, undefined, i * 0.18)
    );
  }
  die(): void {
    [392, 330, 262, 196].forEach((f, i) => this.blip(f, 0.28, 'sawtooth', 0.2, undefined, i * 0.2));
  }

  // ---- BGM ----
  startBgm(): void {
    if (this.bgmTimer !== null || !this.ctx) return;
    const tick = (): void => {
      const m = MELODY[this.step % MELODY.length];
      const b = BASS[this.step % BASS.length];
      if (m > 0) this.blip(m, BEAT * 0.9, 'square', 0.07);
      if (b > 0) this.blip(b, BEAT * 0.9, 'triangle', 0.09);
      this.step++;
      this.bgmTimer = setTimeout(tick, BEAT * 1000);
    };
    tick();
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
