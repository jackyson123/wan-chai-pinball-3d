import * as CANNON from "cannon-es";
import { ALLEY, BUMPERS, FLIPPERS, LANE, ORBIT, SLINGS, TABLE, TARGETS, WALLS } from "@/lib/game/layout";

/**
 * cannon-es rigid-body pinball simulation.
 *
 * The table is rendered level for the diorama camera; "downhill" is modelled by
 * tilting world gravity toward +Z, which keeps the ball planted on the bed and
 * rolling toward the flippers exactly like an inclined table.
 */

export interface PhysicsCallbacks {
  onBumper?: (id: number, speed: number) => void;
  onTarget?: (id: number) => void;
  onSling?: (side: number) => void;
  onOrbit?: () => void;
  onAlley?: () => void;
  onDrain?: (ballId: number) => void;
  onRailHit?: (speed: number) => void;
  onBusHit?: () => void;
}

export interface FlipperState {
  theta: number;
  target: number;
}

export type BallBody = CANNON.Body;

const DEG = Math.PI / 180;
const INV_DEG = 180 / Math.PI;
const Y_AXIS = new CANNON.Vec3(0, 1, 0);
/**
 * Fixed physics substep. The flipper is rotated inside every substep so a fast
 * swing sweeps the ball instead of teleporting over it: at 50 rad/s a 1/240
 * substep moves the bat ~0.27 u at mid-span, enough to slip past a 0.42 u ball,
 * while 1/480 halves that and keeps every strike clean.
 */
const SUBSTEP = 1 / 480;
const MAX_SUBSTEPS = 20;

/** Clear landing pads for multiball, below the target bank and right of the bus. */
const EXTRA_SPAWNS = [
  { x: -1.15, z: -2.55, vx: -2.4, vz: 4.4 },
  { x: 1.15, z: -2.55, vx: 2.4, vz: 4.4 },
] as const;

/**
 * Clear landing pads for the ball-search rescue. Same strip as the multiball
 * spawns, so a lifted ball always lands in open bed with room to roll.
 */
const RESCUE_SPAWNS = [
  { x: -0.85, z: -2.6, vx: -1.1, vz: 3.0 },
  { x: 0.85, z: -2.6, vx: 1.1, vz: 3.0 },
] as const;

export class PinballPhysics {
  readonly world: CANNON.World;
  readonly balls: BallBody[] = [];
  readonly flippers: Array<{ body: CANNON.Body; theta: number; target: number; side: -1 | 1 }> = [];
  private readonly ballMat = new CANNON.Material("ball");
  private readonly wallMat = new CANNON.Material("wall");
  private readonly flipperMat = new CANNON.Material("flipper");
  private readonly bumperMat = new CANNON.Material("bumper");
  private readonly targets: CANNON.Body[] = [];
  private readonly targetCooldown = new Map<number, number>();
  private readonly bumperCooldown = new Map<number, number>();
  private laneGate: CANNON.Body;
  private busGate: CANNON.Body;
  private laneGateCooldown = 0;
  private orbitCooldown = 0;
  private alleyCooldown = 0;
  private railCooldown = 0;
  private busCooldown = 0;
  private gateKickCooldown = 0;
  private ringKickCooldown = 0;
  private nookKickCooldown = 0;
  private rescueSerial = 0;
  private readonly tmp = new CANNON.Vec3();
  private elapsed = 0;
  private acc = 0;
  private spawnSerial = 0;
  private busOpen = false;

  constructor(private readonly cb: PhysicsCallbacks = {}) {
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -22, 9.4) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = false;
    (world.solver as CANNON.GSSolver).iterations = 14;
    world.defaultContactMaterial.friction = 0.02;
    this.world = world;

