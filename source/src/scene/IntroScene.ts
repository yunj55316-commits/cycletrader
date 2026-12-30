import * as THREE from "three";
import { NETWORKS } from "../launch/networks";
import type { NetworkId } from "../launch/types";
import { GLYPHS, SHIELD } from "../ui/chainMarks";
import { HOW } from "../ui/content";

const LIME = 0xc3e63c, TEAL = 0x1f9078, INK = 0x0b1718;
const CHAINS: NetworkId[] = ["solana", "bnb", "eth", "base"];
export const CHAPTERS = 5;

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const chainFace = (id: NetworkId) =>
  canvasTexture(256, 256, (g) => {
    const color = NETWORKS[id].color;
    g.scale(2.56, 2.56);
    g.fillStyle = "#10292b";
    g.fillRect(0, 0, 100, 100);
    g.strokeStyle = color;
    g.lineWidth = 5;
    g.stroke(new Path2D(SHIELD));
    g.fillStyle = color;
    g.translate(17, 13);
    g.scale(0.66, 0.66);
    g.fill(new Path2D(GLYPHS[id]));
  });

const stepFace = (n: number, title: string) =>
  canvasTexture(256, 320, (g) => {
    g.fillStyle = "#10292b";
    g.fillRect(0, 0, 256, 320);
    g.strokeStyle = "#c3e63c";
    g.lineWidth = 12;
    g.strokeRect(6, 6, 244, 308);
    g.textAlign = "center";
    g.fillStyle = "#c3e63c";
    g.font = "400 150px 'Rubik Wet Paint', 'Permanent Marker', cursive";
    g.fillText(String(n), 128, 180);
    g.fillStyle = "#f8faf6";
    g.font = "700 44px 'Space Grotesk', sans-serif";
    g.fillText(title.toUpperCase(), 128, 268);
  });

const glow = (color: number, intensity = 0.35) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.3, metalness: 0.2 });

export class IntroScene {
  chapter = 0;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  private hero = new THREE.Group();
  private coins: THREE.Mesh[] = [];
  private steps = new THREE.Group();
  private scanner = new THREE.Group();
  private cube: THREE.Mesh;
  private orb: THREE.Mesh;
  private rain: THREE.InstancedMesh;
  private warp: THREE.InstancedMesh;
  private stars = Array.from({ length: 160 }, () => ({ a: Math.random() * Math.PI * 2, r: 2.5 + Math.random() * 9, z: Math.random() * 40 }));
  private drops = Array.from({ length: 90 }, () => ({
    x: (Math.random() - 0.5) * 22, y: Math.random() * 16 - 8, z: -2 - Math.random() * 10, v: 0.6 + Math.random() * 1.8, r: Math.random() * 6,
  }));
  private dummy = new THREE.Object3D();
  private raf = 0;
  private observer = new ResizeObserver(() => this.resize());
  private last = performance.now();
  private time = 0;
  private since = 0;
  private shown = -1;
  private pointer = { x: 0, y: 0 };
  private motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private canvas: HTMLCanvasElement, logo: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.camera.position.set(0, 0, 12);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(4, 6, 8);
    const rim = new THREE.PointLight(LIME, 60);
    rim.position.set(-5, -2, 3);
    this.scene.add(sun, rim);

