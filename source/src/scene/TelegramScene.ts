// Decorative 3D scene for the Telegram bot promo: a phone showing a chat preview,
// orbiting coins, paper planes and a rocket. Nothing here talks to Telegram.
import * as THREE from "three";

const LIME = 0xc3e63c, TEAL = 0x1f9078, INK = 0x0b1718, WHITE = 0xf8faf6;
const COINS: [label: string, color: string][] = [["SOL", "#14f195"], ["BNB", "#f3ba2f"], ["ETH", "#b48cff"], ["HOOD", "#c3e63c"]];
const W = 512, H = 1040;

const mat = (color: number, glow = 0.25) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.35, metalness: 0.2 });

function rounded(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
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

function coinTexture(label: string, color: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#10292b";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = g.fillStyle = color;
  g.lineWidth = 14;
  g.beginPath();
  g.arc(128, 128, 108, 0, Math.PI * 2);
  g.stroke();
  g.font = `700 ${label.length > 3 ? 58 : 72}px sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 128, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A folded paper plane, nose towards +x. */
function planeGeometry() {
  const nose = [0.6, 0, 0], left = [-0.45, 0.12, 0.42], right = [-0.45, 0.12, -0.42], tail = [-0.3, 0.05, 0], keel = [-0.4, -0.22, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([nose, left, tail, nose, tail, right, nose, tail, keel].flat(), 3));
  g.computeVertexNormals();
  return g;
}

export class TelegramScene {
  motion = true;
  /** false while the section is off screen or covered */
  active = false;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  private phone = new THREE.Group();
  private screen = document.createElement("canvas");
  private screenTex: THREE.CanvasTexture;
  private coins: THREE.Mesh[] = [];
  private planes: THREE.Mesh[] = [];
  private rocket = new THREE.Group();
  private flame!: THREE.Mesh;
  private rings: THREE.Mesh[] = [];
  private logo = new Image();
  private pointer = new THREE.Vector2();
  private shown = -1;
  private time = 0;
  private last = performance.now();
  private raf = 0;
  private cleanup: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, logo: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.screen.width = W;
    this.screen.height = H;
    this.screenTex = new THREE.CanvasTexture(this.screen);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = 4;

    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(3, 5, 7);
    const rim = new THREE.PointLight(LIME, 40);
    rim.position.set(-4, -1, 2);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.1), sun, rim, this.phone);

    this.buildPhone();
    this.buildOrbit();
    this.buildRocket();

    this.logo.onload = () => (this.shown = -1);
    this.logo.src = logo;

    const move = (e: PointerEvent) => this.pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
    addEventListener("pointermove", move);
    const sizer = new ResizeObserver(() => this.resize());
    sizer.observe(canvas);
    this.cleanup.push(() => removeEventListener("pointermove", move), () => sizer.disconnect());
    this.resize();
    this.loop();
  }

  private buildPhone() {
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(rounded(2.7, 5.4, 0.42), { depth: 0.22, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 4 }),
      new THREE.MeshStandardMaterial({ color: INK, roughness: 0.3, metalness: 0.6 }),
    );
    body.position.z = -0.22;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry, 30), new THREE.LineBasicMaterial({ color: LIME }));
    edge.position.copy(body.position);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.52, 5.12), new THREE.MeshBasicMaterial({ map: this.screenTex, transparent: true }));
    face.position.z = 0.08;
    this.phone.add(body, edge, face);
  }

  private buildOrbit() {
    const geo = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 40).rotateX(Math.PI / 2);
    for (const [label, color] of COINS) {
      const map = coinTexture(label, color);
      // turn the cap artwork upright once the cylinder faces the camera
      map.center.set(0.5, 0.5);
      map.rotation = Math.PI / 2;
      const face = new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
      const coin = new THREE.Mesh(geo, [mat(new THREE.Color(color).getHex()), face, face]);
      this.coins.push(coin);
      this.scene.add(coin);
    }
    const plane = planeGeometry();
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(plane, mat(i % 2 ? LIME : WHITE, 0.3));
      (m.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      this.planes.push(m);
      this.scene.add(m);
    }
    for (const [r, color] of [[2.2, LIME], [2.8, TEAL]] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 8, 96), mat(color, 0.9));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -2.85;
      this.rings.push(ring);
      this.scene.add(ring);
    }
  }

  private buildRocket() {
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 24), mat(WHITE, 0.15));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 24), mat(LIME, 0.4));
    nose.position.y = 0.48;
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 16), mat(0xffb02e, 1));
    this.flame.rotation.x = Math.PI;
    this.flame.position.y = -0.55;
    this.rocket.add(hull, nose, this.flame);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.24), mat(TEAL));
      const a = (i / 3) * Math.PI * 2;
      fin.position.set(Math.sin(a) * 0.22, -0.24, Math.cos(a) * 0.22);
      fin.rotation.y = a;
      this.rocket.add(fin);
    }
    this.scene.add(this.rocket);
  }

  /** The chat preview. `step` reveals the messages one at a time. */
  private drawScreen(step: number) {
    const g = this.screen.getContext("2d")!;
    const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
      g.fillStyle = fill;
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    };
    const text = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "left") => {
      g.font = `700 ${size}px "Space Grotesk", system-ui, sans-serif`;
      g.fillStyle = color;
      g.textAlign = align;
      g.fillText(s, x, y);
    };
    g.clearRect(0, 0, W, H);
    box(0, 0, W, H, 66, "#0e2224");
    box(0, 0, W, 150, [66, 66, 0, 0] as unknown as number, "#17383a");
    if (this.logo.complete && this.logo.naturalWidth) {
      const k = 100 / Math.max(this.logo.naturalWidth, this.logo.naturalHeight);
      const w = this.logo.naturalWidth * k, h = this.logo.naturalHeight * k;
      g.drawImage(this.logo, 88 - w / 2, 82 - h / 2, w, h);
    }
    text("Crypto Junkie Portal", 152, 76, 32, "#f8faf6");
    text("bot", 152, 114, 26, "#c3e63c");

    if (step > 0) {
      box(268, 190, 212, 72, 30, "#1f9078");
      text("/start", 374, 237, 32, "#ffffff", "center");
    }
    if (step > 1) {
      box(32, 290, 420, 262, 30, "#1b3a3c");
      text("Welcome, Junkie 👑", 60, 346, 34, "#c3e63c");
      ["Launch, trade & track", "coins on Solana, BNB,", "Robinhood & Ethereum", "— one tap."].forEach((l, i) => text(l, 60, 400 + i * 40, 30, "#dcefe8"));
    }
    const keys = ["🚀  Launch a coin", "📈  Trade", "👁  Track coins"];
    keys.forEach((label, i) => {
      if (step < 3 + i) return;
      box(32, 578 + i * 104, 448, 86, 24, i ? "#17383a" : "#c3e63c");
      text(label, 256, 633 + i * 104, 32, i ? "#f8faf6" : "#0b1718", "center");
    });
    box(32, 930, 448, 76, 38, "#c3e63c");
    text("START", 256, 980, 34, "#0b1718", "center");
    this.screenTex.needsUpdate = true;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // pull back far enough to fit the phone and its orbit in narrow or wide boxes
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    this.camera.position.z = Math.max(3.65 / tan, 3.1 / (tan * this.camera.aspect));
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  private draw() {
    const t = this.time;
    // with motion off the finished chat is shown straight away
    const step = this.motion ? Math.min(Math.floor((t % 11) / 0.9), 5) : 5;
    if (step !== this.shown) this.drawScreen((this.shown = step));

    this.phone.rotation.y = Math.sin(t * 0.7) * 0.22 + this.pointer.x * 0.45;
    this.phone.rotation.x = Math.sin(t * 0.5) * 0.05 + this.pointer.y * 0.2;
    this.phone.position.y = Math.sin(t * 1.1) * 0.1;

    this.coins.forEach((coin, i) => {
      const a = t * 0.45 + (i / this.coins.length) * Math.PI * 2 + 0.5;
      coin.position.set(Math.cos(a) * 2.35, (i % 2 ? -1 : 1) * 1.25 + Math.sin(a * 2) * 0.3, Math.sin(a) * 1.5);
      coin.rotation.y = Math.sin(t + i) * 0.6;
    });
    this.planes.forEach((plane, i) => {
      const a = -t * 0.8 - (i / this.planes.length) * Math.PI * 2;
      const r = 2.5 + (i % 2) * 0.35;
      plane.position.set(Math.cos(a) * r, (i - 2) * 0.95 + Math.sin(a * 1.5) * 0.4, Math.sin(a) * r * 0.6);
      plane.rotation.set(0.35, Math.atan2(Math.cos(a) * 0.6, Math.sin(a)), 0.2);
    });
    const lift = (t * 0.2 + 0.62) % 1;
    this.rocket.position.set(2.15 - lift * 0.5, -3.4 + lift * 7.2, 0.6);
    this.rocket.rotation.z = 0.08;
    this.flame.scale.y = 1 + Math.sin(t * 30) * 0.25;
    this.rings.forEach((ring, i) => ring.scale.setScalar(1 + Math.sin(t * 1.6 + i * 2) * 0.04));

    this.renderer.render(this.scene, this.camera);
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    if (!this.active) return;
    if (this.motion) this.time += dt;
    else this.pointer.set(0, 0);
    this.draw();
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.cleanup.forEach((f) => f());
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const x of [m.material].flat()) {
        (x as THREE.MeshStandardMaterial | undefined)?.map?.dispose();
        x?.dispose();
      }
    });
    this.renderer.dispose();
  }
}
