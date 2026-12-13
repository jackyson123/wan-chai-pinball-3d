import * as THREE from "three";
import { glowTexture, textSprite } from "@/lib/scene/textures";
import { mulberry32, range, type Rng } from "@/lib/game/rng";

/**
 * Pooled VFX: ball trails, spark bursts, impact rings, score popups and rain.
 * Everything is allocated once — no per-frame geometry or material creation.
 */

const TRAIL_POINTS = 18;

type Popup = { sprite: THREE.Sprite; life: number; max: number; rise: number };

export class Effects {
  private readonly rng: Rng = mulberry32(20261213);
  private readonly ballTrails = new Map<number, { mesh: THREE.Mesh; positions: Float32Array; colors: Float32Array; history: THREE.Vector3[] }>();
  private readonly sparks: THREE.Points;
  private readonly sparkPos: Float32Array;
  private readonly sparkCol: Float32Array;
  private readonly sparkLife: Float32Array;
  private readonly sparkSize: Float32Array;
  private readonly sparkVel: Float32Array;
  private readonly sparkGeo: THREE.BufferGeometry;
  private sparkCursor = 0;
  private readonly rings: THREE.Mesh[] = [];
  private readonly ringLife: number[] = [];
  private readonly popups: Popup[] = [];
  private readonly popupTextures = new Map<string, THREE.Texture>();
  private readonly rain: THREE.LineSegments;
  private readonly rainPos: Float32Array;
  private readonly rainSpeed: Float32Array;
  private readonly rainBox = { x: 22, y: 16, z: 34, y0: -1.2, z0: -6 };
  private readonly group = new THREE.Group();
  private neonPulseSources: Array<{ mat: THREE.MeshStandardMaterial; color: THREE.Color; base: number; decay: number }> = [];

