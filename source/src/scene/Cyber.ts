import * as THREE from "three";

export type Colors = { bg: number; a: number; b: number; c: number; top: number; mid: number; low: number };

const css = (n: number) => "#" + n.toString(16).padStart(6, "0");
const SYMBOLS = ["₿", "Ξ", "$", "◈"];
const COINS_PER_KIND = 11;

/** Draws a neon coin face: coloured rim, dark core, glowing symbol. */
export function paintCoin(label: string, color: number, sub = ""): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 512;
  const g = cv.getContext("2d")!;
  const col = css(color);
  g.fillStyle = col;
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#17042f";
  g.beginPath();
  g.arc(256, 256, 204, 0, 7);
  g.fill();
  g.strokeStyle = col;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    g.lineWidth = i % 5 ? 4 : 10;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 170, 256 + Math.sin(a) * 170);
    g.lineTo(256 + Math.cos(a) * 192, 256 + Math.sin(a) * 192);
    g.stroke();
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = col;
  g.shadowBlur = 30;
  g.fillStyle = "#ffffff";
  g.font = `900 ${label.length > 1 ? 104 : 240}px Orbitron, sans-serif`;
  // many fonts lack the bitcoin sign, so it is built from a B and two ticks
  if (label === "₿") {
    g.fillText("B", 256, 266);
    for (const x of [222, 266]) {
      g.fillRect(x, 148, 18, 40);
      g.fillRect(x, 336, 18, 40);
    }
  } else g.fillText(label, 256, sub ? 244 : 266, 300);
  if (sub) {
    g.fillStyle = col;
    g.font = "700 28px monospace";
    g.fillText(sub, 256, 352);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Lit windows for the towers; tinted per instance. */
export function windowTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 256;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#241040";
  g.fillRect(0, 0, 64, 256);
  for (let y = 8; y < 248; y += 12) {
    for (let x = 6; x < 56; x += 13) {
      const r = Math.random();
      if (r < 0.45) continue;
      g.fillStyle = r > 0.85 ? "#ffffff" : "#b8b8b8";
      g.fillRect(x, y, 8, 5);
    }
  }
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 3, 256);
  g.fillRect(61, 0, 3, 256);
  g.fillRect(0, 0, 64, 4);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Gradient sky with a striped synthwave sun. */
export class Sky {
  private material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color() },
      mid: { value: new THREE.Color() },
      low: { value: new THREE.Color() },
      sunA: { value: new THREE.Color() },
      sunB: { value: new THREE.Color() },
      time: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top, mid, low, sunA, sunB;
      uniform float time;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(low, mid, smoothstep(-0.02, 0.2, h));
        col = mix(col, top, smoothstep(0.16, 0.62, h));
        col = mix(col, top * 0.4, smoothstep(0.0, -0.45, h));

        vec3 sunDir = normalize(vec3(0.02, 0.035, -1.0));
        float dist = distance(d, sunDir);
        float y = (h - sunDir.y) / 0.2;
        float disc = 1.0 - smoothstep(0.198, 0.204, dist);
        float stripes = y > 0.1 ? 1.0 : step(0.12 - y * 0.35, fract(y * 7.0 - time * 0.25));
        col = mix(col, mix(sunB, sunA, clamp(y * 0.5 + 0.5, 0.0, 1.0)), disc * stripes);
        col += sunB * 0.22 * exp(-dist * 5.0);
        col += low * 0.3 * exp(-abs(h) * 28.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  private mesh = new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), this.material);

  constructor(scene: THREE.Scene) {
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  setColors(c: Colors) {
    const u = this.material.uniforms;
    u.top.value.setHex(c.top);
    u.mid.value.setHex(c.mid);
    u.low.value.setHex(c.low);
    u.sunA.value.setHex(c.c);
    u.sunB.value.setHex(c.a);
  }

  update(t: number, camera: THREE.Camera) {
    this.material.uniforms.time.value = t;
    this.mesh.position.copy(camera.position);
  }
}

type Floater = { x: number; y: number; z: number; size: number; speed: number; phase: number };

/** A field of drifting coins painted in the theme colours. */
export class CoinField {
  private meshes: THREE.InstancedMesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial[]>[] = [];
  private data: Floater[][] = [];
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.CylinderGeometry(1, 1, 0.16, 40);
    geo.rotateX(Math.PI / 2); // faces look along z
    SYMBOLS.forEach(() => {
      const side = new THREE.MeshBasicMaterial();
      const front = new THREE.MeshBasicMaterial();
      const back = new THREE.MeshBasicMaterial();
      // cylinder groups: side, top (now front), bottom (now back)
      const mesh = new THREE.InstancedMesh(geo, [side, front, back], COINS_PER_KIND);
      mesh.frustumCulled = false;
      this.meshes.push(mesh);
      this.data.push(
        Array.from({ length: COINS_PER_KIND }, (_, i) => ({
          // alternate left and right so the middle stays clear for the main coin
          x: (i % 2 ? 1 : -1) * (4.5 + Math.random() * 13),
          y: Math.random() * 16,
          z: -14 + Math.random() * 15,
          size: 0.32 + Math.random() ** 2 * 0.65,
          speed: 0.25 + Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
        })),
      );
      scene.add(mesh);
    });
  }

  setColors(c: Colors) {
    const tints = [c.c, c.b, c.a, c.b];
    this.meshes.forEach((mesh, i) => {
      const [side, front, back] = mesh.material;
      const tex = paintCoin(SYMBOLS[i], tints[i]);
      // the cap UVs are turned by the rotation above, so turn the art upright again
      tex.center.set(0.5, 0.5);
      tex.rotation = Math.PI / 2;
      front.map?.dispose();
      front.map = back.map = tex;
      front.needsUpdate = back.needsUpdate = true;
      side.color.setHex(tints[i]);
    });
  }

  update(t: number, boost: number) {
    this.meshes.forEach((mesh, k) => {
      this.data[k].forEach((f, i) => {
        const y = ((f.y + t * f.speed) % 16) - 6;
        this.dummy.position.set(f.x + Math.sin(t * 0.4 + f.phase) * 0.6, y, f.z);
        this.dummy.rotation.set(Math.sin(t * 0.7 + f.phase) * 0.35, Math.sin(t * f.speed * 2 + f.phase) * 1.15, Math.sin(f.phase) * 0.3);
        this.dummy.scale.setScalar(f.size * (1 + boost * 0.3));
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
}
