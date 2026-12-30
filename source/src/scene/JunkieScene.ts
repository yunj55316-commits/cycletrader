// Decorative 3D backdrop: slime-dripping coin shield, crown, mascot, coins and candles.
// Nothing here reads or affects trading.
import * as THREE from "three";
import type { CutType } from "../ui/events";

const LIME = 0xc3e63c, TEAL = 0x1f9078, WHITE = 0xf8faf6, BG = 0x17262b, RED = 0xff5d5d;

const toon = (color: number, glow = 0.18) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.35, metalness: 0.15 });

function poly(points: [number, number][], depth: number, color: number, bevel = 0.06) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, toon(color));
}

function coinTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  x.fillStyle = "#1f9078";
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = "#f8faf6";
  x.fillStyle = "#f8faf6";
  x.fillRect(32, 28, 64, 17);
  x.fillRect(54, 28, 20, 76);
  x.lineWidth = 6;
  x.beginPath();
  x.ellipse(64, 63, 40, 9, 0, 0, Math.PI * 2);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class JunkieScene {
  page = "dash";
  /** set while the launch cutscene covers the page */
  paused = false;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private badge = new THREE.Group();
  private crown = new THREE.Group();
  private rim!: THREE.Mesh;
  private coins: { m: THREE.Mesh; speed: number; spin: number }[] = [];
  private drops: { m: THREE.Mesh; v: number; floor: number }[] = [];
  private candles: THREE.Mesh[] = [];
  private bursts: { m: THREE.Mesh; v: THREE.Vector3; life: number }[] = [];
  private dropGeo = new THREE.SphereGeometry(0.09, 12, 12);
  private light = new THREE.PointLight(LIME, 30, 30);
  private pointer = new THREE.Vector2();
  private energy = 0;
  private boost = 0;
  private motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  private time = 0;
  private last = performance.now();
  private raf = 0;
  private cleanup: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, mascot: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.scene.background = new THREE.Color(BG);
    this.scene.fog = new THREE.Fog(BG, 12, 34);
    this.camera.position.set(0, 0, 11);

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 5, 6);
    this.light.position.set(-3, 1, 4);
    this.scene.add(new THREE.AmbientLight(0xbfeee0, 0.7), key, this.light);

    this.buildBadge(mascot);
    this.buildCoins();
    this.buildCandles();
    this.buildDrips();

    const on = <K extends keyof WindowEventMap>(k: K, fn: (e: WindowEventMap[K]) => void) => {
      addEventListener(k, fn);
      this.cleanup.push(() => removeEventListener(k, fn));
    };
    on("resize", () => this.resize());
    on("pointermove", (e) => this.pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5));
    // clicking empty background flicks some slime
    on("pointerdown", (e) => {
      if ((e.target as Element).closest("button, a, input, .card, .kpi, .modal, .nav")) return;
      this.splat(14);
    });
    this.resize();
    this.loop();
  }

  private buildBadge(mascot: string) {
    const outer: [number, number][] = [[-1.75, 2], [1.85, 2], [2.95, -0.2], [0.1, -2.95], [-2.95, -0.2]];
    this.rim = poly(outer, 0.45, LIME);
    const field = poly([[-1.55, 1.75], [1.65, 1.75], [2.65, -0.18], [0.1, -2.62], [-2.65, -0.18]], 0.62, TEAL, 0.03);
    const t = poly([[-1.1, 1.3], [1.2, 1.3], [1.2, 0.68], [0.38, 0.68], [0.38, -1.7], [-0.28, -1.7], [-0.28, 0.68], [-1.1, 0.68]], 0.2, WHITE, 0.03);
    t.position.z = 0.42;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.09, 12, 80), toon(WHITE, 0.25));
    ring.position.set(0.05, 0.02, 0.58);
    ring.scale.y = 0.2;
    this.badge.add(this.rim, field, t, ring);

    // slime hanging off the lower edges
    for (const [x, y, len] of [[-2.4, -0.7, 0.6], [-1.6, -1.45, 0.9], [-0.8, -2.2, 0.5], [1.2, -1.9, 0.8], [1.9, -1.2, 0.45], [2.55, -0.6, 0.75]]) {
      const drip = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, len, 6, 14), toon(LIME));
      drip.position.set(x, y - len / 2, 0);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 16), toon(LIME));
      tip.position.set(x, y - len - 0.02, 0);
      this.badge.add(drip, tip);
    }

    this.crown.add(poly([[-0.85, 0], [-1, 1.1], [-0.45, 0.6], [0, 1.35], [0.45, 0.6], [1, 1.1], [0.85, 0]], 0.3, LIME));
    for (const [x, y] of [[-1.05, 1.32], [0, 1.6], [1.05, 1.32]]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 16), toon(LIME));
      ball.position.set(x, y, 0);
      this.crown.add(ball);
    }
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 96;
    const tag = new THREE.CanvasTexture(c);
    tag.colorSpace = THREE.SRGBColorSpace;
    const write = () => {
      const x = c.getContext("2d")!;
      x.clearRect(0, 0, 256, 96);
      x.font = "64px 'Permanent Marker', cursive";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillStyle = "#10201f";
      x.fillText("Dr.Mox", 128, 50);
      tag.needsUpdate = true;
    };
    write();
    void document.fonts?.load("64px 'Permanent Marker'").then(write);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), new THREE.MeshBasicMaterial({ map: tag, transparent: true }));
    name.position.set(0, 0.34, 0.23);
    this.crown.add(name);
    this.crown.position.set(1.05, 2.05, 0.35);
    this.crown.rotation.z = -0.25;
    this.badge.add(this.crown);

    const tex = new THREE.TextureLoader().load(mascot);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
    face.scale.set(1.8, 2.1, 1);
    face.position.set(-0.25, -2.15, 1.1);
    this.badge.add(face);
    this.scene.add(this.badge);
  }

  private buildCoins() {
    const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.09, 40);
    geo.rotateX(Math.PI / 2);
    const side = toon(LIME);
    const face = new THREE.MeshStandardMaterial({ map: coinTexture(), roughness: 0.4 });
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(geo, [side, face, face]);
      m.position.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 16, -3 - Math.random() * 12);
      this.coins.push({ m, speed: 0.25 + Math.random() * 0.5, spin: 0.4 + Math.random() });
      this.scene.add(m);
    }
  }

  private buildCandles() {
    const geo = new THREE.BoxGeometry(0.34, 1, 0.34);
    for (let i = 0; i < 44; i++) {
      const m = new THREE.Mesh(geo, toon(i % 3 ? TEAL : LIME, 0.3));
      m.position.set((i - 22) * 0.75, -6.5, -7);
      this.candles.push(m);
      this.scene.add(m);
    }
  }

  private buildDrips() {
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(this.dropGeo, toon(LIME, 0.35));
      m.position.set((Math.random() - 0.5) * 18, Math.random() * 14 - 6, -1 - Math.random() * 6);
      m.scale.y = 1.8;
      this.drops.push({ m, v: Math.random() * 2, floor: -7 });
      this.scene.add(m);
    }
  }

  private splat(n: number, color = LIME) {
    if (!this.motion) return;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.dropGeo, toon(color, 0.5));
      m.position.copy(this.badge.position).add(new THREE.Vector3(0, 0, 1));
      const a = Math.random() * Math.PI * 2;
      const s = 2 + Math.random() * 5;
      this.bursts.push({ m, v: new THREE.Vector3(Math.cos(a) * s, Math.sin(a) * s, Math.random() * 2), life: 1.4 });
      this.scene.add(m);
    }
  }

  react(type: CutType) {
    if (type === "start") this.energy = 1;
    if (type === "buy" || type === "sell" || type === "approve") { this.energy = 1; this.boost = 1; }
    if (type === "pulse" || type === "load") this.splat(12);
    if (type === "cycle") this.splat(34);
    if (type === "done") { this.splat(80); this.energy = 0; }
    if (type === "stopped") this.energy = 0;
    if (type === "error") { this.energy = 0; this.splat(30, RED); }
    this.light.color.set(type === "error" ? RED : type === "sell" ? WHITE : LIME);
  }

  setMotion(on: boolean) {
    this.motion = on;
  }

  private resize() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.05) * (this.motion ? 1 : 0);
    this.last = now;
    if (this.paused) return;
    this.time += dt;
    const t = this.time;
    const speed = 1 + this.energy * 2 + this.boost * 3;
    this.boost = Math.max(0, this.boost - dt * 0.6);

    // the badge sits beside the dashboard hero, and recedes behind the other pages
    const wide = innerWidth > 900;
    const dash = this.page === "dash";
    const halfH = Math.tan((this.camera.fov * Math.PI) / 360) * 11;
    const halfW = halfH * this.camera.aspect;
    const size = dash ? (wide ? Math.min(0.85, halfW / 8) : Math.min(0.55, halfW / 5)) : 0.8;
    const goal = new THREE.Vector3(dash && wide ? halfW * 0.48 : 0, dash ? (wide ? 0.2 : 1.1) + (scrollY / innerHeight) * halfH * 2 : 0, dash ? 0 : -8);
    this.badge.position.lerp(goal, 0.06);
    this.badge.scale.setScalar(THREE.MathUtils.lerp(this.badge.scale.x, size, 0.06));
    this.badge.rotation.y = Math.sin(t * 0.6) * 0.28 + this.pointer.x * 0.5;
    this.badge.rotation.x = Math.sin(t * 0.45) * 0.06 + this.pointer.y * 0.25;
    this.crown.position.y = 2.05 + Math.sin(t * 2) * 0.12;
    (this.rim.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.18 + this.energy * (0.2 + Math.sin(t * 6) * 0.15);

    for (const c of this.coins) {
      c.m.position.y += c.speed * speed * dt;
      c.m.rotation.y += c.spin * speed * dt;
      if (c.m.position.y > 9) c.m.position.y = -9;
    }
    for (const d of this.drops) {
      d.v += dt * 3;
      d.m.position.y -= d.v * dt;
      if (d.m.position.y < d.floor) { d.m.position.y = 8; d.v = 0; }
    }
    this.candles.forEach((m, i) => {
      m.scale.y = 1.2 + Math.abs(Math.sin(i * 0.7 + t * 0.5 * speed) + Math.sin(i * 0.23 + t * 0.3)) * 1.1;
      m.position.y = -6.8 + m.scale.y / 2;
    });
    this.bursts = this.bursts.filter((b) => {
      b.life -= dt;
      b.v.y -= dt * 9;
      b.m.position.addScaledVector(b.v, dt);
      b.m.scale.setScalar(Math.max(b.life, 0));
      if (b.life > 0) return true;
      this.scene.remove(b.m);
      (b.m.material as THREE.Material).dispose();
      return false;
    });

    this.camera.position.x += (this.pointer.x * 1.2 - this.camera.position.x) * 0.04;
    this.camera.position.y += (-this.pointer.y * 0.8 - this.camera.position.y) * 0.04;
    this.camera.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.renderer.dispose();
  }
}
