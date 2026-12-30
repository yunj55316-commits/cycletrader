import * as THREE from "three";
import { Extras } from "./Extras";
import { Hyper } from "./Hyper";
import { CoinField, Sky, paintCoin, windowTexture } from "./Cyber";
import type { Phase } from "../ui/runState";
import { World } from "./World";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

export type Theme = "cyber" | "nebula" | "sunset" | "matrix";
export type Shot = "intro" | "load" | "approve" | "buy" | "sell" | "cycle" | "done" | "stopped" | "error" | "launch";

// bg = fog, a/b/c = neon accents (coins, towers, rings), top/mid/low = sky gradient
export const THEMES: Record<Theme, { bg: number; a: number; b: number; c: number; top: number; mid: number; low: number }> = {
  cyber: { bg: 0x5a1488, a: 0xff1fb4, b: 0x00f0ff, c: 0xffe14a, top: 0x1b0a6b, mid: 0x8a16c4, low: 0xff3d9a },
  nebula: { bg: 0x17245c, a: 0x2f6bff, b: 0x00d4ff, c: 0x8b5cf6, top: 0x050b2e, mid: 0x1c2f8f, low: 0x0fa9d8 },
  sunset: { bg: 0x6a1a4a, a: 0xff3d81, b: 0xffa630, c: 0xffe066, top: 0x2a0a4a, mid: 0xb01c6e, low: 0xff7a30 },
  matrix: { bg: 0x073b28, a: 0x00e676, b: 0x76ff03, c: 0x00ffd0, top: 0x01140c, mid: 0x045c38, low: 0x1fd67a },
};

type Key = [number, number, number, number, number, number, number]; // t, camera xyz, target xyz
const PATHS: Record<Shot, Key[]> = {
  intro: [[0, 0, 14, 30, 0, 0, 0], [0.45, -12, 5, 12, 0, 0, 0], [0.75, 6, 1, 7, 0, 0, 0], [1, 0, 1.2, 8, 0, 0, 0]],
  load: [[0, 9, 6, 9, 0, 0, 0], [0.6, 0, 0.4, 4.6, 0, 0, 0], [1, -1.5, 0.6, 5.4, 0, 0, 0]],
  approve: [[0, -3, 0.2, 4, 0, 0, 0], [1, 3, 0.8, 4.4, 0, 0, 0]],
  buy: [[0, -10, 2.5, 6, -6, 0, 0], [0.5, -3, 1.6, 8, -1, 0, 0], [1, 1, 0.8, 6, 0, 0, 0]],
  sell: [[0, 1, 0.8, 6, 0, 0, 0], [0.5, 4, 2, 8, 2, 0, 0], [1, 9, 2.5, 7, 5, 0, 0]],
  cycle: [[0, 6, 1, 8, 0, -1, -2], [1, -6, 6, 9, 0, -0.5, -3]],
  done: [[0, 0, -1.5, 6, 0, 0, 0], [0.5, 8, 7, 12, 0, 0, -2], [1, -4, 9, 15, 0, 0, -2]],
  stopped: [[0, 2, 1, 6, 0, 0, 0], [1, 0, 3, 11, 0, 0, 0]],
  error: [[0, 0, 0.3, 4.2, 0, 0, 0], [1, 1.6, 0.2, 5, 0, 0, 0]],
  launch: [[0, 0, -1, 9, 0, 0, 0], [0.3, 4.5, -2, 9, 0, 0.5, 0], [0.62, 6, 1, 13, 0, 5, 0], [1, -4, 0, 19, 0, 21, 0]],
};

// camera angles the director hops between during a run: position, roll
const RUN_ANGLES: [number, number, number, number][] = [
  [0, 0.8, 9.5, 0], [7.5, 3.2, 7, 0.09], [-2.5, -1.2, 7.5, -0.12], [-8.5, 2, 5.5, 0.06], [0.5, 7.5, 8.5, 0], [4, 0.3, 6.2, -0.08],
];
const PHASE_COLOR: Record<Phase, number> = {
  arming: 0x2f9bff, approve: 0x9b6bff, buy: 0x1dff8a, confirm: 0x1dff8a, sell: 0xff4d74,
  sealed: 0xffc940, done: 0xffc940, stopped: 0x8a94ab, error: 0xff2040,
};