    // medallion with the brand logo on both faces
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.36, 64).rotateX(Math.PI / 2), glow(INK, 0.6));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.16, 16, 80), glow(LIME));
    // the art keeps its own proportions inside a square of the medallion's size
    const tex = new THREE.TextureLoader().load(logo, (map) => {
      const { width, height } = map.image as HTMLImageElement;
      const max = Math.max(width, height);
      front.scale.set(width / max, height / max, 1);
      back.scale.copy(front.scale);
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    const art = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 3.9), art);
    front.position.z = 0.2;
    const back = front.clone();
    back.position.z = -0.2;
    back.rotation.y = Math.PI;
    this.hero.add(disc, ring, front, back);
    this.hero.scale.setScalar(0.01);

    const coinGeo = new THREE.CylinderGeometry(0.82, 0.82, 0.18, 48).rotateX(Math.PI / 2);
    for (const id of CHAINS) {
      const map = chainFace(id);
      // the cylinder cap's UVs are a quarter turn off once it faces the camera
      map.center.set(0.5, 0.5);
      map.rotation = -Math.PI / 2;
      const face = new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
      const coin = new THREE.Mesh(coinGeo, [glow(new THREE.Color(NETWORKS[id].color).getHex()), face, face]);
      coin.scale.setScalar(0.01);
      this.coins.push(coin);
    }

    HOW.forEach(([title], i) => {
      const side = glow(TEAL);
      const face = new THREE.MeshBasicMaterial({ map: stepFace(i + 1, title) });
      const block = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.88, 0.3), [side, side, side, side, face, side]);
      block.position.x = (i - 1.5) * 2.05;
      this.steps.add(block);
    });
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 24), glow(LIME, 1));
    this.steps.add(this.orb);

    const hoop = new THREE.TorusGeometry(2, 0.07, 12, 80);
    for (let i = 0; i < 3; i++) this.scanner.add(new THREE.Mesh(hoop, glow(i === 1 ? LIME : TEAL, 0.8)));
    this.cube = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), glow(TEAL, 0.5));
    this.cube.add(new THREE.LineSegments(new THREE.EdgesGeometry(this.cube.geometry), new THREE.LineBasicMaterial({ color: 0xffffff })));
    this.scanner.add(this.cube);

    this.rain = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 20).rotateX(Math.PI / 2), glow(LIME, 0.2), this.drops.length);
    this.warp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.025, 1), new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: 0.65 }), this.stars.length);
    this.warp.frustumCulled = false;
    this.scene.add(this.hero, this.steps, this.scanner, this.rain, this.warp, ...this.coins);
    this.steps.scale.setScalar(0.01);
    this.scanner.scale.setScalar(0.01);

    this.observer.observe(canvas);
    addEventListener("pointermove", this.move);
    this.resize();
    this.loop();
  }

  private move = (e: PointerEvent) => {
    this.pointer = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 };
  };

  private resize = () => {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    if (this.motion) this.time += dt;
    if (this.shown !== this.chapter) {
      this.shown = this.chapter;
      this.since = 0;
    }
    this.since += dt;
    const t = this.time, c = this.chapter;
    const k = this.motion ? 1 - Math.pow(0.002, dt) : 1;

    // keep the widest set piece (about 9 units) inside the frame
    const halfH = Math.tan((this.camera.fov * Math.PI) / 360) * 12;
    const fit = Math.min(1, (halfH * this.camera.aspect) / 4.6);

    const ease = (o: THREE.Object3D, x: number, y: number, z: number, s: number) => {
      o.position.x += (x - o.position.x) * k;
      o.position.y += (y - o.position.y) * k;
      o.position.z += (z - o.position.z) * k;
      o.scale.setScalar(o.scale.x + (Math.max(s, 0.001) - o.scale.x) * k);
      o.visible = o.scale.x > 0.02;
    };

    // medallion: centre stage, then the hub of the chains, then out of the way, then the finale
    const heroScale = [0, 0.6, 0, 0, 0][c] * fit;
    ease(this.hero, 0, c === 4 ? 0.7 * fit : 0, 0, heroScale);
    this.hero.rotation.y = Math.sin(t * 0.9) * 0.4 + this.pointer.x * 0.6 + (c === 0 ? Math.max(0, 1 - this.since / 1.6) ** 2 * Math.PI * 4 : 0);
    this.hero.rotation.x = this.pointer.y * 0.3;

    this.coins.forEach((coin, i) => {
      const a = t * 0.55 + (i / 4) * Math.PI * 2;
      if (c === 1) ease(coin, Math.cos(a) * 3.3 * fit, Math.sin(a) * 1.5 * fit, Math.sin(a) * 1.4, 1.1 * fit);
      else if (c === 4) ease(coin, (i - 1.5) * 1.8 * fit, -2.9 * fit, 0.5, 0.8 * fit);
      else ease(coin, Math.cos(a) * 8, Math.sin(a) * 5, -4, c === 0 ? 0.45 : 0);
      coin.rotation.y = Math.sin(t * 1.3 + i) * 0.55;
    });

    ease(this.steps, 0, 0, 0, c === 2 ? fit * Math.min(1.35, Math.max(1, this.camera.aspect * 0.75)) : 0);
    const run = ((this.since * 0.6) % 4.2);
    const at = Math.min(run, 3);
    this.orb.position.set((at - 1.5) * 2.05, -1.35 + Math.abs(Math.sin(at * Math.PI)) * 0.5, 0.3);
    this.steps.children.slice(0, 4).forEach((block, i) => {
      const on = Math.abs(at - i) < 0.45;
      block.position.y += ((on ? 0.35 : 0) - block.position.y) * k;
      block.rotation.y = Math.sin(t + i) * 0.18 + this.pointer.x * 0.4;
    });

    ease(this.scanner, 0, 0, 0, c === 3 ? fit : 0);
    this.scanner.children.slice(0, 3).forEach((hoop, i) => {
      hoop.position.y = Math.sin(t * 1.8 + i * 1.1) * 1.3;
      hoop.rotation.x = Math.PI / 2 + Math.sin(t + i) * 0.12;
    });
    this.cube.rotation.set(t * 0.6, t * 0.8, 0);
    const passed = this.since > 3;
    const skin = this.cube.material as THREE.MeshStandardMaterial;
    skin.color.setHex(passed ? LIME : TEAL);
    skin.emissive.copy(skin.color);

    const fall = c === 4 ? 3 : 1;
    this.drops.forEach((d, i) => {
      if (this.motion) d.y -= d.v * dt * fall;
      if (d.y < -8) d.y = 8;
      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.rotation.set(0, t * d.v * 2 + d.r, 0);
      this.dummy.updateMatrix();
      this.rain.setMatrixAt(i, this.dummy.matrix);
    });
    this.rain.instanceMatrix.needsUpdate = true;

    // streaks fly past the camera, hardest right after a scene change
    const speed = this.motion ? 3 + Math.max(0, 1 - this.since / 1.6) * 34 : 0;
    this.stars.forEach((s, i) => {
      if (this.motion) s.z = (s.z + speed * dt) % 40;
      this.dummy.position.set(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r, s.z - 30);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 0.3 + speed * 0.09);
      this.dummy.updateMatrix();
      this.warp.setMatrixAt(i, this.dummy.matrix);
    });
    this.dummy.scale.setScalar(1);
    this.warp.instanceMatrix.needsUpdate = true;

    // slow push-in on every new chapter
    const push = this.motion ? Math.max(0, 1 - this.since / 2.2) ** 3 * 5 : 0;
    this.camera.position.set(this.pointer.x * 1.4, -this.pointer.y, 12 + push);
    this.camera.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    removeEventListener("pointermove", this.move);
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const m of [mesh.material].flat()) {
        if (!m) continue;
        (m as THREE.MeshStandardMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
  }
}
