// The launch cutscene: CUT the blank, SCAN it, BUILD the coin, MATCH it with the pair coin.
// Display only: it is told how far the launch has got and never touches the wallet.
import * as THREE from "three";

const LIME = 0xc3e63c, TEAL = 0x1f9078, WHITE = 0xf8faf6, RED = 0xff5d5d, BG = 0x08141a;
const R = 1.7, DEPTH = 0.36;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const backOut = (v: number) => 1 + 2.7 * (v - 1) ** 3 + 1.7 * (v - 1) ** 2;

const metal = (color: number, glow = 0.25) =>
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.3, metalness: 0.45 });
const glowing = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

function canvasTexture(draw: (x: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  draw(c.getContext("2d")!, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function faceTexture(label: string, bg: string, image?: HTMLImageElement) {
  return canvasTexture((x, s) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, s, s);
    if (image) {
      const m = Math.min(image.width, image.height);
      x.drawImage(image, (image.width - m) / 2, (image.height - m) / 2, m, m, 0, 0, s, s);
    } else {
      x.fillStyle = "#f8faf6";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.font = `800 ${label.length > 4 ? 100 : 150}px 'Space Grotesk', sans-serif`;
      x.fillText(label, s / 2, s / 2, s * 0.8);
    }
    x.strokeStyle = "#c3e63c";
    x.lineWidth = 26;
    x.beginPath();
    x.arc(s / 2, s / 2, s / 2 - 18, 0, Math.PI * 2);
    x.stroke();
  });
}

/** A coin standing upright, its two faces towards +z and -z. */
function coin(face: THREE.Texture, clip: THREE.Plane[] = []) {
  const geo = new THREE.CylinderGeometry(R, R, DEPTH, 72);
  // turn the cap artwork upright before standing the coin up
  geo.rotateY(Math.PI / 2);
  geo.rotateX(Math.PI / 2);
  const side = metal(LIME);
  const front = new THREE.MeshStandardMaterial({ map: face, emissive: 0xffffff, emissiveMap: face, emissiveIntensity: 0.35, roughness: 0.45 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.14, 16, 90), metal(LIME, 0.45));
  side.clippingPlanes = front.clippingPlanes = (rim.material as THREE.Material).clippingPlanes = clip;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, [side, front, front]), rim);
  return { group, front };
}

