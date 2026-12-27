/** WebAudio 程序化作曲与音效：五声音阶，全部合成，无外部音频素材。 */
type TrackName = 'title' | 'map' | 'battle' | 'victory' | 'defeat';

const PENT = [0, 2, 4, 7, 9];
const degFreq = (root: number, n: number): number => {
  const oct = Math.floor(n / 5);
  const i = ((n % 5) + 5) % 5;
  return root * Math.pow(2, (oct * 12 + PENT[i]!) / 12);
};

interface Voice { type: OscillatorType; gain: number; pattern: Array<number | null>; len: number; pluck?: boolean; octave?: number; lp?: number }
interface Track { bpm: number; root: number; steps: number; voices: Voice[]; perc?: string; loop: boolean; swing?: number }

// '.' 休止；用数组下标编码：null=休止，数字=音阶度（五声音阶，5 度为一个八度）
const _ = null;
const TRACKS: Record<TrackName, Track> = {
  title: {
    bpm: 66, root: 146.83, steps: 64, loop: true,
    voices: [
      { type: 'triangle', gain: 0.17, pluck: true, len: 1.6, pattern: [4, _, 2, _, 3, _, 0, _, 2, _, 4, _, 7, _, 5, _, 4, _, 3, _, 2, _, 0, _, -1, _, 0, _, 2, _, _, _,
        4, _, 5, _, 7, _, 9, _, 7, _, 5, _, 4, _, 2, _, 3, _, 2, _, 0, _, 2, _, 4, _, 3, _, 0, _, _, _] },
      { type: 'sine', gain: 0.2, len: 6, pattern: [-5, _, _, _, _, _, _, _, -3, _, _, _, _, _, _, _, -4, _, _, _, _, _, _, _, -5, _, _, _, _, _, _, _,
        -5, _, _, _, _, _, _, _, -2, _, _, _, _, _, _, _, -3, _, _, _, _, _, _, _, -5, _, _, _, _, _, _, _] },
      { type: 'sine', gain: 0.07, len: 8, pattern: [2, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, 3, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
        2, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _] },
    ],
    perc: 'k.......k.......k.......k.......k.......k.......k.......k.k.....',
  },
  map: {
    bpm: 84, root: 130.81, steps: 64, loop: true,
    voices: [
      { type: 'sine', gain: 0.15, len: 1.1, lp: 1800, pattern: [4, _, _, 5, _, 7, _, _, 5, _, 4, _, 2, _, _, _, 3, _, _, 4, _, 5, _, _, 4, _, 2, _, 0, _, _, _,
        2, _, _, 4, _, 5, _, _, 7, _, 9, _, 7, _, _, _, 5, _, 4, _, 2, _, 4, _, 2, _, 0, _, _, _, _, _] },
      { type: 'triangle', gain: 0.1, pluck: true, len: 0.8, pattern: [0, _, 2, _, 4, _, 2, _, 0, _, 2, _, 4, _, 2, _, -1, _, 0, _, 2, _, 0, _, -1, _, 0, _, 2, _, 0, _,
        0, _, 2, _, 4, _, 2, _, 0, _, 2, _, 4, _, 2, _, -2, _, 0, _, 2, _, 0, _, -2, _, 0, _, 2, _, 0, _] },
      { type: 'sine', gain: 0.18, len: 7, pattern: [-5, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, -3, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _,
        -5, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _, -2, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _] },
    ],
    perc: 'k...............k...............k...............k...........h.h.',
  },
  battle: {
    bpm: 148, root: 110, steps: 64, loop: true,
    voices: [
      { type: 'sawtooth', gain: 0.07, len: 0.5, lp: 1400, pattern: [4, _, 4, 5, _, 7, _, 5, 4, _, 2, _, 4, _, _, _, 4, _, 4, 5, _, 7, _, 9, 7, _, 5, _, 4, _, _, _,
        9, _, 9, 7, _, 5, _, 7, 9, _, 11, _, 9, _, _, _, 7, _, 5, _, 4, _, 2, _, 4, _, 2, _, 0, _, _, _] },
      { type: 'square', gain: 0.07, len: 0.3, lp: 600, pattern: [-5, -5, _, -5, -5, _, -3, _, -5, -5, _, -5, -5, _, -2, _, -5, -5, _, -5, -5, _, -3, _, -5, -5, -3, -3, -2, -2, -3, _,
        -5, -5, _, -5, -5, _, -3, _, -5, -5, _, -5, -5, _, -2, _, -4, -4, _, -4, -4, _, -2, _, -5, -5, -3, -3, -2, -2, -3, _] },
    ],
    perc: 'k.h.s.h.k.hks.h.k.h.s.h.k.k.s.hsk.h.s.h.k.hks.h.k.h.s.h.k.ksks.',
  },
  victory: {
    bpm: 112, root: 196, steps: 32, loop: false,
    voices: [
      { type: 'triangle', gain: 0.22, pluck: true, len: 1.2, pattern: [0, _, 2, _, 4, _, 7, _, 9, _, 7, _, 9, _, 12, _, _, _, _, _, 14, _, _, _, 12, _, _, _, _, _, _, _] },
      { type: 'sine', gain: 0.2, len: 4, pattern: [-5, _, _, _, _, _, _, _, -3, _, _, _, _, _, _, _, -5, _, _, _, _, _, _, _, 0, _, _, _, _, _, _, _] },
    ],
    perc: 'k.....h.k.....h.k.k.k.k.k.......',
  },
  defeat: {
    bpm: 54, root: 130.81, steps: 32, loop: false,
    voices: [
      { type: 'sine', gain: 0.2, len: 2.4, lp: 1200, pattern: [7, _, _, _, 5, _, _, _, 4, _, _, _, 2, _, _, _, 0, _, _, _, _, _, _, _, -1, _, _, _, _, _, _, _] },
      { type: 'sine', gain: 0.18, len: 6, pattern: [-5, _, _, _, _, _, _, _, -4, _, _, _, _, _, _, _, -6, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _] },
    ],
  },
};

