// Scenery around the reactor: mirror floor, mountains, moon, traffic, searchlights,
// live billboards, rain and the launch rocket.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import type { Colors } from "./Cyber";
import type { Market } from "../zora/market";

const FLOOR = -3.62;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function canvasTexture(w: number, h: number) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { cv, g: cv.getContext("2d")!, tex };
}

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

type Car = { r: number; y: number; a: number; speed: number };

export class World {
  private mirror: Reflector;
  private ridge: THREE.LineLoop;
  private mountains: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private cars: THREE.InstancedMesh;
  private carData: Car[] = [];
  private beams: THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>[] = [];
  private boards: { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mesh: THREE.Mesh }[] = [];
  private rain: THREE.LineSegments;
  private rocket = new THREE.Group();
  private flame!: THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>;
  private badge = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  private smoke: THREE.Points;
  private smokeData = new Float32Array(500 * 4); // velocity xyz + life
  private flight: { t: number; dur: number } | null = null;
  private colors: Colors | null = null;
  private market: Market | null = null;
  private onMarket = (e: Event) => {
    this.market = (e as CustomEvent<Market>).detail;
    this.paintBoards();
  };
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.mirror = new Reflector(new THREE.CircleGeometry(62, 64), { textureWidth: 768, textureHeight: 768, color: 0x4a4468 });
    this.mirror.rotation.x = -Math.PI / 2;
    this.mirror.position.y = FLOOR;
    scene.add(this.mirror);

