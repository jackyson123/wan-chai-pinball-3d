import { describe, expect, it } from "vitest";
import { BALL_SEARCH, BallSearch, isInApron, isInBusGatePocket, isSealedPocket } from "@/lib/game/ball-search";
import { PinballPhysics } from "@/lib/scene/physics";
import { LANE, TABLE } from "@/lib/game/layout";

/**
 * Ball search must always terminate.
 *
 * The live build nudged the table every 1.6 s and nothing else, so a ball
 * pinned in the sealed apron on the right (between x = 2.72 and the shooter
 * lane, below z = 7.45) stayed there for the whole game while the screen said
 * `球卡住 · 自動拍機` — the loop Jacky reported. These tests pin down the
 * bounded sequence nudge → nudge → rescue and the zones that count as sealed.
 */

const DT = 1 / 60;

function feed(search: BallSearch, seconds: number, sample: Omit<Parameters<BallSearch["update"]>[1], "active"> & { active?: boolean }) {
  const actions: string[] = [];
  let t = 0;
  while (t < seconds - 1e-9) {
    const action = search.update(DT, { active: true, ...sample });
    if (action !== "none") actions.push(`${t.toFixed(2)}:${action}`);
    t += DT;
  }
  return actions;
}

describe("ball search zones", () => {
  it("knows the sealed apron on both sides of the flippers", () => {
    // the pocket Jacky's ball sat in: right of x = 2.72, past the guides
    expect(isInApron(3.5, 9.4)).toBe(true);
    expect(isInApron(3.2, 10.4)).toBe(true);
    // its mirror on the left
    expect(isInApron(-4.4, 8.4)).toBe(true);
    // the playfield above the guide is fine
    expect(isInApron(3.2, 6.0)).toBe(false);
    expect(isInApron(0, 9.0)).toBe(false);
    // the shooter lane is not a pocket
    expect(isInApron(4.9, 10.0)).toBe(false);
    expect(isSealedPocket(3.5, 9.4)).toBe(true);
  });

  it("knows the alley mouth above the closed bus gate", () => {
    expect(isInBusGatePocket(-5.1, -4.44)).toBe(true);
    expect(isInBusGatePocket(-5.1, -1.2)).toBe(false);
    expect(isInBusGatePocket(-3.0, -4.44)).toBe(false);
  });
});

describe("ball search sequence", () => {
  it("rescues a ball in the sealed apron without wasting nudges", () => {
    const search = new BallSearch();
    const actions = feed(search, 3, { x: 3.5, y: TABLE.ballRadius, z: 9.6, speed: 0 });
    const [firstTime, firstKind] = actions[0].split(":");
    expect(firstKind).toBe("rescue");
    expect(Number(firstTime)).toBeCloseTo(BALL_SEARCH.pocketSeconds, 1);
    expect(actions.filter((a) => a.endsWith("nudge"))).toHaveLength(0);
    expect(search.rescues).toBeGreaterThanOrEqual(1);
  });

  it("gives a ball stuck in the open field two nudges, then lifts it out", () => {
    const search = new BallSearch();
    const actions = feed(search, 6, { x: 0, y: TABLE.ballRadius, z: -4.9, speed: 0 });
    expect(actions.map((a) => a.split(":")[1])).toEqual(["nudge", "nudge", "rescue"]);
    const times = actions.map((a) => Number(a.split(":")[0]));
    expect(times[0]).toBeCloseTo(BALL_SEARCH.stuckSeconds, 1);
    expect(times[1]).toBeCloseTo(BALL_SEARCH.stuckSeconds * 2, 1);
    expect(times[2]).toBeCloseTo(BALL_SEARCH.stuckSeconds * 3, 1);
    expect(search.rescues).toBe(1);
  });

  it("never nudges forever: a ball that will not move is lifted out again and again", () => {
    const search = new BallSearch();
    const actions = feed(search, 20, { x: 0, y: TABLE.ballRadius, z: -4.9, speed: 0 });
    const nudges = actions.filter((a) => a.endsWith("nudge")).length;
    const rescues = actions.filter((a) => a.endsWith("rescue")).length;
    // 20 s of a hopeless ball: 4 cycles of (nudge, nudge, rescue)
    expect(rescues).toBeGreaterThanOrEqual(3);
    expect(nudges).toBeLessThanOrEqual(rescues * 2);
    expect(search.rescues).toBe(rescues);
  });

  it("catches a ball jittering in a corner instead of only a stopped one", () => {
    const search = new BallSearch();
    // wedged in the left guide corner: it shivers at 0.3 u/s but never travels
    const actions = feed(search, 9, { x: -5.07, y: TABLE.ballRadius, z: 5.6, speed: 0.3 });
    const kinds = actions.map((a) => a.split(":")[1]);
    expect(kinds[0]).toBe("nudge");
    expect(Number(actions[0].split(":")[0])).toBeCloseTo(BALL_SEARCH.driftSeconds, 1);
    expect(kinds).toContain("rescue");
    expect(kinds.filter((k) => k === "nudge").length).toBeGreaterThanOrEqual(2);
  });

  it("leaves a ball cradled on a flipper alone", () => {
    const search = new BallSearch();
    expect(feed(search, 10, { x: -1.9, y: TABLE.ballRadius, z: 7.6, speed: 0 })).toEqual([]);
    expect(feed(search, 10, { x: 1.9, y: TABLE.ballRadius, z: 7.6, speed: 0 })).toEqual([]);
  });

  it("leaves a ball waiting on the plunger alone", () => {
    const search = new BallSearch();
    expect(feed(search, 20, { x: LANE.innerX + 0.62, y: TABLE.ballRadius, z: LANE.plungerZ, speed: 0 })).toEqual([]);
  });

  it("does not touch a ball that is rolling", () => {
    const search = new BallSearch();
    const actions: string[] = [];
    for (let t = 0; t < 6; t += DT) {
      const action = search.update(DT, { active: true, x: 0, y: TABLE.ballRadius, z: -3 + t * 3, speed: 3 });
      if (action !== "none") actions.push(action);
    }
    expect(actions).toEqual([]);
  });

  it("forgets the nudge budget once the ball has really moved", () => {
    const search = new BallSearch();
    // stuck long enough for both nudges
    feed(search, BALL_SEARCH.stuckSeconds * 2 + 0.1, { x: 0, y: TABLE.ballRadius, z: 0, speed: 0 });
    expect(search.nudgeCount).toBe(2);
    // then it rolls away for a while
    let z = 0;
    for (let t = 0; t < 3; t += DT) {
      z += 3 * DT;
      search.update(DT, { active: true, x: 0, y: TABLE.ballRadius, z, speed: 3 });
    }
    expect(search.nudgeCount).toBe(0);
  });
});