class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  musicGain: GainNode | null = null;
  sfxGain: GainNode | null = null;
  musicVol = 0.5;
  sfxVol = 0.7;
  current: TrackName | null = null;
  want: TrackName | null = null;
  step = 0;
  nextTime = 0;
  timer = 0;
  noiseBuf: AudioBuffer | null = null;
  lastSfx = new Map<string, number>();
  enabled = true;
  playedOnce: TrackName | null = null;
  /** 暂停/恢复（小游戏切到后台时） */
  suspend(): void { try { void this.ctx?.suspend?.(); } catch { /* 忽略 */ } }
  resume(): void { try { void this.ctx?.resume?.(); } catch { /* 忽略 */ } }
  /** 小游戏版注入 wx.createWebAudioContext；网页版留空，用 AudioContext */
  factory: (() => AudioContext) | null = null;

  constructor() {
    const unlock = () => { this.ensure(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', unlock);
      window.addEventListener('keydown', unlock);
    }
  }

  ensure(): boolean {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return true; }
    try {
      const AC = typeof window !== 'undefined' ? (window as any).AudioContext || (window as any).webkitAudioContext : undefined;
      if (!this.factory && !AC) return false;
      this.ctx = this.factory ? this.factory() : new AC();
      const c = this.ctx!;
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
      this.musicGain = c.createGain(); this.musicGain.gain.value = this.musicVol; this.musicGain.connect(this.master);
      this.sfxGain = c.createGain(); this.sfxGain.gain.value = this.sfxVol; this.sfxGain.connect(this.master);
      const len = c.sampleRate;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.want) this.music(this.want);
      return true;
    } catch {
      this.enabled = false;
      return false;
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = music; this.sfxVol = sfx;
    if (this.musicGain) this.musicGain.gain.value = music;
    if (this.sfxGain) this.sfxGain.gain.value = sfx;
  }

  music(name: TrackName | null): void {
    this.want = name;
    if (!this.ctx) return;
    if (name === this.current) return;
    this.current = name;
    this.step = 0;
    if (this.timer) { clearInterval(this.timer); this.timer = 0; }
    if (!name) return;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.schedule(), 90) as unknown as number;
  }

  private schedule(): void {
    const c = this.ctx;
    if (!c || !this.current) return;
    const tr = TRACKS[this.current];
    const stepDur = 60 / tr.bpm / 2;
    while (this.nextTime < c.currentTime + 0.35) {
      const s = this.step % tr.steps;
      for (const v of tr.voices) {
        const n = v.pattern[s % v.pattern.length];
        if (n !== null && n !== undefined) this.note(degFreq(tr.root, n), this.nextTime, Math.min(v.len, 8) * stepDur * (v.pluck ? 1 : 1), v);
      }
      const p = tr.perc?.[s % (tr.perc?.length ?? 1)];
      if (p === 'k') this.kick(this.nextTime);
      else if (p === 's') this.snare(this.nextTime);
      else if (p === 'h') this.hat(this.nextTime);
      this.step++;
      this.nextTime += stepDur;
      if (!tr.loop && this.step >= tr.steps) {
        const done = this.current;
        this.playedOnce = done;
        this.current = null;
        clearInterval(this.timer); this.timer = 0;
        return;
      }
    }
  }

  private note(freq: number, t: number, dur: number, v: Voice): void {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = v.type;
    o.frequency.value = freq;
    let node: AudioNode = o;
    if (v.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = v.lp; o.connect(f); node = f; }
    node.connect(g);
    g.connect(this.musicGain!);
    const peak = v.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (v.pluck ? 0.01 : 0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.15, dur));
    o.start(t);
    o.stop(t + Math.max(0.2, dur) + 0.05);
    if (!v.pluck && v.type === 'sine' && dur < 2) {
      const lfo = c.createOscillator(); const lg = c.createGain();
      lfo.frequency.value = 5; lg.gain.value = freq * 0.006; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.1);
    }
  }

  private kick(t: number, dest?: AudioNode): void {
    const c = this.ctx!;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g); g.connect(dest ?? this.musicGain!);
    o.start(t); o.stop(t + 0.3);
  }
  private snare(t: number): void { this.noise(t, 0.12, 0.25, 1800, 'bandpass', this.musicGain!); }
  private hat(t: number): void { this.noise(t, 0.04, 0.1, 7000, 'highpass', this.musicGain!); }
  private noise(t: number, dur: number, gain: number, freq: number, type: BiquadFilterType, dest: AudioNode, sweepTo?: number): void {
    const c = this.ctx!;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
  private tone(t: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number): void {
    const c = this.ctx!;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxGain!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  sfx(name: string): void {
    const c = this.ctx;
    if (!c || !this.enabled || !this.sfxGain) return;
    const now = c.currentTime;
    const gap = ({ hit: 0.07, shoot: 0.09, die: 0.08, skill: 0.1, click: 0.03 } as Record<string, number>)[name] ?? 0.05;
    const last = this.lastSfx.get(name) ?? -1;
    if (now - last < gap) return;
    this.lastSfx.set(name, now);
    const d = this.sfxGain;
    switch (name) {
      case 'click': this.tone(now, 880, 0.05, 0.12, 'triangle'); break;
      case 'ok': this.tone(now, 660, 0.08, 0.15, 'triangle'); this.tone(now + 0.07, 990, 0.12, 0.15, 'triangle'); break;
      case 'err': this.tone(now, 180, 0.18, 0.2, 'square', 120); break;
      case 'coin': this.tone(now, 1320, 0.07, 0.15, 'square'); this.tone(now + 0.06, 1760, 0.16, 0.15, 'square'); break;
      case 'page': this.noise(now, 0.1, 0.12, 2400, 'highpass', d); break;
      case 'hit': this.noise(now, 0.07, 0.3, 900, 'bandpass', d); this.tone(now, 160, 0.06, 0.18, 'triangle', 80); break;
      case 'shoot': this.noise(now, 0.16, 0.14, 3000, 'bandpass', d, 700); break;
      case 'die': this.tone(now, 240, 0.2, 0.14, 'sawtooth', 70); break;
      case 'herodown': this.tone(now, 300, 0.6, 0.25, 'sawtooth', 50); this.noise(now, 0.4, 0.25, 600, 'lowpass', d); break;
      case 'skill': this.tone(now, 300, 0.5, 0.18, 'sawtooth', 1200); this.tone(now + 0.04, 450, 0.5, 0.1, 'triangle', 1800); this.noise(now, 0.4, 0.1, 5000, 'highpass', d); break;
      case 'horn': this.tone(now, 110, 0.8, 0.25, 'sawtooth'); this.tone(now + 0.02, 165, 0.8, 0.12, 'sawtooth'); this.tone(now + 0.9, 147, 0.9, 0.25, 'sawtooth'); break;
      case 'rout': this.tone(now, 400, 0.5, 0.2, 'triangle', 120); break;
      case 'gatehit': this.kick(now, d); this.noise(now, 0.15, 0.2, 400, 'lowpass', d); break;
      case 'gatebreak': this.kick(now, d); this.noise(now, 0.9, 0.5, 900, 'lowpass', d); this.tone(now, 90, 0.9, 0.3, 'sawtooth', 35); break;
      case 'win': [523, 659, 784, 1046].forEach((f, i) => this.tone(now + i * 0.12, f, 0.35, 0.18, 'triangle')); break;
      case 'lose': [392, 330, 262, 196].forEach((f, i) => this.tone(now + i * 0.18, f, 0.5, 0.18, 'triangle')); break;
      case 'move': this.tone(now, 520, 0.05, 0.1, 'triangle'); break;
      default: break;
    }
  }
}

export const audio = new AudioEngine();
