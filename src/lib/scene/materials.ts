import * as THREE from "three";
import { toonGradientMap } from "@/lib/scene/textures";

/**
 * Shared material kit. Roles are named like the skill's technical-art sheet:
 * bodyPrimary / bodySecondary / trim / hazard / reward / glass / emissiveSignal.
 * Every mesh in the table and the street reuses one of these instances.
 */

export const PALETTE = {
  night: 0x050a12,
  ink: 0x0a121c,
  teal: 0x0b2b38,
  steel: 0x9fb2c4,
  chrome: 0xdfe9f2,
  brass: 0xc79a52,
  cream: 0xf4e6cf,
  rubber: 0x1a1216,
  red: 0xe23b3b,
  ferryGreen: 0x1f7a4d,
  busRed: 0xc8262c,
  neonPink: 0xff4fd8,
  neonCyan: 0x3fe6ff,
  neonAmber: 0xffb43c,
  neonGreen: 0x43ffa3,
  neonRed: 0xff3d5a,
  warm: 0xffc06a,
} as const;

const toonTex = () => toonGradientMap(4);

function rimGlow(material: THREE.MeshStandardMaterial, color: THREE.ColorRepresentation, strength = 0.9, power = 3.2): void {
  const key = `rim:${new THREE.Color(color).getHexString()}:${strength}:${power}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: new THREE.Color(color) };
    shader.uniforms.uRimPower = { value: power };
    shader.uniforms.uRimStrength = { value: strength };
    shader.fragmentShader =
      "uniform vec3 uRimColor;\nuniform float uRimPower;\nuniform float uRimStrength;\n" +
      shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
         float fres = pow(max(0.0001, 1.0 - saturate(dot(normalize(vNormal + vec3(1e-5)), normalize(vViewPosition + vec3(1e-5))))), uRimPower);
         totalEmissiveRadiance += uRimColor * fres * uRimStrength;`,
      );
  };
  material.customProgramCacheKey = () => key;
}

export class MaterialLibrary {
  readonly toon = toonTex();

  readonly playfield: THREE.MeshPhysicalMaterial;
  readonly tableBed: THREE.MeshStandardMaterial;
  readonly rail: THREE.MeshStandardMaterial;
  readonly railSteel: THREE.MeshStandardMaterial;
  readonly chrome: THREE.MeshPhysicalMaterial;
  readonly rubber: THREE.MeshStandardMaterial;
  readonly flipperBody: THREE.MeshPhysicalMaterial;
  readonly flipperStripe: THREE.MeshStandardMaterial;
  readonly apron: THREE.MeshStandardMaterial;
  readonly concrete: THREE.MeshToonMaterial;
  readonly asphalt: THREE.MeshStandardMaterial;
  readonly glass: THREE.MeshPhysicalMaterial;
  readonly glassFrame: THREE.MeshStandardMaterial;
  readonly busBody: THREE.MeshToonMaterial;
  readonly busWindow: THREE.MeshStandardMaterial;
  readonly busTrim: THREE.MeshToonMaterial;
  readonly ferryBody: THREE.MeshToonMaterial;
  readonly ferryWhite: THREE.MeshToonMaterial;
  readonly ferryWindow: THREE.MeshStandardMaterial;
  readonly towerGlass: THREE.MeshPhysicalMaterial;
  readonly towerTrim: THREE.MeshStandardMaterial;
  readonly buildingDark: THREE.MeshToonMaterial;
  readonly buildingMid: THREE.MeshToonMaterial;
  readonly buildingWarm: THREE.MeshToonMaterial;
  readonly lampWarm: THREE.MeshStandardMaterial;
  readonly post: THREE.MeshStandardMaterial;
  readonly targetPlate: THREE.MeshStandardMaterial;
  readonly bumperDome: THREE.MeshStandardMaterial;
  private neonCache = new Map<number, THREE.MeshStandardMaterial>();
  private toonCache = new Map<number, THREE.MeshToonMaterial>();

