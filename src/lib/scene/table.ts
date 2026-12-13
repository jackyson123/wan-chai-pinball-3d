import * as THREE from "three";
import { ALLEY, BUMPERS, FERRY, FLIPPERS, LANE, ORBIT, SLINGS, TARGETS, WALLS } from "@/lib/game/layout";
import { NEON_SIGNS } from "@/lib/game/rules";
import { MaterialLibrary, PALETTE } from "@/lib/scene/materials";
import { ModelKit, box, cyl, roundedRectShape } from "@/lib/scene/models";
import { glowTexture, shopSignTexture, textSprite } from "@/lib/scene/textures";
import { mergeStatic } from "@/lib/scene/merge";

/**
 * The playable table: bed artwork, rails, orbit, BOC tower, Star Ferry cluster,
 * bus + back alley, neon target bank, flippers, plunger, glass and apron.
 */

export interface TableRefs {
  flipperLeft: THREE.Group;
  flipperRight: THREE.Group;
  plunger: THREE.Group;
  plungerRod: THREE.Object3D;
  plungerSpring: THREE.Object3D;
  targets: THREE.Group[];
  targetMats: THREE.MeshStandardMaterial[];
  targetSignMats: THREE.MeshStandardMaterial[];
  lockLamps: THREE.MeshStandardMaterial[];
  busGate: THREE.Group;
  laneGate: THREE.Group;
  towerBeacon: THREE.Sprite;
  ferry: THREE.Group;
  bus: THREE.Group;
  orbitGlow: THREE.MeshStandardMaterial;
  water: THREE.Mesh;
  bumpers: THREE.Group[];
  arrows: THREE.Mesh[];
  drainGlow: THREE.MeshStandardMaterial;
  alleySignMat: THREE.MeshStandardMaterial;
}

export class TableScene {
  readonly group = new THREE.Group();
  surface!: THREE.Mesh;
  refs: TableRefs;

