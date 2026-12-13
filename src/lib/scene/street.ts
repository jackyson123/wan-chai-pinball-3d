import * as THREE from "three";
import { NEON_SIGNS } from "@/lib/game/rules";
import { MaterialLibrary, PALETTE } from "@/lib/scene/materials";
import { ModelKit, box, cyl, roundedRectShape } from "@/lib/scene/models";
import { asphaltTexture, glowTexture, shopSignTexture, signTexture, streakTexture } from "@/lib/scene/textures";
import { mergeStatic } from "@/lib/scene/merge";

/**
 * The rainy Wan Chai street the table sits in: layered buildings, the five
 * mission neon signs, lamp posts, stalls, lantern strings, puddles and wet
 * asphalt reflections. Built as near / mid / far layers for depth.
 */

export interface SignRef {
  mat: THREE.MeshBasicMaterial;
  glow: THREE.Sprite;
  color: string;
  light: number;
  targetLight: number;
  baseGlow: [number, number];
}

export class StreetScene {
  readonly group = new THREE.Group();
  readonly signs: SignRef[] = [];
  private readonly puddles: THREE.Mesh[] = [];
  private readonly lanterns: THREE.Mesh[] = [];
  private readonly decoSigns: THREE.MeshBasicMaterial[] = [];

  constructor(private readonly lib: MaterialLibrary, quality: "low" | "high") {
    this.group.name = "street";
    const kit = new ModelKit(lib);

    /* ------------------------------------------------- ground */
    const baseShape = roundedRectShape(44, 58, 2.6);
    const baseGeo = new THREE.ExtrudeGeometry(baseShape, { depth: 1.5, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 3 });
    const base = new THREE.Mesh(baseGeo, lib.toonColor(0x0e151d));
    base.rotation.x = -Math.PI / 2;
    base.position.y = -1.68;
    base.receiveShadow = true;
    base.castShadow = true;
    this.group.add(base);

    const skirt = new THREE.Mesh(new THREE.BoxGeometry(44.02, 0.07, 58.02), lib.neon(PALETTE.neonCyan, 1.2));
    skirt.position.y = -1.62;
    this.group.add(skirt);

    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(43.9, 57.9),
      new THREE.MeshStandardMaterial({
        map: asphaltTexture(),
        color: 0x8fa4b8,
        roughness: 0.42,
        metalness: 0.55,
        envMapIntensity: 0.9,
      }),
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.y = -0.58;
    asphalt.receiveShadow = true;
    this.group.add(asphalt);

    // kerb + neon edge around the table pit
    const kerbShape = roundedRectShape(12.6, 23.4, 0.5);
    const kerbHole = roundedRectShape(11.3, 22.1, 0.36);
    const kerbGeo = new THREE.ExtrudeGeometry(kerbShape, { depth: 0.55, bevelEnabled: false });
    const kerb = new THREE.Mesh(kerbGeo, lib.concrete);
    kerb.rotation.x = -Math.PI / 2;
    kerb.position.y = -0.55;
    kerb.receiveShadow = true;
    this.group.add(kerb);
    void kerbHole;
    const kerbGlow = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.03, 0.06), lib.neon(PALETTE.neonPink, 1.3));
    kerbGlow.position.set(0, -0.5, 11.3);
    this.group.add(kerbGlow);
    const kerbGlow2 = kerbGlow.clone();
    kerbGlow2.position.z = -11.9;
    this.group.add(kerbGlow2);

    /* ---------------------------------------------- buildings */
    const backSpecs: Array<[number, number, number, number, "warm" | "cool"]> = [
      [-9.6, -14.1, 5.2, 8.6, "warm"],
      [-4.6, -14.4, 4.6, 10.4, "cool"],
      [0.4, -14.2, 4.8, 7.6, "warm"],
      [5.1, -14.4, 4.4, 11.2, "cool"],
      [9.8, -14.1, 4.8, 8.4, "warm"],
    ];
    backSpecs.forEach(([x, z, w, h, hue], i) => {
      const b = kit.building(w, 3.4, h, 11 + i * 7, hue);
      b.position.set(x, -0.58, z);
      this.group.add(b);
    });

    const sideSpecs: Array<[number, number, number, number, "warm" | "cool"]> = [
      [-10.6, -7.4, 4.6, 7.8, "cool"],
      [-10.9, 0.6, 4.4, 9.6, "warm"],
      [-10.6, 8.2, 4.6, 7.2, "cool"],
      [10.7, -7.4, 4.6, 8.8, "warm"],
      [10.9, 0.6, 4.4, 7.6, "cool"],
      [10.6, 8.2, 4.6, 8.4, "warm"],
    ];
    sideSpecs.forEach(([x, z, w, h, hue], i) => {
      const b = kit.building(w, 3.4, h, 61 + i * 5, hue);
      b.position.set(x, -0.58, z);
      this.group.add(b);
    });

    /* ------------------------------------- the five mission signs */
    const placements: Array<{ pos: [number, number, number]; rotY: number; vertical: boolean; w: number; h: number }> = [
      { pos: [-6.5, 4.0, -12.25], rotY: 0, vertical: false, w: 4.0, h: 2.0 },
      { pos: [8.35, 3.9, -6.4], rotY: -Math.PI / 2, vertical: true, w: 1.8, h: 3.6 },
      { pos: [2.5, 5.4, -12.15], rotY: 0, vertical: true, w: 1.9, h: 4.0 },
      { pos: [-8.45, 3.9, 1.4], rotY: Math.PI / 2, vertical: true, w: 1.8, h: 3.6 },
      { pos: [8.6, 3.0, 5.4], rotY: -Math.PI / 2, vertical: false, w: 3.3, h: 1.7 },
    ];
    NEON_SIGNS.forEach((sign, i) => {
      const p = placements[i];
      const boardMat = new THREE.MeshBasicMaterial({
        map: p.vertical
          ? shopSignTexture(sign.name, sign.color)
          : signTexture(sign.name, sign.color, { sub: sign.english.toUpperCase() }),
        transparent: true,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      boardMat.color.setScalar(0.62);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), boardMat);
      board.userData.dynamic = true;
      board.position.set(...p.pos);
      board.rotation.y = p.rotY;
      this.group.add(board);
      // backing + bracket
      const backing = box(p.w * 0.98, p.h * 0.98, 0.12, this.lib.tableBed, p.pos[0], p.pos[1], p.pos[2] - 0.08);
      backing.rotation.y = p.rotY;
      this.group.add(backing);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture(),
          color: sign.color,
          transparent: true,
          opacity: 0.18,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.position.set(p.pos[0], p.pos[1], p.pos[2]);
      glow.scale.set(p.w * 2.6, p.h * 2.6, 1);
      this.group.add(glow);
      this.signs.push({ mat: boardMat, glow, color: sign.color, light: 0, targetLight: 0, baseGlow: [p.w * 2.6, p.h * 2.6] });
    });

    // extra shopfront noise
    const deco: Array<[string, string, number, number, number, number, boolean]> = [
      ["大金龍酒家", "#ff3d5a", -8.2, 2.0, -4.6, 0, false],
      ["押", "#ffb43c", 8.4, 2.4, 4.0, Math.PI / 2, true],
      ["涼茶", "#43ffa3", -8.4, 2.2, 7.4, Math.PI / 2, true],
      ["電器行", "#3fe6ff", 8.5, 2.6, -10.4, 0, false],
      ["永利旅館", "#ff4fd8", -4.5, 1.7, 12.2, Math.PI, false],
      ["麻雀耍樂", "#ffb43c", 3.9, 1.8, 12.4, Math.PI, false],
    ];
    deco.forEach(([text, color, x, y, z, rotY, vertical]) => {
      const mat = new THREE.MeshBasicMaterial({
        map: vertical ? shopSignTexture(text, color) : signTexture(text, color),
        transparent: true,
        toneMapped: false,
        side: THREE.DoubleSide,
      });
      mat.color.setScalar(0.55);
      const w = vertical ? 1.1 : 2.2;
      const h = vertical ? 2.2 : 1.0;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.userData.dynamic = true;
      m.position.set(x, y, z);
      m.rotation.y = rotY;
      this.group.add(m);
      this.decoSigns.push(mat);
    });

    // ground-floor lit shopfronts on the side streets
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const awning = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.1), this.lib.toonColor(i % 2 ? 0xd8583f : 0x2f7d5f));
        awning.position.set(side * 7.6, 1.5, -5.5 + i * 5.2);
        this.group.add(awning);
        for (const dz of [-1.0, 1.0]) {
          this.group.add(cyl(0.045, 0.045, 1.5, 5, lib.post, side * 8.04, 0.75, -5.5 + i * 5.2 + dz));
        }
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(2.4, 1.3),
          new THREE.MeshBasicMaterial({ color: 0xffb46a, transparent: true, opacity: 0.16, toneMapped: false, side: THREE.DoubleSide }),
        );
        glow.position.set(side * 7.72, 0.75, -5.5 + i * 5.2);
        glow.rotation.y = side * (Math.PI / 2);
        this.group.add(glow);
      }
    }

    /* ------------------------------------------- props + lights */
    const lampPositions: Array<[number, number]> = [
      [-6.9, -9.6],
      [6.9, -9.6],
      [-6.9, 7.6],
      [6.9, 7.6],
      [-8.4, 12.6],
      [8.4, 12.6],
    ];
    lampPositions.forEach(([x, z]) => {
      const lamp = kit.streetLamp();
      lamp.position.set(x, -0.58, z);
      this.group.add(lamp);
    });

    const stalls: Array<[number, number, number]> = [
      [-7.4, 4.2, 0.5],
      [7.4, 9.6, -0.6],
    ];
    stalls.forEach(([x, z, rot]) => {
      const st = kit.marketStall();
      st.position.set(x, -0.58, z);
      st.rotation.y = rot;
      this.group.add(st);
    });

    // lantern strings across the street
    for (let s = 0; s < 3; s += 1) {
      const z = -9.4 + s * 7.2;
      const y = 6.2 + s * 0.5;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-8.6, y + 0.9, z),
        new THREE.Vector3(0, y - 0.7, z),
        new THREE.Vector3(8.6, y + 0.9, z),
      ]);
      const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.02, 4, false), lib.post);
      this.group.add(wire);
      for (let i = 1; i < 9; i += 1) {
        const p = curve.getPoint(i / 9);
        const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lib.neon(s % 2 ? PALETTE.neonRed : PALETTE.neonAmber, 2.4));
        lantern.scale.set(1, 1.25, 1);
        lantern.position.copy(p);
        lantern.position.y -= 0.17;
        this.group.add(lantern);
        this.lanterns.push(lantern);
      }
    }

    // puddles with neon light smears
    const puddleSpots: Array<[number, number, number, string]> = [
      [-7.2, 2.0, 1.5, "#ff4fd8"],
      [7.1, 3.0, 1.3, "#3fe6ff"],
      [-6.6, -8.2, 1.2, "#ffb43c"],
      [6.6, -8.4, 1.4, "#43ffa3"],
      [0, 12.6, 2.2, "#ff3d5a"],
      [-3.2, 12.4, 1.1, "#3fe6ff"],
    ];
    for (const [x, z, r, colour] of puddleSpots) {
      const puddle = new THREE.Mesh(
        new THREE.CircleGeometry(r, 24),
        new THREE.MeshStandardMaterial({
          color: 0x0a1620,
          roughness: 0.05,
          metalness: 0.9,
          envMapIntensity: 1.6,
          transparent: true,
          opacity: 0.9,
        }),
      );
      puddle.rotation.x = -Math.PI / 2;
      puddle.position.set(x, -0.565, z);
      this.group.add(puddle);
      this.puddles.push(puddle);
      const smear = new THREE.Mesh(
        new THREE.PlaneGeometry(r * 1.1, r * 2.6),
        new THREE.MeshBasicMaterial({
          map: streakTexture(),
          color: colour,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      smear.rotation.x = -Math.PI / 2;
      smear.position.set(x, -0.556, z);
      this.group.add(smear);
    }

    // railings + bollards around the pit
    for (let i = 0; i < 6; i += 1) {
      for (const side of [-1, 1]) {
        const z = -9 + i * 3.6;
        const post = cyl(0.045, 0.05, 0.9, 6, lib.post, side * 6.55, -0.12, z);
        this.group.add(post);
      }
    }

    // warm pools in the foreground so the diorama base never reads as a void
    for (const [x, z, size, color] of [
      [0, 13.2, 11, "#ff9a4a"],
      [-8.2, 12.4, 7, "#ffb43c"],
      [8.2, 12.4, 7, "#3fe6ff"],
    ] as Array<[number, number, number, string]>) {
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({
          map: glowTexture(),
          color,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(x, -0.55, z);
      this.group.add(pool);
    }

    // neon reflection of the tower on the wet street
    const towerSmear = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 7.5),
      new THREE.MeshBasicMaterial({
        map: streakTexture(),
        color: "#7fe6ff",
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    towerSmear.rotation.x = -Math.PI / 2;
    towerSmear.position.set(0, -0.555, -13.2);
    this.group.add(towerSmear);

    // distant skyline silhouettes close the horizon behind the diorama
    const skyline: Array<[number, number, number, number]> = [
      [-13.5, -17.5, 6.5, 13],
      [-8.2, -18.5, 7.2, 16],
      [7.6, -18.2, 6.8, 15],
      [13.6, -17, 6.2, 12.5],
      [-15.2, 4, 5.8, 12],
      [15.4, 2, 6.0, 13.5],
      [-14.4, 14.5, 6.4, 11],
      [14.6, 14.2, 6.2, 12],
    ];
    skyline.forEach(([x, z, w, h], i) => {
      const b = kit.building(w, 4, h, 201 + i * 3, i % 2 ? "cool" : "warm");
      b.position.set(x, -0.58, z);
      b.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.castShadow = false;
      });
      this.group.add(b);
    });

    mergeStatic(this.group);

    if (quality === "high") {
      const warm = new THREE.PointLight(0xffb46a, 26, 16, 2);
      warm.position.set(-6.4, 2.6, 6.4);
      this.group.add(warm);
      const warm2 = new THREE.PointLight(0xff9a4a, 20, 14, 2);
      warm2.position.set(6.2, 2.4, 8.4);
      this.group.add(warm2);
      const cool = new THREE.PointLight(0x66d8ff, 8, 12, 2);
      cool.position.set(6.6, 3.2, -6.4);
      this.group.add(cool);
    }
  }

  setSignLit(index: number, lit: boolean): void {
    const s = this.signs[index];
    if (!s) return;
    s.targetLight = lit ? 1 : 0;
    if (lit) s.light = 1;
  }

  update(dt: number, elapsed: number): void {
    this.signs.forEach((s, i) => {
      s.light += (s.targetLight - s.light) * Math.min(1, dt * 3.2);
      const flicker = s.light > 0.5 ? 0.92 + Math.sin(elapsed * 9 + i) * 0.08 : 1;
      s.mat.color.setScalar(0.7 + s.light * 2.0 * flicker);
      s.glow.material.opacity = 0.2 + s.light * 0.7;
      const grow = 1 + s.light * 0.35;
      s.glow.scale.set(s.baseGlow[0] * grow, s.baseGlow[1] * grow, 1);
    });
    this.decoSigns.forEach((mat, i) => {
      mat.color.setScalar(0.5 + Math.sin(elapsed * 6 + i * 1.7) * 0.06);
    });
    this.lanterns.forEach((l, i) => {
      const mat = l.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 1.4 + Math.sin(elapsed * 2.4 + i * 0.7) * 0.3;
    });
  }

  /** 0..1 how many of the five signs are lit (used by the HUD glow feel). */
  get litRatio(): number {
    return this.signs.reduce((n, s) => n + s.light, 0) / Math.max(1, this.signs.length);
  }
}
