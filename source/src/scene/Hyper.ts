import * as THREE from "three";

const STREAKS = 520;
const ARCS = 5;
const ARC_POINTS = 12;

/** Run-mode effects: warp tunnel, electric arcs and a swarm of orbiting coins. */
export class Hyper {
  private root = new THREE.Group();
  private warp: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private seeds = new Float32Array(STREAKS * 4); // x, y, z, speed
  private arcs: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>[] = [];
  private coins: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshStandardMaterial>;
  private dummy = new THREE.Object3D();
  private level = 0;
  private arcClock = 0;
  active = false;

  constructor(scene: THREE.Scene) {
    scene.add(this.root);

    for (let i = 0; i < STREAKS; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 5 + Math.random() * 12;
      this.seeds.set([Math.cos(a) * r, Math.sin(a) * r, -60 + Math.random() * 80, 18 + Math.random() * 30], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(STREAKS * 6), 3));
    this.warp = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.warp.frustumCulled = false;
    this.root.add(this.warp);

    for (let i = 0; i < ARCS; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ARC_POINTS * 3), 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      line.frustumCulled = false;
      this.arcs.push(line);
      this.root.add(line);
    }

    this.coins = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20),
      new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.25, emissiveIntensity: 0.5 }),
      48,
    );
    this.coins.frustumCulled = false;
    this.root.add(this.coins);
    this.root.visible = false;
  }

  setColor(hex: number) {
    this.warp.material.color.setHex(hex);
    this.arcs.forEach((a) => a.material.color.setHex(hex));
    this.coins.material.color.setHex(hex);
    this.coins.material.emissive.setHex(hex);
  }

  update(t: number, dt: number) {
    this.level += ((this.active ? 1 : 0) - this.level) * Math.min(1, dt * 2.5);
    this.root.visible = this.level > 0.02;
    if (!this.root.visible) return;

    const pos = this.warp.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < STREAKS; i++) {
      const s = i * 4;
      this.seeds[s + 2] += this.seeds[s + 3] * dt * this.level;
      if (this.seeds[s + 2] > 20) this.seeds[s + 2] = -60;
      const [x, y, z, v] = this.seeds.subarray(s, s + 4);
      pos.setXYZ(i * 2, x, y, z);
      pos.setXYZ(i * 2 + 1, x, y, z - v * 0.09 * this.level);
    }
    pos.needsUpdate = true;
    this.warp.material.opacity = 0.55 * this.level;

    // arcs are re-shaped a few times a second rather than every frame, to avoid harsh strobing
    if ((this.arcClock += dt) > 0.11) {
      this.arcClock = 0;
      this.arcs.forEach((line) => {
        const end = new THREE.Vector3().randomDirection().multiplyScalar(3);
        const p = line.geometry.attributes.position as THREE.BufferAttribute;
        for (let j = 0; j < ARC_POINTS; j++) {
          const k = j / (ARC_POINTS - 1);
          const jit = Math.sin(k * Math.PI) * 0.6;
          const at = end.clone().multiplyScalar(0.48 + k * 0.52);
          p.setXYZ(j, at.x + (Math.random() - 0.5) * jit, at.y + (Math.random() - 0.5) * jit, at.z + (Math.random() - 0.5) * jit);
        }
        p.needsUpdate = true;
      });
    }
    this.arcs.forEach((a) => (a.material.opacity = 0.6 * this.level));

    for (let i = 0; i < this.coins.count; i++) {
      const lane = i % 3;
      const a = (i / this.coins.count) * Math.PI * 2 + t * (1.1 + lane * 0.35) * (lane === 1 ? -1 : 1);
      const r = 3.4 + lane * 0.55;
      this.dummy.position.set(Math.cos(a) * r, Math.sin(a * 2 + lane) * (0.5 + lane * 0.35), Math.sin(a) * r);
      this.dummy.rotation.set(t * 3 + i, t * 2, i);
      this.dummy.scale.setScalar(this.level);
      this.dummy.updateMatrix();
      this.coins.setMatrixAt(i, this.dummy.matrix);
    }
    this.coins.instanceMatrix.needsUpdate = true;
  }
}
