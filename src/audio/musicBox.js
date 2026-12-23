// 空灵水晶八音盒合成器（纯 Web Audio API，无外部音频依赖）

const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51,
};

// 《Silent Night》空灵八音盒改编片段（[音符, 节拍时长, 和声低音]）
const MELODY = [
  ['G5', 1.5, 'C4'], ['A5', 0.5, null], ['G5', 1.0, 'G4'], ['E5', 2.5, 'C4'],
  ['G5', 1.5, 'C4'], ['A5', 0.5, null], ['G5', 1.0, 'G4'], ['E5', 2.5, 'C4'],
  ['D6', 2.0, 'G4'], ['D6', 1.0, 'B4'], ['B5', 2.5, 'G4'],
  ['C6', 2.0, 'C4'], ['C6', 1.0, 'G4'], ['G5', 2.5, 'E4'],
  ['A5', 2.0, 'F4'], ['A5', 1.0, 'A4'], ['C6', 1.5, 'F4'], ['B5', 0.5, null], ['A5', 1.0, 'C5'],
  ['G5', 1.5, 'C4'], ['A5', 0.5, null], ['G5', 1.0, 'G4'], ['E5', 2.5, 'C4'],
  ['D6', 2.0, 'G4'], ['D6', 1.0, 'B4'], ['F6' in NOTE_FREQ ? 'F6' : 'E6', 1.5, 'G4'], ['D6', 0.5, null], ['B5', 1.0, 'G4'],
  ['C6', 2.5, 'C4'], ['E6', 2.5, 'G4'],
  ['C6', 1.5, 'C4'], ['G5', 0.5, null], ['E5', 1.0, 'G4'], ['G5', 1.5, 'G4'], ['F5', 0.5, null], ['D5', 1.0, 'B4'],
  ['C5', 3.5, 'C4'],
];

export class CrystalMusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.isPlaying = false;
    this.timer = null;
    this.stepIndex = 0;
  }

  _initContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.24;

    // 合成冰晶大厅脉冲响应混响
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2.8;
    const impulse = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.7);
        data[i] = (Math.random() * 2 - 1) * decay * 0.45;
      }
    }

    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = impulse;

    const wetGain = this.ctx.createGain();
    wetGain.gain.value = 0.52;

    const dryGain = this.ctx.createGain();
    dryGain.gain.value = 0.72;

    this.master.connect(dryGain);
    this.master.connect(this.reverb);
    this.reverb.connect(wetGain);
    dryGain.connect(this.ctx.destination);
    wetGain.connect(this.ctx.destination);
  }

  playTone(freq, startTime, duration = 2.2, volume = 0.32) {
    if (!this.ctx || !freq) return;
    const now = startTime;

    // 主音 + 水晶泛音（3倍频微弱闪烁）
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain1 = this.ctx.createGain();
    const gain2 = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    gain1.gain.setValueAtTime(0.0001, now);
    gain1.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    gain2.gain.setValueAtTime(0.0001, now);
    gain2.gain.exponentialRampToValueAtTime(volume * 0.18, now + 0.01);
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.48);

    osc1.connect(gain1);
    osc2.connect(gain2);
    gain1.connect(this.master);
    gain2.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.05);
    osc2.stop(now + duration * 0.55);
  }

  // 点击交互时的轻脆冰晶风铃音效
  playChime(pitchFactor = 1.0) {
    if (!this.isPlaying) return;
    this._initContext();
    const chimes = [NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6, NOTE_FREQ.E6];
    const base = chimes[Math.floor(Math.random() * chimes.length)] * pitchFactor;
    this.playTone(base, this.ctx.currentTime, 1.4, 0.16);
  }

  // 开场加冕 & 姓名彩蛋时的空灵水晶琶音和弦
  playCrownChord() {
    if (!this.isPlaying) return;
    this._initContext();
    const notes = [NOTE_FREQ.C5, NOTE_FREQ.E5, NOTE_FREQ.G5, NOTE_FREQ.B5, NOTE_FREQ.D6, NOTE_FREQ.E6];
    const baseTime = this.ctx.currentTime;
    notes.forEach((f, idx) => {
      this.playTone(f, baseTime + idx * 0.085, 2.8, 0.19);
    });
  }

  // 流星滑落掠水时的柔光下行泛音
  playMeteorShimmer() {
    if (!this.isPlaying) return;
    this._initContext();
    const notes = [NOTE_FREQ.E6, NOTE_FREQ.D6, NOTE_FREQ.B5, NOTE_FREQ.G5];
    const baseTime = this.ctx.currentTime;
    notes.forEach((f, idx) => {
      this.playTone(f, baseTime + idx * 0.11, 1.5, 0.13);
    });
  }

  _scheduleNext() {
    if (!this.isPlaying) return;
    const [note, beats, bass] = MELODY[this.stepIndex];
    const beatMs = 470;
    const now = this.ctx.currentTime;

    if (NOTE_FREQ[note]) {
      this.playTone(NOTE_FREQ[note], now, Math.max(1.6, beats * 1.15), 0.28);
    }
    if (bass && NOTE_FREQ[bass]) {
      this.playTone(NOTE_FREQ[bass], now + 0.02, 2.8, 0.12);
    }

    this.stepIndex = (this.stepIndex + 1) % MELODY.length;
    this.timer = setTimeout(() => this._scheduleNext(), beats * beatMs);
  }

  toggle() {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  start() {
    this._initContext();
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    this.isPlaying = true;
    this._scheduleNext();
  }

  stop() {
    this.isPlaying = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