  constructor(lib: MaterialLibrary, quality: "low" | "high") {
    this.group.name = "table";
    const kit = new ModelKit(lib);

    /* ------------------------------------------------------- bed */
    const bed = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.7, 21.9), lib.tableBed);
    bed.position.set(0, -0.35, -0.05);
    bed.receiveShadow = true;
    bed.castShadow = true;
    this.group.add(bed);

    const surface = kit.playfieldSurface(11.2, 21.9);
    surface.position.set(0, 0.028, -0.05);
    this.group.add(surface);
    this.surface = surface;

    // inlaid neon lane strips
    const addStrip = (x: number, z: number, w: number, d: number, color: THREE.ColorRepresentation, intensity = 2.2): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, d), lib.neon(color, intensity));
      m.position.set(x, 0.02, z);
      this.group.add(m);
      return m;
    };
    const lightPool = (x: number, z: number, size: number, color: string, opacity: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({
          map: glowTexture(),
          color,
          transparent: true,
          opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.035, z);
      this.group.add(m);
    };
    lightPool(-2.4, 1.4, 6.4, "#ffb43c", 0.12);
    lightPool(0, -8.2, 7.2, "#3fe6ff", 0.14);
    lightPool(0, -4.5, 8.6, "#ff4fd8", 0.1);
    lightPool(-4.4, -1.4, 4.6, "#ffcf7a", 0.1);
    lightPool(3.4, 0.2, 5.4, "#5fd8ff", 0.08);
    lightPool(0, 6.6, 7.4, "#ff8a4c", 0.08);

    addStrip(-4.05, 2.6, 0.05, 5.6, PALETTE.neonCyan, 1.8);
    addStrip(3.6, 2.2, 0.05, 6.2, PALETTE.neonCyan, 1.8);
    addStrip(0, 9.75, 4.2, 0.05, PALETTE.neonPink, 1.4);

    /* ----------------------------------------------------- walls */
    for (const seg of WALLS) {
      this.group.add(kit.rail(seg, lib));
    }

    /* ---------------------------------------------------- orbit */
    const orbitGlow = lib.neon(PALETTE.neonCyan, 1.6).clone();
    const ringSegments = 26;
    for (let i = 0; i < ringSegments; i += 1) {
      const a0 = (i / ringSegments) * Math.PI * 2;
      const a1 = ((i + 1) / ringSegments) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      const gap = Math.atan2(Math.sin(mid), Math.cos(mid));
      const x0 = Math.cos(a0) * ORBIT.outerR;
      const z0 = ORBIT.cz + Math.sin(a0) * ORBIT.outerR;
      const x1 = Math.cos(a1) * ORBIT.outerR;
      const z1 = ORBIT.cz + Math.sin(a1) * ORBIT.outerR;
      const len = Math.hypot(x1 - x0, z1 - z0) + 0.05;
      const angle = Math.atan2(z1 - z0, x1 - x0);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.72, 0.16), lib.railSteel);
      rail.position.set((x0 + x1) / 2, 0.36, (z0 + z1) / 2);
      rail.rotation.y = -angle;
      rail.castShadow = true;
      this.group.add(rail);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 6), lib.chrome);
      cap.rotation.z = Math.PI / 2;
      cap.rotation.y = -angle;
      cap.position.set((x0 + x1) / 2, 0.74, (z0 + z1) / 2);
      this.group.add(cap);
      if (Math.abs(gap) > 0.42) {
        const glowBar = new THREE.Mesh(new THREE.BoxGeometry(len * 0.9, 0.04, 0.05), orbitGlow);
        glowBar.position.set((x0 + x1) / 2, 0.5, (z0 + z1) / 2 + Math.cos(angle) * 0.1);
        glowBar.rotation.y = -angle;
        this.group.add(glowBar);
      }
    }
    // orbit entry chevrons on the bed
    for (let i = 0; i < 3; i += 1) {
      const chev = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.09), lib.neon(PALETTE.neonCyan, 1.2));
      chev.position.set(3.1 - i * 0.34, 0.025, -6.7 - i * 0.26);
      chev.rotation.y = 0.9;
      this.group.add(chev);
    }

    /* ----------------------------------------------- BOC tower */
    const tower = kit.bankOfChinaTower();
    tower.position.set(ORBIT.cx, 0.6, ORBIT.cz);
    tower.scale.setScalar(0.74);
    this.group.add(tower);
    const towerBeacon = tower.getObjectByName("beacon") as THREE.Sprite;
    // plinth
    const plinth = cyl(1.5, 1.62, 0.6, 24, lib.rail, 0, 0.3, -8);
    this.group.add(plinth);
    const plinthGlow = new THREE.Mesh(new THREE.TorusGeometry(1.54, 0.045, 6, 40), lib.neon(PALETTE.neonCyan, 1.7));
    plinthGlow.rotation.x = Math.PI / 2;
    plinthGlow.position.set(0, 0.58, -8);
    this.group.add(plinthGlow);

    // three lock lamps on the plinth, facing the player
    const lockLamps: THREE.MeshStandardMaterial[] = [];
    for (let i = 0; i < 3; i += 1) {
      const mat = lib.neon(PALETTE.neonAmber, 0.2).clone();
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mat);
      bulb.userData.dynamic = true;
      bulb.position.set(-0.3 + i * 0.3, 0.42, -6.52);
      this.group.add(bulb);
      const socket = cyl(0.16, 0.18, 0.08, 10, lib.post, -0.3 + i * 0.3, 0.36, -6.56);
      this.group.add(socket);
      lockLamps.push(mat);
    }

    /* --------------------------------------------- neon targets */
    const targets: THREE.Group[] = [];
    const targetMats: THREE.MeshStandardMaterial[] = [];
    const targetSignMats: THREE.MeshStandardMaterial[] = [];
    TARGETS.forEach((t, i) => {
      const color = NEON_SIGNS[i].color;
      const g = kit.neonTarget(t.id, color);
      g.userData.dynamic = true;
      g.position.set(t.x, 0, t.z);
      g.rotation.y = t.ry;
      this.group.add(g);
      targets.push(g);
      const face = g.getObjectByName("face") as THREE.Mesh;
      const cap = g.getObjectByName("cap") as THREE.Mesh;
      const faceMat = (face.material as THREE.MeshStandardMaterial).clone();
      const capMat = (cap.material as THREE.MeshStandardMaterial).clone();
      face.material = faceMat;
      cap.material = capMat;
      faceMat.emissiveIntensity = 0.35;
      capMat.emissiveIntensity = 1.1;
      targetMats.push(capMat);

      // little shop sign above the standup target
      const mini = new THREE.Mesh(
        new THREE.PlaneGeometry(1.05, 1.6),
        new THREE.MeshBasicMaterial({ map: shopSignTexture(NEON_SIGNS[i].name, color), transparent: true, toneMapped: false, side: THREE.DoubleSide, opacity: 0.92 }),
      );
      mini.position.set(t.x, 1.4, t.z - 0.55);
      this.group.add(mini);
      targetSignMats.push(faceMat);
      // hanger
      this.group.add(box(0.05, 0.8, 0.05, lib.post, t.x, 1.0, t.z - 0.62));
    });

    /* --------------------------------------------- ferry cluster */
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.55, 32),
      new THREE.MeshStandardMaterial({
        color: 0x0a3f4a,
        roughness: 0.08,
        metalness: 0.5,
        emissive: 0x0d6273,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.95,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.userData.dynamic = true;
    water.position.set(FERRY.x, 0.012, FERRY.z);
    this.group.add(water);
    const ferry = kit.starFerry();
    ferry.userData.dynamic = true;
    ferry.position.set(FERRY.x, 0.1, FERRY.z);
    ferry.rotation.y = FERRY.rotation;
    ferry.scale.setScalar(1.34);
    this.group.add(ferry);
    // neon rim around the harbour inset
    const harbourRim = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.035, 6, 40), lib.neon(PALETTE.neonGreen, 1.5));
    harbourRim.rotation.x = Math.PI / 2;
    harbourRim.position.set(FERRY.x, 0.03, FERRY.z);
    this.group.add(harbourRim);

    const bumpers: THREE.Group[] = [];
    BUMPERS.forEach((b, i) => {
      const color = i === 0 ? "#ffb43c" : i === 1 ? "#43ffa3" : "#3fe6ff";
      const g = kit.bumper(b.r, color);
      g.position.set(b.x, 0, b.z);
      this.group.add(g);
      bumpers.push(g);
    });

    /* ------------------------------------------------- bus/alley */
    const bus = kit.doubleDeckerBus();
    bus.position.set(-3.72, 0, -1.25);
    bus.scale.setScalar(1.04);
    bus.rotation.y = Math.PI * 0.02;
    this.group.add(bus);

    const busGate = new THREE.Group();
    const gateBar = box(1.0, 0.72, 0.12, lib.neon(PALETTE.neonAmber, 1.4), 0, 0.36, 0);
    busGate.add(gateBar);
    busGate.add(box(0.08, 0.72, 0.16, lib.post, -0.5, 0.36, 0));
    busGate.add(box(0.08, 0.72, 0.16, lib.post, 0.5, 0.36, 0));
    busGate.userData.dynamic = true;
    busGate.position.set(-5.09, 0, ALLEY.gateZ);
    this.group.add(busGate);

    const alleySignMat = lib.neon(PALETTE.neonAmber, 0.4).clone();
    const alleySign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.7),
      new THREE.MeshBasicMaterial({ map: shopSignTexture("後巷", "#ffb43c"), transparent: true, toneMapped: false, side: THREE.DoubleSide }),
    );
    alleySign.position.set(-5.05, 2.2, ALLEY.gateZ - 0.1);
    this.group.add(alleySign);
    this.group.add(box(0.05, 1.0, 0.05, lib.post, -5.05, 1.7, ALLEY.gateZ - 0.16));

    // gate neon frame + light bar over the alley mouth
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.05), alleySignMat);
    mouth.position.set(-5.05, 1.24, ALLEY.gateZ);
    this.group.add(mouth);

    /* ------------------------------------------------- lane flap */
    const laneGate = new THREE.Group();
    const flap = box(1.4, 0.62, 0.08, lib.railSteel, 0, 0.31, 0);
    laneGate.add(flap);
    laneGate.userData.dynamic = true;
    laneGate.position.set(LANE.innerX + 0.7, 0, LANE.topZ - 0.05);
    laneGate.rotation.y = -0.35;
    this.group.add(laneGate);

    /* -------------------------------------------------- slings */
    for (const s of SLINGS) {
      const g = new THREE.Group();
      const angle = s.side * -0.62;
      const rubber = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.16), lib.neon(PALETTE.neonPink, 1.6));
      rubber.position.y = 0.42;
      rubber.rotation.y = angle;
      g.add(rubber);
      for (const dx of [-0.56, 0.56]) {
        const post = cyl(0.09, 0.11, 0.62, 10, lib.chrome, Math.cos(angle) * dx, 0.31, -Math.sin(angle) * dx);
        g.add(post);
      }
      const wedge = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 3), lib.tableBed);
      wedge.position.y = 0.18;
      wedge.rotation.y = angle + Math.PI * 0.5;
      g.add(wedge);
      g.position.set(s.x, 0, s.z);
      this.group.add(g);
    }

    /* ------------------------------------------------ flippers */
    const flipperLeft = kit.flipper(-1);
    const flipperRight = kit.flipper(1);
    flipperLeft.userData.dynamic = true;
    flipperRight.userData.dynamic = true;
    flipperLeft.position.set(-FLIPPERS.pivotX, 0.06, FLIPPERS.pivotZ);
    flipperRight.position.set(FLIPPERS.pivotX, 0.06, FLIPPERS.pivotZ);
    flipperLeft.rotation.y = -FLIPPERS.restAngle * (Math.PI / 180);
    flipperRight.rotation.y = Math.PI + FLIPPERS.restAngle * (Math.PI / 180);
    this.group.add(flipperLeft, flipperRight);

    // flipper lane guides
    for (const side of [-1, 1]) {
      const guide = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, 0.06), lib.neon(PALETTE.neonAmber, 1.6));
      guide.position.set(side * 3.25, 0.03, 6.5);
      guide.rotation.y = side * 0.62;
      this.group.add(guide);
    }

    /* -------------------------------------------------- plunger */
    const plunger = kit.plunger();
    plunger.userData.dynamic = true;
    plunger.position.set(LANE.innerX + 0.62, 0.05, LANE.plungerZ + 0.55);
    this.group.add(plunger);
    const plungerRod = plunger.getObjectByName("rod") ?? plunger;
    const plungerSpring = plunger.getObjectByName("spring") ?? plunger;

    // lane neon arrow
    const laneArrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 3), lib.neon(PALETTE.neonRed, 1.5));
    laneArrow.rotation.x = -Math.PI / 2;
    laneArrow.position.set(LANE.innerX + 0.62, 0.03, 7.2);
    this.group.add(laneArrow);

    /* --------------------------------------------------- drain */
    const drain = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.9), new THREE.MeshBasicMaterial({ color: 0x01040a }));
    drain.rotation.x = -Math.PI / 2;
    drain.position.set(0, 0.01, 10.35);
    this.group.add(drain);
    const drainGlow = lib.neon(PALETTE.neonRed, 0.9).clone();
    const drainBar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.03, 0.05), drainGlow);
    drainBar.position.set(0, 0.03, 9.9);
    this.group.add(drainBar);

    // pulsing inlane chevrons
    const arrows: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.46, 3), lib.neon(PALETTE.neonCyan, 1.2).clone());
      a.rotation.x = -Math.PI / 2;
      a.rotation.z = side * 0.35;
      a.position.set(side * (2.0 + 0.0), 0.03, 6.9 + Math.floor(i / 2) * 0.5);
      this.group.add(a);
      arrows.push(a);
    }

    /* ---------------------------------------------------- apron */
    const apron = kit.apron(10.4, 1.9);
    apron.position.set(-0.3, 0.02, 11.55);
    apron.userData.dynamic = false;
    this.group.add(apron);

    // score/mission plate on the apron
    const missionPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.5),
      new THREE.MeshBasicMaterial({ map: textSprite("中銀 · 天星 · 九巴 · 霓虹", "#9ff3ff", 64), transparent: true, toneMapped: false }),
    );
    missionPlate.rotation.x = -Math.PI / 2;
    missionPlate.position.set(-2.6, 0.6, 11.7);
    this.group.add(missionPlate);

    const apronEdge = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.05, 0.06), lib.neon(PALETTE.neonCyan, 1.3));
    apronEdge.position.set(-0.3, 0.56, 10.62);
    this.group.add(apronEdge);

    /* ---------------------------------------------------- glass */
    const glass = kit.glassCover(11.4, 22.2);
    glass.position.set(0, 3.05, -0.05);
    this.group.add(glass);

    // glass corner posts
    for (const x of [-5.75, 5.75]) {
      for (const z of [-11.25, 11.15]) {
        this.group.add(cyl(0.07, 0.07, 3.05, 8, lib.chrome, x, 1.52, z));
      }
    }

    // plinth front face: arcade-cabinet neon skirt + title
    const frontSkirt = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.06, 0.06), lib.neon(PALETTE.neonPink, 2.4));
    frontSkirt.position.set(0, -0.9, 12.2);
    this.group.add(frontSkirt);
    const plinthTitle = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 0.8),
      new THREE.MeshBasicMaterial({ map: textSprite("灣仔 NEON PINBALL", "#ffd9a0", 74), transparent: true, toneMapped: false }),
    );
    plinthTitle.position.set(0, -0.55, 12.16);
    this.group.add(plinthTitle);

    /* ------------------------------------------------ lighting */
    const tableLight = new THREE.PointLight(0xffb07a, 0.7, 9, 2);
    tableLight.position.set(-2.4, 6.2, 2.8);
    if (quality === "high") this.group.add(tableLight);
    const towerLight = new THREE.PointLight(0x66e6ff, 2.6, 9, 2);
    towerLight.position.set(0, 4.6, -7.2);
    this.group.add(towerLight);

    // bake all repeated static props into per-material meshes (draw-call budget)
    mergeStatic(this.group);

    this.refs = {
      flipperLeft,
      flipperRight,
      plunger,
      plungerRod,
      plungerSpring,
      targets,
      targetMats,
      targetSignMats,
      lockLamps,
      busGate,
      laneGate,
      towerBeacon,
      ferry,
      bus,
      water,
      orbitGlow,
      bumpers,
      arrows,
      drainGlow,
      alleySignMat,
    };
  }

  setFlipperAngles(leftTheta: number, rightTheta: number): void {
    this.refs.flipperLeft.rotation.y = -leftTheta * (Math.PI / 180);
    this.refs.flipperRight.rotation.y = Math.PI + rightTheta * (Math.PI / 180);
  }

  setPlungerPull(pull: number): void {
    const p = Math.max(0, Math.min(1, pull));
    this.refs.plunger.position.z = LANE.plungerZ + 0.55 + p * 0.42;
    this.refs.plungerSpring.scale.y = 1 - p * 0.42;
  }

  setTargetLit(index: number, lit: boolean): void {
    const mat = this.refs.targetMats[index];
    if (!mat) return;
    mat.emissiveIntensity = lit ? 2.8 : 0.9;
  }

  setLockLamps(count: number, pulse = 0): void {
    this.refs.lockLamps.forEach((mat, i) => {
      mat.emissiveIntensity = i < count ? 2.2 + pulse : 0.2;
    });
  }

  setBusGateOpen(open: boolean): void {
    this.refs.busGate.visible = !open;
    this.refs.alleySignMat.emissiveIntensity = open ? 2.2 : 0.35;
  }

  setLaneGateOpen(open: boolean): void {
    this.refs.laneGate.rotation.x = open ? -1.1 : 0;
  }

  update(_dt: number, elapsed: number, state: { busOpen: boolean; locks: number; combo: number }): void {
    this.refs.water.scale.setScalar(1 + Math.sin(elapsed * 1.6) * 0.006);
    this.refs.ferry.position.y = 0.06 + Math.sin(elapsed * 1.4) * 0.012;
    this.refs.ferry.rotation.z = Math.sin(elapsed * 0.9) * 0.008;
    this.refs.towerBeacon.material.opacity = 0.55 + Math.sin(elapsed * 3.1) * 0.3;
    this.refs.orbitGlow.emissiveIntensity = 1.5 + Math.sin(elapsed * 2.4) * 0.3;
    this.refs.drainGlow.emissiveIntensity = 0.5 + Math.sin(elapsed * 4.2) * 0.25;
    this.refs.arrows.forEach((a, i) => {
      const mat = a.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.4 + Math.max(0, Math.sin(elapsed * 3 + i * 0.9)) * 1.6;
    });
    this.refs.lockLamps.forEach((mat, i) => {
      if (i < state.locks) mat.emissiveIntensity = 2.0 + Math.sin(elapsed * 5 + i) * 0.8;
    });
    this.refs.busGate.visible = !state.busOpen;
    // neon miniature signs breathe
    this.refs.targetSignMats.forEach((mat, i) => {
      mat.emissiveIntensity = 0.28 + Math.sin(elapsed * 2.2 + i * 1.7) * 0.08;
    });
  }
}

export { roundedRectShape, glowTexture };
