/**
 * Pure rules layer for 《灣仔霓虹彈珠台 3D》.
 *
 * Everything that decides score, multiplier, mission progress and ball lifecycle
 * lives here — no Three.js, no DOM, no timers — so it can be unit-tested and
 * replayed deterministically by the engine and the Playwright hooks.
 */

export const NEON_SIGN_COUNT = 5;

export const NEON_SIGNS = [
  { id: 0, name: "合發茶餐廳", english: "Hop Fat Cafe", color: "#ffb43c" },
  { id: 1, name: "永昌五金", english: "Wing Cheong Hardware", color: "#ff3d5a" },
  { id: 2, name: "時代夜總會", english: "Times Nightclub", color: "#ff4fd8" },
  { id: 3, name: "龍鳳麻雀", english: "Lung Fung Mahjong", color: "#43ffa3" },
  { id: 4, name: "華生藥行", english: "Wah Sang Medicine", color: "#3fe6ff" },
] as const;

export const POINTS = {
  bumper: 500,
  sling: 250,
  neonTarget: 1500,
  ferryHit: 800,
  orbit: 3000,
  busAlley: 30000,
  allNeon: 50000,
  multiball: 50000,
  tilt: 0,
} as const;

export const RULES = {
  ballsPerGame: 3,
  ferryHitsForJackpot: 5,
  ferryChainWindow: 7,
  comboWindow: 2.4,
  jackpotBase: 50000,
  jackpotPerHit: 5000,
  orbitLocksForMultiball: 3,
  busCycle: 15,
  busOpenFor: 5,
  busFirstOpenAt: 7,
  ballSaveWindow: 5,
  comboStep: 0.2,
  maxCombo: 9,
} as const;

export type ScoreSource = "bumper" | "sling" | "neon" | "ferry" | "orbit" | "bus" | "jackpot" | "bonus";

export type RulesEvent =
  | { type: "score"; points: number; label: string; source: ScoreSource }
  | { type: "combo"; combo: number }
  | { type: "neon"; index: number; lit: boolean[]; multiplier: number; all: boolean }
  | { type: "lock"; locks: number }
  | { type: "multiball"; balls: number; points: number }
  | { type: "jackpot"; amount: number }
  | { type: "bus-open" }
  | { type: "bus-close" }
  | { type: "ball-saved" }
  | { type: "ball-drained"; ballsRemaining: number; ball: number }
  | { type: "game-over"; score: number }
  | { type: "new-ball"; ball: number };

export interface RulesSnapshot {
  score: number;
  highScore: number;
  ball: number;
  ballsRemaining: number;
  multiplier: number;
  combo: number;
  neon: boolean[];
  neonMultiplier: number;
  ferryHits: number;
  jackpot: number;
  locks: number;
  multiball: boolean;
  ballsInPlay: number;
  busOpen: boolean;
  busIn: number;
  elapsed: number;
  running: boolean;
  gameOver: boolean;
  lastLabel: string;
}

