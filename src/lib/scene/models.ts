import * as THREE from "three";
import { MaterialLibrary, PALETTE } from "@/lib/scene/materials";
import { buildingTexture, glowTexture, playfieldTexture, shopSignTexture, signTexture, streakTexture, textSprite, CJK_STACK } from "@/lib/scene/textures";

/**
 * Authored model kit: every landmark is built from primitives with real
 * silhouette work (tapered prisms, extrusions, trim, braces, sockets) rather
 * than boxes with glow.
 */

export function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt: number, rb: number, h: number, seg: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function tubeBetween(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 6, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  return m;
}

function textPlane(text: string, w: number, h: number, color: string, size = 96): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ map: textSprite(text, color, size), transparent: true, toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  return m;
}

export class ModelKit {
  constructor(private readonly lib: MaterialLibrary) {}

  /* ---------------------------------------------------------------- */
  /* Bank of China Tower — the table's hero landmark                   */
  /* ---------------------------------------------------------------- */

  /** Triangular glass tiers with lit X-braces. Returns the group with a `beacon` light card. */
  bankOfChinaTower(): THREE.Group {
    const g = new THREE.Group();
    g.name = "bankOfChinaTower";
    const tiers: Array<[number, number, number]> = [
      [1.62, 2.1, 0.0],
      [1.38, 2.6, 0.45],
      [1.12, 3.1, 0.9],
      [0.84, 2.6, 1.3],
    ];
    let y = 0;
    tiers.forEach(([r, h, lean], i) => {
      const prism = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, h, 3), this.lib.towerGlass);
      prism.position.set(lean * 0.55, y + h / 2, lean * 0.28);
      prism.rotation.y = Math.PI / 6 + i * 0.08;
      prism.castShadow = true;
      g.add(prism);

      // lit vertical edges at the three corners
      for (let k = 0; k < 3; k += 1) {
        const a = prism.rotation.y + (k * Math.PI * 2) / 3;
        const px = prism.position.x + Math.cos(a) * r * 0.99;
        const pz = prism.position.z + Math.sin(a) * r * 0.99;
        g.add(box(0.05, h * 0.98, 0.05, this.lib.towerTrim, px, y + h / 2, pz));
      }
      // X braces on the front face
      const faceZ = prism.position.z + r * 0.82;
      for (let k = 0; k < 3; k += 1) {
        const by = y + h * (0.16 + k * 0.32);
        const bh = h * 0.2;
        const a1 = box(0.035, Math.hypot(r * 0.7, bh), 0.04, this.lib.towerTrim, prism.position.x, by + bh / 2, faceZ);
        a1.rotation.z = 0.62;
        const a2 = box(0.035, Math.hypot(r * 0.7, bh), 0.04, this.lib.towerTrim, prism.position.x, by + bh / 2, faceZ);
        a2.rotation.z = -0.62;
        g.add(a1, a2);
      }
      y += h;
    });
    // antenna
    g.add(cyl(0.03, 0.05, 2.2, 6, this.lib.towerTrim, 0.85, y + 1.1, 0.45));
    const beacon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff4fd8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }),
    );
    beacon.position.set(0.85, y + 2.2, 0.45);
    beacon.scale.setScalar(1.6);
    beacon.name = "beacon";
    g.add(beacon);
    // plinth sign
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.5),
      new THREE.MeshBasicMaterial({ map: signTexture("中銀大廈", "#ff4fd8", { sub: "BANK OF CHINA" }), transparent: true, toneMapped: false }),
    );
    sign.position.set(0, 2.0, 1.62);
    g.add(sign);
    return g;
  }

  /* ---------------------------------------------------------------- */
  /* Star Ferry                                                        */
  /* ---------------------------------------------------------------- */

  starFerry(): THREE.Group {
    const g = new THREE.Group();
    g.name = "starFerry";
    // hull: tapered bow via extruded plan
    const plan = new THREE.Shape();
    plan.moveTo(-0.95, -0.42);
    plan.lineTo(0.55, -0.42);
    plan.quadraticCurveTo(1.12, -0.3, 1.05, 0);
    plan.quadraticCurveTo(1.12, 0.3, 0.55, 0.42);
    plan.lineTo(-0.95, 0.42);
    plan.quadraticCurveTo(-1.08, 0.2, -1.08, 0);
    plan.quadraticCurveTo(-1.08, -0.2, -0.95, -0.42);
    const hullGeo = new THREE.ExtrudeGeometry(plan, { depth: 0.24, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    const hull = new THREE.Mesh(hullGeo, this.lib.ferryBody);
    hull.rotation.x = -Math.PI / 2;
    hull.position.y = 0.05;
    hull.castShadow = true;
    g.add(hull);

    const deck = box(1.85, 0.08, 0.72, this.lib.ferryWhite, 0.04, 0.3, 0);
    g.add(deck);
    // lower cabin
    g.add(box(1.5, 0.3, 0.62, this.lib.ferryWhite, 0.06, 0.47, 0));
    for (let i = 0; i < 5; i += 1) {
      g.add(box(0.11, 0.13, 0.64, this.lib.ferryWindow, -0.5 + i * 0.26, 0.47, 0));
    }
    // upper deck + wheelhouse
    g.add(box(1.16, 0.26, 0.56, this.lib.ferryWhite, 0.02, 0.75, 0));
    for (let i = 0; i < 4; i += 1) {
      g.add(box(0.1, 0.12, 0.58, this.lib.ferryWindow, -0.36 + i * 0.24, 0.75, 0));
    }
    g.add(box(0.32, 0.2, 0.34, this.lib.ferryWhite, 0.36, 0.94, 0));
    g.add(box(0.09, 0.2, 0.09, this.lib.ferryBody, -0.4, 0.95, 0.16));
    // funnel + masts
    g.add(cyl(0.07, 0.09, 0.3, 8, this.lib.ferryBody, -0.62, 0.95, 0));
    g.add(cyl(0.012, 0.012, 0.5, 4, this.lib.railSteel, 0.6, 1.2, 0));
    // lifebuoys
    for (const z of [-0.34, 0.34]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 12), this.lib.neon(PALETTE.neonAmber, 2.2));
      ring.position.set(-0.25, 0.5, z);
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
    }
    // name board
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.16),
      new THREE.MeshBasicMaterial({ map: signTexture("天星小輪", "#43ffa3"), transparent: true, toneMapped: false }),
    );
    plate.position.set(0.02, 0.19, 0.44);
    g.add(plate);
    return g;
  }

  /* ---------------------------------------------------------------- */
  /* Double-decker bus                                                 */
  /* ---------------------------------------------------------------- */

  doubleDeckerBus(): THREE.Group {
    const g = new THREE.Group();
    g.name = "doubleDeckerBus";
    const L = 3.3;
    const W = 1.42;
    const H = 1.6;
    // body with a slight roof curve (two stacked rounded boxes)
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, L), this.lib.busBody);
    body.position.y = H / 2 + 0.16;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.5, W * 0.5, L, 12, 1, false, 0, Math.PI), this.lib.busTrim);
    roof.rotation.z = Math.PI / 2;
    roof.rotation.y = Math.PI / 2;
    roof.scale.set(1, 1, 0.22);
    roof.position.y = H + 0.16;
    g.add(roof);
    // deck bands
    g.add(box(W + 0.03, 0.07, L + 0.02, this.lib.busTrim, 0, 0.9, 0));
    g.add(box(W + 0.02, 0.04, L, this.lib.neon(PALETTE.neonAmber, 1.8), 0, 1.62, 0));
    // windows, lower + upper decks on both sides
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        g.add(box(0.02, 0.34, 0.55, this.lib.busWindow, (side * W) / 2 + side * 0.01, 0.66, -1.05 + i * 0.7));
        g.add(box(0.02, 0.34, 0.55, this.lib.busWindow, (side * W) / 2 + side * 0.01, 1.3, -1.05 + i * 0.7));
      }
    }
    // windscreen + route board
    g.add(box(W - 0.1, 0.36, 0.02, this.lib.busWindow, 0, 1.34, L / 2 + 0.01));
    g.add(box(W - 0.1, 0.3, 0.02, this.lib.busWindow, 0, 0.68, L / 2 + 0.01));
    const route = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.16),
      new THREE.MeshBasicMaterial({ map: textSprite("101", "#ffe0a3", 120), transparent: true, toneMapped: false }),
    );
    route.position.set(0, 1.58, L / 2 + 0.02);
    g.add(route);
    // advert banner
    const ad = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.26),
      new THREE.MeshBasicMaterial({ map: signTexture("飲茶 · 香港", "#ffe9c4", { sub: "SINCE 1984" }), transparent: true, toneMapped: false }),
    );
    ad.position.set(W / 2 + 0.015, 1.05, 0.2);
    ad.rotation.y = Math.PI / 2;
    g.add(ad);
    // wheels
    for (const z of [-1.05, 1.05]) {
      for (const side of [-1, 1]) {
        const wheel = cyl(0.26, 0.26, 0.16, 14, this.lib.rubber, (side * (W - 0.05)) / 2, 0.26, z);
        wheel.rotation.z = Math.PI / 2;
        g.add(wheel);
        const hub = cyl(0.1, 0.1, 0.18, 10, this.lib.chrome, (side * (W - 0.02)) / 2, 0.26, z);
        hub.rotation.z = Math.PI / 2;
        g.add(hub);
      }
    }
    // head/tail lamps
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), this.lib.lampWarm);
      lamp.position.set(side * 0.5, 0.55, L / 2 + 0.03);
      g.add(lamp);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), this.lib.neon(PALETTE.neonRed, 3));
      tail.position.set(side * 0.5, 0.55, -L / 2 - 0.03);
      g.add(tail);
    }
    return g;
  }

  /* ---------------------------------------------------------------- */
  /* Neon signs, buildings, street props                               */
  /* ---------------------------------------------------------------- */

  neonSign(text: string, color: string, options: { vertical?: boolean; sub?: string; width?: number; height?: number } = {}): THREE.Group {
    const g = new THREE.Group();
    g.name = `sign:${text}`;
    const vertical = options.vertical ?? true;
    const w = options.width ?? (vertical ? 0.9 : 2.2);
    const h = options.height ?? (vertical ? 1.7 : 1.0);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({
        map: shopSignTexture(text, color, options.sub),
        transparent: true,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    );
    board.position.z = 0.02;
    g.add(board);
    // physical backing so it reads from the side
    g.add(box(w * 0.96, h * 0.96, 0.08, this.lib.tableBed, 0, 0, -0.02));
    // bracket arms
    g.add(box(0.05, 0.05, 0.5, this.lib.post, 0, h * 0.4, -0.28));
    // glow card behind
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture(),
        color,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glow.scale.set(w * 2.2, h * 2.0, 1);
    glow.position.z = -0.12;
    g.add(glow);
    return g;
  }

  building(w: number, d: number, h: number, seed: number, hue: "warm" | "cool" = "warm"): THREE.Group {
    const g = new THREE.Group();
    const tex = buildingTexture(seed, hue);
    const facade = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: hue === "warm" ? 0xffc98a : 0x9fdcff,
      emissiveIntensity: 0.78,
      roughness: 0.72,
      metalness: 0.15,
      color: 0x4b5a68,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facade);
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    // roof clutter
    const tank = cyl(0.32, 0.32, 0.5, 10, this.lib.concrete, w * 0.2, h + 0.25, 0);
    g.add(tank);
    g.add(box(0.5, 0.3, 0.5, this.lib.concrete, -w * 0.22, h + 0.15, d * 0.15));
    g.add(cyl(0.02, 0.03, 1.1, 5, this.lib.post, -w * 0.3, h + 0.55, -d * 0.2));
    // ground-floor shop glow
    const shop = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 0.9), new THREE.MeshBasicMaterial({ color: 0xffb46a, transparent: true, opacity: 0.18, toneMapped: false }));
    shop.position.set(0, 0.55, d / 2 + 0.01);
    g.add(shop);
    return g;
  }

  streetLamp(): THREE.Group {
    const g = new THREE.Group();
    g.add(cyl(0.055, 0.075, 3.6, 8, this.lib.post, 0, 1.8, 0));
    g.add(box(0.24, 0.1, 0.24, this.lib.post, 0, 3.58, 0));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), this.lib.lampWarm);
    head.position.set(0, 3.5, 0);
    g.add(head);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.85, 2.4, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc06a, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    cone.position.set(0, 2.3, 0);
    cone.rotation.x = Math.PI;
    g.add(cone);
    return g;
  }

  marketStall(): THREE.Group {
    const g = new THREE.Group();
    g.add(box(1.6, 0.75, 1.0, this.lib.toonColor(0x6b4a32), 0, 0.38, 0));
    for (const x of [-0.72, 0.72]) {
      for (const z of [-0.42, 0.42]) g.add(cyl(0.035, 0.035, 1.7, 6, this.lib.post, x, 0.9, z));
    }
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.55, 4), this.lib.toonColor(0xe8543c));
    canopy.rotation.y = Math.PI / 4;
    canopy.position.y = 1.9;
    canopy.castShadow = true;
    g.add(canopy);
    for (let i = 0; i < 3; i += 1) {
      g.add(box(0.35, 0.1, 0.3, this.lib.toonColor([0xf0c65a, 0xa7e06a, 0xf07a9a][i]), -0.5 + i * 0.5, 0.82, 0));
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.lib.lampWarm);
    lamp.position.set(0, 1.62, 0.42);
    g.add(lamp);
    return g;
  }

  /* ---------------------------------------------------------------- */
  /* Table hardware                                                    */
  /* ---------------------------------------------------------------- */

  flipper(side: -1 | 1): THREE.Group {
    const g = new THREE.Group();
    g.name = side < 0 ? "flipperLeft" : "flipperRight";
    const len = 2.2;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.19);
    shape.lineTo(len * 0.72, 0.15);
    shape.quadraticCurveTo(len, 0.13, len, 0);
    shape.quadraticCurveTo(len, -0.13, len * 0.72, -0.15);
    shape.lineTo(0, -0.19);
    shape.quadraticCurveTo(-0.1, 0, 0, 0.19);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
    const bat = new THREE.Mesh(geo, this.lib.flipperBody);
    bat.rotation.x = Math.PI / 2;
    bat.position.y = 0.08;
    bat.castShadow = true;
    g.add(bat);
    // rubber edge + neon strip along the top face
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len * 0.82, 0.035, 0.07), this.lib.flipperStripe);
    strip.position.set(len * 0.46, 0.24, 0.02);
    g.add(strip);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(len * 0.9, 0.05, 0.06), this.lib.rubber);
    edge.position.set(len * 0.5, 0.12, -0.19);
    g.add(edge);
    // pivot cap
    const cap = cyl(0.2, 0.2, 0.22, 14, this.lib.post, 0, 0.11, 0);
    g.add(cap);
    const capTop = cyl(0.1, 0.1, 0.26, 10, this.lib.chrome, 0, 0.13, 0);
    g.add(capTop);
    return g;
  }

  bumper(radius: number, color: string): THREE.Group {
    const g = new THREE.Group();
    g.name = "bumper";
    g.add(cyl(radius * 0.92, radius, 0.28, 18, this.lib.tableBed, 0, 0.14, 0));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.86, 0.075, 8, 24), this.lib.neon(color, 1.9));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.31;
    g.add(ring);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.lib.bumperDome);
    dome.position.y = 0.28;
    dome.castShadow = true;
    g.add(dome);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.16, 10, 8), this.lib.neon(color, 1.8));
    cap.position.y = 0.5;
    g.add(cap);
    return g;
  }

  neonTarget(index: number, color: string): THREE.Group {
    const g = new THREE.Group();
    g.name = `target:${index}`;
    const plate = box(1.0, 0.62, 0.16, this.lib.targetPlate, 0, 0.36, 0);
    plate.name = "plate";
    g.add(plate);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.5), this.lib.neon(color, 0.4));
    face.name = "face";
    face.position.set(0, 0.36, 0.09);
    g.add(face);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.2), this.lib.neon(color, 2.0));
    cap.name = "cap";
    cap.position.y = 0.66;
    g.add(cap);
    for (const x of [-0.44, 0.44]) {
      g.add(box(0.08, 0.16, 0.3, this.lib.post, x, 0.08, 0));
    }
    return g;
  }

  plunger(): THREE.Group {
    const g = new THREE.Group();
    g.name = "plunger";
    const rod = cyl(0.07, 0.07, 1.5, 10, this.lib.chrome, 0, 0.75, 0);
    rod.name = "rod";
    g.add(rod);
    const knob = cyl(0.28, 0.32, 0.24, 14, this.lib.neon(PALETTE.neonRed, 2.2), 0, 1.5, 0);
    knob.name = "knob";
    g.add(knob);
    const spring = new THREE.Group();
    spring.name = "spring";
    for (let i = 0; i < 7; i += 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 5, 14), this.lib.railSteel);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1 + i * 0.14;
      spring.add(ring);
    }
    g.add(spring);
    return g;
  }

  /** A wall segment with a dark body, steel cap tube and a neon underlight. */
  rail(seg: { x1: number; z1: number; x2: number; z2: number; height?: number; kind?: string }, material: MaterialLibrary): THREE.Group {
    const g = new THREE.Group();
    const height = seg.height ?? 0.62;
    const thickness = seg.kind === "steel" ? 0.12 : 0.16;
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const midX = (seg.x1 + seg.x2) / 2;
    const midZ = (seg.z1 + seg.z2) / 2;

    const bodyMat = seg.kind === "steel" ? material.railSteel : seg.kind === "concrete" ? material.concrete : material.rail;
    const body = new THREE.Mesh(new THREE.BoxGeometry(len, height, thickness), bodyMat);
    body.position.set(midX, height / 2, midZ);
    body.rotation.y = -angle;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const capMat = seg.kind === "steel" ? material.chrome : material.railSteel;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 0.55, thickness * 0.55, len, 8), capMat);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(midX, height, midZ);
    cap.rotation.y = -angle;
    cap.castShadow = true;
    g.add(cap);

    if (seg.kind !== "concrete") {
      const glow = new THREE.Mesh(
        new THREE.BoxGeometry(len * 0.98, 0.03, 0.04),
        material.neon(PALETTE.neonCyan, 1.6),
      );
      glow.position.set(midX, height * 0.45, midZ + Math.cos(angle) * (thickness / 2 + 0.03));
      glow.rotation.y = -angle;
      g.add(glow);
    }
    return g;
  }

  /** Playfield surface: printed artwork under glass — self-lit so the art always reads. */
  playfieldSurface(w: number, d: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(w, d, 1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: playfieldTexture(),
      color: new THREE.Color(1.18, 1.18, 1.18),
      toneMapped: true,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = false;
    return m;
  }

  /** Front apron with instructions and the WAN CHAI plate. */
  apron(w: number, d: number): THREE.Group {
    const g = new THREE.Group();
    const shape = roundedRectShape(w, d, 0.35);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
    const body = new THREE.Mesh(geo, this.lib.apron);
    body.rotation.x = -Math.PI / 2;
    body.position.y = 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.42),
      new THREE.MeshBasicMaterial({ map: textSprite("WAN CHAI", "#ffd9a0", 110), transparent: true, toneMapped: false }),
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(0, 0.515, 0.15);
    g.add(plate);
    const hint = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.34),
      new THREE.MeshBasicMaterial({ map: signTexture("按 SPACE 發射", "#7ff2ff", { sub: "HOLD FLIPPERS · NUDGE UP" }), transparent: true, toneMapped: false, opacity: 0.85 }),
    );
    hint.rotation.x = -Math.PI / 2;
    hint.position.set(0, 0.516, 0.75);
    g.add(hint);
    return g;
  }

  glassCover(w: number, d: number): THREE.Group {
    const g = new THREE.Group();
    g.name = "glassCover";
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.lib.glass);
    pane.rotation.x = -Math.PI / 2;
    g.add(pane);
    const frameMat = this.lib.glassFrame;
    const corners: Array<[number, number]> = [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [-w / 2, d / 2],
      [w / 2, d / 2],
    ];
    for (const [x, z] of corners) g.add(box(0.1, 0.1, 0.1, frameMat, x, 0, z));
    const edgeGeo = new THREE.BoxGeometry(w, 0.06, 0.06);
    for (const z of [-d / 2, d / 2]) {
      const e = new THREE.Mesh(edgeGeo, frameMat);
      e.position.set(0, 0, z);
      g.add(e);
    }
    const sideGeo = new THREE.BoxGeometry(0.06, 0.06, d);
    for (const x of [-w / 2, w / 2]) {
      const e = new THREE.Mesh(sideGeo, frameMat);
      e.position.set(x, 0, 0);
      g.add(e);
    }
    // fake wet-glass streaks, additive so they catch the bloom
    const streaks = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.98, d * 0.98),
      new THREE.MeshBasicMaterial({
        map: streakTexture(),
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    streaks.rotation.x = -Math.PI / 2;
    streaks.position.y = 0.01;
    g.add(streaks);
    return g;
  }

  /** Rounded diorama base slab with a neon skirt. */
  dioramaBase(w: number, d: number): THREE.Group {
    const g = new THREE.Group();
    g.name = "dioramaBase";
    const shape = roundedRectShape(w, d, 1.1);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.1, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 3 });
    const body = new THREE.Mesh(geo, this.lib.toonColor(0x141d26));
    body.rotation.x = -Math.PI / 2;
    body.position.y = -1.26;
    body.receiveShadow = true;
    body.castShadow = true;
    g.add(body);
    const skirtGeo = new THREE.BoxGeometry(w * 0.985, 0.06, d * 0.985);
    const skirt = new THREE.Mesh(skirtGeo, this.lib.neon(PALETTE.neonCyan, 2.4));
    skirt.position.y = -1.2;
    skirt.scale.set(1, 1, 1);
    g.add(skirt);
    return g;
  }
}

export { box, cyl, tubeBetween, textPlane, CJK_STACK };