  constructor(scene: THREE.Scene, quality: "low" | "high" = "high") {
    this.group.name = "vfx";
    scene.add(this.group);

    /* -------------------------------------------------- sparks */
    const sparkCount = quality === "high" ? 180 : 90;
    this.sparkPos = new Float32Array(sparkCount * 3);
    this.sparkCol = new Float32Array(sparkCount * 3);
    this.sparkLife = new Float32Array(sparkCount);
    this.sparkSize = new Float32Array(sparkCount);
    this.sparkVel = new Float32Array(sparkCount * 3);
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkGeo.setAttribute("aColor", new THREE.BufferAttribute(this.sparkCol, 3));
    this.sparkGeo.setAttribute("aLife", new THREE.BufferAttribute(this.sparkLife, 1));
    this.sparkGeo.setAttribute("aSize", new THREE.BufferAttribute(this.sparkSize, 1));
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: glowTexture() }, uScale: { value: 1 } },
      vertexShader: `
        attribute vec3 aColor; attribute float aLife; attribute float aSize;
        varying vec3 vColor; varying float vLife;
        void main(){
          vColor = aColor; vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * aLife * 320.0 / max(0.001, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; varying vec3 vColor; varying float vLife;
        void main(){
          if (vLife <= 0.0) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor * tex.rgb * 2.0, tex.a * vLife);
        }`,
    });
    this.sparks = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparks.frustumCulled = false;
    this.group.add(this.sparks);

    /* -------------------------------------------------- rings */
    const ringGeo = new THREE.RingGeometry(0.35, 0.75, 32);
    for (let i = 0; i < 10; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      this.group.add(mesh);
      this.rings.push(mesh);
      this.ringLife.push(0);
    }

    /* -------------------------------------------------- rain */
    const drops = quality === "high" ? 460 : 200;
    this.rainPos = new Float32Array(drops * 6);
    this.rainSpeed = new Float32Array(drops);
    for (let i = 0; i < drops; i += 1) {
      const x = range(this.rng, -this.rainBox.x, this.rainBox.x);
      const y = range(this.rng, this.rainBox.y0, this.rainBox.y0 + this.rainBox.y);
      const z = range(this.rng, this.rainBox.z0 - this.rainBox.z / 2, this.rainBox.z0 + this.rainBox.z / 2);
      const len = range(this.rng, 0.35, 0.9);
      this.rainPos.set([x, y, z, x + 0.05, y + len, z], i * 6);
      this.rainSpeed[i] = range(this.rng, 9, 17);
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbfe9ff,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.rain = new THREE.LineSegments(rainGeo, rainMat);
    this.rain.frustumCulled = false;
    this.group.add(this.rain);
  }

  /* ---------------------------------------------------- trails */
  registerBall(id: number, color: THREE.ColorRepresentation): void {
    if (this.ballTrails.has(id)) return;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(TRAIL_POINTS * 2 * 3);
    const colors = new Float32Array(TRAIL_POINTS * 2 * 3);
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const indices: number[] = [];
    for (let i = 0; i < TRAIL_POINTS - 1; i += 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const history: THREE.Vector3[] = [];
    const base = new THREE.Color(color);
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      history.push(new THREE.Vector3());
      const fade = Math.pow(1 - i / TRAIL_POINTS, 1.6);
      const c = base.clone().multiplyScalar(fade * 1.9);
      colors.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
    }
    geo.getAttribute("color").needsUpdate = true;
    this.group.add(mesh);
    this.ballTrails.set(id, { mesh, positions, colors, history });
  }

  updateTrail(id: number, pos: THREE.Vector3, active: boolean, width = 0.14): void {
    const trail = this.ballTrails.get(id);
    if (!trail) return;
    trail.mesh.visible = active;
    if (!active) {
      trail.history.forEach((p) => p.copy(pos));
      return;
    }
    const hist = trail.history;
    for (let i = hist.length - 1; i > 0; i -= 1) hist[i].copy(hist[i - 1]);
    hist[0].copy(pos);
    const p = trail.positions;
    for (let i = 0; i < TRAIL_POINTS; i += 1) {
      const a = hist[i];
      const b = hist[Math.min(i + 1, TRAIL_POINTS - 1)];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = (-dz / len) * width * (1 - i / TRAIL_POINTS);
      const nz = (dx / len) * width * (1 - i / TRAIL_POINTS);
      p.set([a.x + nx, a.y, a.z + nz, a.x - nx, a.y, a.z - nz], i * 6);
    }
    trail.mesh.geometry.getAttribute("position").needsUpdate = true;
  }

  setReducedMotion(on: boolean): void {
    this.rain.visible = !on;
  }

  /* ---------------------------------------------------- bursts */
  burst(at: THREE.Vector3, color: THREE.ColorRepresentation, count = 14, power = 3.4): void {
    const c = new THREE.Color(color);
    const total = this.sparkLife.length;
    for (let i = 0; i < count; i += 1) {
      const idx = this.sparkCursor % total;
      this.sparkCursor += 1;
      const a = this.rng() * Math.PI * 2;
      const up = this.rng();
      const r = range(this.rng, 0.2, 1) * power;
      this.sparkPos.set([at.x, at.y, at.z], idx * 3);
      this.sparkVel.set([Math.cos(a) * r, up * power * 0.9, Math.sin(a) * r], idx * 3);
      this.sparkCol.set([c.r * 1.6, c.g * 1.6, c.b * 1.6], idx * 3);
      this.sparkLife[idx] = 1;
      this.sparkSize[idx] = range(this.rng, 0.5, 1.4);
    }
    this.sparkGeo.getAttribute("position").needsUpdate = true;
    this.sparkGeo.getAttribute("aColor").needsUpdate = true;
    this.sparkGeo.getAttribute("aLife").needsUpdate = true;
    this.sparkGeo.getAttribute("aSize").needsUpdate = true;
  }

  ring(at: THREE.Vector3, color: THREE.ColorRepresentation, size = 2.4): void {
    const idx = this.ringLife.findIndex((l) => l <= 0);
    if (idx < 0) return;
    const mesh = this.rings[idx];
    mesh.position.copy(at);
    mesh.position.y += 0.06;
    mesh.visible = true;
    mesh.scale.setScalar(0.4);
    (mesh.material as THREE.MeshBasicMaterial).color.set(color);
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.ringLife[idx] = 1;
    (mesh.userData as { max?: number }).max = size;
  }

  popup(at: THREE.Vector3, text: string, color = "#ffe0a3"): void {
    let slot = this.popups.find((p) => p.life <= 0);
    if (!slot) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
      sprite.scale.set(2.2, 0.82, 1);
      this.group.add(sprite);
      slot = { sprite, life: 0, max: 1.25, rise: 1.6 };
      this.popups.push(slot);
    }
    const key = `${text}|${color}`;
    let tex = this.popupTextures.get(key);
    if (!tex) {
      if (this.popupTextures.size > 24) {
        const first = this.popupTextures.keys().next().value;
        if (first) {
          this.popupTextures.get(first)?.dispose();
          this.popupTextures.delete(first);
        }
      }
      tex = textSprite(text, color, 84);
      this.popupTextures.set(key, tex);
    }
    slot.sprite.material.map = tex;
    slot.sprite.material.needsUpdate = true;
    slot.sprite.position.copy(at);
    slot.sprite.position.y += 0.8;
    slot.sprite.visible = true;
    slot.sprite.material.opacity = 1;
    slot.sprite.scale.set(2.4, 0.9, 1);
    slot.life = slot.max;
    slot.rise = 1.7;
  }

  registerNeonSource(mat: THREE.MeshStandardMaterial, color: THREE.ColorRepresentation, base: number): void {
    if (this.neonPulseSources.some((s) => s.mat === mat)) return;
    this.neonPulseSources.push({ mat, color: new THREE.Color(color), base, decay: 0 });
  }

  pulseNeon(mat: THREE.MeshStandardMaterial, strength = 3.2): void {
    const src = this.neonPulseSources.find((s) => s.mat === mat);
    if (src) src.decay = Math.max(src.decay, strength);
  }

  update(dt: number): void {
    // sparks
    let sparkDirty = false;
    for (let i = 0; i < this.sparkLife.length; i += 1) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] = Math.max(0, this.sparkLife[i] - dt * 1.5);
      const v = i * 3;
      this.sparkVel[v + 1] -= dt * 5.2;
      this.sparkPos[v] += this.sparkVel[v] * dt;
      this.sparkPos[v + 1] += this.sparkVel[v + 1] * dt;
      this.sparkPos[v + 2] += this.sparkVel[v + 2] * dt;
      sparkDirty = true;
    }
    if (sparkDirty) {
      this.sparkGeo.getAttribute("position").needsUpdate = true;
      this.sparkGeo.getAttribute("aLife").needsUpdate = true;
    }

    // rings
    for (let i = 0; i < this.rings.length; i += 1) {
      if (this.ringLife[i] <= 0) continue;
      this.ringLife[i] = Math.max(0, this.ringLife[i] - dt * 1.7);
      const mesh = this.rings[i];
      const max = (mesh.userData as { max?: number }).max ?? 2.4;
      const t = 1 - this.ringLife[i];
      mesh.scale.setScalar(0.4 + t * max);
      (mesh.material as THREE.MeshBasicMaterial).opacity = this.ringLife[i] * 0.85;
      if (this.ringLife[i] <= 0) mesh.visible = false;
    }

    // popups
    for (const p of this.popups) {
      if (p.life <= 0) continue;
      p.life = Math.max(0, p.life - dt);
      const t = 1 - p.life / p.max;
      p.sprite.position.y += dt * p.rise;
      p.sprite.material.opacity = Math.min(1, (1 - t) * 1.6);
      const s = 2.4 + t * 0.7;
      p.sprite.scale.set(s, s * 0.375, 1);
      if (p.life <= 0) p.sprite.visible = false;
    }

    // neon pulses (signs flash on hits)
    for (const src of this.neonPulseSources) {
      if (src.decay <= 0) continue;
      src.decay = Math.max(0, src.decay - dt * 4.2);
      src.mat.emissiveIntensity = src.base + src.decay;
    }

    // rain
    const p = this.rainPos;
    for (let i = 0; i < this.rainSpeed.length; i += 1) {
      const v = i * 6;
      const dy = this.rainSpeed[i] * dt;
      p[v + 1] -= dy;
      p[v + 4] -= dy;
      if (p[v + 1] < this.rainBox.y0) {
        p[v + 1] += this.rainBox.y;
        p[v + 4] += this.rainBox.y;
      }
    }
    this.rain.geometry.getAttribute("position").needsUpdate = true;
  }

  dispose(): void {
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as THREE.Mesh).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) (mat as THREE.Material).dispose();
    });
    this.sparkGeo.dispose();
    this.popupTextures.forEach((t) => t.dispose());
    this.popupTextures.clear();
  }
}