export interface BallSaveState {
  launchedAt: number | null;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class PinballRules {
  score = 0;
  highScore = 0;
  ball = 1;
  ballsRemaining = RULES.ballsPerGame;
  combo = 0;
  comboTimer = 0;
  neon: boolean[] = new Array(NEON_SIGN_COUNT).fill(false);
  neonBonusAwarded = false;
  ferryHits = 0;
  ferryChainTimer = 0;
  locks = 0;
  multiball = false;
  ballsInPlay = 1;
  busOpen = false;
  busCycleTime = 0;
  elapsed = 0;
  running = false;
  gameOver = false;
  lastLabel = "";
  launchedAt: number | null = null;
  private busWasOpen = false;

  reset(highScore = 0): void {
    this.score = 0;
    this.highScore = highScore;
    this.ball = 1;
    this.ballsRemaining = RULES.ballsPerGame;
    this.combo = 0;
    this.comboTimer = 0;
    this.neon = new Array(NEON_SIGN_COUNT).fill(false);
    this.neonBonusAwarded = false;
    this.ferryHits = 0;
    this.ferryChainTimer = 0;
    this.locks = 0;
    this.multiball = false;
    this.ballsInPlay = 1;
    this.busOpen = false;
    this.busWasOpen = false;
    this.busCycleTime = 0;
    this.elapsed = 0;
    this.running = false;
    this.gameOver = false;
    this.lastLabel = "";
    this.launchedAt = null;
  }

  start(): void {
    this.reset(this.highScore);
    this.running = true;
  }

  get neonCount(): number {
    return this.neon.reduce((n, lit) => n + (lit ? 1 : 0), 0);
  }

  get multiplier(): number {
    return clamp(Math.max(1, this.neonCount), 1, NEON_SIGN_COUNT);
  }

  get jackpot(): number {
    return RULES.jackpotBase + this.ferryHits * RULES.jackpotPerHit;
  }

  private award(base: number, label: string, source: ScoreSource): RulesEvent[] {
    const points = Math.round(base * this.multiplier * (1 + this.combo * RULES.comboStep));
    this.score += points;
    this.lastLabel = label;
    this.comboTimer = RULES.comboWindow;
    this.combo = Math.min(RULES.maxCombo, this.combo + 1);
    const events: RulesEvent[] = [{ type: "score", points, label, source }];
    if (this.combo > 1) events.push({ type: "combo", combo: this.combo });
    return events;
  }

  hitBumper(): RulesEvent[] {
    return this.award(POINTS.bumper, "撞鐘", "bumper");
  }

  hitSling(): RulesEvent[] {
    return this.award(POINTS.sling, "彈弓", "sling");
  }

  hitFerry(): RulesEvent[] {
    this.ferryHits = Math.min(RULES.ferryHitsForJackpot, this.ferryHits + 1);
    this.ferryChainTimer = RULES.ferryChainWindow;
    const events = this.award(POINTS.ferryHit, "天星小輪", "ferry");
    if (this.ferryHits >= RULES.ferryHitsForJackpot) {
      const amount = Math.round(this.jackpot * this.multiplier);
      this.score += amount;
      this.lastLabel = "JACKPOT!";
      this.ferryHits = 0;
      this.ferryChainTimer = 0;
      this.comboTimer = RULES.comboWindow;
      this.combo = Math.min(RULES.maxCombo, this.combo + 2);
      events.push({ type: "jackpot", amount });
      events.push({ type: "score", points: amount, label: "天星 JACKPOT", source: "jackpot" });
    }
    return events;
  }

  hitNeon(index: number): RulesEvent[] {
    if (index < 0 || index >= NEON_SIGN_COUNT) return [];
    const events: RulesEvent[] = [];
    if (!this.neon[index]) {
      this.neon[index] = true;
      events.push(...this.award(POINTS.neonTarget, "霓虹招牌", "neon"));
      events.push({
        type: "neon",
        index,
        lit: [...this.neon],
        multiplier: this.multiplier,
        all: this.neonCount === NEON_SIGN_COUNT,
      });
      if (this.neonCount === NEON_SIGN_COUNT && !this.neonBonusAwarded) {
        this.neonBonusAwarded = true;
        const bonus = Math.round(POINTS.allNeon * this.multiplier);
        this.score += bonus;
        events.push({ type: "score", points: bonus, label: "全場霓虹 5x", source: "bonus" });
      }
    } else {
      events.push(...this.award(Math.round(POINTS.neonTarget * 0.35), "霓虹再擊", "neon"));
    }
    return events;
  }

  completeOrbit(): RulesEvent[] {
    const events = this.award(POINTS.orbit, "中銀鋼軌", "orbit");
    if (!this.multiball) {
      this.locks = Math.min(RULES.orbitLocksForMultiball, this.locks + 1);
      events.push({ type: "lock", locks: this.locks });
      if (this.locks >= RULES.orbitLocksForMultiball) {
        this.multiball = true;
        this.ballsInPlay = 3;
        this.locks = 0;
        this.score += POINTS.multiball;
        events.push({ type: "multiball", balls: 3, points: POINTS.multiball });
        events.push({ type: "score", points: POINTS.multiball, label: "三球齊發", source: "bonus" });
      }
    }
    return events;
  }

  enterBusAlley(): RulesEvent[] {
    if (!this.busOpen) return [];
    const events = this.award(POINTS.busAlley, "後巷高分區", "bus");
    return events;
  }

  /** A ball left the table. Returns the ball/game lifecycle events. */
  drain(): RulesEvent[] {
    const events: RulesEvent[] = [];
    const saved =
      this.launchedAt !== null && this.elapsed - this.launchedAt <= RULES.ballSaveWindow && this.ballsInPlay === 1;
    if (saved) {
      this.launchedAt = this.elapsed;
      this.combo = 0;
      this.comboTimer = 0;
      events.push({ type: "ball-saved" });
      return events;
    }
    this.ballsInPlay = Math.max(0, this.ballsInPlay - 1);
    if (this.ballsInPlay > 0) {
      // Multiball: losing one ball keeps the others alive.
      return events;
    }
    this.multiball = false;
    this.combo = 0;
    this.comboTimer = 0;
    // orbit locks persist across balls, so a player can finish the lock bank
    // over the whole game — not only inside one ball
    this.launchedAt = null;
    this.ballsRemaining -= 1;
    events.push({ type: "ball-drained", ballsRemaining: this.ballsRemaining, ball: this.ball });
    if (this.ballsRemaining <= 0) {
      this.running = false;
      this.gameOver = true;
      this.ball = RULES.ballsPerGame;
      this.highScore = Math.max(this.highScore, this.score);
      events.push({ type: "game-over", score: this.score });
    } else {
      this.ball += 1;
      events.push({ type: "new-ball", ball: this.ball });
    }
    return events;
  }

  /** Called when multiball starts so drains decrement per ball. */
  setBallsInPlay(n: number): void {
    this.ballsInPlay = n;
    if (n <= 1) this.multiball = false;
  }

  /** Pure gate schedule: open for `busOpenFor` every `busCycle`, first at `busFirstOpenAt`. */
  static busGateOpenAt(t: number): boolean {
    if (t < RULES.busFirstOpenAt) return false;
    const phase = (t - RULES.busFirstOpenAt) % RULES.busCycle;
    return phase < RULES.busOpenFor;
  }

  /** Seconds until the gate changes state (for the HUD countdown). */
  static busGateCountdown(t: number): number {
    if (t < RULES.busFirstOpenAt) return RULES.busFirstOpenAt - t;
    const phase = (t - RULES.busFirstOpenAt) % RULES.busCycle;
    return phase < RULES.busOpenFor ? RULES.busOpenFor - phase : RULES.busCycle - phase;
  }

  update(dt: number): RulesEvent[] {
    const events: RulesEvent[] = [];
    if (!this.running) return events;
    this.elapsed += dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.combo = 0;
      }
    }
    if (this.ferryChainTimer > 0) {
      this.ferryChainTimer -= dt;
      if (this.ferryChainTimer <= 0) {
        this.ferryChainTimer = 0;
        this.ferryHits = 0;
      }
    }
    this.busCycleTime += dt;
    const open = PinballRules.busGateOpenAt(this.elapsed);
    this.busOpen = open;
    if (open !== this.busWasOpen) {
      this.busWasOpen = open;
      events.push({ type: open ? "bus-open" : "bus-close" });
    }
    return events;
  }

  /** Snapshot for the HUD + Playwright hooks. */
  snapshot(): RulesSnapshot {
    return {
      score: this.score,
      highScore: Math.max(this.highScore, this.score),
      ball: this.ball,
      ballsRemaining: this.ballsRemaining,
      multiplier: this.multiplier,
      combo: this.combo,
      neon: [...this.neon],
      neonMultiplier: this.multiplier,
      ferryHits: this.ferryHits,
      jackpot: this.jackpot,
      locks: this.locks,
      multiball: this.multiball,
      ballsInPlay: this.ballsInPlay,
      busOpen: this.busOpen,
      busIn: PinballRules.busGateCountdown(this.elapsed),
      elapsed: this.elapsed,
      running: this.running,
      gameOver: this.gameOver,
      lastLabel: this.lastLabel,
    };
  }
}