    // mountain ridge, lower in front of the sun
    const N = 128;
    const verts: number[] = [];
    const top: THREE.Vector3[] = [];
    const index: number[] = [];
    let h = 6;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      h = THREE.MathUtils.clamp(h + rnd(-3.4, 3.4), 2, 15);
      const gap = Math.min(1, Math.abs(a - Math.PI * 1.5) / 0.6);
      const y = FLOOR + h * (0.12 + gap * 0.88);
      const x = Math.cos(a) * 68;
      const z = Math.sin(a) * 68;
      verts.push(x, FLOOR, z, x, y, z);
      top.push(new THREE.Vector3(x, y, z));
      const j = i * 2;
      const k = ((i + 1) % N) * 2;
      index.push(j, k, j + 1, k, k + 1, j + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(index);
    this.mountains = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x14042c, side: THREE.DoubleSide }));
    this.ridge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(top), new THREE.LineBasicMaterial());
    scene.add(this.mountains, this.ridge);

    // moon
    const moon = canvasTexture(256, 256);
    moon.g.fillStyle = "#e9e4ff";
    moon.g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 90; i++) {
      moon.g.fillStyle = `rgba(120,105,170,${rnd(0.08, 0.3)})`;
      moon.g.beginPath();
      moon.g.arc(rnd(0, 256), rnd(0, 256), rnd(2, 18), 0, 7);
      moon.g.fill();
    }
    const m = new THREE.Mesh(new THREE.SphereGeometry(4.5, 40, 28), new THREE.MeshBasicMaterial({ map: moon.tex, fog: false }));
    m.position.set(-48, 34, -82);
    scene.add(m);

    // flying traffic: light trails circling between the towers
    const COUNT = 90;
    this.cars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.07, 0.1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), COUNT);
    this.cars.frustumCulled = false;
    for (let i = 0; i < COUNT; i++) {
      const lane = i % 3;
      this.carData.push({ r: [15, 18.5, 28][lane] + rnd(-0.3, 0.3), y: [1.2, 4.4, 7][lane] + rnd(-0.3, 0.3), a: rnd(0, 7), speed: (lane === 1 ? -1 : 1) * rnd(0.08, 0.24) });
    }
    scene.add(this.cars);

    // searchlights
    const cone = new THREE.ConeGeometry(1.7, 32, 20, 1, true);
    cone.translate(0, -16, 0); // pivot at the lamp
    cone.rotateX(Math.PI);
    [0.4, 2.1, 3.6, 5.6].forEach((a) => {
      const beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      beam.position.set(Math.cos(a) * 27, FLOOR, Math.sin(a) * 27);
      this.beams.push(beam);
      scene.add(beam);
    });

    // billboards fed by live market data
    [[-14, 3.2, -15], [15, 4.2, -14], [-20, 5.5, 4], [21, 3, 3]].forEach(([x, y, z]) => {
      const { g, tex } = canvasTexture(512, 256);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, y * 0.5, 0);
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.16, y - FLOOR - 1.6, 0.16), new THREE.MeshBasicMaterial({ color: 0x2a0b55 }));
      pole.position.set(x, FLOOR + (y - FLOOR - 1.6) / 2, z);
      this.boards.push({ g, tex, mesh });
      scene.add(mesh, pole);
    });

    // rain
    const drops = new Float32Array(900 * 6);
    for (let i = 0; i < 900; i++) {
      const x = rnd(-18, 18);
      const y = rnd(FLOOR, 16);
      const z = rnd(-18, 14);
      drops.set([x, y, z, x - 0.05, y - 0.55, z], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(drops, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.32, depthWrite: false }));
    this.rain.visible = false;
    this.rain.frustumCulled = false;
    scene.add(this.rain);

    this.buildRocket();
    scene.add(this.rocket);

    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(500 * 3).fill(-99), 3));
    this.smoke = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffb060, size: 0.22, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.smoke.frustumCulled = false;
    scene.add(this.smoke);

    addEventListener("ct-market", this.onMarket);
    this.paintBoards();
    document.fonts?.load("900 40px Orbitron").then(() => this.paintBoards());
  }

  private buildRocket() {
    const hull = new THREE.MeshStandardMaterial({ color: 0xe8e4ff, metalness: 0.85, roughness: 0.22 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xff1fb4, emissive: 0xff1fb4, emissiveIntensity: 0.5, metalness: 0.5, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.72, 2.6, 40), hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 40), trim);
    nose.position.y = 1.9;
    this.rocket.add(body, nose);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.75), trim);
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      fin.position.set(Math.sin(a) * 0.85, -1.05, Math.cos(a) * 0.85);
      fin.rotation.y = a;
      this.rocket.add(fin);
    }
    for (const z of [0.74, -0.74]) {
      const badge = new THREE.Mesh(new THREE.CircleGeometry(0.5, 48), this.badge);
      badge.position.set(0, 0.25, z);
      if (z < 0) badge.rotation.y = Math.PI;
      this.rocket.add(badge);
    }
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa630, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flame.rotation.x = Math.PI;
    this.flame.position.y = -2.5;
    this.rocket.add(this.flame);
    this.rocket.visible = false;
  }

  setBadge(tex: THREE.Texture) {
    this.badge.map = tex;
    this.badge.needsUpdate = true;
  }

  get flying() {
    return !!this.flight;
  }

  launch(dur: number) {
    this.flight = { t: 0, dur };
    this.rocket.visible = true;
    this.smokeData.fill(0);
  }

  abort() {
    this.flight = null;
    this.rocket.visible = false;
  }

  setRain(on: boolean) {
    this.rain.visible = on;
  }

  setMirror(on: boolean) {
    this.mirror.visible = on;
  }

  setColors(c: Colors) {
    this.colors = c;
    (this.ridge.material as THREE.LineBasicMaterial).color.setHex(c.b);
    this.mountains.material.color.setHex(c.top).multiplyScalar(0.55);
    const tint = new THREE.Color();
    for (let i = 0; i < this.cars.count; i++) this.cars.setColorAt(i, tint.setHex([c.b, c.a, c.c][i % 3]));
    this.cars.instanceColor!.needsUpdate = true;
    this.beams.forEach((b, i) => b.material.color.setHex(i % 2 ? c.a : c.b));
    this.paintBoards();
  }

  private paintBoards() {
    const c = this.colors;
    if (!c) return;
    const m = this.market;
    const money = (v?: number) => (v === undefined ? "—" : "$" + v.toLocaleString("en-US", { maximumSignificantDigits: 4 }));
    const content: [string, string, string][] = [
      ["ETH / USD", money(m?.eth?.price), "BASE MAINNET"],
      [(m?.pair?.symbol ?? "PAIR").toUpperCase().slice(0, 16), money(m?.pair?.price), "LAUNCH PAIR"],
      ["BLOCK", m?.block?.toLocaleString("en-US") ?? "—", "LIVE CHAIN"],
      ["COIN FORGE", "ZORA", "LAUNCH YOUR OWN"],
    ];
    this.boards.forEach(({ g, tex }, i) => {
      const [title, value, foot] = content[i];
      const accent = hex([c.b, c.a, c.c, c.a][i]);
      g.fillStyle = "#12032a";
      g.fillRect(0, 0, 512, 256);
      g.strokeStyle = accent;
      g.lineWidth = 10;
      g.strokeRect(5, 5, 502, 246);
      g.textAlign = "center";
      g.fillStyle = accent;
      g.font = "700 34px Orbitron, sans-serif";
      g.fillText(title, 256, 62, 470);
      g.fillStyle = "#ffffff";
      g.font = "900 72px Orbitron, sans-serif";
      g.fillText(value, 256, 152, 470);
      g.fillStyle = accent;
      g.font = "600 26px monospace";
      g.fillText(foot, 256, 215, 470);
      g.fillStyle = "rgba(0,0,0,.22)";
      for (let y = 0; y < 256; y += 5) g.fillRect(0, y, 512, 2);
      tex.needsUpdate = true;
    });
  }

  update(t: number, dt: number) {
    this.carData.forEach((car, i) => {
      const a = car.a + t * car.speed;
      this.dummy.position.set(Math.cos(a) * car.r, car.y, Math.sin(a) * car.r);
      this.dummy.rotation.set(0, -a + Math.PI / 2, 0);
      this.dummy.updateMatrix();
      this.cars.setMatrixAt(i, this.dummy.matrix);
    });
    this.cars.instanceMatrix.needsUpdate = true;
    this.beams.forEach((b, i) => b.rotation.set(Math.sin(t * 0.23 + i * 2) * 0.45, 0, Math.cos(t * 0.31 + i) * 0.45));

    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0; i < a.length; i += 6) {
        a[i + 1] -= dt * 14;
        if (a[i + 1] < FLOOR) a[i + 1] = 16;
        a[i + 4] = a[i + 1] - 0.55;
      }
      p.needsUpdate = true;
    }
    this.updateRocket(t, dt);
  }

  private updateRocket(t: number, dt: number) {
    const smoke = this.smoke.geometry.attributes.position as THREE.BufferAttribute;
    const pos = smoke.array as Float32Array;
    const v = this.smokeData;
    let emit = 0;
    if (this.flight) {
      const f = this.flight;
      f.t += dt;
      const p = f.t / f.dur;
      const lift = Math.max(0, p - 0.22) / 0.78; // ignition first, then climb
      this.rocket.position.set(Math.sin(t * 40) * 0.02 * (1 - lift), lift * lift * 34, 0);
      this.rocket.rotation.y = f.t * 0.7;
      this.flame.scale.set(1, 0.6 + lift + Math.random() * 0.5, 1);
      emit = p < 0.95 ? 9 : 0;
      if (p >= 1) this.abort();
    }
    for (let i = 0; i < 500; i++) {
      const j = i * 4;
      if (v[j + 3] > 0) {
        v[j + 3] -= dt * 0.8;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += v[j + k] * dt;
        if (pos[i * 3 + 1] < FLOOR + 0.1) v[j + 1] = Math.abs(v[j + 1]) * 0.15;
        if (v[j + 3] <= 0) pos[i * 3 + 1] = -99;
      } else if (emit > 0) {
        emit--;
        v.set([rnd(-1.6, 1.6), rnd(-6, -2), rnd(-1.6, 1.6), rnd(0.5, 1.2)], j);
        pos.set([this.rocket.position.x, this.rocket.position.y - 1.6, 0], i * 3);
      }
    }
    smoke.needsUpdate = true;
  }

  dispose() {
    removeEventListener("ct-market", this.onMarket);
    this.mirror.dispose();
  }
}