describe("physics rescue", () => {
  it("drops the rescued ball on clear bed, not into another pocket", () => {
    const p = new PinballPhysics();
    p.setAllBallsInactive();
    const ball = p.placeBall(3.5, 9.6);
    expect(isInApron(ball.position.x, ball.position.z)).toBe(true);
    const where = p.rescueBall(ball);
    expect(where).toBe("playfield");
    expect(isInApron(ball.position.x, ball.position.z)).toBe(false);
    expect(Math.abs(ball.position.z)).toBeLessThan(3.5);
    expect(ball.velocity.z).toBeGreaterThan(0);
    expect(ball.collisionResponse).toBe(true);
    // and it keeps rolling instead of stopping on the spot
    let travelled = 0;
    let lastZ = ball.position.z;
    for (let i = 0; i < 90; i += 1) {
      p.step(DT);
      travelled += Math.abs(ball.position.z - lastZ);
      lastZ = ball.position.z;
    }
    expect(travelled).toBeGreaterThan(1.5);
  });

  it("puts a ball stuck inside the shooter lane back on the plunger", () => {
    const p = new PinballPhysics();
    p.setAllBallsInactive();
    const ball = p.placeBall(LANE.innerX + 0.62, 4.0);
    expect(p.rescueBall(ball)).toBe("plunger");
    expect(ball.position.z).toBeCloseTo(LANE.plungerZ, 5);
    expect(p.speedOf(ball)).toBe(0);
  });
});

describe("right side of the table", () => {
  /**
   * The reported bug: a ball that came down the right wall (between x = 2.72 and
   * the shooter lane at 4.35) fell into the sealed apron because the left side
   * had a guide rail and the right side did not.
   */
  it("funnels a ball that rolls down the right wall back onto the right flipper", () => {
    const p = new PinballPhysics();
    p.setAllBallsInactive();
    const ball = p.placeBall(3.6, 2.0);
    ball.velocity.set(0.1, 0, 2.2);
    let reachedFlipperBase = false;
    let inApron = false;
    for (let i = 0; i < 600; i += 1) {
      p.step(DT);
      if (!ball.collisionResponse) break;
      if (isInApron(ball.position.x, ball.position.z)) inApron = true;
      if (ball.position.x < 3.0 && ball.position.z > 6.8 && ball.position.z < 8.2) reachedFlipperBase = true;
    }
    expect(inApron).toBe(false);
    expect(reachedFlipperBase).toBe(true);
  });

  it("keeps the sealed apron empty: nothing dropped above the guide gets in", () => {
    for (const startZ of [0, 2, 4, 5.2, 6]) {
      const p = new PinballPhysics();
      p.setAllBallsInactive();
      const ball = p.placeBall(3.9, startZ);
      ball.velocity.set(0, 0, 1.5);
      let entered = false;
      for (let i = 0; i < 900; i += 1) {
        p.step(DT);
        if (!ball.collisionResponse) break;
        if (isInApron(ball.position.x, ball.position.z)) entered = true;
      }
      expect(entered, `start z=${startZ}`).toBe(false);
    }
  });
});