const ease = (p: number) => p * p * (3 - 2 * p);

export class SceneEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 1, 0.1, 300);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private tinted: { m: THREE.Material & { color: THREE.Color; emissive?: THREE.Color }; slot: "a" | "b" | "c" }[] = [];
  private coin = new THREE.Group();
  private faces: THREE.MeshStandardMaterial[] = [];
  private rings: THREE.Mesh[] = [];
  private sats: THREE.Mesh[] = [];
  private portals: THREE.Group[] = [];
  private city!: THREE.InstancedMesh;
  private cityData: [number, number, number, number][] = [];
  private stars!: THREE.Points;
  private grid!: THREE.GridHelper;
  private crates: { m: THREE.Object3D; t: number; from: THREE.Vector3; to: THREE.Vector3; delay: number }[] = [];
  private vault: THREE.Object3D[] = [];
  private sparks: { p: THREE.Points; v: Float32Array; life: number }[] = [];
  private waves: { m: THREE.Mesh; life: number }[] = [];
  private shot: { name: Shot; t: number; dur: number } | null = null;
  private clock = new THREE.Clock();
  private time = 0;
  private yaw = 0;
  private pitch = 0;
  private zoom = 9;
  private look = new THREE.Vector3();
  private shake = 0;
  private alarm = 0;
  private offset = 0;
  private boost = 0;
  private raf = 0;
  private theme: Theme = "nebula";
  private alarmLight = new THREE.PointLight(0xff2040, 0, 40);
  private cleanup: (() => void)[] = [];
  page = "dash";
  private hyper!: Hyper;
  private sky!: Sky;
  private field!: CoinField;
  private symbol = "5K";
  private run: { phase: Phase; t: number; next: number } | null = null;
  extras!: Extras;
  private world!: World;
  private logo: HTMLImageElement | null = null;
  private logoRequest = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.fog = new THREE.FogExp2(THEMES.cyber.bg, 0.016);
    this.scene.background = new THREE.Color(THEMES.cyber.bg);
    this.camera.position.set(0, 1.2, 9);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.build();
    this.extras = new Extras(this.scene, THEMES.cyber);
    this.hyper = new Hyper(this.scene);
    this.bind(canvas);
    this.sky = new Sky(this.scene);
    this.world = new World(this.scene);
    // soft studio reflections so the metal reads as metal
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();
    this.field = new CoinField(this.scene);
    this.setTheme("cyber");
    // repaint once the web font is ready so coin lettering matches the UI
    document.fonts?.load("900 100px Orbitron").then(() => this.setTheme(this.theme));
    this.loop();
  }

  private mat(slot: "a" | "b" | "c", glow = 0.6) {
    const m = new THREE.MeshStandardMaterial({ metalness: 0.8, roughness: 0.3, emissiveIntensity: glow });
    this.tinted.push({ m, slot });
    return m;
  }
  private basic(slot: "a" | "b" | "c", opacity: number) {
    const m = new THREE.MeshBasicMaterial({ transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    this.tinted.push({ m, slot });
    return m;
  }

  private build() {
    const s = this.scene;
    s.add(new THREE.AmbientLight(0x8090c0, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2);
    key.position.set(4, 8, 6);
    s.add(key, this.alarmLight);
    this.alarmLight.position.set(0, 2, 3);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.26, 96), this.mat("a", 0.15));
    body.rotation.x = Math.PI / 2;
    this.coin.add(body);
    for (const dir of [1, -1]) {
      const fm = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.5 });
      this.faces.push(fm);
      const f = new THREE.Mesh(new THREE.CircleGeometry(1.34, 96), fm);
      f.position.z = 0.135 * dir;
      if (dir < 0) f.rotation.y = Math.PI;
      this.coin.add(f);
    }
    this.coin.add(new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.045, 16, 128), this.mat("b", 1.2)));
    this.setSymbol("5K");
    s.add(this.coin);

    // gyroscope rings + satellites
    [2.1, 2.55, 3].forEach((r, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 180), this.basic((["a", "b", "c"] as const)[i], 0.65));
      this.rings.push(ring);
      const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.12), this.mat((["b", "c", "a"] as const)[i], 1.5));
      this.sats.push(sat);
      s.add(ring, sat);
    });

    // quote portal (left) and token portal (right)
    for (const [x, slot] of [[-7, "b"], [7, "c"]] as const) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 12, 6), this.mat(slot, 0.8)));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.025, 8, 6), this.mat(slot, 0.6)));
      g.add(new THREE.Mesh(new THREE.CircleGeometry(1.12, 6), this.basic(slot, 0.14)));
      g.position.set(x, 0, -1);
      g.rotation.y = x < 0 ? 0.6 : -0.6;
      this.portals.push(g);
      s.add(g);
    }

    // data-tower city
    const N = 320;
    this.city = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ map: windowTexture() }), N);
    for (let i = 0; i < N; i++) {
      let a = Math.random() * Math.PI * 2;
      if (Math.abs(a - Math.PI * 1.5) < 0.3) a += 0.7;
      const r = 22 + Math.random() * 34;
      this.cityData.push([Math.cos(a) * r, Math.sin(a) * r, 0.4 + Math.random() * 1.1, 1 + Math.random() ** 2 * 7]);
    }
    s.add(this.city);

    this.grid = new THREE.GridHelper(120, 80, 0xffffff, 0xffffff);
    const gm = this.grid.material as THREE.LineBasicMaterial;
    gm.transparent = true;
    gm.opacity = 0.6;
    gm.vertexColors = false;
    this.grid.position.y = -3.6;
    s.add(this.grid);

    const n = 2500;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(25 + Math.random() * 90);
      pos.set([v.x, Math.abs(v.y) - 3, v.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.2, fog: false }));
    s.add(this.stars);
  }

  setSymbol(sym: string) {
    this.symbol = sym;
    const tex = this.logo ? this.paintLogo(this.logo) : paintCoin(sym.slice(0, 5).toUpperCase(), THEMES[this.theme].a, "BASE · V3");
    this.faces[0]?.map?.dispose();
    for (const f of this.faces) {
      f.map = tex;
      f.emissive.setHex(0xffffff);
      f.emissiveMap = tex;
      f.emissiveIntensity = 0.45;
      f.needsUpdate = true;
    }
    this.world?.setBadge(tex);
  }

  /** Puts an uploaded logo on the coin and rocket; null restores the ticker face. */
  setLogo(url: string | null) {
    const request = ++this.logoRequest;
    if (!url) {
      if (!this.logo) return;
      this.logo = null;
      return this.setSymbol(this.symbol);
    }
    const img = new Image();
    img.onload = () => {
      if (request !== this.logoRequest) return;
      this.logo = img;
      this.setSymbol(this.symbol);
      this.pulse();
    };
    img.src = url;
  }

  private paintLogo(img: HTMLImageElement) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 512;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#" + THEMES[this.theme].a.toString(16).padStart(6, "0");
    g.fillRect(0, 0, 512, 512);
    g.beginPath();
    g.arc(256, 256, 216, 0, 7);
    g.clip();
    g.fillStyle = "#17042f";
    g.fillRect(0, 0, 512, 512);
    const w = img.naturalWidth || 512;
    const h = img.naturalHeight || 512;
    const k = 432 / Math.min(w, h);
    g.drawImage(img, 256 - (w * k) / 2, 256 - (h * k) / 2, w * k, h * k);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  setRain(on: boolean) {
    this.world.setRain(on);
  }

  setTheme(t: Theme) {
    this.theme = t;
    const c = THEMES[t];
    (this.scene.background as THREE.Color).setHex(c.bg);
    this.scene.fog!.color.setHex(c.bg);
    for (const { m, slot } of this.tinted) {
      m.color.setHex(c[slot]);
      m.emissive?.setHex(c[slot]);
    }
    (this.grid.material as THREE.LineBasicMaterial).color.setHex(c.a);
    this.extras.setPalette(c);
    this.sky.setColors(c);
    this.field.setColors(c);
    this.world.setColors(c);
    this.setSymbol(this.symbol);
    const tint = new THREE.Color();
    for (let i = 0; i < this.city.count; i++) this.city.setColorAt(i, tint.setHex([c.a, c.b, c.a, c.c, c.top, c.mid][i % 6]));
    this.city.instanceColor!.needsUpdate = true;
  }

  setQuality(high: boolean) {
    this.bloom.enabled = high;
    this.world.setMirror(high && innerWidth > 800);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.75 : 1));
    this.resize();
  }

  /** Keeps the scene in high gear for the whole run; null returns to the idle view. */
  setRun(phase: Phase | null) {
    if (!phase) {
      this.run = null;
      this.hyper.active = false;
      return;
    }
    if (this.run?.phase === phase) return;
    this.run = { phase, t: this.run?.t ?? 0, next: 0 };
    this.shot = null;
    this.world.abort();
    this.hyper.active = phase !== "stopped" && phase !== "error";
    this.hyper.setColor(PHASE_COLOR[phase]);
    this.pulse();
    if (phase === "sealed") {
      this.stack();
      this.burst(PHASE_COLOR.sealed, 340);
    }
    if (phase === "error") {
      this.alarm = 1;
      this.shake = 0.3;
    }
  }

  /** Repeating effects, so long chain confirmations never leave the screen idle. */
  private runBeat(dt: number) {
    const r = this.run;
    if (!r) return;
    r.t += dt;
    if ((r.next -= dt) > 0) return;
    r.next = 2.4;
    const color = PHASE_COLOR[r.phase];
    if (r.phase === "buy" || r.phase === "sell") {
      this.launch(r.phase === "buy" ? -7 : 0, r.phase === "buy" ? 0 : 7, color);
      this.extras.stream(r.phase, 2.4);
      this.pulse();
    } else if (r.phase === "done") {
      r.next = 0.55;
      this.burst([0xffc940, 0x1dff8a, 0x2f9bff, 0xff4d74][Math.floor(Math.random() * 4)], 220, (Math.random() - 0.5) * 9);
    } else if (r.phase === "arming" || r.phase === "approve" || r.phase === "confirm") {
      r.next = 0.9;
      this.pulse();
    }
  }

  play(name: Shot, dur: number) {
    this.shot = { name, t: 0, dur };
    this.world.abort();
    if (name === "launch") {
      this.world.launch(dur);
      this.burst(THEMES[this.theme].c, 300);
      this.shake = 0.22;
    }
    const c = THEMES[this.theme];
    if (name === "buy") {
      this.launch(-7, 0, c.b);
      this.extras.stream("buy", dur);
    }
    if (name === "sell") {
      this.launch(0, 7, c.c);
      this.extras.stream("sell", dur);
    }
    if (name === "cycle") {
      this.stack();
      this.burst(c.b, 260);
    }
    if (name === "done") for (let i = 0; i < 4; i++) this.burst([c.a, c.b, c.c][i % 3], 300, (i - 1.5) * 2.5);
    if (name === "load" || name === "approve" || name === "intro") this.pulse();
    if (name === "error") {
      this.alarm = 1;
      this.shake = 0.35;
    }
  }

  endShot() {
    if (!this.shot) return;
    this.shot = null;
    this.world.abort();
    this.yaw = this.pitch = 0;
  }

  pulse() {
    this.boost = 1;
    const m = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.55, 96),
      new THREE.MeshBasicMaterial({ color: THEMES[this.theme].b, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = Math.PI / 2;
    this.scene.add(m);
    this.waves.push({ m, life: 1 });
  }

  private box(color: number, size: number) {
    const geo = new THREE.BoxGeometry(size, size, size);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, transparent: true, opacity: 0.8 }));
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff })));
    return m;
  }

  private launch(fromX: number, toX: number, color: number) {
    for (let i = 0; i < 9; i++) {
      const m = this.box(color, 0.34);
      m.visible = false;
      this.scene.add(m);
      const jitter = () => (Math.random() - 0.5) * 0.9;
      this.crates.push({ m, t: 0, delay: i * 0.22, from: new THREE.Vector3(fromX, jitter(), jitter() - (fromX ? 1 : 0)), to: new THREE.Vector3(toX, jitter(), jitter() - (toX ? 1 : 0)) });
    }
  }

  private stack() {
    const i = this.vault.length % 60;
    if (this.vault.length >= 60) this.drop(this.vault.shift()!);
    const m = this.box([THEMES[this.theme].a, THEMES[this.theme].b, THEMES[this.theme].c][i % 3], 0.62);
    m.position.set(((i % 5) - 2) * 0.75, 6, -5 - Math.floor(i / 5) % 3 * 0.75);
    m.userData.y = -3.25 + Math.floor(i / 15) * 0.68;
    this.scene.add(m);
    this.vault.push(m);
  }

  private burst(color: number, count: number, x = 0) {
    const pos = new Float32Array(count * 3);
    const v = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const d = new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 5);
      pos.set([x, 0, 0], i * 3);
      v.set([d.x, d.y + 1, d.z], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(p);
    this.sparks.push({ p, v, life: 1 });
  }

  private drop(o: THREE.Object3D) {
    this.scene.remove(o);
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
  }

  private bind(canvas: HTMLCanvasElement) {
    let drag = false;
    const on = (t: Window | HTMLElement, e: string, f: (ev: any) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(e, f, o);
      this.cleanup.push(() => t.removeEventListener(e, f));
    };
    on(canvas, "pointerdown", () => (drag = true));
    on(window, "pointerup", () => (drag = false));
    on(window, "pointermove", (e: PointerEvent) => {
      if (!drag) return;
      this.yaw -= e.movementX * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + e.movementY * 0.004, -0.3, 0.9);
    });
    on(canvas, "wheel", (e: WheelEvent) => (this.zoom = THREE.MathUtils.clamp(this.zoom + e.deltaY * 0.006, 5, 18)), { passive: true });
    on(window, "resize", () => this.resize());
    this.resize();
  }

  private resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = (this.time += dt);
    this.boost *= 0.97;
    this.coin.rotation.y += dt * (0.55 + this.boost * 6);
    this.coin.position.y = Math.sin(t * 1.1) * 0.12;
    this.coin.scale.setScalar(1 + this.boost * 0.15);
    this.rings.forEach((r, i) => r.rotation.set(t * (0.3 + i * 0.13) + i, t * (0.22 - i * 0.07), i));
    this.sats.forEach((s, i) => {
      const a = t * (0.7 + i * 0.2) + i * 2;
      const r = 2.1 + i * 0.45;
      s.position.set(Math.cos(a) * r, Math.sin(a * 1.3) * 0.7, Math.sin(a) * r);
      s.rotation.y = t * 3;
    });
    this.portals.forEach((p, i) => {
      p.rotation.z = t * (i ? -0.4 : 0.4);
      p.visible = !!this.shot || this.page !== "dash" || this.crates.length > 0;
    });
    this.stars.rotation.y = t * 0.008;
    this.grid.position.z = (t * 0.6) % 1.5;

    const d = new THREE.Object3D();
    this.cityData.forEach(([x, z, w, h], i) => {
      const hh = h * (1 + Math.sin(t * 1.4 + i) * 0.12 + this.boost * 0.3);
      d.position.set(x, -3.6 + hh / 2, z);
      d.scale.set(w, hh, w);
      d.updateMatrix();
      this.city.setMatrixAt(i, d.matrix);
    });
    this.city.instanceMatrix.needsUpdate = true;

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      if ((c.delay -= dt) > 0) continue;
      c.t += dt / 1.8;
      c.m.visible = true;
      c.m.position.lerpVectors(c.from, c.to, ease(Math.min(c.t, 1)));
      c.m.position.y += Math.sin(Math.min(c.t, 1) * Math.PI) * 2.2;
      c.m.rotation.x += dt * 4;
      c.m.rotation.y += dt * 3;
      if (c.t >= 1) {
        this.drop(c.m);
        this.crates.splice(i, 1);
        this.boost = Math.max(this.boost, 0.5);
      }
    }
    for (const b of this.vault) b.position.y += (b.userData.y - b.position.y) * Math.min(1, dt * 5);

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt * 0.45;
      const a = s.p.geometry.attributes.position as THREE.BufferAttribute;
      for (let j = 0; j < s.v.length; j += 3) {
        s.v[j + 1] -= dt * 1.8;
        for (let k = 0; k < 3; k++) (a.array as Float32Array)[j + k] += s.v[j + k] * dt;
      }
      a.needsUpdate = true;
      (s.p.material as THREE.PointsMaterial).opacity = Math.max(0, s.life);
      if (s.life <= 0) {
        this.drop(s.p);
        this.sparks.splice(i, 1);
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt * 0.8;
      w.m.scale.setScalar(1 + (1 - w.life) * 6);
      (w.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, w.life);
      if (w.life <= 0) {
        this.drop(w.m);
        this.waves.splice(i, 1);
      }
    }

    this.alarm = Math.max(0, this.alarm - dt * 0.2);
    this.alarmLight.intensity = this.alarm * 80 * (0.5 + 0.5 * Math.sin(t * 14));
    this.extras.update(t, dt, this.page === "dash" && !this.shot && innerWidth >= 1000);
    this.runBeat(dt);
    this.hyper.update(t, dt);
    this.director(dt);
    this.field.update(t, this.boost);
    this.world.update(t, dt);
    this.coin.visible = !this.world.flying;
    this.sky.update(t, this.camera);
    this.composer.render();
  };

  private director(dt: number) {
    const pos = new THREE.Vector3();
    const target = new THREE.Vector3();
    let roll = 0;
    let fov = 46;
    if (this.run) {
      const hop = Math.floor(this.run.t / 3.4);
      const [x, y, z, rz] = RUN_ANGLES[hop % RUN_ANGLES.length];
      const drift = Math.sin(this.time * 0.6) * 0.9;
      pos.set(x + drift, y, z);
      if (innerWidth < innerHeight) pos.multiplyScalar(1.5);
      roll = rz;
      // short field-of-view kick each time the angle changes
      fov = 52 + Math.max(0, 1 - (this.run.t % 3.4) * 1.6) * 16;
    } else if (this.shot) {
      const s = this.shot;
      s.t += dt;
      const p = Math.min(s.t / s.dur, 1);
      const path = PATHS[s.name];
      let i = 0;
      while (i < path.length - 2 && p > path[i + 1][0]) i++;
      const a = path[i];
      const b = path[i + 1];
      const k = ease((p - a[0]) / (b[0] - a[0]));
      pos.set(a[1], a[2], a[3]).lerp(new THREE.Vector3(b[1], b[2], b[3]), k);
      target.set(a[4], a[5], a[6]).lerp(new THREE.Vector3(b[4], b[5], b[6]), k);
      if (innerWidth < innerHeight) pos.multiplyScalar(1.6);
    } else {
      const dist = innerWidth < 900 ? this.zoom * 1.5 : this.page === "dash" ? this.zoom : this.zoom * 1.35;
      const yaw = this.yaw + Math.sin(this.time * 0.12) * 0.35;
      const pitch = 0.12 + this.pitch;
      pos.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    }
    const k = this.run ? Math.min(1, dt * 3.2) : this.shot ? Math.min(1, dt * 6) : Math.min(1, dt * 2.5);
    this.camera.position.lerp(pos, k);
    this.look.lerp(target, k);
    this.shake *= 0.95;
    this.camera.position.x += (Math.random() - 0.5) * this.shake;
    this.camera.position.y += (Math.random() - 0.5) * this.shake;
    this.camera.lookAt(this.look);
    this.camera.rotateZ(roll);
    this.camera.fov += (fov - this.camera.fov) * Math.min(1, dt * 6);
    // push the reactor to the right of the hero copy on wide dashboard screens
    const want = !this.shot && !this.run && this.page === "dash" && innerWidth >= 1000 ? 0.23 : 0;
    this.offset += (want - this.offset) * Math.min(1, dt * 3);
    this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * this.offset, 0, innerWidth, innerHeight);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.world.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
