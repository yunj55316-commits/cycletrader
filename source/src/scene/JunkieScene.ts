// Decorative 3D backdrop: the brand logo badge, slime, coins and candles.
// Nothing here reads or affects trading.
import * as THREE from "three";
import type { CutType } from "../ui/events";

const LIME = 0xc3e63c, TEAL = 0x1f9078, WHITE = 0xf8faf6, BG = 0x17262b, RED = 0xff5d5d;

const toon = (color: number, glow = 0.18) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.35, metalness: 0.15 });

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

  constructor(canvas: HTMLCanvasElement, logo: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.scene.background = new THREE.Color(BG);
    this.scene.fog = new THREE.Fog(BG, 12, 34);
    this.camera.position.set(0, 0, 11);

    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 5, 6);
    this.light.position.set(-3, 1, 4);
    this.scene.add(new THREE.AmbientLight(0xbfeee0, 0.7), key, this.light);

    this.buildBadge(logo);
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

  /** The brand logo, stacked in dimmed layers so it reads as a thick 3D badge. */
  private buildBadge(logo: string) {
    const map = new THREE.TextureLoader().load(logo, (tex) => {
      const { width, height } = tex.image as HTMLImageElement;
      this.badge.children.forEach((layer) => (layer.scale.x = width / height));
    });
    map.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.PlaneGeometry(5.9, 5.9);
    for (let i = 9; i >= 0; i--) {
      const shade = i ? 0x36502f : 0xffffff;
      const layer = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, color: shade, alphaTest: 0.5, fog: false }));
      layer.position.z = -i * 0.045;
      this.badge.add(layer);
    }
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
    this.badge.visible = !dash;
    this.badge.position.lerp(goal, 0.06);
    this.badge.scale.setScalar(THREE.MathUtils.lerp(this.badge.scale.x, size, 0.06));
    this.badge.rotation.y = Math.sin(t * 0.6) * 0.28 + this.pointer.x * 0.5;
    this.badge.rotation.x = Math.sin(t * 0.45) * 0.06 + this.pointer.y * 0.25;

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
