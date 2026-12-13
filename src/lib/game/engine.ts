import * as THREE from "three";
import { PinballPhysics } from "@/lib/scene/physics";
import { PinballWorld } from "@/lib/scene/world";
import { GameAudio } from "@/lib/scene/audio";
import { PinballRules, type RulesEvent, type RulesSnapshot } from "@/lib/game/rules";
import { readHighScore, writeHighScore } from "@/lib/game/storage";
import { LANE, ORBIT } from "@/lib/game/layout";

export type Phase = "title" | "playing" | "paused" | "over";

export interface HudState extends RulesSnapshot {
  phase: Phase;
  plunge: number;
  tilt: number;
  muted: boolean;
  fps: number;
  litSigns: number;
}

export type UiEvent =
  | { kind: "toast"; text: string; sub?: string; color?: string }
  | { kind: "flash"; color: string; strength?: number }
  | { kind: "gameover"; score: number; high: number; newRecord: boolean };

export interface EngineOptions {
  onHud?: (state: HudState) => void;
  onEvent?: (event: UiEvent) => void;
  reducedMotion?: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export class PinballEngine {
  private readonly world: PinballWorld;
  private readonly physics: PinballPhysics;
  private readonly audio = new GameAudio();
  private readonly rules = new PinballRules();
  private phase: Phase = "title";
  private raf = 0;
  private last = 0;
  private elapsed = 0;
  private hudAccum = 0;
  private hudDirty = true;
  private frames = 0;
  private fps = 60;
  private fpsAccum = 0;
  private plungeHeld = false;
  private plunge = 0;
  private tiltCount = 0;
  private tiltTimer = 0;
  private tilted = 0;
  private hitstop = 0;
  private timeScale = 1;
  private launchCooldown = 0;
  private serveTimer = 0;
  private stuckTimer = 0;
  private muted = false;
  private previousHigh = 0;
  private readonly ballPos = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly onResize = (): void => {
    this.world.resize(window.innerWidth, window.innerHeight);
  };
  private readonly onVisibility = (): void => {
    if (document.hidden && this.phase === "playing") this.pause();
  };
  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.emit({ kind: "toast", text: "顯示晶片重啟中…", sub: "WebGL context lost — restoring" });
  };
  private readonly onContextRestored = (): void => {
    this.world.rebuildAfterContextRestore();
  };
  private readonly input = {
    left: false,
    right: false,
  };
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly opts: EngineOptions = {}) {
    const deviceMemory = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
    const forced = new URLSearchParams(window.location.search).get("quality");
    const quality = forced === "low" || forced === "high" ? forced : window.innerWidth < 420 && deviceMemory < 4 ? "low" : "high";
    this.world = new PinballWorld(canvas, quality);
    this.world.setReducedMotion(opts.reducedMotion ?? false);
    this.physics = new PinballPhysics({
      onBumper: (id, speed) => this.onBumper(id, speed),
      onTarget: (id) => this.onTarget(id),
      onSling: () => {
        if (this.phase !== "playing") return;
        this.audio.sling();
        this.emitRules(this.rules.hitSling());
      },
      onOrbit: () => this.onOrbit(),
      onAlley: () => this.onAlley(),
      onDrain: () => this.onDrain(),
      onRailHit: (speed) => this.audio.rail(speed),
      onBusHit: () => {
        this.audio.bus();
        this.world.rig.addTrauma(0.16);
      },
    });
    this.rules.highScore = readHighScore();

    window.addEventListener("resize", this.onResize);
    window.addEventListener("orientationchange", this.onResize);
    document.addEventListener("visibilitychange", this.onVisibility);
    canvas.addEventListener("webglcontextlost", this.onContextLost);
    canvas.addEventListener("webglcontextrestored", this.onContextRestored);

    this.muted = false;
    this.publishHud();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
    this.exposeTestHooks();
  }

  /* ------------------------------------------------------------- input */

  private onBumper(id: number, speed: number): void {
    if (this.phase !== "playing") return;
    this.audio.bumper(id);
    this.emitRules(this.rules.hitFerry());
    const b = this.physics.balls.find((x) => x.collisionResponse);
    if (b) {
      this.tmp.set(b.position.x, b.position.y + 0.2, b.position.z);
      this.world.effects.burst(this.tmp, 0xffc46b, 12, 3.2);
      this.world.effects.ring(this.tmp, 0xffb43c, 1.3);
      this.world.effects.popup(this.tmp, id === 0 ? "天星 +!" : "DING", "#ffd79a");
    }
    this.world.rig.addTrauma(clamp(0.1 + speed * 0.012, 0.1, 0.34));
  }

  private onTarget(id: number): void {
    if (this.phase !== "playing") return;
    this.audio.target();
    this.emitRules(this.rules.hitNeon(id));
    const lit = this.rules.neon[id];
    this.world.table.setTargetLit(id, lit);
    if (lit) {
      this.world.street.setSignLit(id, true);
      this.world.rig.punchFov(1.6);
      this.world.rig.addTrauma(0.2);
      this.emit({ kind: "flash", color: "#ffd9a0", strength: 0.16 });
    }
    const target = this.world.table.refs.targets[id];
    if (target) {
      this.tmp.set(target.position.x, 0.7, target.position.z);
      this.world.effects.burst(this.tmp, lit ? "#ffd9a0" : "#9ff3ff", 14, 3.4);
      this.world.effects.popup(this.tmp, lit ? "霓虹點燈" : "+", "#ffe6b0");
    }
  }

  private onOrbit(): void {
    if (this.phase !== "playing") return;
    this.audio.ramp();
    this.emitRules(this.rules.completeOrbit());
    this.tmp.set(ORBIT.cx, 1.2, ORBIT.cz + ORBIT.outerR * 0.8);
    this.world.effects.ring(this.tmp, 0x7fe6ff, 3.4);
    this.world.effects.popup(this.tmp, this.rules.locks > 0 ? `鎖 ${this.rules.locks}/3` : "中銀鋼軌", "#9ff3ff");
    this.world.rig.addTrauma(0.28);
    this.world.rig.punchFov(2.2);
  }

  private onAlley(): void {
    if (this.phase !== "playing") return;
    this.audio.jackpot();
    this.emitRules(this.rules.enterBusAlley());
    this.tmp.set(-5.05, 0.8, -1.6);
    this.world.effects.burst(this.tmp, 0xffb43c, 20, 4);
    this.world.effects.ring(this.tmp, 0xffb43c, 2.6);
    this.world.effects.popup(this.tmp, "後巷 +30K", "#ffd79a");
    this.emit({ kind: "flash", color: "#ffb43c", strength: 0.22 });
  }

  private onDrain(): void {
    if (this.phase !== "playing") return;
    this.audio.drain();
    this.world.rig.addTrauma(0.3);
    const events = this.rules.drain();
    this.handleRules(events);
    if (events.some((e) => e.type === "ball-saved")) {
      this.serveTimer = 0.9;
      this.emit({ kind: "toast", text: "BALL SAVED 救波", sub: "再嚟一次", color: "#43ffa3" });
      this.audio.save();
    } else if (this.rules.gameOver) {
      this.phase = "over";
      const newRecord = this.rules.score >= this.previousHigh && this.rules.score > 0;
      this.rules.highScore = writeHighScore(this.rules.score);
      this.audio.gameOver();
      this.audio.callout("遊戲結束");
      this.emit({ kind: "gameover", score: this.rules.score, high: this.rules.highScore, newRecord });
      this.publishHud();
    } else {
      this.audio.newBall();
      this.emit({ kind: "toast", text: `BALL ${this.rules.ball}`, sub: `剩 ${this.rules.ballsRemaining} 球`, color: "#9ff3ff" });
      this.serveTimer = 1.1;
    }
  }

  private handleRules(events: RulesEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case "multiball": {
          const spawned = this.physics.spawnExtraBalls(e.balls - 1);
          this.rules.setBallsInPlay(1 + spawned.length);
          this.audio.multiball();
          this.audio.callout("三球齊發！");
          this.emit({ kind: "toast", text: "MULTIBALL 三球齊發", sub: "鎖 3 條鋼軌達成", color: "#ffd79a" });
          this.emit({ kind: "flash", color: "#9ff3ff", strength: 0.3 });
          this.hitstop = 0.09;
          this.timeScale = 0.06;
          this.world.rig.addTrauma(0.45);
          this.world.rig.punchFov(5);
          for (let i = 0; i < 3; i += 1) {
            this.tmp.set(ORBIT.cx + (i - 1) * 0.6, 1.4, ORBIT.cz + 2.4);
            this.world.effects.burst(this.tmp, i === 0 ? 0x9ff3ff : 0xffd79a, 22, 5);
            this.world.effects.ring(this.tmp, 0x7fe6ff, 3.6);
          }
          break;
        }
        case "jackpot": {
          this.audio.jackpot();
          this.audio.callout("Jackpot！");
          this.emit({ kind: "toast", text: "天星 JACKPOT", sub: `+${e.amount.toLocaleString("en-HK")}`, color: "#ffd79a" });
          this.emit({ kind: "flash", color: "#ffe0a3", strength: 0.34 });
          this.hitstop = 0.08;
          this.timeScale = 0.08;
          this.world.rig.addTrauma(0.5);
          this.world.rig.punchFov(6);
          const ferry = this.world.table.refs.ferry.position;
          this.world.effects.burst(ferry, 0xffd79a, 30, 6);
          this.world.effects.ring(ferry, 0xffc46b, 4.2);
          break;
        }
        case "score": {
          this.world.rig.punchFov(Math.min(1.4, e.points / 40000));
          break;
        }
        case "combo": {
          if (e.combo >= 4) this.emit({ kind: "toast", text: `COMBO x${e.combo}`, sub: "連擊", color: "#ff9fe0" });
          break;
        }
        default:
          break;
      }
    }
    this.publishHud();
  }

  private emitRules(events: RulesEvent[]): void {
    this.handleRules(events);
    const scoreEvent = [...events].reverse().find((e) => e.type === "score") as { points: number; label: string } | undefined;
    if (scoreEvent) this.emitScoreAtBall(scoreEvent.points, scoreEvent.label);
  }

  private emitScoreAtBall(points: number, label: string): void {
    const ball = this.physics.balls.find((b) => b.collisionResponse);
    if (!ball || points < 1200) return;
    this.tmp.set(ball.position.x, ball.position.y + 0.5, ball.position.z);
    this.world.effects.popup(this.tmp, `${label} ${points.toLocaleString("en-HK")}`, "#ffe6b0");
  }

  private emit(event: UiEvent): void {
    this.opts.onEvent?.(event);
  }

  /* ------------------------------------------------------------ lifecycle */

  start(): void {
    this.audio.resume();
    this.previousHigh = readHighScore();
    this.rules.start();
    this.phase = "playing";
    this.plunge = 0;
    this.plungeHeld = false;
    this.tiltCount = 0;
    this.tiltTimer = 0;
    this.tilted = 0;
    this.world.street.signs.forEach((_, i) => this.world.street.setSignLit(i, false));
    this.world.table.refs.targets.forEach((_, i) => this.world.table.setTargetLit(i, false));
    this.physics.setAllBallsInactive();
    this.rules.highScore = readHighScore();
    this.audio.callout("準備開波");
    this.emit({ kind: "toast", text: "BALL 1 · 拉弓發射", sub: "SPACE 或右下掣", color: "#9ff3ff" });
    this.timeScale = 1;
    this.hitstop = 0;
    this.physics.setAllBallsInactive();
    this.serveBall();
    this.publishHud();
  }

  restart(): void {
    this.start();
  }

  pause(): void {
    if (this.phase !== "playing") return;
    this.phase = "paused";
    this.audio.setAmbience(0.015);
    this.publishHud();
  }

  resume(): void {
    if (this.phase !== "paused") return;
    this.phase = "playing";
    this.audio.resume();
    this.audio.setAmbience(0.045);
    this.publishHud();
  }

  togglePause(): void {
    if (this.phase === "playing") this.pause();
    else if (this.phase === "paused") this.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.audio.setMuted(muted);
    this.publishHud();
  }

  setReducedMotion(on: boolean): void {
    this.world.setReducedMotion(on);
  }

  /** Explicit flipper control from keyboard, touch pads or the test hook. */
  setFlipper(side: "left" | "right", pressed: boolean): void {
    if (this.phase !== "playing" || this.tilted > 0) return;
    const wasPressed = side === "left" ? this.input.left : this.input.right;
    if (side === "left") this.input.left = pressed;
    else this.input.right = pressed;
    if (pressed && !wasPressed) this.audio.flipper();
    this.physics.setFlipper(side === "left" ? -1 : 1, pressed);
  }

  setPlunger(held: boolean): void {
    if (this.phase !== "playing") return;
    this.audio.resume();
    if (held && !this.plungeHeld) {
      this.plungeHeld = true;
      this.plunge = 0;
    } else if (!held && this.plungeHeld) {
      this.plungeHeld = false;
      this.releasePlunger();
    }
  }

  private releasePlunger(): void {
    const ball = this.physics.balls.find((b) => b.collisionResponse && b.position.x > LANE.innerX - 0.2 && b.position.z > LANE.plungerZ - 2.2);
    if (!ball) return;
    const power = 0.55 + this.plunge * 0.45;
    this.physics.launch(power);
    this.audio.launch();
    this.audio.callout("開波！");
    this.launchCooldown = 0.55;
    this.rules.launchedAt = this.rules.elapsed;
    this.world.rig.addTrauma(0.18);
    this.world.rig.punchFov(2.4);
    this.plunge = 0;
    this.publishHud();
  }

  nudge(direction = 1): void {
    if (this.phase !== "playing") return;
    this.physics.nudge(direction);
    this.audio.bus();
    this.world.rig.addTrauma(0.22);
    this.audio.resume();
    if (this.tilted > 0) return;
    if (this.tiltTimer <= 0) this.tiltCount = 0;
    this.tiltTimer = 4.5;
    this.tiltCount += 1;
    if (this.tiltCount >= 3) {
      this.tilted = 6;
      this.tiltCount = 0;
      this.physics.setFlipper(-1, false);
      this.physics.setFlipper(1, false);
      this.input.left = false;
      this.input.right = false;
      this.audio.tilt();
      this.audio.callout("Tilt！");
      this.emit({ kind: "toast", text: "TILT 犯規", sub: "唔好再拍機", color: "#ff5a72" });
      this.emit({ kind: "flash", color: "#ff3d5a", strength: 0.28 });
      this.world.rig.addTrauma(0.5);
    }
  }

  getHighScore(): number {
    return Math.max(this.rules.highScore, this.rules.score);
  }

  /* ------------------------------------------------------------ main loop */

  private loop(now: number): void {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (!this.last) this.last = now;
    const rawDt = (now - this.last) / 1000;
    this.last = now;
    const dt = clamp(rawDt, 0, 0.06);
    this.frames += 1;
    this.fpsAccum += rawDt;
    if (this.fpsAccum > 0.5) {
      this.fps = Math.round(this.frames / this.fpsAccum);
      this.frames = 0;
      this.fpsAccum = 0;
      this.hudDirty = true;
    }
    this.update(dt);
    this.render(dt);
    this.hudAccum += dt;
    if (this.hudDirty && this.hudAccum > 0.1) {
      this.hudAccum = 0;
      this.hudDirty = false;
      this.publishHud();
    }
  }

  private update(rawDt: number): void {
    if (this.phase === "playing") {
      this.elapsed += rawDt;
      this.audio.tick(rawDt);
      if (this.tiltTimer > 0) {
        this.tiltTimer -= rawDt;
        if (this.tiltTimer <= 0) this.tiltCount = 0;
      }
      if (this.tilted > 0) {
        this.tilted = Math.max(0, this.tilted - rawDt);
        if (this.tilted === 0) this.emit({ kind: "toast", text: "TILT OK", sub: "可以再打", color: "#43ffa3" });
      }
      this.launchCooldown = Math.max(0, this.launchCooldown - rawDt);
      if (this.serveTimer > 0) {
        this.serveTimer -= rawDt;
        if (this.serveTimer <= 0) this.serveBall();
      }
      if (this.plungeHeld) this.plunge = Math.min(1, this.plunge + rawDt / 0.85);

      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
        if (this.hitstop <= 0) this.timeScale = 1;
      }
      const scaled = rawDt * this.timeScale;
      this.physics.step(scaled);
      this.emitRules(this.rules.update(rawDt));
      this.physics.setBusOpen(this.rules.busOpen);
      this.world.table.setBusGateOpen(this.rules.busOpen);

      // stuck-ball search
      const ball = this.physics.balls.find((b) => b.collisionResponse);
      if (ball && this.launchCooldown <= 0) {
        const speed = this.physics.speedOf(ball);
        const atPlunger = ball.position.z > LANE.plungerZ - 1.4 && ball.position.x > LANE.innerX;
        if (!atPlunger && speed < 0.22) {
          this.stuckTimer += rawDt;
          if (this.stuckTimer > 1.6) {
            this.stuckTimer = 0;
            this.physics.nudge(ball.position.x > 0 ? -1 : 1);
            this.emit({ kind: "toast", text: "球卡住 · 自動拍機", sub: "Ball search", color: "#9ff3ff" });
          }
        } else {
          this.stuckTimer = 0;
        }
      }
    }

    // visuals follow the body quaternions even while paused (freeze is fine)
    const states = this.physics.flipperStates;
    this.world.table.setFlipperAngles(states[0]?.theta ?? 30, states[1]?.theta ?? 30);
    this.world.table.setPlungerPull(this.plunge);
    this.world.table.setLockLamps(this.rules.locks);
    this.world.table.setLaneGateOpen(!this.physics.activeBalls.some((b) => b.position.x > LANE.innerX));

    // ball meshes + trails
    for (let i = 0; i < this.physics.balls.length; i += 1) {
      const body = this.physics.balls[i];
      const visible = body.collisionResponse && body.position.y > -1;
      this.ballPos.set(body.position.x, body.position.y, body.position.z);
      this.tmp.set(body.velocity.x, body.velocity.y, body.velocity.z);
      this.world.syncBall(i, this.ballPos, visible, this.tmp);
      this.world.effects.updateTrail(i, this.ballPos, visible && this.phase === "playing", 0.16);
    }
  }

  private serveBall(): void {
    this.physics.serveBall(0);
    this.rules.setBallsInPlay(1);
    this.launchCooldown = 0.4;
    this.plunge = 0;
    this.serveTimer = 0;
    this.publishHud();
  }

  private render(dt: number): void {
    this.world.render(dt, this.elapsed, {
      busOpen: this.rules.busOpen,
      locks: this.rules.locks,
      combo: this.rules.combo,
    });
  }

  private publishHud(): void {
    if (!this.opts.onHud) return;
    this.opts.onHud({
      ...this.rules.snapshot(),
      phase: this.phase,
      plunge: this.plunge,
      tilt: this.tilted,
      muted: this.muted,
      fps: this.fps,
      litSigns: this.rules.neonCount,
    });
  }

  /* --------------------------------------------------------------- QA hooks */

  private exposeTestHooks(): void {
    const api = {
      getState: () => ({
        ...this.rules.snapshot(),
        phase: this.phase,
        plunge: this.plunge,
        tilt: this.tilted,
        fps: this.fps,
        diagnostics: this.world.diagnostics,
        balls: this.physics.balls.map((b) => ({
          x: Number(b.position.x.toFixed(2)),
          y: Number(b.position.y.toFixed(2)),
          z: Number(b.position.z.toFixed(2)),
          active: b.collisionResponse,
          speed: Number(this.physics.speedOf(b).toFixed(2)),
          vy: Number(b.velocity.y.toFixed(2)),
          wx: Number(b.angularVelocity.x.toFixed(1)),
          wz: Number(b.angularVelocity.z.toFixed(1)),
        })),
      }),
      start: () => this.start(),
      setFlipper: (side: "left" | "right", pressed: boolean) => this.setFlipper(side, pressed),
      setPlunger: (held: boolean) => this.setPlunger(held),
      nudge: () => this.nudge(1),
      pause: () => this.pause(),
      resume: () => this.resume(),
      setMuted: (m: boolean) => this.setMuted(m),
      /** Advance the real simulation headlessly (QA determinism, stability runs). */
      advance: (seconds: number) => {
        const step = 1 / 60;
        const n = Math.min(36000, Math.round(seconds / step));
        for (let i = 0; i < n; i += 1) {
          this.update(step);
        }
        this.publishHud();
        return this.rules.snapshot();
      },
      sceneStats: () => this.world.diagnostics,
      contacts: () => this.physics.debugContacts(),
      dumpPlayfield: () => {
        const mat = this.world.table.surface.material as THREE.MeshPhysicalMaterial;
        const img = mat.map?.image as HTMLCanvasElement | undefined;
        if (!img) return "";
        const small = document.createElement("canvas");
        small.width = 256;
        small.height = 512;
        const ctx = small.getContext("2d");
        ctx?.drawImage(img, 0, 0, 256, 512);
        return small.toDataURL("image/jpeg", 0.8);
      },
      debugLight: (mode: string) => this.world.debugLight(mode),
      soloSurface: (on: boolean) => {
        const surface = this.world.table.surface;
        this.world.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh && !(o as THREE.Sprite).isSprite && !(o as THREE.Points).isPoints) return;
          if (o === surface) return;
          o.visible = !on;
        });
        if (!on) this.world.scene.traverse((o) => { o.visible = true; });
        return true;
      },
      debugVeil: (mode: string) => {
        const glass = this.world.scene.getObjectByName("glassCover");
        if (glass) glass.visible = mode !== "glass" && mode !== "both";
        this.world.scene.fog = mode === "fog" || mode === "both" ? null : this.world.scene.fog;
        return { glassVisible: glass?.visible ?? null };
      },
      paintSurface: (mode: string) => {
        const mesh = this.world.table.surface;
        if (mode === "red") {
          mesh.material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
        } else if (mode === "map") {
          const src = mesh.material as THREE.MeshPhysicalMaterial;
          mesh.material = new THREE.MeshBasicMaterial({ map: src.map ?? null });
        } else if (mode === "normal") {
          mesh.material = new THREE.MeshNormalMaterial();
        }
        return {
          visible: mesh.visible,
          position: mesh.position.toArray(),
          inScene: Boolean(mesh.parent),
          parentName: mesh.parent?.name ?? null,
          scale: mesh.scale.toArray(),
        };
      },
      mapInfo: () => {
        const mat = this.world.table.surface.material as THREE.MeshBasicMaterial;
        return {
          hasMap: Boolean(mat.map),
          mapWidth: (mat.map?.image as { width?: number } | undefined)?.width ?? 0,
          mapHeight: (mat.map?.image as { height?: number } | undefined)?.height ?? 0,
          color: `#${mat.color.getHexString()}`,
          colorScalar: mat.color.r,
        };
      },
      ready: true,
    };
    (window as unknown as { __pinball?: typeof api }).__pinball = api;
  }

  get canvasSize(): { width: number; height: number } {
    return { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("orientationchange", this.onResize);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.audio.dispose();
    this.physics.dispose();
    this.world.dispose();
    if ((window as unknown as { __pinball?: unknown }).__pinball) {
      delete (window as unknown as { __pinball?: unknown }).__pinball;
    }
  }
}
