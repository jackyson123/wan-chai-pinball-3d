import * as THREE from "three";
import { SCENE } from "@/lib/game/layout";

/**
 * Isometric diorama camera with automatic viewport framing (desktop landscape to
 * phone portrait) plus trauma-based shake and an additive FOV punch.
 */

const MAX_OFFSET = 0.36;
const MAX_ROLL = 0.055;
const TRAUMA_DECAY = 1.5;

function pseudoNoise(t: number, seed: number): number {
  const x = Math.sin(t * 12.9898 + seed * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

export class CameraRig {
  private readonly target = new THREE.Vector3(0, 0.3, -0.4);
  private readonly baseDir = new THREE.Vector3(
    Math.sin(SCENE.cameraAzimuth) * Math.cos(SCENE.cameraElevation),
    Math.sin(SCENE.cameraElevation),
    Math.cos(SCENE.cameraAzimuth) * Math.cos(SCENE.cameraElevation),
  ).normalize();
  private basePos = new THREE.Vector3();
  private distance = 28;
  private trauma = 0;
  private time = 0;
  private fovPunch = 0;
  private baseFov = 38;
  private framePoints: THREE.Vector3[] = [];
  private reducedMotion = false;

  constructor(private readonly camera: THREE.PerspectiveCamera) {
    this.buildFramePoints();
    this.frame(camera.aspect);
  }

  private buildFramePoints(): void {
    const xs = [-6.0, 6.0];
    const ys = [0.0, 2.0];
    const zs = [-11.4, 11.3];
    for (const x of xs) for (const y of ys) for (const z of zs) this.framePoints.push(new THREE.Vector3(x, y, z));
    // keep the rooftop neon just inside the top edge of the frame
    this.framePoints.push(new THREE.Vector3(0, 3.6, -9.2));
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    if (on) this.trauma = 0;
  }

  /** Fit the whole diorama in view for the given aspect ratio. */
  frame(aspect: number): void {
    const fov = aspect < 0.85 ? 46 : aspect < 1.3 ? 42 : 38;
    this.baseFov = fov;
    this.camera.fov = fov + this.fovPunch;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    const dir = this.baseDir.clone().negate();
    const project = (dist: number): number => {
      const pos = this.target.clone().addScaledVector(dir, -dist);
      const m = new THREE.Matrix4().lookAt(pos, this.target, new THREE.Vector3(0, 1, 0));
      const q = new THREE.Quaternion().setFromRotationMatrix(m).invert();
      let worst = 0;
      for (const p of this.framePoints) {
        const v = p.clone().sub(pos).applyQuaternion(q);
        // camera space: -z forward
        const z = -v.z;
        if (z <= 0.2) continue;
        const ny = Math.abs(v.y / (z * Math.tan((fov * Math.PI) / 360)));
        const nx = Math.abs(v.x / (z * Math.tan((fov * Math.PI) / 360) * aspect));
        worst = Math.max(worst, nx, ny);
      }
      return worst;
    };

    let lo = 12;
    let hi = 70;
    for (let i = 0; i < 22; i += 1) {
      const mid = (lo + hi) / 2;
      if (project(mid) > 0.92) lo = mid;
      else hi = mid;
    }
    this.distance = (lo + hi) / 2;
    this.basePos.copy(this.target).addScaledVector(dir, -this.distance);
    this.camera.position.copy(this.basePos);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
  }

  addTrauma(amount: number): void {
    if (this.reducedMotion) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  punchFov(deg: number): void {
    if (this.reducedMotion) return;
    this.fovPunch = Math.min(10, this.fovPunch + deg);
  }

  update(dt: number): void {
    this.time += dt;
    this.camera.position.copy(this.basePos);
    const drift = this.reducedMotion ? 0 : 1;
    this.camera.position.x += Math.sin(this.time * 0.23) * 0.06 * drift;
    this.camera.position.y += Math.sin(this.time * 0.31 + 1.2) * 0.05 * drift;
    this.camera.lookAt(this.target);

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - TRAUMA_DECAY * dt);
      const shake = this.trauma * this.trauma;
      const freq = this.time * 34;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      this.camera.position.addScaledVector(right, MAX_OFFSET * shake * pseudoNoise(freq, 1));
      this.camera.position.addScaledVector(up, MAX_OFFSET * shake * pseudoNoise(freq, 2));
      this.camera.rotation.z += MAX_ROLL * shake * pseudoNoise(freq, 3);
    }

    if (this.fovPunch > 0.001) {
      this.fovPunch *= Math.exp(-dt / 0.22);
      if (this.fovPunch < 0.001) this.fovPunch = 0;
      this.camera.fov = this.baseFov + this.fovPunch;
      this.camera.updateProjectionMatrix();
    }
  }

  get distanceToTable(): number {
    return this.distance;
  }
}
