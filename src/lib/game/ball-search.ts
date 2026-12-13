/**
 * Anti-stuck watchdog for a ball that can no longer roll anywhere.
 *
 * The shipped build only nudged the table every 1.6 s, so a ball wedged in a
 * sealed corner (`Ball search` on screen, forever) could never leave: the nudge
 * is too weak to free a ball that gravity holds against a wall, and the next
 * nudge 1.6 s later did exactly the same thing. This module turns that into a
 * bounded sequence — two nudges at most, then a hard rescue that lifts the ball
 * back onto a clear piece of the bed — so the loop always terminates.
 *
 * "Stuck" is measured by displacement, not only by speed: a ball can sit in a
 * V-shaped corner jittering at 0.3 u/s for ever, which a speed threshold alone
 * would never catch.
 *
 * Pure logic (no Three.js, no DOM) so it can be unit-tested and replayed.
 */

import { ALLEY, FLIPPERS, LANE, TABLE } from "@/lib/game/layout";

export type BallSearchAction = "none" | "nudge" | "rescue";

export interface BallSample {
  x: number;
  y: number;
  z: number;
  /** |velocity| in table units per second. */
  speed: number;
  /** The ball is in play (not drained / not pooled). */
  active: boolean;
  /** True right after launch, while the ball is still leaving the lane. */
  justLaunched?: boolean;
}

export const BALL_SEARCH = {
  /** Below this speed the ball counts as stopped. */
  speedThreshold: 0.22,
  /** …or when it has not left this radius for `driftSeconds`. */
  driftRadius: 0.45,
  driftSeconds: 2.4,
  /** Seconds of being stopped before the first nudge. */
  stuckSeconds: 1.6,
  /** A ball that travels this far has escaped: forget the nudge budget. */
  freeRadius: 1.2,
  /** Nudges before the hard rescue. */
  maxNudges: 2,
  /** Known sealed pockets are rescued quickly instead of waiting for a nudge. */
  pocketSeconds: 0.5,
} as const;

/**
 * The apron beside the flippers: between the sealed side wall at |x| = 2.72 and
 * the table edge (or the shooter lane), below the side guide. It is closed on
 * all four sides and sits outside the drain window, so a ball that ends up in
 * it can only be lifted out.
 */
export function isInApron(x: number, z: number): boolean {
  if (z <= 7.45 || z > TABLE.bottomZ + 0.4) return false;
  return (x > 2.72 && x < LANE.innerX) || (x < -2.72 && x > -TABLE.halfWidth);
}

/** The alley mouth above the closed bus gate: the gate blocks the downhill way out. */
export function isInBusGatePocket(x: number, z: number): boolean {
  return x < ALLEY.innerX && z < ALLEY.gateZ + 0.1 && z > ALLEY.gateZ - 1.5;
}

/** Any spot the ball cannot roll out of on its own. */
export function isSealedPocket(x: number, z: number): boolean {
  return isInApron(x, z) || isInBusGatePocket(x, z);
}

/** A ball waiting on the plunger is not stuck — the player has not shot yet. */
export function isWaitingAtPlunger(x: number, z: number): boolean {
  return x > LANE.innerX - 0.2 && z > LANE.plungerZ - 2.2;
}

/**
 * Held on a flipper: the player is cradling the ball, which is a legal (and
 * useful) pinball move, so the watchdog leaves it alone. A flip frees it.
 */
export function isCradledOnFlipper(x: number, z: number): boolean {
  return Math.abs(x) > 0.1 && Math.abs(x) < FLIPPERS.pivotX + 0.65 && z > FLIPPERS.pivotZ - 1.85 && z < FLIPPERS.pivotZ + 0.75;
}

export class BallSearch {
  private stuck = 0;
  /** Distance covered since the last nudge/rescue, used to clear the budget. */
  private travel = 0;
  private anchorX = Number.NaN;
  private anchorZ = Number.NaN;
  private nudges = 0;
  /** Hard rescues performed on this ball (diagnostics). */
  rescues = 0;
  /** True when the last update looked like a stuck ball (diagnostics). */
  lastStuck = false;

  get nudgeCount(): number {
    return this.nudges;
  }

  get stuckSeconds(): number {
    return this.stuck;
  }

  reset(): void {
    this.stuck = 0;
    this.travel = 0;
    this.anchorX = Number.NaN;
    this.anchorZ = Number.NaN;
    this.nudges = 0;
    this.lastStuck = false;
  }

  private anchor(x: number, z: number): void {
    this.anchorX = x;
    this.anchorZ = z;
  }

  /**
   * Feed one frame. Returns what the caller should do with this ball.
   * The worst-case sequence for a permanently stuck ball is
   * nudge → nudge → rescue, after which it is somewhere it can roll away.
   */
  update(dt: number, ball: BallSample): BallSearchAction {
    this.lastStuck = false;
    if (!ball.active) {
      this.reset();
      return "none";
    }
    if (ball.justLaunched || isWaitingAtPlunger(ball.x, ball.z)) {
      this.stuck = 0;
      this.anchor(ball.x, ball.z);
      return "none";
    }
    if (isCradledOnFlipper(ball.x, ball.z) && ball.speed < 1) {
      this.stuck = 0;
      this.anchor(ball.x, ball.z);
      return "none";
    }
    if (!Number.isFinite(this.anchorX)) this.anchor(ball.x, ball.z);

    const drift = Math.hypot(ball.x - this.anchorX, ball.z - this.anchorZ);
    const stopped = ball.speed < BALL_SEARCH.speedThreshold;

    if (!stopped) {
      // rolling: once it has covered real ground the nudge budget is spent away
      this.travel += ball.speed * dt;
      if (this.travel >= BALL_SEARCH.freeRadius) this.nudges = 0;
      if (drift > BALL_SEARCH.driftRadius) {
        this.stuck = 0;
        this.anchor(ball.x, ball.z);
        return "none";
      }
    }

    this.stuck += dt;
    this.lastStuck = true;

    const pocket = isSealedPocket(ball.x, ball.z);
    const limit = pocket
      ? BALL_SEARCH.pocketSeconds
      : Math.max(BALL_SEARCH.stuckSeconds, stopped ? 0 : BALL_SEARCH.driftSeconds);
    if (this.stuck < limit) return "none";

    this.stuck = 0;
    this.travel = 0;
    this.anchor(ball.x, ball.z);
    if (!pocket && this.nudges < BALL_SEARCH.maxNudges) {
      this.nudges += 1;
      return "nudge";
    }
    this.nudges = 0;
    this.rescues += 1;
    return "rescue";
  }
}