    const ballWall = new CANNON.ContactMaterial(this.ballMat, this.wallMat, {
      friction: 0.06,
      restitution: 0.42,
      contactEquationRelaxation: 4,
    });
    const ballFlipper = new CANNON.ContactMaterial(this.ballMat, this.flipperMat, {
      friction: 0.12,
      restitution: 0.46,
      contactEquationStiffness: 1e8,
    });
    const ballBumper = new CANNON.ContactMaterial(this.ballMat, this.bumperMat, {
      friction: 0.02,
      restitution: 1.02,
    });
    world.addContactMaterial(ballWall);
    world.addContactMaterial(ballFlipper);
    world.addContactMaterial(ballBumper);

    // bed
    const bed = new CANNON.Body({
      mass: 0,
      shape: new CANNON.Box(new CANNON.Vec3(9.0, 0.5, 13.5)),
      material: this.wallMat,
      position: new CANNON.Vec3(0, -0.5, 0),
    });
    world.addBody(bed);

    // walls
    for (const seg of WALLS) {
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dz, dx);
      const height = seg.height ?? TABLE.railHeight;
      const thickness = seg.kind === "steel" ? 0.12 : 0.16;
      const body = new CANNON.Body({
        mass: 0,
        material: this.wallMat,
        shape: new CANNON.Box(new CANNON.Vec3(len / 2, height / 2, thickness / 2)),
        position: new CANNON.Vec3((seg.x1 + seg.x2) / 2, height / 2, (seg.z1 + seg.z2) / 2),
      });
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -angle);
      body.addEventListener("collide", (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
        if (!this.isBall(e.body) || this.railCooldown > 0) return;
        const rel = e.contact.getImpactVelocityAlongNormal();
        if (Math.abs(rel) > 6) {
          this.railCooldown = 0.08;
          this.cb.onRailHit?.(Math.abs(rel));
        }
      });
      world.addBody(body);
    }

    // flippers
    for (const side of [-1, 1] as const) {
      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        material: this.flipperMat,
        position: new CANNON.Vec3(side * FLIPPERS.pivotX, FLIPPERS.height / 2 + 0.01, FLIPPERS.pivotZ),
      });
      body.addShape(
        new CANNON.Box(new CANNON.Vec3(FLIPPERS.length / 2, FLIPPERS.height / 2, FLIPPERS.width / 2)),
        new CANNON.Vec3(FLIPPERS.length / 2, 0, 0),
      );
      const theta = FLIPPERS.restAngle;
      const phi = side < 0 ? -theta * DEG : Math.PI + theta * DEG;
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), phi);
      world.addBody(body);
      this.flippers.push({ body, theta, target: theta, side });
    }

    // bumpers
    for (const b of BUMPERS) {
      const body = new CANNON.Body({
        mass: 0,
        material: this.bumperMat,
        shape: new CANNON.Cylinder(b.r, b.r, 0.6, 14),
        position: new CANNON.Vec3(b.x, 0.3, b.z),
      });
      body.addEventListener("collide", (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
        if (!this.isBall(e.body)) return;
        const now = this.elapsed;
        const last = this.bumperCooldown.get(b.id) ?? -1;
        if (now - last < 0.16) return;
        this.bumperCooldown.set(b.id, now);
        // punch the ball outward + slightly up so bumper clusters stay lively
        const dx = e.body.position.x - b.x;
        const dz = e.body.position.z - b.z;
        const len = Math.hypot(dx, dz) || 1;
        const speed = 5.4;
        e.body.velocity.x += (dx / len) * speed;
        e.body.velocity.z += (dz / len) * speed;
        e.body.velocity.y = Math.max(e.body.velocity.y, 0.9);
        this.cb.onBumper?.(b.id, Math.abs(e.contact.getImpactVelocityAlongNormal()));
      });
      world.addBody(body);
    }

    // neon standup targets
    TARGETS.forEach((t) => {
      const body = new CANNON.Body({
        mass: 0,
        material: this.wallMat,
        shape: new CANNON.Box(new CANNON.Vec3(0.5, 0.33, 0.09)),
        position: new CANNON.Vec3(t.x, 0.33, t.z),
      });
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), t.ry);
      body.addEventListener("collide", (e: { body: CANNON.Body }) => {
        if (!this.isBall(e.body)) return;
        const now = this.elapsed;
        const last = this.targetCooldown.get(t.id) ?? -1;
        if (now - last < 1.1) return;
        this.targetCooldown.set(t.id, now);
        // standup targets spring the ball away along the contact normal so it
        // cannot camp against the target face
        const kx = e.body.position.x - t.x;
        const kz = e.body.position.z - t.z;
        const klen = Math.hypot(kx, kz) || 1;
        e.body.velocity.x += (kx / klen) * 5.2 + (kx >= 0 ? 1.8 : -1.8);
        e.body.velocity.z += (kz / klen) * 3.4;
        e.body.velocity.y = Math.max(e.body.velocity.y, 0.7);
        this.cb.onTarget?.(t.id);
      });
      world.addBody(body);
      this.targets.push(body);
    });

    // slingshot wedges
    for (const s of SLINGS) {
      const body = new CANNON.Body({
        mass: 0,
        material: this.bumperMat,
        shape: new CANNON.Box(new CANNON.Vec3(0.62, 0.32, 0.14)),
        position: new CANNON.Vec3(s.x, 0.32, s.z),
      });
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), s.side * -0.62);
      body.addEventListener("collide", (e: { body: CANNON.Body }) => {
        if (!this.isBall(e.body)) return;
        e.body.velocity.x += s.side * -5.2;
        e.body.velocity.z -= 3.0;
        e.body.velocity.y = Math.max(e.body.velocity.y, 1.2);
        this.cb.onSling?.(s.side);
      });
      world.addBody(body);
    }

    // Bank of China tower plinth: the orbit's inner wall
    const towerBase = new CANNON.Body({
      mass: 0,
      material: this.wallMat,
      shape: new CANNON.Cylinder(ORBIT.innerR, ORBIT.innerR, 1.2, 20),
      position: new CANNON.Vec3(ORBIT.cx, 0.6, ORBIT.cz),
    });
    world.addBody(towerBase);

    // orbit outer ring with an entry gap on the +X side
    const segments = 26;
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      const gap = Math.atan2(Math.sin(mid), Math.cos(mid));
      if (Math.abs(gap) < ORBIT.gapHalfAngle) continue;
      const x0 = ORBIT.cx + Math.cos(a0) * ORBIT.outerR;
      const z0 = ORBIT.cz + Math.sin(a0) * ORBIT.outerR;
      const x1 = ORBIT.cx + Math.cos(a1) * ORBIT.outerR;
      const z1 = ORBIT.cz + Math.sin(a1) * ORBIT.outerR;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.06;
      const angle = Math.atan2(z1 - z0, x1 - x0);
      const b = new CANNON.Body({
        mass: 0,
        material: this.wallMat,
        shape: new CANNON.Box(new CANNON.Vec3(len / 2, 0.45, 0.1)),
        position: new CANNON.Vec3((x0 + x1) / 2, 0.45, (z0 + z1) / 2),
      });
      b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -angle);
      world.addBody(b);
    }

    // bus body (a big bouncy obstacle beside the alley)
    const busGeo = new CANNON.Body({
      mass: 0,
      material: this.bumperMat,
      shape: new CANNON.Box(new CANNON.Vec3(0.74, 0.81, 1.65)),
      position: new CANNON.Vec3(-3.72, 0.97, -1.25),
    });
    busGeo.addEventListener("collide", (e: { body: CANNON.Body }) => {
      if (!this.isBall(e.body) || this.busCooldown > 0) return;
      this.busCooldown = 0.2;
      this.cb.onBusHit?.();
    });
    world.addBody(busGeo);

    // one-way gates
    this.laneGate = new CANNON.Body({
      mass: 0,
      material: this.wallMat,
      shape: new CANNON.Box(new CANNON.Vec3(0.72, 0.35, 0.08)),
      position: new CANNON.Vec3(LANE.innerX + 0.7, 0.35, LANE.topZ - 0.05),
    });
    this.laneGate.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), -0.35);
    world.addBody(this.laneGate);

    this.busGate = new CANNON.Body({
      mass: 0,
      material: this.wallMat,
      shape: new CANNON.Box(new CANNON.Vec3(0.52, 0.38, 0.07)),
      position: new CANNON.Vec3(-5.09, 0.38, ALLEY.gateZ),
    });
    world.addBody(this.busGate);

    // three-ball pool
    for (let i = 0; i < 3; i += 1) {
      const body = new CANNON.Body({
        mass: 0.16,
        material: this.ballMat,
        shape: new CANNON.Sphere(TABLE.ballRadius),
        position: new CANNON.Vec3(LANE.innerX + 0.62, TABLE.ballRadius + 0.02, LANE.plungerZ),
      });
      body.linearDamping = 0.02;
      body.angularDamping = 0.05;
      body.allowSleep = false;
      body.collisionResponse = false;
      world.addBody(body);
      this.balls.push(body);
    }
  }

  private isBall(body: CANNON.Body): boolean {
    return this.balls.includes(body);
  }

  /**
   * One fixed substep of flipper travel. `theta` is stored in degrees while
   * `FLIPPERS.omega` is rad/s, so the per-substep cap is converted to degrees
   * here — the old code clamped a radian budget against a degree value, which
   * slowed the whole swing to ~0.3°/frame (about 3.8 s for the 64° arc).
   */
  private stepFlippers(dt: number): void {
    for (const f of this.flippers) {
      const rising = f.target < f.theta;
      const omega = rising ? FLIPPERS.omega : FLIPPERS.returnOmega;
      const maxStep = omega * INV_DEG * dt;
      const delta = Math.max(-maxStep, Math.min(maxStep, f.target - f.theta));
      if (delta === 0) {
        if (f.body.angularVelocity.y !== 0) f.body.angularVelocity.set(0, 0, 0);
        continue;
      }
      f.theta += delta;
      const phi = f.side < 0 ? -f.theta * DEG : Math.PI + f.theta * DEG;
      f.body.quaternion.setFromAxisAngle(Y_AXIS, phi);
      f.body.angularVelocity.set(0, ((f.side < 0 ? -1 : 1) * delta * DEG) / dt, 0);
      f.body.aabbNeedsUpdate = true;
    }
  }

  get activeBalls(): BallBody[] {
    return this.balls.filter((b) => b.collisionResponse && b.position.y > -1);
  }

  get flipperStates(): FlipperState[] {
    return this.flippers.map((f) => ({ theta: f.theta, target: f.target }));
  }

  /** Put one ball in the shooter lane, ready for the plunger. */
  serveBall(index = 0): BallBody {
    const ball = this.balls[index];
    ball.type = CANNON.Body.DYNAMIC;
    ball.collisionResponse = true;
    ball.wakeUp();
    ball.velocity.setZero();
    ball.angularVelocity.setZero();
    ball.position.set(LANE.innerX + 0.62, TABLE.ballRadius + 0.02, LANE.plungerZ);
    ball.wakeUp();
    return ball;
  }

  spawnExtraBalls(count: number): BallBody[] {
    const spawned: BallBody[] = [];
    const base = this.spawnSerial++;
    for (const ball of this.balls) {
      if (spawned.length >= count) break;
      if (ball.collisionResponse) continue;
      // Multiball drops its extra balls into the clear strip between the neon
      // target bank and the bumpers. The old spawn point sat on top of target
      // #2 and inside its twin, so the contact solver flung both into the air
      // and out of the table.
      const spot = EXTRA_SPAWNS[(base + spawned.length) % EXTRA_SPAWNS.length];
      ball.type = CANNON.Body.DYNAMIC;
      ball.collisionResponse = true;
      ball.wakeUp();
      ball.velocity.setZero();
      ball.angularVelocity.setZero();
      ball.position.set(spot.x, TABLE.ballRadius + 0.02, spot.z);
      ball.velocity.set(spot.vx, 0, spot.vz);
      ball.wakeUp();
      spawned.push(ball);
    }
    return spawned;
  }

  /** Remove a ball from play (locked, drained or collected). */
  deactivate(ball: BallBody): void {
    ball.type = CANNON.Body.STATIC;
    ball.collisionResponse = false;
    ball.velocity.setZero();
    ball.angularVelocity.setZero();
    ball.position.set(0, -6, 0);
  }

  setAllBallsInactive(): void {
    this.balls.forEach((b) => this.deactivate(b));
  }

  /** QA hook / ball search: drop a ball at a table position with no spin. */
  placeBall(x: number, z: number, index = 0): BallBody {
    const ball = this.balls[index];
    ball.type = CANNON.Body.DYNAMIC;
    ball.collisionResponse = true;
    ball.wakeUp();
    ball.velocity.setZero();
    ball.angularVelocity.setZero();
    ball.position.set(x, TABLE.ballRadius + 0.02, z);
    ball.wakeUp();
    return ball;
  }

  /**
   * Ball search's last resort: lift a stuck ball out and put it back somewhere
   * it can roll again. A ball stopped inside the shooter lane goes back on the
   * plunger (the player shoots again); anything else lands on a clear pad above
   * the bumpers with a gentle downhill push.
   */
  rescueBall(ball: BallBody): "plunger" | "playfield" {
    if (ball.position.x > LANE.innerX - 0.05 && ball.position.z > LANE.topZ) {
      ball.position.set(LANE.innerX + 0.62, TABLE.ballRadius + 0.02, LANE.plungerZ);
      ball.velocity.setZero();
      ball.angularVelocity.setZero();
      ball.wakeUp();
      return "plunger";
    }
    const spot = RESCUE_SPAWNS[this.rescueSerial++ % RESCUE_SPAWNS.length];
    ball.position.set(spot.x, TABLE.ballRadius + 0.02, spot.z);
    ball.velocity.set(spot.vx, 0, spot.vz);
    ball.angularVelocity.set(0, 0, 0);
    ball.wakeUp();
    return "playfield";
  }

  launch(power: number): void {
    const ball = this.activeBalls.find((b) => b.position.x > LANE.innerX - 0.2 && b.position.z > LANE.plungerZ - 2.5);
    if (!ball) return;
    const p = Math.max(0.2, Math.min(1, power));
    ball.velocity.set((p - 0.5) * 0.8, 1.2, -(16 + p * 13));
    ball.angularVelocity.set(ball.velocity.z / TABLE.ballRadius, 0, 0);
    ball.wakeUp();
  }

  nudge(dir: number): void {
    for (const ball of this.activeBalls) {
      ball.velocity.x += dir * 2.6;
      ball.velocity.z -= 1.1;
      ball.velocity.y = Math.max(ball.velocity.y, 1.4);
      ball.wakeUp();
    }
  }

  setFlipper(side: -1 | 1, pressed: boolean): void {
    const f = this.flippers.find((x) => x.side === side);
    if (!f) return;
    f.target = pressed ? FLIPPERS.upAngle : FLIPPERS.restAngle;
  }

  disableFlippers(): void {
    this.flippers.forEach((f) => {
      f.target = FLIPPERS.restAngle;
    });
  }

  setBusOpen(open: boolean): void {
    this.busOpen = open;
    this.busGate.collisionResponse = !open;
  }

  get isBusOpen(): boolean {
    return this.busOpen;
  }

  step(dt: number): void {
    this.elapsed += dt;
    this.orbitCooldown = Math.max(0, this.orbitCooldown - dt);
    this.alleyCooldown = Math.max(0, this.alleyCooldown - dt);
    this.railCooldown = Math.max(0, this.railCooldown - dt);
    this.busCooldown = Math.max(0, this.busCooldown - dt);
    this.gateKickCooldown = Math.max(0, this.gateKickCooldown - dt);
    this.ringKickCooldown = Math.max(0, this.ringKickCooldown - dt);
    this.nookKickCooldown = Math.max(0, this.nookKickCooldown - dt);

    // the shooter-lane flap opens whenever a ball is in or near the lane mouth,
    // then closes behind it so a ball in the playfield cannot roll back in.
    const nearMouth = this.activeBalls.some(
      (b) => b.position.x > LANE.innerX - 0.35 && b.position.z > LANE.topZ - 1.9,
    );
    if (nearMouth) this.laneGateCooldown = 0.9;
    else this.laneGateCooldown = Math.max(0, this.laneGateCooldown - dt);
    this.laneGate.collisionResponse = this.laneGateCooldown <= 0;

    // Fixed substeps driven by hand: the flipper has to rotate a little inside
    // every substep, so the contact solver sees a real sweep. cannon-es's
    // internal step() gives no hook between substeps.
    this.acc = Math.min(this.acc + dt, 0.06);
    let steps = 0;
    while (this.acc >= SUBSTEP && steps < MAX_SUBSTEPS) {
      this.stepFlippers(SUBSTEP);
      this.world.step(SUBSTEP);
      this.acc -= SUBSTEP;
      steps += 1;
    }
    if (steps === MAX_SUBSTEPS) this.acc = 0;

    for (const ball of this.balls) {
      if (!ball.collisionResponse) continue;
      // shooter-lane exit kicker: cleanly throw the ball out of the lane mouth
      // into the upper playfield so every launch reaches the orbit entry
      if (ball.position.x > LANE.innerX + 0.15 && ball.position.z < LANE.topZ + 0.85) {
        const launchSpeed = Math.max(9, ball.velocity.length() * 0.72);
        ball.position.x = LANE.innerX - 0.62;
        ball.velocity.set(-0.58 * launchSpeed, 1.1, -0.81 * launchSpeed);
        ball.angularVelocity.set(ball.velocity.z / TABLE.ballRadius, 0, 0);
      }
      // hard caps keep the sim stable on slow frames
      const v = ball.velocity;
      const speed = v.length();
      if (speed > 34) v.scale(34 / speed, v);
      if (ball.position.y < -3 || Math.abs(ball.position.x) > 8 || ball.position.z > 13) {
        this.deactivate(ball);
        this.cb.onDrain?.(this.balls.indexOf(ball));
        continue;
      }
      if (ball.position.z > 10.35 && Math.abs(ball.position.x) < 2.7) {
        this.deactivate(ball);
        this.cb.onDrain?.(this.balls.indexOf(ball));
        continue;
      }
      if (ball.position.y < TABLE.ballRadius - 0.06 && ball.position.z < 10) {
        ball.position.y = TABLE.ballRadius;
        if (ball.velocity.y < 0) ball.velocity.y *= -0.2;
      }
      // orbit shot: the ball rides the tower ring, then the rail throws it back
      // into the playfield (keeps it from pinning against the tower's uphill face)
      const dx = ball.position.x - ORBIT.cx;
      const dz = ball.position.z - ORBIT.cz;
      const dist = Math.hypot(dx, dz);
      if (
        this.orbitCooldown <= 0 &&
        dist > ORBIT.innerR + 0.05 &&
        dist < ORBIT.outerR + 0.15 &&
        dz < -0.35 &&
        ball.velocity.z < 0.5
      ) {
        this.orbitCooldown = 2.4;
        ball.velocity.set(-7.6, 0.8, 6.2);
        ball.angularVelocity.set(ball.velocity.z / TABLE.ballRadius, 0, 0);
        this.cb.onOrbit?.();
      }
      // back-alley bonus behind the bus
      if (
        this.alleyCooldown <= 0 &&
        ball.position.x < ALLEY.innerX - 0.02 &&
        ball.position.z > ALLEY.gateZ + 0.4 &&
        ball.position.z < ALLEY.bottomZ
      ) {
        this.alleyCooldown = 2.5;
        this.cb.onAlley?.();
      }

      // A shut bus gate throws the ball back into the playfield. Without this a
      // ball rolling up the left lane stopped dead against the closed gate,
      // pinned there by gravity, and ball search could never free it.
      if (
        this.gateKickCooldown <= 0 &&
        !this.busOpen &&
        ball.position.x < ALLEY.innerX &&
        ball.position.z < ALLEY.gateZ + 0.15 &&
        ball.position.z > ALLEY.gateZ - 1.5 &&
        Math.hypot(ball.velocity.x, ball.velocity.z) < 3
      ) {
        this.gateKickCooldown = 0.6;
        // straight out sideways is not enough — the mouth's corner holds the
        // ball — so the flap throws it diagonally back into the playfield
        ball.velocity.x = Math.max(ball.velocity.x, 5.4);
        ball.velocity.z = Math.min(ball.velocity.z, -5.4);
        ball.velocity.y = Math.max(ball.velocity.y, 1.0);
        ball.wakeUp();
      }

      // The strip between the rightmost neon target and the shooter-lane wall
      // is a dead end: a ball that dribbles into it jams in the corner above
      // the target, where gravity holds it. Shove it back into the playfield.
      if (
        this.nookKickCooldown <= 0 &&
        ball.position.x > 3.15 &&
        ball.position.z < -4.15 &&
        ball.position.z > -5.6 &&
        Math.hypot(ball.velocity.x, ball.velocity.z) < 1.2
      ) {
        this.nookKickCooldown = 0.5;
        ball.velocity.x = Math.min(ball.velocity.x, -2.6);
        ball.velocity.y = Math.max(ball.velocity.y, 0.7);
        ball.wakeUp();
      }

      // The orbit ring's channel only opens on the +X side, so a ball that
      // settles inside it walks along the channel toward that gap instead of
      // soaking there (the orbit kicker above only covers the upper half).
      if (
        this.ringKickCooldown <= 0 &&
        dist > ORBIT.innerR + 0.12 &&
        dist < ORBIT.outerR + 0.05 &&
        this.speedOf(ball) < 0.7
      ) {
        this.ringKickCooldown = 0.8;
        const theta = Math.atan2(dz, dx);
        const spin = theta >= 0 ? 1 : -1;
        ball.velocity.set(Math.sin(theta) * spin * 6.5, 0.3, -Math.cos(theta) * spin * 6.5);
        ball.angularVelocity.set(0, 0, 0);
        ball.wakeUp();
      }
    }
  }

  dispose(): void {
    this.world.bodies.slice().forEach((b) => this.world.removeBody(b));
    this.world.contactmaterials.slice().forEach((m) => this.world.removeContactMaterial(m));
    this.balls.length = 0;
    this.flippers.length = 0;
    this.targets.length = 0;
  }

  /** Approximate ball speed, used by the HUD/QA hooks. */
  speedOf(ball: BallBody): number {
    this.tmp.set(ball.velocity.x, ball.velocity.y, ball.velocity.z);
    return this.tmp.length();
  }

  debugContacts(): Array<{ ox: number; oz: number; oy: number; shape: string; half?: [number, number, number] }> {
    return this.world.contacts
      .filter((c) => this.isBall(c.bi) || this.isBall(c.bj))
      .map((c) => {
        const other = this.isBall(c.bi) ? c.bj : c.bi;
        const shape = other.shapes[0] as CANNON.Box | CANNON.Cylinder | CANNON.Sphere | undefined;
        const half = (shape as CANNON.Box | undefined)?.halfExtents;
        return {
          ox: Number(other.position.x.toFixed(2)),
          oy: Number(other.position.y.toFixed(2)),
          oz: Number(other.position.z.toFixed(2)),
          shape: shape?.constructor?.name ?? "?",
          half: half ? [Number(half.x.toFixed(2)), Number(half.y.toFixed(2)), Number(half.z.toFixed(2))] : undefined,
        };
      });
  }

  get targetBodies(): readonly CANNON.Body[] {
    return this.targets;
  }
}
