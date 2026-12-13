import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { TABLE } from "@/lib/game/layout";
import { MaterialLibrary } from "@/lib/scene/materials";
import { TableScene } from "@/lib/scene/table";
import { StreetScene } from "@/lib/scene/street";
import { Effects } from "@/lib/scene/effects";
import { CameraRig } from "@/lib/scene/camera";
import { glowTexture, nightEnvironmentTexture, streakTexture } from "@/lib/scene/textures";

export type Quality = "low" | "high";

export interface WorldDiagnostics {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  dpr: number;
  width: number;
  height: number;
  post: boolean;
}

const VignetteGrain = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uStrength: { value: 0.42 },
    uTime: { value: 0 },
    uGrain: { value: 0.045 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uStrength, uTime, uGrain; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float d = distance(vUv, vec2(0.5, 0.46));
      float vig = mix(1.0, smoothstep(0.86, 0.28, d), uStrength);
      float grain = (hash(vUv * vec2(1920.0, 1080.0) + uTime) - 0.5) * uGrain;
      c.rgb = c.rgb * vig + grain;
      gl_FragColor = c;
    }`,
};

export class PinballWorld {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly renderer: THREE.WebGLRenderer;
  readonly materials: MaterialLibrary;
  readonly table: TableScene;
  readonly street: StreetScene;
  readonly effects: Effects;
  readonly rig: CameraRig;
  readonly ballMeshes: THREE.Mesh[] = [];
  readonly ballGlows: THREE.Sprite[] = [];
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private vignette: ShaderPass | null = null;
  private glassSheen: THREE.Mesh[] = [];
  private readonly quality: Quality;
  private readonly envTexture: THREE.Texture;
  private readonly pmrem: THREE.PMREMGenerator;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality === "high",
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = quality === "high";
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x050912, 1);

    this.scene.background = new THREE.Color(0x050912);
    this.scene.fog = new THREE.FogExp2(0x061019, 0.0034);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 140);
    this.rig = new CameraRig(this.camera);

    this.materials = new MaterialLibrary();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    const envSource = nightEnvironmentTexture();
    this.envTexture = this.pmrem.fromEquirectangular(envSource).texture;
    envSource.dispose();
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.62;

    this.addLights();
    this.addSky();

    this.table = new TableScene(this.materials, quality);
    this.scene.add(this.table.group);
    this.street = new StreetScene(this.materials, quality);
    this.scene.add(this.street.group);

    this.effects = new Effects(this.scene, quality);
    this.createBalls();
    this.createGlassSheen();
    this.setupComposer();

    this.resize(window.innerWidth, window.innerHeight);
  }

  private addLights(): void {
    const hemi = new THREE.HemisphereLight(0x25445f, 0x07080d, 0.34);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffe6c8, 1.55);
    key.position.set(-8, 15, 9);
    key.castShadow = this.quality === "high";
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 45;
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -14;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x7fd8ff, 0.95);
    rim.position.set(9, 8, -12);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xff7ad9, 0.22);
    fill.position.set(-10, 4, -6);
    this.scene.add(fill);
  }

  private addSky(): void {
    const geo = new THREE.SphereGeometry(80, 24, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x050b1c) },
        uHorizon: { value: new THREE.Color(0x14304a) },
        uGlow: { value: new THREE.Color(0x2a5f7a) },
      },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uGlow; varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(max(0.0001, h), 0.55));
          float city = pow(max(0.0, 1.0 - abs(vDir.y) * 3.4), 2.0);
          col += uGlow * city * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.frustumCulled = false;
    this.scene.add(sky);
  }

  private createBalls(): void {
    const geo = new THREE.SphereGeometry(TABLE.ballRadius, 28, 20);
    for (let i = 0; i < 3; i += 1) {
      const mesh = new THREE.Mesh(geo, this.materials.chrome);
      mesh.castShadow = this.quality === "high";
      mesh.visible = false;
      mesh.name = `ball:${i}`;
      this.scene.add(mesh);
      this.ballMeshes.push(mesh);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTexture(),
          color: i === 0 ? 0x9fe8ff : i === 1 ? 0xff9fe0 : 0xffd79a,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.scale.setScalar(1.7);
      this.scene.add(glow);
      this.ballGlows.push(glow);
      this.effects.registerBall(i, i === 0 ? 0x5fd8ff : 0xff67d8);
    }
  }

  private createGlassSheen(): void {
    for (let i = 0; i < 2; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(9.5, 3.2),
        new THREE.MeshBasicMaterial({
          map: streakTexture(),
          color: i === 0 ? 0x8fe6ff : 0xff8ae0,
          transparent: true,
          opacity: 0.06,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = i === 0 ? 0.28 : -0.42;
      mesh.position.set(i === 0 ? -1.4 : 2.6, 3.09, i === 0 ? 3.2 : -3.4);
      this.scene.add(mesh);
      this.glassSheen.push(mesh);
    }
  }

  private setupComposer(): void {
    const size = this.renderer.getSize(new THREE.Vector2());
    const hdrTarget = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    const composer = new EffectComposer(this.renderer, hdrTarget);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, size.x), Math.max(1, size.y)),
      this.quality === "high" ? 0.36 : 0.3,
      0.3,
      1.02,
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    const vignette = new ShaderPass(VignetteGrain);
    composer.addPass(vignette);
    this.composer = composer;
    this.bloom = bloom;
    this.vignette = vignette;
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === "high" ? 2 : 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.rig.frame(this.camera.aspect);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
      this.bloom?.resolution.set(width, height);
    }
  }

  setReducedMotion(on: boolean): void {
    this.rig.setReducedMotion(on);
    this.effects.setReducedMotion?.(on);
  }

  render(dt: number, elapsed: number, tableState: { busOpen: boolean; locks: number; combo: number } = { busOpen: false, locks: 0, combo: 0 }): void {
    if (this.disposed) return;
    this.rig.update(dt);
    this.effects.update(dt);
    this.table.update(dt, elapsed, tableState);
    this.street.update(dt, elapsed);
    // slow drifting sheen on the glass
    this.glassSheen.forEach((m, i) => {
      m.position.x += Math.sin(elapsed * 0.13 + i) * dt * 0.06;
    });
    if (this.vignette) this.vignette.uniforms.uTime.value = elapsed % 1000;
    this.renderer.info.reset();
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  syncBall(index: number, position: THREE.Vector3, visible: boolean, velocity?: THREE.Vector3): void {
    const mesh = this.ballMeshes[index];
    const glow = this.ballGlows[index];
    if (!mesh || !glow) return;
    mesh.visible = visible;
    glow.visible = visible;
    if (!visible) return;
    mesh.position.copy(position);
    glow.position.copy(position);
    if (velocity) {
      const speed = Math.hypot(velocity.x, velocity.z);
      if (speed > 0.05) {
        const axis = new THREE.Vector3(velocity.z, 0, -velocity.x).normalize();
        mesh.rotateOnWorldAxis(axis, (speed * 0.016) / TABLE.ballRadius);
      }
    }
  }

  get diagnostics(): WorldDiagnostics {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      dpr: this.renderer.getPixelRatio(),
      width: this.renderer.domElement.width,
      height: this.renderer.domElement.height,
      post: this.composer !== null,
    };
  }

  debugLight(mode: string): void {
    if (mode === "noenv") this.scene.environment = null;
    if (mode === "nohemi") {
      this.scene.traverse((o) => {
        if ((o as THREE.HemisphereLight).isHemisphereLight) (o as THREE.HemisphereLight).intensity = 0;
      });
    }
    if (mode === "keyoff") {
      this.scene.traverse((o) => {
        if ((o as THREE.DirectionalLight).isDirectionalLight) (o as THREE.DirectionalLight).intensity = 0;
      });
    }
  }

  rebuildAfterContextRestore(): void {
    this.setupComposer();
  }

  dispose(): void {
    this.disposed = true;
    this.effects.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) (mat as THREE.Material).dispose();
    });
    this.materials.dispose();
    this.envTexture.dispose();
    this.pmrem.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    this.scene.clear();
  }

  get canvasElement(): HTMLCanvasElement {
    return this.canvas;
  }
}
