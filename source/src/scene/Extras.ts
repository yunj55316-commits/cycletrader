import * as THREE from "three";

export type Palette = { a: number; b: number; c: number };
export type CubeKey = "pair" | "price" | "liq" | "cycle";

const BUY = 0x1dff8a;
const SELL = 0xff5c7a;
const SLOTS = 24;

type DataCube = { group: THREE.Group; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; label: string; value: string; spin: number };
type Stream = { points: THREE.Points; curve: THREE.QuadraticBezierCurve3; offsets: Float32Array; age: number; dur: number };

/** Reactor platform, cycle chain, holographic data cubes and trade streams. */
export class Extras {
  private root = new THREE.Group();
  private platform = new THREE.Group();
  private chain: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
  private cubes = new Map<CubeKey, DataCube>();
  private streams: Stream[] = [];
  private beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private palette: Palette;
  private total = 0;
  private done = 0;
  private active = false;
  private flash = 0;

  constructor(scene: THREE.Scene, palette: Palette) {
    this.palette = palette;
    scene.add(this.root);

    // hex platform
    [[3.1, 0.18, -2.55], [2.4, 0.2, -2.34], [1.6, 0.22, -2.12]].forEach(([r, h, y]) => {
      const geo = new THREE.CylinderGeometry(r, r * 1.05, h, 6);
      const slab = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x2a0b55, metalness: 0.9, roughness: 0.35 }));
      slab.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial()));
      slab.position.y = y;
      this.platform.add(slab);
    });
    this.root.add(this.platform);

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 1.5, 6, 6, 1, true),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.04, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.beam.position.y = 0.9;
    this.root.add(this.beam);

    // cycle chain: one block per cycle around the platform
    const block = new THREE.BoxGeometry(0.34, 0.34, 0.34);
    const edges = new THREE.EdgesGeometry(block);
    for (let i = 0; i < SLOTS; i++) {
      const m = new THREE.Mesh(block, new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.35, transparent: true }));
      m.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.6 })));
      m.visible = false;
      this.chain.push(m);
      this.root.add(m);
    }

    this.addCube("pair", "PAIR", "— / —");
    this.addCube("price", "PRICE", "—");
    this.addCube("liq", "LIQUIDITY", "—");
    this.addCube("cycle", "CYCLES", "0 / 0");
    this.setPalette(palette);
  }

  private addCube(key: CubeKey, label: string, value: string) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 256;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 })));
    const outer = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.1, 1.1, 1.1)), new THREE.LineBasicMaterial({ transparent: true, opacity: 0.55 }));
    group.add(outer);
    this.root.add(group);
    this.cubes.set(key, { group, cv, tex, label, value, spin: 0 });
  }

  private paint(c: DataCube) {
    const g = c.cv.getContext("2d")!;
    const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
    g.fillStyle = "#1a0638";
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = hex(this.palette.b);
    g.lineWidth = 6;
    g.strokeRect(12, 12, 232, 232);
    g.textAlign = "center";
    g.fillStyle = hex(this.palette.b);
    g.font = "700 24px Orbitron, sans-serif";
    g.fillText(c.label, 128, 82, 210);
    g.fillStyle = "#ffffff";
    g.font = "700 40px 'JetBrains Mono', monospace";
    g.fillText(c.value, 128, 160, 210);
    c.tex.needsUpdate = true;
  }

  setData(key: CubeKey, value: string) {
    const c = this.cubes.get(key)!;
    if (c.value === value) return;
    c.value = value;
    c.spin = Math.PI * 2;
    this.paint(c);
  }

  setChain(done: number, total: number, active: boolean) {
    if (done > this.done) this.flash = 1;
    this.done = done;
    this.total = total;
    this.active = active;
    this.setData("cycle", `${done} / ${total}`);
  }

  setPalette(p: Palette) {
    this.palette = p;
    this.platform.children.forEach((slab, i) => {
      const line = slab.children[0] as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
      line.material.color.setHex([p.a, p.b, p.c][i]);
    });
    this.beam.material.color.setHex(p.b);
    this.cubes.forEach((c) => {
      (c.group.children[1] as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>).material.color.setHex(p.a);
      this.paint(c);
    });
  }

  /** Particles flowing along an arc: green into the reactor on buy, red out on sell. */
  stream(side: "buy" | "sell", dur: number) {
    const n = 240;
    const [from, to] = side === "buy" ? [-7, 0] : [0, 7];
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(from, 0, from ? -1 : 0), new THREE.Vector3((from + to) / 2, 3.4, 0.5), new THREE.Vector3(to, 0, to ? -1 : 0));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const offsets = new Float32Array(n * 3);
    for (let i = 0; i < offsets.length; i++) offsets[i] = (Math.random() - 0.5) * 0.45;
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: side === "buy" ? BUY : SELL, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    points.frustumCulled = false;
    this.root.add(points);
    this.streams.push({ points, curve, offsets, age: 0, dur });
  }

  update(t: number, dt: number, dashboard: boolean) {
    this.platform.children.forEach((s, i) => (s.rotation.y = t * 0.12 * (i % 2 ? -1 : 1)));
    this.flash = Math.max(0, this.flash - dt);
    this.beam.material.opacity = 0.035 + (this.active ? 0.05 + Math.sin(t * 5) * 0.02 : 0) + this.flash * 0.2;
    this.beam.rotation.y = t * 0.4;

    const shown = Math.min(this.total, SLOTS);
    const lit = this.total ? Math.floor((this.done / this.total) * shown) : 0;
    this.chain.forEach((m, i) => {
      m.visible = i < shown;
      if (!m.visible) return;
      const a = (i / shown) * Math.PI * 2 + t * 0.15;
      const isLit = i < lit;
      const isNext = this.active && i === lit;
      m.position.set(Math.cos(a) * 3.7, -2.1 + (isNext ? Math.abs(Math.sin(t * 4)) * 0.45 : Math.sin(t * 2 + i) * 0.04), Math.sin(a) * 3.7);
      m.rotation.set(isNext ? t * 2 : 0, -a, 0);
      const color = isLit ? BUY : isNext ? this.palette.b : this.palette.a;
      m.material.color.setHex(color);
      m.material.emissive.setHex(color);
      m.material.emissiveIntensity = isLit ? 0.9 : isNext ? 0.7 : 0.08;
      m.material.opacity = isLit || isNext ? 1 : 0.45;
      (m.children[0] as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>).material.color.setHex(color);
    });

    let i = 0;
    this.cubes.forEach((c) => {
      const a = t * 0.22 + (i * Math.PI) / 2;
      c.group.visible = dashboard;
      c.group.position.set(Math.cos(a) * 4, 0.2 + Math.sin(t * 1.3 + i * 2) * 0.2 + (i % 2 ? 1.6 : -1.3), Math.sin(a) * 1.4);
      c.spin *= Math.pow(0.04, dt);
      // gentle wobble so the printed value stays readable
      c.group.rotation.set(Math.sin(t * 0.7 + i) * 0.18, Math.sin(t * 0.5 + i * 1.7) * 0.5 + c.spin, 0);
      i++;
    });

    for (let s = this.streams.length - 1; s >= 0; s--) {
      const st = this.streams[s];
      st.age += dt;
      const pos = st.points.geometry.attributes.position as THREE.BufferAttribute;
      const n = pos.count;
      const p = new THREE.Vector3();
      for (let j = 0; j < n; j++) {
        st.curve.getPoint((j / n + st.age * 0.55) % 1, p);
        pos.setXYZ(j, p.x + st.offsets[j * 3], p.y + st.offsets[j * 3 + 1], p.z + st.offsets[j * 3 + 2]);
      }
      pos.needsUpdate = true;
      (st.points.material as THREE.PointsMaterial).opacity = Math.min(1, st.age * 2, (st.dur - st.age) * 1.5);
      if (st.age >= st.dur) {
        this.root.remove(st.points);
        st.points.geometry.dispose();
        (st.points.material as THREE.Material).dispose();
        this.streams.splice(s, 1);
      }
    }
  }
}