export class ForgeScene {
  /** how far the launch has really got: 0..4, one unit per stage */
  target = 0.9;
  private failed = false;
  private p = 0;
  private time = 0;
  private burstDone = false;
  private shake = 0;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  private reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), -R - 1);
  private rings: THREE.Group[] = [];
  private blank = new THREE.Group();
  private offcuts: THREE.Mesh[] = [];
  private cutLine!: THREE.Line;
  private laser = new THREE.Group();
  private wire!: THREE.LineSegments;
  private scanner = new THREE.Group();
  private main!: ReturnType<typeof coin>;
  private pair!: ReturnType<typeof coin>;
  private printLine!: THREE.Mesh;
  private voxels!: THREE.InstancedMesh;
  private voxelData: { from: THREE.Vector3; to: THREE.Vector3; delay: number; spin: number }[] = [];
  private links: THREE.Mesh[] = [];
  private shocks: THREE.Mesh[] = [];
  private sparks!: THREE.Points;
  private sparkVel: Float32Array;
  private sparkLife: Float32Array;
  private sparkAt = 0;
  private dummy = new THREE.Object3D();
  private light = new THREE.PointLight(LIME, 40, 30);
  private raf = 0;
  private last = performance.now();
  private observer: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement, symbol: string, pairSymbol: string, logo?: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.localClippingEnabled = true;
    this.scene.background = new THREE.Color(BG);
    this.scene.fog = new THREE.Fog(BG, 14, 34);
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 5, 7);
    this.light.position.set(-3, 2, 4);
    this.scene.add(new THREE.AmbientLight(0xbfeee0, 0.6), key, this.light);

    const floor = new THREE.GridHelper(60, 60, TEAL, 0x12333a);
    floor.position.y = -3.4;
    this.scene.add(floor);

    this.buildPortal();
    this.buildBlank();
    this.buildScanner();

    this.main = coin(faceTexture(symbol.slice(0, 8), "#10343a"), [this.clip]);
    if (logo) {
      const img = new Image();
      img.onload = () => {
        const tex = faceTexture(symbol, "#10343a", img);
        this.main.front.map?.dispose();
        this.main.front.map = this.main.front.emissiveMap = tex;
        this.main.front.needsUpdate = true;
      };
      img.src = logo;
    }
    this.pair = coin(faceTexture(pairSymbol.slice(0, 13), "#1f9078"));
    this.printLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, DEPTH + 0.25), glowing(WHITE));
    this.scene.add(this.main.group, this.pair.group, this.printLine);
    this.buildVoxels();
    this.buildMatch();

    const n = 700;
    this.sparkVel = new Float32Array(n * 3);
    this.sparkLife = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3).fill(999), 3));
    this.sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: LIME, size: 0.09, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.loop();
  }

  /** The launch failed or was refused: stop building and break apart. */
  fail() {
    if (this.failed) return;
    this.failed = true;
    this.shake = 1;
    this.light.color.set(RED);
    (this.sparks.material as THREE.PointsMaterial).color.set(RED);
    this.emit(new THREE.Vector3(), 260, 7);
  }

  private buildPortal() {
    [[3.2, LIME], [3.75, TEAL], [4.35, WHITE]].forEach(([radius, color], i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.TorusGeometry(radius, i === 2 ? 0.015 : 0.05, 10, 120), glowing(color, i === 2 ? 0.35 : 0.6)));
      for (let k = 0; k < 24 + i * 8; k++) {
        const a = (k / (24 + i * 8)) * Math.PI * 2;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.07, k % 4 ? 0.16 : 0.42, 0.07), glowing(color, 0.55));
        tick.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
        tick.rotation.z = a - Math.PI / 2;
        g.add(tick);
      }
      g.position.z = -1.2 - i * 0.7;
      this.rings.push(g);
      this.scene.add(g);
    });
  }

  private buildBlank() {
    // a square sheet with a round hole, split into four pieces that fall away once cut
    const half = R + 0.55;
    for (let q = 0; q < 4; q++) {
      const a0 = (q * Math.PI) / 2, a1 = a0 + Math.PI / 2;
      const shape = new THREE.Shape();
      shape.moveTo(Math.cos(a0) * R, Math.sin(a0) * R);
      shape.lineTo(Math.cos(a0) * half, Math.sin(a0) * half);
      shape.lineTo((Math.cos(a0) + Math.cos(a1)) * half, (Math.sin(a0) + Math.sin(a1)) * half);
      shape.lineTo(Math.cos(a1) * half, Math.sin(a1) * half);
      shape.lineTo(Math.cos(a1) * R, Math.sin(a1) * R);
      shape.absarc(0, 0, R, a1, a0, true);
      const piece = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false, curveSegments: 24 }), metal(0x2b5660, 0.2));
      this.offcuts.push(piece);
      this.blank.add(piece);
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 72), metal(0x3b6b74, 0.2));
    disc.name = "disc";
    disc.position.z = 0.07;
    this.blank.add(disc);
    const points = Array.from({ length: 181 }, (_, i) => new THREE.Vector3(Math.cos((i / 180) * Math.PI * 2) * R, Math.sin((i / 180) * Math.PI * 2) * R, 0.18));
    this.cutLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: WHITE }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.05, 7, 8), glowing(RED, 0.9));
    beam.rotation.x = Math.PI / 2;
    beam.position.z = 3.5;
    this.laser.add(beam, new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), glowing(WHITE)));
    this.scene.add(this.blank, this.cutLine, this.laser);
  }

  private buildScanner() {
    const geo = new THREE.CylinderGeometry(R, R, DEPTH, 36, 1);
    geo.rotateX(Math.PI / 2);
    this.wire = new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 0 }));
    this.scanner.add(new THREE.Mesh(new THREE.PlaneGeometry(R * 3, 0.45), glowing(LIME, 0.22)), new THREE.Mesh(new THREE.BoxGeometry(R * 3, 0.035, 0.5), glowing(LIME, 0.95)));
    this.scene.add(this.wire, this.scanner);
  }

  private buildVoxels() {
    const step = 0.2;
    const cells: THREE.Vector3[] = [];
    for (let y = -R; y <= R; y += step)
      for (let x = -R; x <= R; x += step) if (Math.hypot(x, y) <= R - 0.05) cells.push(new THREE.Vector3(x, y, 0));
    this.voxels = new THREE.InstancedMesh(new THREE.BoxGeometry(step * 0.88, step * 0.88, DEPTH), metal(TEAL, 0.5), cells.length);
    this.voxels.frustumCulled = false;
    this.voxelData = cells.map((to) => {
      const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 5;
      // lower rows land first
      return { to, from: new THREE.Vector3(Math.cos(a) * d, Math.sin(a) * d, Math.random() * 6 - 2), delay: ((to.y + R) / (2 * R)) * 0.55 + Math.random() * 0.1, spin: Math.random() * 8 - 4 };
    });
    this.scene.add(this.voxels);
  }

  private buildMatch() {
    for (let i = 0; i < 5; i++) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.075, 10, 30), metal(i % 2 ? WHITE : LIME, 0.5));
      if (i % 2) link.rotation.x = Math.PI / 2.3;
      link.scale.x = 1.35;
      this.links.push(link);
      this.scene.add(link);
    }
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 80), glowing(i === 1 ? WHITE : LIME, 0));
      this.shocks.push(s);
      this.scene.add(s);
    }
  }

  private emit(at: THREE.Vector3, n: number, power: number) {
    if (this.reduced) return;
    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < n; k++) {
      const i = this.sparkAt++ % this.sparkLife.length;
      const a = Math.random() * Math.PI * 2, s = Math.random() * power;
      pos.setXYZ(i, at.x, at.y, at.z);
      this.sparkVel.set([Math.cos(a) * s, Math.sin(a) * s + 0.5, (Math.random() - 0.3) * power * 0.6], i * 3);
      this.sparkLife[i] = 0.4 + Math.random() * 1.1;
    }
  }

  private resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.time += dt;
    const t = this.time;
    // stages always play in order, however quickly the launch events arrive
    if (!this.failed && this.p < this.target) this.p = Math.min(this.target, this.p + dt * (this.reduced ? 4 : 0.42));
    const cut = clamp(this.p), scan = clamp(this.p - 1), build = clamp(this.p - 2), match = clamp(this.p - 3);

    this.rings.forEach((r, i) => {
      r.rotation.z += dt * (i % 2 ? -1 : 1) * (0.15 + this.p * 0.18 + match * 0.6);
      r.scale.setScalar(backOut(clamp(t * 1.4 - i * 0.25)));
    });

    // 1 · cut
    const trace = clamp(cut / 0.75);
    this.cutLine.geometry.setDrawRange(0, Math.floor(trace * 181));
    this.cutLine.visible = this.p < 1.15;
    this.laser.visible = !this.failed && trace > 0 && trace < 1;
    const a = trace * Math.PI * 2;
    this.laser.position.set(Math.cos(a) * R, Math.sin(a) * R, 0.18);
    if (this.laser.visible && Math.random() < 0.8) this.emit(this.laser.position, 3, 3);
    const fall = clamp((cut - 0.72) / 0.28) + scan * 2;
    this.offcuts.forEach((piece, q) => {
      const dir = (q * Math.PI) / 2 + Math.PI / 4;
      piece.position.set(Math.cos(dir) * fall * 3, Math.sin(dir) * fall * 3 - fall * fall * 1.2, 0);
      piece.rotation.set(fall * (q % 2 ? 1.6 : -1.6), fall, 0);
    });
    this.blank.visible = this.p < 1.7;
    this.blank.getObjectByName("disc")!.visible = this.p < 1.35;

    // 2 · scan
    this.scanner.visible = !this.failed && this.p > 1 && this.p < 2;
    this.scanner.position.y = Math.sin(scan * Math.PI * 4 - Math.PI / 2) * (R + 0.2);
    this.scanner.position.z = 0.35;
    (this.wire.material as THREE.LineBasicMaterial).opacity = this.p < 2 ? scan : 1 - build;

    // 3 · build: blocks fly in, then the finished coin is printed bottom to top over them
    const printed = clamp((build - 0.45) / 0.55);
    this.voxels.visible = build > 0 && build < 1;
    if (this.voxels.visible) {
      this.voxelData.forEach((v, i) => {
        const k = smooth(clamp((build * 1.25 - v.delay) / 0.35));
        this.dummy.position.lerpVectors(v.from, v.to, k);
        this.dummy.rotation.set(v.spin * (1 - k), v.spin * (1 - k), 0);
        const hidden = v.to.y < -R + printed * 2 * R ? 0 : 1;
        this.dummy.scale.setScalar(k === 0 ? 0 : hidden);
        this.dummy.updateMatrix();
        this.voxels.setMatrixAt(i, this.dummy.matrix);
      });
      this.voxels.instanceMatrix.needsUpdate = true;
    }
    const level = -R - 0.2 + printed * (2 * R + 0.5);
    const shift = match > 0 ? smooth(match) * -2.05 : 0;
    this.clip.constant = this.failed ? Math.min(this.clip.constant, level) - dt * 1.5 : level;
    this.main.group.visible = printed > 0;
    this.printLine.visible = !this.failed && printed > 0 && printed < 1;
    this.printLine.position.y = level;
    this.printLine.scale.x = 2 * Math.sqrt(Math.max(0.05, R * R - level * level)) + 0.3;
    if (this.printLine.visible) this.emit(new THREE.Vector3((Math.random() - 0.5) * this.printLine.scale.x, level, 0.3), 3, 2.5);

    // 4 · match: the pair coin docks beside the new one and they chain together
    const spin = this.reduced ? 0 : Math.sin(t * 0.9) * 0.35;
    const turn = match > 0 && !this.reduced ? (1 - smooth(clamp(match * 1.4))) * Math.PI * 2 : 0;
    this.main.group.position.x = shift;
    this.main.group.rotation.y = printed >= 1 ? spin + turn : 0;
    this.main.group.scale.setScalar(1 - 0.18 * smooth(match));
    const orbit = t * 1.3;
    const dock = smooth(match);
    this.pair.group.visible = this.p > 1.2;
    this.pair.group.position.set(
      THREE.MathUtils.lerp(Math.cos(orbit) * 4.2, 2.05, dock),
      THREE.MathUtils.lerp(Math.sin(orbit * 2) * 0.5 + 0.4, 0, dock),
      THREE.MathUtils.lerp(Math.sin(orbit) * 2.6 - 1.5, 0, dock),
    );
    this.pair.group.rotation.y = THREE.MathUtils.lerp(orbit * 2, Math.atan2(Math.sin(-spin), Math.cos(-spin)), dock);
    this.pair.group.scale.setScalar(THREE.MathUtils.lerp(0.42, 0.82, dock) * backOut(clamp((this.p - 1.2) * 2)));
    this.links.forEach((l, i) => {
      const k = clamp((match - 0.55) * 4 - i * 0.18);
      l.visible = k > 0;
      l.position.set((i - 2) * 0.34, Math.sin(t * 3 + i) * 0.03, 0.15);
      l.scale.set(1.35 * backOut(k), backOut(k), backOut(k));
    });
    if (match >= 0.9 && !this.burstDone) {
      this.burstDone = true;
      this.shake = 1;
      this.emit(new THREE.Vector3(0, 0, 0.5), 600, 10);
    }
    this.shocks.forEach((s, i) => {
      const k = this.burstDone ? (((t * 0.55 + i / 3) % 1) as number) : 0;
      s.scale.setScalar(0.5 + k * 7);
      (s.material as THREE.MeshBasicMaterial).opacity = this.burstDone ? (1 - k) * 0.5 : 0;
    });

    if (this.failed) {
      this.pair.group.position.y -= dt * 6;
      this.main.group.rotation.z = Math.sin(t * 30) * 0.04 * this.shake;
    }

    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < this.sparkLife.length; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      this.sparkVel[i * 3 + 1] -= dt * 5;
      if (this.sparkLife[i] <= 0) pos.setXYZ(i, 999, 999, 999);
      else pos.setXYZ(i, pos.getX(i) + this.sparkVel[i * 3] * dt, pos.getY(i) + this.sparkVel[i * 3 + 1] * dt, pos.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true;

    // camera: swings in, leans during the build, pulls back for the match
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const fit = Math.max(1, 1.15 / this.camera.aspect);
    const dist = (10.5 - 1.2 * Math.sin(clamp(this.p / 3) * Math.PI) + 0.5 * match) * fit + (this.reduced ? 0 : (1 - smooth(clamp(t / 1.6))) * 9);
    const yaw = this.reduced ? 0 : Math.sin(t * 0.35) * 0.16 + (1 - build) * scan * 0.35;
    const j = this.reduced ? 0 : this.shake * 0.18;
    this.camera.position.set(Math.sin(yaw) * dist + (Math.random() - 0.5) * j, 0.7 + (Math.random() - 0.5) * j, Math.cos(yaw) * dist);
    this.camera.lookAt(0, -0.65, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of [m.material].flat()) {
        if (!mat) continue;
        (mat as THREE.MeshStandardMaterial).map?.dispose();
        mat.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
