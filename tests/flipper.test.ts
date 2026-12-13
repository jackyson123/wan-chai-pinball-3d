import { describe, expect, it } from "vitest";
import { PinballPhysics } from "@/lib/scene/physics";
import { FLIPPERS, TABLE } from "@/lib/game/layout";

/**
 * Flipper feel regressions.
 *
 * The shipped build clamped a radian budget (omega * dt) against `theta`, which
 * is stored in degrees, so the bat crawled at ~0.3°/frame: a 64° swing took
 * about 3.8 s and every shot felt mushy. These tests pin down the coil speed,
 * the clean flat strike and the no-tunnel guarantee.
 */

const DT = 1 / 60;
const DEG = Math.PI / 180;
const SPAN = FLIPPERS.restAngle - FLIPPERS.upAngle; // degrees of travel

describe("flipper feel", () => {
  it("raises through the full 64° arc at coil speed", () => {
    const p = new PinballPhysics();
    p.setFlipper(-1, true);
    const perFrame: number[] = [];
    let frames = 0;
    for (let i = 0; i < 30; i += 1) {
      p.step(DT);
      frames += 1;
      perFrame.push(p.flipperStates[0].theta);
      if (p.flipperStates[0].theta <= FLIPPERS.upAngle + 1e-9) break;
    }
    expect(p.flipperStates[0].theta).toBeCloseTo(FLIPPERS.upAngle, 4);
    // ~22 ms of coil travel lands inside two rendered frames at 60 fps
    expect(frames).toBeLessThanOrEqual(2);
    // first frame has already covered more than half the arc
    expect(FLIPPERS.restAngle - perFrame[0]).toBeGreaterThan(SPAN * 0.5);
  });

  it("springs back to rest quickly after release", () => {
    const p = new PinballPhysics();
    p.setFlipper(-1, true);
    for (let i = 0; i < 10; i += 1) p.step(DT);
    expect(p.flipperStates[0].theta).toBeCloseTo(FLIPPERS.upAngle, 4);
    p.setFlipper(-1, false);
    let frames = 0;
    for (let i = 0; i < 30; i += 1) {
      p.step(DT);
      frames += 1;
      if (p.flipperStates[0].theta >= FLIPPERS.restAngle - 1e-9) break;
    }
    expect(p.flipperStates[0].theta).toBeCloseTo(FLIPPERS.restAngle, 4);
    expect(frames).toBeLessThanOrEqual(4);
  });

  it("sends an inlane ball up-table along the bed, not into the air", () => {
    const p = new PinballPhysics();
    p.setAllBallsInactive();
    const ball = p.serveBall(0);
    ball.position.set(-1.65, TABLE.ballRadius + 0.02, 6.2);
    ball.velocity.set(0.35, 0, 3.6);
    ball.angularVelocity.set(0, 0, 0);

    let flipped = false;
    let peakSpeed = 0;
    let upSpeed = 0;
    let maxY = 0;
    for (let i = 0; i < 120; i += 1) {
      if (!flipped && ball.position.z > FLIPPERS.pivotZ - 0.2 && ball.position.z < FLIPPERS.pivotZ + 0.6) {
        p.setFlipper(-1, true);
        flipped = true;
      }
      p.step(DT);
      if (flipped) {
        peakSpeed = Math.max(peakSpeed, p.speedOf(ball));
        upSpeed = Math.max(upSpeed, -ball.velocity.z);
      }
      maxY = Math.max(maxY, ball.position.y);
    }
    expect(flipped).toBe(true);
    expect(peakSpeed).toBeGreaterThan(25);
    expect(upSpeed).toBeGreaterThan(20);
    // a clean strike stays flat on the bed instead of popping over the bat
    expect(maxY).toBeLessThan(1.2);
    expect(p.balls[0].collisionResponse).toBe(true);
  });

  it("never lets a fast ball tunnel through the bat", () => {
    for (const side of [-1, 1] as const) {
      const p = new PinballPhysics();
      p.setAllBallsInactive();
      const ball = p.serveBall(0);
      const rest = FLIPPERS.restAngle * DEG;
      // axis direction of this bat, from pivot toward tip
      const dir =
        side < 0 ? { x: Math.cos(rest), z: Math.sin(rest) } : { x: -Math.cos(rest), z: Math.sin(rest) };
      const p1 = { x: dir.z, z: -dir.x };
      const n = p1.z < 0 ? p1 : { x: -p1.x, z: -p1.z }; // outward face toward up-table
      const pivot = { x: side * FLIPPERS.pivotX, z: FLIPPERS.pivotZ };
      const along = FLIPPERS.length * 0.6;
      const gap = TABLE.ballRadius + 0.16;
      ball.position.set(pivot.x + dir.x * along + n.x * gap, TABLE.ballRadius + 0.01, pivot.z + dir.z * along + n.z * gap);
      // fire straight at the bat at the game's top speed, with the flipper rising
      ball.velocity.set(-n.x * 34, 0, -n.z * 34);
      ball.angularVelocity.set(0, 0, 0);
      p.setFlipper(side, true);
      let deepest = 99;
      for (let i = 0; i < 30; i += 1) {
        p.step(DT);
        const s = (ball.position.x - pivot.x) * n.x + (ball.position.z - pivot.z) * n.z;
        deepest = Math.min(deepest, s);
        expect(Number.isFinite(ball.position.x)).toBe(true);
        expect(ball.position.y).toBeGreaterThan(0.3);
      }
      // the contact surface is at gap - ballRadius = 0.16 from the axis; the
      // ball must stay on the playfield side of it
      expect(deepest).toBeGreaterThan(0.02);
    }
  });

  it("keeps the ball cradled on a held flipper instead of dropping through", () => {
    const p = new PinballPhysics();
    p.setAllBallsInactive();
    const ball = p.serveBall(0);
    ball.position.set(-1.2, TABLE.ballRadius + 0.01, 7.6);
    ball.velocity.set(0, 0, 3);
    p.setFlipper(-1, true);
    for (let i = 0; i < 20; i += 1) p.step(DT);
    for (let i = 0; i < 120; i += 1) p.step(DT);
    if (ball.collisionResponse) {
      expect(ball.position.y).toBeGreaterThan(0.3);
      expect(ball.position.z).toBeLessThan(TABLE.bottomZ);
    }
  });
});
