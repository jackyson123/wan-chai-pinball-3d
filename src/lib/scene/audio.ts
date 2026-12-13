import { mulberry32, type Rng } from "@/lib/game/rng";

/**
 * Fully synthesised sound: no audio files, no network. Mechanical clacks are
 * filtered noise transients, dings are additive sine/triangle pairs, and the
 * Cantonese callouts ride the browser's speech engine when a zh-HK voice exists.
 */

type Voice = { speak: (text: string) => void } | null;

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private rng: Rng = mulberry32(4242);
  private muted = false;
  private voice: Voice = null;
  private lastCallout = -10;
  private now = 0;

  get isMuted(): boolean {
    return this.muted;
  }

  init(): void {
    if (this.ctx) return;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise(2.2);
      this.voice = this.pickVoice();
      this.startAmbience();
    } catch {
      this.ctx = null;
    }
  }

  private pickVoice(): Voice {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    const synth = window.speechSynthesis;
    const choose = (): Voice => {
      const voices = synth.getVoices();
      const hk = voices.find((v) => /zh[-_]HK/i.test(v.lang)) ?? voices.find((v) => /zh/i.test(v.lang));
      if (!hk) return null;
      return {
        speak: (text: string) => {
          try {
            const u = new SpeechSynthesisUtterance(text);
            u.voice = hk;
            u.lang = hk.lang;
            u.rate = 1.06;
            u.pitch = 0.92;
            u.volume = 0.85;
            synth.speak(u);
          } catch {
            /* speech is a garnish — never let it break a game */
          }
        },
      };
    };
    const v = choose();
    if (!v) synth.addEventListener?.("voiceschanged", () => {
      this.voice = choose();
    }, { once: true });
    return v;
  }

  private makeNoise(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    const rng = mulberry32(999);
    for (let i = 0; i < len; i += 1) data[i] = rng() * 2 - 1;
    return buf;
  }

  private startAmbience(): void {
    if (!this.ctx || !this.master || !this.noise) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1350;
    lp.Q.value = 0.4;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 260;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.045;
    src.connect(lp).connect(hp).connect(gain).connect(this.master);
    src.start();
    this.ambienceGain = gain;

    // neon transformer hum
    const hum = this.ctx.createOscillator();
    hum.type = "sine";
    hum.frequency.value = 100;
    const humGain = this.ctx.createGain();
    humGain.gain.value = 0.012;
    hum.connect(humGain).connect(this.master);
    hum.start();
  }

  /** Must be called from a user gesture on iOS/Safari. */
  resume(): void {
    this.init();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.9, this.ctx.currentTime + 0.12);
    }
    if (muted && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* noop */
      }
    }
  }

  private get t(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    gain: number,
    opts: { slideTo?: number; delay?: number; detune?: number } = {},
  ): void {
    if (!this.ctx || !this.master) return;
    const t0 = this.t + (opts.delay ?? 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    if (opts.detune) osc.detune.value = opts.detune;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noiseBurst(dur: number, freq: number, gain: number, type: BiquadFilterType = "bandpass", delay = 0, q = 1.2): void {
    if (!this.ctx || !this.master || !this.noise) return;
    const t0 = this.t + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  private say(text: string, minGap = 4): void {
    if (this.muted || !this.voice) return;
    if (this.now - this.lastCallout < minGap) return;
    this.lastCallout = this.now;
    this.voice.speak(text);
  }

  tick(dt: number): void {
    this.now += dt;
  }

  flipper(): void {
    const p = 0.94 + this.rng() * 0.14;
    this.noiseBurst(0.05, 2100 * p, 0.22, "bandpass", 0, 1.6);
    this.tone(150 * p, 0.09, "sine", 0.18, { slideTo: 90 });
  }

  bumper(index = 0): void {
    const base = 720 + index * 90 + this.rng() * 60;
    this.tone(base, 0.22, "triangle", 0.16, { slideTo: base * 1.5 });
    this.tone(base * 2, 0.12, "sine", 0.08, { detune: 6 });
  }

  target(): void {
    const base = 1180 + this.rng() * 120;
    this.tone(base, 0.09, "square", 0.07);
    this.tone(base * 1.5, 0.12, "sine", 0.05, { delay: 0.02 });
  }

  ferry(): void {
    this.tone(520, 0.5, "sine", 0.12, { slideTo: 780 });
    this.tone(1040, 0.4, "sine", 0.05, { delay: 0.04 });
  }

  ramp(): void {
    [660, 880, 1174].forEach((f, i) => this.tone(f, 0.32, "triangle", 0.1, { delay: i * 0.07 }));
  }

  sling(): void {
    this.noiseBurst(0.04, 3200, 0.12);
    this.tone(300, 0.08, "square", 0.08, { slideTo: 220 });
  }

  rail(speed = 8): void {
    const g = Math.min(0.1, 0.02 + speed * 0.004);
    this.noiseBurst(0.03, 2600 + this.rng() * 500, g, "highpass");
  }

  bus(): void {
    this.tone(90, 0.16, "sine", 0.2, { slideTo: 60 });
    this.noiseBurst(0.1, 700, 0.1, "lowpass");
  }

  launch(): void {
    this.noiseBurst(0.28, 420, 0.2, "bandpass", 0, 0.7);
    this.tone(120, 0.24, "sine", 0.18, { slideTo: 42 });
    this.tone(520, 0.18, "triangle", 0.06, { slideTo: 900, delay: 0.02 });
  }

  gate(): void {
    this.noiseBurst(0.07, 900, 0.14, "bandpass", 0, 2.4);
    this.tone(180, 0.1, "square", 0.06, { slideTo: 120 });
  }

  jackpot(): void {
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => {
      this.tone(f, 0.34, "triangle", 0.12, { delay: i * 0.085 });
      this.tone(f * 2, 0.2, "sine", 0.04, { delay: i * 0.085 + 0.01 });
    });
    this.noiseBurst(0.6, 5200, 0.06, "highpass", 0.1);
  }

  multiball(): void {
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.45, "square", 0.07, { delay: i * 0.09 }));
    [784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, "sine", 0.09, { delay: 0.4 + i * 0.1 }));
    this.noiseBurst(0.9, 1200, 0.08, "bandpass", 0.2, 0.6);
  }

  drain(): void {
    this.tone(240, 0.55, "sawtooth", 0.09, { slideTo: 70 });
    this.tone(120, 0.5, "sine", 0.07, { slideTo: 45 });
  }

  tilt(): void {
    this.tone(96, 0.5, "square", 0.14, { slideTo: 84 });
    this.tone(101, 0.5, "sawtooth", 0.08, { slideTo: 88 });
  }

  save(): void {
    [660, 990, 1320].forEach((f, i) => this.tone(f, 0.14, "sine", 0.09, { delay: i * 0.08 }));
  }

  newBall(): void {
    [523, 784].forEach((f, i) => this.tone(f, 0.2, "triangle", 0.07, { delay: i * 0.09 }));
  }

  gameOver(): void {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.5, "triangle", 0.1, { delay: i * 0.16 }));
  }

  callout(text: string): void {
    this.say(text);
  }

  setAmbience(level: number): void {
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.linearRampToValueAtTime(level, this.ctx.currentTime + 0.4);
    }
  }

  dispose(): void {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* noop */
      }
    }
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
    this.ambienceGain = null;
  }
}
