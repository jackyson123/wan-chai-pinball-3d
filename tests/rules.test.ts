import { describe, expect, it } from "vitest";
import { NEON_SIGNS, PinballRules, POINTS, RULES } from "@/lib/game/rules";

function scoreOf(events: ReturnType<PinballRules["hitBumper"]>): number {
  return events.filter((e) => e.type === "score").reduce((sum, e) => sum + (e.type === "score" ? e.points : 0), 0);
}

describe("PinballRules scoring", () => {
  it("starts a game with 3 balls, 1x multiplier and a fresh mission state", () => {
    const rules = new PinballRules();
    rules.start();
    const s = rules.snapshot();
    expect(s.ball).toBe(1);
    expect(s.ballsRemaining).toBe(RULES.ballsPerGame);
    expect(s.multiplier).toBe(1);
    expect(s.neon.every((v) => v === false)).toBe(true);
    expect(s.locks).toBe(0);
    expect(s.running).toBe(true);
  });

  it("awards bumper points scaled by the combo chain", () => {
    const rules = new PinballRules();
    rules.start();
    const first = scoreOf(rules.hitBumper());
    const second = scoreOf(rules.hitBumper());
    expect(first).toBe(POINTS.bumper);
    expect(second).toBeGreaterThan(first);
    expect(rules.snapshot().combo).toBe(2);
  });

  it("lights five neon signs and lifts the multiplier to 5x with a bonus", () => {
    const rules = new PinballRules();
    rules.start();
    for (let i = 0; i < NEON_SIGNS.length; i += 1) {
      const events = rules.hitNeon(i);
      const neonEvent = events.find((e) => e.type === "neon");
      expect(neonEvent).toBeTruthy();
    }
    const s = rules.snapshot();
    expect(s.multiplier).toBe(5);
    expect(s.neon.every(Boolean)).toBe(true);
    const before = s.score;
    const after = rules.hitBumper();
    expect(after.some((e) => e.type === "score")).toBe(true);
    expect(rules.snapshot().score).toBeGreaterThan(before);
  });

  it("only counts a neon sign once, then pays a smaller repeat value", () => {
    const rules = new PinballRules();
    rules.start();
    const first = scoreOf(rules.hitNeon(0));
    const again = scoreOf(rules.hitNeon(0));
    expect(first).toBe(POINTS.neonTarget);
    expect(again).toBeLessThan(first);
    expect(again).toBeGreaterThan(0);
  });

  it("builds the Star Ferry jackpot and pays it on the fifth consecutive hit", () => {
    const rules = new PinballRules();
    rules.start();
    for (let i = 0; i < RULES.ferryHitsForJackpot - 1; i += 1) {
      const events = rules.hitFerry();
      expect(events.some((e) => e.type === "jackpot")).toBe(false);
    }
    expect(rules.snapshot().jackpot).toBe(RULES.jackpotBase + (RULES.ferryHitsForJackpot - 1) * RULES.jackpotPerHit);
    const finalEvents = rules.hitFerry();
    const jackpot = finalEvents.find((e) => e.type === "jackpot");
    expect(jackpot).toBeTruthy();
    expect(rules.snapshot().ferryHits).toBe(0);
  });

  it("drops the ferry chain when the player stops hitting the ferry", () => {
    const rules = new PinballRules();
    rules.start();
    rules.hitFerry();
    rules.hitFerry();
    rules.update(RULES.ferryChainWindow + 0.5);
    expect(rules.snapshot().ferryHits).toBe(0);
  });

  it("triggers 3-ball multiball on the third orbit lock", () => {
    const rules = new PinballRules();
    rules.start();
    expect(rules.completeOrbit().some((e) => e.type === "multiball")).toBe(false);
    expect(rules.completeOrbit().some((e) => e.type === "multiball")).toBe(false);
    const third = rules.completeOrbit();
    const multi = third.find((e) => e.type === "multiball");
    expect(multi).toBeTruthy();
    if (multi && multi.type === "multiball") expect(multi.balls).toBe(3);
    expect(rules.snapshot().multiball).toBe(true);
    expect(rules.snapshot().locks).toBe(0);
  });

  it("keeps orbit locks across balls so the lock bank can be finished over a game", () => {
    const rules = new PinballRules();
    rules.start();
    rules.completeOrbit();
    rules.completeOrbit();
    rules.launchedAt = null;
    rules.drain();
    expect(rules.snapshot().locks).toBe(2);
    const third = rules.completeOrbit();
    expect(third.some((e) => e.type === "multiball")).toBe(true);
  });

  it("keeps playing through multiball ball losses and only ends after the last ball", () => {
    const rules = new PinballRules();
    rules.start();
    rules.completeOrbit();
    rules.completeOrbit();
    rules.completeOrbit();
    expect(rules.snapshot().ballsInPlay).toBe(3);
    expect(rules.drain()).toHaveLength(0);
    expect(rules.snapshot().ballsInPlay).toBe(2);
    expect(rules.drain()).toHaveLength(0);
    expect(rules.snapshot().ballsInPlay).toBe(1);
    const last = rules.drain();
    expect(last.some((e) => e.type === "ball-drained")).toBe(true);
    expect(rules.snapshot().ballsRemaining).toBe(RULES.ballsPerGame - 1);
  });

  it("saves a ball that drains inside the ball-save window", () => {
    const rules = new PinballRules();
    rules.start();
    rules.launchedAt = rules.elapsed;
    const events = rules.drain();
    expect(events.some((e) => e.type === "ball-saved")).toBe(true);
    expect(rules.snapshot().ballsRemaining).toBe(RULES.ballsPerGame);
  });

  it("ends the game after the third ball and records the high score", () => {
    const rules = new PinballRules();
    rules.start();
    rules.score = 12345;
    for (let i = 0; i < RULES.ballsPerGame; i += 1) {
      rules.launchedAt = null;
      rules.drain();
    }
    const s = rules.snapshot();
    expect(s.gameOver).toBe(true);
    expect(s.running).toBe(false);
    expect(s.highScore).toBe(12345);
  });

  it("opens the bus alley on a 15 second cycle", () => {
    expect(PinballRules.busGateOpenAt(0)).toBe(false);
    expect(PinballRules.busGateOpenAt(RULES.busFirstOpenAt + 0.1)).toBe(true);
    expect(PinballRules.busGateOpenAt(RULES.busFirstOpenAt + RULES.busOpenFor + 0.1)).toBe(false);
    expect(PinballRules.busGateOpenAt(RULES.busFirstOpenAt + RULES.busCycle + 0.1)).toBe(true);
    expect(PinballRules.busGateCountdown(RULES.busFirstOpenAt + 0.1)).toBeCloseTo(RULES.busOpenFor - 0.1, 3);
  });

  it("only scores the back alley while the gate is open", () => {
    const rules = new PinballRules();
    rules.start();
    expect(rules.enterBusAlley()).toHaveLength(0);
    rules.update(RULES.busFirstOpenAt + 0.2);
    const events = rules.enterBusAlley();
    expect(events.some((e) => e.type === "score")).toBe(true);
    expect(rules.snapshot().score).toBeGreaterThanOrEqual(POINTS.busAlley);
  });

  it("updates the combo timer and clears the chain", () => {
    const rules = new PinballRules();
    rules.start();
    rules.hitBumper();
    rules.hitBumper();
    expect(rules.snapshot().combo).toBeGreaterThan(0);
    rules.update(RULES.comboWindow + 0.2);
    expect(rules.snapshot().combo).toBe(0);
  });
});