  constructor() {
    this.playfield = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.34,
    });

    this.tableBed = new THREE.MeshStandardMaterial({ color: 0x0b1a24, roughness: 0.55, metalness: 0.35 });
    this.rail = new THREE.MeshStandardMaterial({ color: 0x2a3a46, roughness: 0.35, metalness: 0.9, envMapIntensity: 1.1 });
    this.railSteel = new THREE.MeshStandardMaterial({
      color: 0xb8c6d4,
      roughness: 0.22,
      metalness: 1,
      envMapIntensity: 1.25,
    });
    rimGlow(this.railSteel, 0x7fe6ff, 0.55, 3.4);

    this.chrome = new THREE.MeshPhysicalMaterial({
      color: 0xc9d8e4,
      roughness: 0.24,
      metalness: 1,
      clearcoat: 0.8,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.7,
    });
    rimGlow(this.chrome, 0xff7ad9, 0.5, 2.6);

    this.rubber = new THREE.MeshStandardMaterial({ color: 0x120d11, roughness: 0.92, metalness: 0, envMapIntensity: 0.3 });
    this.flipperBody = new THREE.MeshPhysicalMaterial({
      color: 0xf3e8d2,
      roughness: 0.3,
      metalness: 0.1,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1,
    });
    this.flipperStripe = new THREE.MeshStandardMaterial({
      color: 0xff4f6d,
      emissive: 0xff2f57,
      emissiveIntensity: 1.6,
      roughness: 0.4,
      metalness: 0.1,
    });
    this.apron = new THREE.MeshStandardMaterial({ color: 0x11212c, roughness: 0.42, metalness: 0.6 });
    this.concrete = new THREE.MeshToonMaterial({ color: 0x3b4550, gradientMap: this.toon });
    this.asphalt = new THREE.MeshStandardMaterial({ color: 0x11181f, roughness: 0.62, metalness: 0.12 });
    this.glass = new THREE.MeshPhysicalMaterial({
      color: 0x9fd8ff,
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      opacity: 0.022,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 0.18,
      depthWrite: false,
    });
    this.glassFrame = new THREE.MeshStandardMaterial({ color: 0x33424e, roughness: 0.3, metalness: 0.95 });

    this.busBody = new THREE.MeshToonMaterial({ color: PALETTE.busRed, gradientMap: this.toon, emissive: 0x2a0306, emissiveIntensity: 0.6 });
    this.busWindow = new THREE.MeshPhysicalMaterial({
      color: 0x7fd2ff,
      roughness: 0.12,
      metalness: 0.2,
      emissive: 0xffd9a0,
      emissiveIntensity: 0.5,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    this.busTrim = new THREE.MeshToonMaterial({ color: 0xf6e7cd, gradientMap: this.toon });

    this.ferryBody = new THREE.MeshToonMaterial({ color: PALETTE.ferryGreen, gradientMap: this.toon });
    this.ferryWhite = new THREE.MeshToonMaterial({ color: 0xd9d3c0, gradientMap: this.toon });
    this.ferryWindow = new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: 0xffb44a, emissiveIntensity: 1.1, roughness: 0.4 });

    this.towerGlass = new THREE.MeshPhysicalMaterial({
      color: 0x173e4e,
      roughness: 0.18,
      metalness: 0.92,
      envMapIntensity: 0.9,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    });
    rimGlow(this.towerGlass, 0x7fe6ff, 0.38, 2.8);
    this.towerTrim = new THREE.MeshStandardMaterial({
      color: 0x12222c,
      emissive: 0x9ff4ff,
      emissiveIntensity: 1.15,
      roughness: 0.4,
      metalness: 0.4,
    });

    this.buildingDark = new THREE.MeshToonMaterial({ color: 0x121a23, gradientMap: this.toon });
    this.buildingMid = new THREE.MeshToonMaterial({ color: 0x1b2733, gradientMap: this.toon });
    this.buildingWarm = new THREE.MeshToonMaterial({ color: 0x2a2028, gradientMap: this.toon });

    this.lampWarm = new THREE.MeshStandardMaterial({
      color: 0x1a1208,
      emissive: 0xffc06a,
      emissiveIntensity: 3.2,
      roughness: 0.4,
    });
    this.post = new THREE.MeshStandardMaterial({ color: 0x1d2833, roughness: 0.45, metalness: 0.8 });
    this.targetPlate = new THREE.MeshStandardMaterial({ color: 0x20303c, roughness: 0.35, metalness: 0.6 });
    this.bumperDome = new THREE.MeshStandardMaterial({
      color: 0x2a3a46,
      roughness: 0.3,
      metalness: 0.85,
      envMapIntensity: 0.55,
    });
  }

  /** HDR emissive neon, one shared instance per colour. */
  neon(color: THREE.ColorRepresentation, intensity = 3.2): THREE.MeshStandardMaterial {
    const c = new THREE.Color(color);
    const key = c.getHex() * 100 + Math.round(intensity * 10);
    const hit = this.neonCache.get(key);
    if (hit) return hit;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x0b0b0f,
      emissive: c,
      emissiveIntensity: intensity,
      roughness: 0.35,
      metalness: 0.1,
    });
    this.neonCache.set(key, mat);
    return mat;
  }

  toonColor(color: THREE.ColorRepresentation, emissive?: THREE.ColorRepresentation, emissiveIntensity = 0): THREE.MeshToonMaterial {
    const c = new THREE.Color(color);
    const e = emissive ? new THREE.Color(emissive) : new THREE.Color(0);
    const key = c.getHex() + e.getHex() * 100000 + Math.round(emissiveIntensity * 10) * 1e10;
    const hit = this.toonCache.get(key);
    if (hit) return hit;
    const mat = new THREE.MeshToonMaterial({
      color: c,
      gradientMap: this.toon,
      emissive: e,
      emissiveIntensity,
    });
    this.toonCache.set(key, mat);
    return mat;
  }

  dispose(): void {
    this.neonCache.forEach((m) => m.dispose());
    this.neonCache.clear();
    this.toonCache.forEach((m) => m.dispose());
    this.toonCache.clear();
    this.toon.dispose();
  }
}
