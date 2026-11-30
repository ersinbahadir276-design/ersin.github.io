// Prosedürel ada: arazi, su, ağaçlar, kayalar, çalılar, çimen ve çarpışma ızgarası.
import * as THREE from 'three';
import { mulberry32, makeSimplex } from './noise.js';

export const HALF = 320, SEG = 200, CELL = (HALF * 2) / SEG, WATER = 0;
const N = SEG + 1;
const GC = 8; // çarpışma ızgarası hücre boyu
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const key = (cx, cz) => cx * 4099 + cz;
// Bölgeler trigonometri olmadan sabit yön tablosuyla yerleşir (her cihazda aynı ada çıksın)
const DIRS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
// Düğüm türleri: ağaç/kaya/çalı ve ne verdikleri (sim tarafı kullanır)
export const NODE_KINDS = {
  pine: { tree: true, hp: 10 }, oak: { tree: true, hp: 10 }, palm: { tree: true, hp: 8 },
  apple: { tree: true, hp: 999, fruit: true }, rock: { hp: 10 }, ore: { hp: 12 }, bush: { hp: 4 },
};

function mergeGeos(list) {
  const arrs = list.map((g) => (g.index ? g.toNonIndexed() : g).getAttribute('position').array);
  const total = arrs.reduce((s, a) => s + a.length, 0);
  const pos = new Float32Array(total);
  let o = 0;
  for (const a of arrs) { pos.set(a, o); o += a.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const TMP = new THREE.Object3D();
const COL = new THREE.Color();

export class World {
  constructor(seed, scene) {
    this.seed = seed >>> 0;
    this.scene = scene;
    this.noise = makeSimplex(this.seed);
    this.group = new THREE.Group();
    scene.add(this.group);
    this.colGrid = new Map();
    this.nodeGrid = new Map();
    this.time = 0;
    this.anims = [];
    this.active = new Set(); // sallanan / büyüyen düğümler
    this.uTime = { value: 0 };
    this.onImpact = null;
    const k = this.seed % 8, d = (i) => DIRS[(k + i) % 8];
    const at = (i, r) => ({ x: d(i)[0] * HALF * r, z: d(i)[1] * HALF * r });
    this.zones = {
      spawn: at(0, 0.45),   // kaza yeri: güvenli çayır
      farm: at(7, 0.36),    // inek, koyun, tavuk otlakları
      forest: at(2, 0.4),   // sık, karanlık orman (kurtlar)
      peak: at(4, 0.36),    // karlı dağ (cevher)
      village: at(6, 0.42), // terk edilmiş köy ve mezarlık (zombiler)
      dir: d(0),
    };
    this.buildHeights();
    this.spawn = this.findSpawn();
    this.zones.raft = this.findRaftSite();
    // kaza yeri: uçak enkazı doğma noktasının arkasında, kamp ateşi yanında
    const [ux, uz] = this.zones.dir, px = -uz, pz = ux, s = this.spawn;
    this.camp = { x: s.x + px * 4 + ux * 1.5, z: s.z + pz * 4 + uz * 1.5 };
    this.wreck = { x: s.x - ux * 11 + px * 1.5, z: s.z - uz * 11 + pz * 1.5, ry: Math.atan2(px, pz) + 0.35 };
    this.buildTerrain();
    this.buildWater();
    this.buildWreck();
    this.buildVillage();
    this.buildNodes();
    this.buildGrass();
  }

  // ------------------------------------------------------------ yükseklik
  rawHeight(x, z) {
    const n = this.noise, Z = this.zones;
    const base = (n(x * 0.0035, z * 0.0035) + n(x * 0.009 + 31.7, z * 0.009 - 11.3) * 0.5 + n(x * 0.024 - 7.1, z * 0.024 + 5.5) * 0.2) / 1.7;
    const coast = n(x * 0.007 + 71.3, z * 0.007 + 19.1) * 0.07;
    const r = Math.sqrt(x * x + z * z) / HALF + coast;
    const fall = 1 - smooth((r - 0.68) / 0.25);
    const rid = 1 - Math.abs(n(x * 0.0065 + 100.3, z * 0.0065 - 50.9));
    const m = rid > 0.64 ? (rid - 0.64) / 0.36 : 0;
    let land = 2.8 + base * 5.5 + m * m * 8 * smooth((base + 0.2) * 1.6);
    // büyük karlı dağ (yürüyerek tırmanılabilir)
    let dx = x - Z.peak.x, dz = z - Z.peak.z, q = (dx * dx + dz * dz) / (88 * 88);
    if (q < 1) { const t = 1 - q; land += 32 * t * t + n(x * 0.03, z * 0.03) * 2 * t; }
    // terk edilmiş köy: düz bir yayla
    dx = x - Z.village.x; dz = z - Z.village.z;
    let d = Math.sqrt(dx * dx + dz * dz), w = smooth((1 - d / 42) * 1.8);
    land = land * (1 - w) + 4.2 * w;
    // çiftlik çayırı: hafif dalgalı, açık alan
    dx = x - Z.farm.x; dz = z - Z.farm.z;
    d = Math.sqrt(dx * dx + dz * dz); w = smooth((1 - d / 60) * 1.4) * 0.75;
    land = land * (1 - w) + (3.4 + base * 1.2) * w;
    // başlangıç çayırı: düz ve güvenli
    dx = x - Z.spawn.x; dz = z - Z.spawn.z;
    d = Math.sqrt(dx * dx + dz * dz); w = smooth((1 - d / 42) * 1.6);
    land = land * (1 - w) + 3.2 * w;
    return -7 + (land + 7) * fall;
  }

  buildHeights() {
    this.H = new Float32Array(N * N);
    for (let iz = 0; iz < N; iz++)
      for (let ix = 0; ix < N; ix++)
        this.H[iz * N + ix] = this.rawHeight(-HALF + ix * CELL, -HALF + iz * CELL);
  }

  heightAt(x, z) {
    let gx = (x + HALF) / CELL, gz = (z + HALF) / CELL;
    if (gx < 0) gx = 0; else if (gx > SEG - 0.0001) gx = SEG - 0.0001;
    if (gz < 0) gz = 0; else if (gz > SEG - 0.0001) gz = SEG - 0.0001;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const H = this.H;
    const h00 = H[iz * N + ix], h10 = H[iz * N + ix + 1], h01 = H[(iz + 1) * N + ix], h11 = H[(iz + 1) * N + ix + 1];
    if (fx >= fz) return h00 + (h10 - h00) * fx + (h11 - h10) * fz;
    return h00 + (h11 - h01) * fx + (h01 - h00) * fz;
  }

  slopeAt(x, z) {
    return Math.abs(this.heightAt(x + 1.5, z) - this.heightAt(x - 1.5, z)) + Math.abs(this.heightAt(x, z + 1.5) - this.heightAt(x, z - 1.5));
  }

  // doğma noktasının etrafı yürünebilir mi (kayalık dibine düşmesin)
  flatAround(x, z, h) {
    for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [4, 4], [-4, 4], [4, -4], [-4, -4]]) {
      const hh = this.heightAt(x + dx, z + dz);
      if (Math.abs(hh - h) > 2.2 || hh < 0.8) return false;
    }
    return true;
  }

  findSpawn() {
    const c = this.zones.spawn;
    for (let ring = 0; ring < 30; ring++) {
      for (let i = -ring; i <= ring; i++) {
        for (const [dx, dz] of [[i, -ring], [i, ring], [-ring, i], [ring, i]]) {
          const x = c.x + dx * 3, z = c.z + dz * 3;
          const h = this.heightAt(x, z);
          if (h > 1.5 && h < 6 && this.slopeAt(x, z) < 1.0 && this.flatAround(x, z, h)) return { x, z };
        }
      }
    }
    return { x: c.x, z: c.z };
  }

  // sal alanı: doğma noktasından denize doğru ilk kumsal
  findRaftSite() {
    const [ux, uz] = this.zones.dir, s = this.spawn;
    for (let t = 10; t < HALF; t += 1.5) {
      const x = s.x + ux * t, z = s.z + uz * t, h = this.heightAt(x, z);
      if (h < 1.0) return { x: x - ux * 2, z: z - uz * 2 };
    }
    return { x: s.x + ux * 40, z: s.z + uz * 40 };
  }

  // ------------------------------------------------------------ arazi
  buildTerrain() {
    const pos = new Float32Array(SEG * SEG * 18);
    const col = new Float32Array(SEG * SEG * 18);
    const H = this.H;
    let p = 0;
    const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      pos[p] = ax; pos[p + 1] = ay; pos[p + 2] = az;
      pos[p + 3] = bx; pos[p + 4] = by; pos[p + 5] = bz;
      pos[p + 6] = cx; pos[p + 7] = cy; pos[p + 8] = cz;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const ky = ny / Math.sqrt(nx * nx + ny * ny + nz * nz);
      this.faceColor((ay + by + cy) / 3, ky, (ax + bx + cx) / 3, (az + bz + cz) / 3, COL);
      const j = 0.93 + Math.random() * 0.1;
      for (let k = 0; k < 3; k++) { col[p + k * 3] = COL.r * j; col[p + k * 3 + 1] = COL.g * j; col[p + k * 3 + 2] = COL.b * j; }
      p += 9;
    };
    for (let iz = 0; iz < SEG; iz++) {
      for (let ix = 0; ix < SEG; ix++) {
        const x0 = -HALF + ix * CELL, x1 = x0 + CELL, z0 = -HALF + iz * CELL, z1 = z0 + CELL;
        const h00 = H[iz * N + ix], h10 = H[iz * N + ix + 1], h01 = H[(iz + 1) * N + ix], h11 = H[(iz + 1) * N + ix + 1];
        tri(x0, h00, z0, x1, h11, z1, x1, h10, z0);
        tri(x0, h00, z0, x0, h01, z1, x1, h11, z1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const mesh = new THREE.Mesh(g, m);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.terrain = mesh;
  }

  faceColor(h, ky, x, z, out) {
    const C = World.C;
    if (h < -1.0) out.copy(C.wet);
    else if (h < 0.9) out.copy(C.sand);
    else if (h > 22 && ky > 0.6) out.copy(C.snow);
    else if (ky < 0.78) out.copy(h > 14 ? C.rock2 : C.rock);
    else if (h > 19) out.copy(C.snow);
    else if (h > 12) out.copy(C.rock2).lerp(C.g2, 0.35);
    else {
      const v = this.noise(x * 0.035 + 300, z * 0.035 - 200);
      out.copy(v > 0.25 ? C.g2 : v < -0.3 ? C.g3 : C.g1);
      if (h < 1.6) out.lerp(C.sand, 0.4);
    }
  }

  // ------------------------------------------------------------ su
  buildWater() {
    const g = new THREE.PlaneGeometry(1200, 1200, 150, 150);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshPhongMaterial({ color: '#2b7bb0', specular: '#cfeaff', shininess: 80, transparent: true, opacity: 0.8, flatShading: true });
    const uTime = this.uTime;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wq = modelMatrix * vec4(position, 1.0);
        transformed.y += sin(wq.x * 0.11 + uTime * 1.2) * 0.16 + cos(wq.z * 0.13 + uTime * 0.9) * 0.13;`);
    };
    const w = new THREE.Mesh(g, m);
    w.position.y = WATER - 0.05;
    w.receiveShadow = true;
    this.group.add(w);
    this.water = w;
  }

  // ------------------------------------------------------------ düşen uçak (süs + çarpışma)
  buildWreck() {
    const W = this.wreck, g = new THREE.Group();
    const M = (c, e) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: e || '#000000' });
    const body = M('#e9e6df'), stripe = M('#ff6b35'), burnt = M('#2b2724'), glass = M('#5ec8e8', '#0a2a33'), metal = M('#9aa3ad');
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    // ön gövde (burnu toprağa gömülü)
    add(new THREE.CylinderGeometry(1.25, 1.25, 6, 10, 1, true).rotateX(Math.PI / 2), body, 0, 1.0, 1.8, -0.12, 0, 0.08).material.side = THREE.DoubleSide;
    add(new THREE.SphereGeometry(1.25, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), body, 0, 0.62, 4.75, -0.12, 0, 0.08);
    add(new THREE.CylinderGeometry(1.27, 1.27, 0.35, 10, 1, true).rotateX(Math.PI / 2), stripe, 0, 1.0, 0.2, -0.12, 0, 0.08).material.side = THREE.DoubleSide;
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.08, 0.32, 0.42), glass, 1.2, 1.35, 1.2 + i * 0.95, -0.12, 0, 0.08);
    add(new THREE.BoxGeometry(1.4, 0.5, 0.7), glass, 0, 1.25, 4.6, -0.5, 0, 0);
    // kopmuş kuyruk parçası
    add(new THREE.CylinderGeometry(0.75, 1.15, 3.6, 10, 1, true).rotateX(Math.PI / 2), body, 0.6, 0.9, -3.6, 0.05, 0.35, -0.25).material.side = THREE.DoubleSide;
    add(new THREE.BoxGeometry(0.16, 2.1, 1.6), stripe, 0.75, 2.4, -4.6, 0.05, 0.35, -0.25);
    add(new THREE.BoxGeometry(3.2, 0.12, 0.9), body, 0.6, 1.25, -4.7, 0.05, 0.35, -0.25);
    // kırık kanat ve yerdeki kanat
    add(new THREE.BoxGeometry(5.5, 0.18, 1.7), body, -3.6, 0.7, 1.6, 0, 0.12, 0.18);
    add(new THREE.BoxGeometry(3.2, 0.16, 1.5), metal, 4.2, 0.18, 0.4, 0.05, -0.5, -0.06);
    add(new THREE.CylinderGeometry(0.45, 0.45, 1.4, 8).rotateX(Math.PI / 2), burnt, -2.6, 0.32, 1.7);
    add(new THREE.BoxGeometry(0.1, 1.6, 0.25), burnt, -2.6, 0.32, 2.45, 0, 0, 0.5);
    // dağılmış bavullar
    const bag = [M('#3b6ea5'), M('#c0392b'), M('#f1c40f')];
    [[2.4, 0.22, 3.6], [-1.8, 0.22, -1.6], [2.8, 0.22, -1.2]].forEach(([x, y, z], i) => add(new THREE.BoxGeometry(0.7, 0.45, 0.35), bag[i], x, y, z, 0, i * 0.9, 0));
    g.position.set(W.x, this.heightAt(W.x, W.z) - 0.1, W.z);
    g.rotation.y = W.ry;
    this.group.add(g);
    this.wreckMesh = g;
    // çarpışma: gövde, kuyruk ve kanat kutuları
    const cs = Math.cos(W.ry), sn = Math.sin(W.ry);
    const box = (lx, lz, hw, hd, ry) => this.addCollider({ type: 'b', x: W.x + lx * cs + lz * sn, z: W.z - lx * sn + lz * cs, hw, hd, ry: W.ry + ry });
    box(0, 2.3, 1.25, 3.4, 0); box(0.6, -3.8, 1.0, 1.9, 0.35); box(-3.6, 1.6, 2.7, 0.85, 0.12);
    // dumanın çıktığı nokta (main.js kullanır)
    this.smokeAt = { x: W.x + 0.6 * cs + -3.6 * sn, z: W.z - 0.6 * sn + -3.6 * cs };
  }

  // ------------------------------------------------------------ terk edilmiş köy (yıkık evler, mezarlık, kuyu)
  buildVillage() {
    const V = this.zones.village, rng = mulberry32((this.seed * 131 + 7) >>> 0);
    const g = new THREE.Group();
    const M = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    const stone = M('#8a8378'), stone2 = M('#6f695f'), plank = M('#6b4a2e'), roofM = M('#7a3b2a'), grave = M('#9c9a94'), dirt = M('#5b4a36');
    this.houses = []; this.graves = [];
    const box = (x, z, w, h, d, ry, mat, y0 = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      const y = this.heightAt(x, z) + y0 + h / 2 - 0.1;
      m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; g.add(m);
      this.addCollider({ type: 'b', x, z, hw: w / 2, hd: d / 2, ry, yMin: y - h / 2, yMax: y + h / 2 });
      return m;
    };
    // evler: halka şeklinde, ortada meydan ve kuyu
    const HN = 7;
    for (let i = 0; i < HN; i++) {
      const a = (i / HN) * Math.PI * 2 + rng() * 0.4, r = 17 + rng() * 9;
      const cx = V.x + Math.cos(a) * r, cz = V.z + Math.sin(a) * r, ry = -a + Math.PI / 2, cs = Math.cos(ry), sn = Math.sin(ry);
      const W = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
      const hw = 2.6 + rng() * 0.8, hd = 2.2 + rng() * 0.6, wh = 1.4 + rng() * 1.6, mat = rng() < 0.5 ? stone : stone2;
      // arka duvar sağlam, yan duvarlar yarım, ön duvar kapı boşluklu
      let [x, z] = W(0, -hd); box(x, z, hw * 2, wh + 0.8, 0.35, ry, mat);
      [x, z] = W(-hw, 0); box(x, z, 0.35, wh, hd * 2 * (0.6 + rng() * 0.4), ry, mat);
      [x, z] = W(hw, -hd * 0.3); box(x, z, 0.35, wh * 0.7, hd * 1.2, ry, mat);
      [x, z] = W(-hw * 0.6, hd); box(x, z, hw * 0.8, wh * 0.8, 0.35, ry, mat);
      if (rng() < 0.6) { const rm = new THREE.Mesh(new THREE.BoxGeometry(hw * 1.6, 0.15, hd * 1.4), roofM); [x, z] = W(-0.5, -hd * 0.4); rm.position.set(x, this.heightAt(x, z) + wh + 0.4, z); rm.rotation.set(0.35, ry, 0.12); rm.castShadow = true; g.add(rm); }
      if (rng() < 0.7) { [x, z] = W(hw * 0.4, hd * 0.2); const pl = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.25), plank); pl.position.set(x, this.heightAt(x, z) + 0.06, z); pl.rotation.y = ry + rng(); g.add(pl); }
      this.houses.push({ x: cx, z: cz, ry });
    }
    // kuyu
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 1.0, 10, 1, true), stone); well.material.side = THREE.DoubleSide;
    well.position.set(V.x, this.heightAt(V.x, V.z) + 0.4, V.z); well.castShadow = true; g.add(well);
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.0, 10).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#1d3b4a' })); water.position.set(V.x, this.heightAt(V.x, V.z) + 0.6, V.z); g.add(water);
    this.addCollider({ type: 'c', x: V.x, z: V.z, r: 1.25, yMin: -99, yMax: this.heightAt(V.x, V.z) + 1 });
    for (const sd of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 0.15), plank); p.position.set(V.x + sd * 1.05, this.heightAt(V.x, V.z) + 1.1, V.z); g.add(p); }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.15, 0.15), plank); beam.position.set(V.x, this.heightAt(V.x, V.z) + 2.2, V.z); g.add(beam);
    // mezarlık: köyün dışında, zombilerin çıktığı yer
    const gx = V.x + this.zones.dir[0] * -34, gz = V.z + this.zones.dir[1] * -34;
    this.graveyard = { x: gx, z: gz };
    for (let i = 0; i < 14; i++) {
      const x = gx + (i % 5 - 2) * 2.6 + (rng() - 0.5) * 0.6, z = gz + (Math.floor(i / 5) - 1) * 3.2 + (rng() - 0.5) * 0.6;
      const tilt = (rng() - 0.5) * 0.5;
      const gs = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0 + rng() * 0.4, 0.18), grave);
      gs.position.set(x, this.heightAt(x, z) + 0.45, z); gs.rotation.set(tilt * 0.6, rng() * 0.3, tilt); gs.castShadow = true; g.add(gs);
      const mound = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 1.7), dirt); mound.position.set(x, this.heightAt(x, z) + 0.02, z + 1.0); g.add(mound);
      this.graves.push({ x, z: z + 1 });
    }
    this.group.add(g);
  }

  // ------------------------------------------------------------ ağaç/kaya/çalı (biyomlara göre)
  buildNodes() {
    const rng = mulberry32((this.seed * 7919 + 13) >>> 0);
    const nodes = [];
    const sgrid = new Map();
    const caps = { pine: 1000, oak: 560, apple: 95, palm: 170, rock: 380, ore: 90, bush: 380 };
    const counts = { pine: 0, oak: 0, apple: 0, palm: 0, rock: 0, ore: 0, bush: 0 };
    const near = (x, z, r) => {
      const cx = Math.floor(x / 6), cz = Math.floor(z / 6);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const arr = sgrid.get(key(cx + i, cz + j));
        if (arr) for (const n of arr) { const dx = n.x - x, dz = n.z - z; const rr = Math.max(r, n.sp); if (dx * dx + dz * dz < rr * rr) return true; }
      }
      return false;
    };
    const Z = this.zones, sp = this.spawn;
    const dist = (x, z, c) => Math.sqrt((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z));
    for (let i = 0; i < 80000; i++) {
      const x = (rng() * 2 - 1) * HALF * 0.95, z = (rng() * 2 - 1) * HALF * 0.95;
      const r1 = rng(), r2 = rng(), r3 = rng();
      const h = this.heightAt(x, z);
      if (h < 0.3) continue;
      const dS = dist(x, z, sp);
      if (dS < 9 || dist(x, z, this.wreck) < 9 || dist(x, z, Z.raft) < 7 || dist(x, z, Z.village) < 36) continue;
      const slope = this.slopeAt(x, z);
      const dF = dist(x, z, Z.forest);
      const dFa = dist(x, z, Z.farm);
      const forest = this.noise(x * 0.009 + 500, z * 0.009 - 300) + (dF < 95 ? (1 - dF / 95) * 1.4 : 0) - (dS < 52 ? (1 - dS / 52) * 1.2 : 0) - (dFa < 70 ? (1 - dFa / 70) * 1.3 : 0);
      let kind = null;
      if (h < 1.4) { if (r1 < 0.14 && h > 0.4 && slope < 1.6) kind = 'palm'; else if (r1 < 0.16) kind = 'rock'; }
      else if (h > 11) { if (r1 < 0.07) kind = 'rock'; else if (r1 < (dist(x, z, Z.peak) < 90 ? 0.11 : 0.085)) kind = 'ore'; else if (r1 < 0.16 && slope < 2.6 && h < 21) kind = 'pine'; }
      else if (forest > 0.25) { if (r1 < 0.5) { if (slope < 2.6) kind = r2 < 0.55 ? 'pine' : 'oak'; } else if (r1 < 0.54) kind = 'bush'; else if (r1 < 0.57) kind = 'rock'; else if (r1 < 0.58 && h > 7) kind = 'ore'; }
      else {
        const nearSpawn = dS < 60 || dFa < 60;
        if (r1 < (nearSpawn ? 0.05 : 0.012)) kind = 'apple';
        else if (r1 < (nearSpawn ? 0.12 : 0.06)) kind = 'bush';
        else if (r1 < (nearSpawn ? 0.15 : 0.1)) kind = 'oak';
        else if (r1 < (nearSpawn ? 0.16 : 0.12)) kind = 'rock';
        else if (r1 < 0.135 && !nearSpawn) kind = 'pine';
      }
      if (!kind || counts[kind] >= caps[kind]) continue;
      if ((kind === 'pine' || kind === 'oak' || kind === 'apple') && (slope > 2.6 || h > 19)) continue;
      const spc = kind === 'rock' || kind === 'ore' ? 3.4 : kind === 'bush' ? 2.4 : kind === 'apple' ? 4.5 : 3.0;
      if (near(x, z, spc)) continue;
      counts[kind]++;
      const s = kind === 'rock' || kind === 'ore' ? 0.75 + r3 * 0.8 : 0.8 + r3 * 0.5;
      const n = {
        id: nodes.length, kind, x, z, y: h, s, rot: r2 * Math.PI * 2, sp: spc,
        maxHp: NODE_KINDS[kind].hp, hp: 0, alive: true,
        r: kind === 'rock' || kind === 'ore' ? 1.05 * s : kind === 'bush' ? 0.8 * s : kind === 'palm' ? 0.3 * s : 0.42 * s,
        shake: 0, sdx: 0, sdz: 0, grow: 1, inst: 0, col: null,
      };
      n.hp = n.maxHp;
      nodes.push(n);
      const k2 = key(Math.floor(x / 6), Math.floor(z / 6));
      if (!sgrid.has(k2)) sgrid.set(k2, []);
      sgrid.get(k2).push(n);
    }
    this.nodes = nodes;

    // geometriler
    const palmTrunk = [];
    for (let i = 0; i < 6; i++) palmTrunk.push(new THREE.CylinderGeometry(0.2 - i * 0.015, 0.24 - i * 0.015, 0.95, 6).rotateZ(-0.08 - i * 0.025).translate(0.05 + i * i * 0.025, 0.45 + i * 0.9, 0));
    const palmLeaf = [];
    for (let i = 0; i < 7; i++) palmLeaf.push(new THREE.BoxGeometry(0.55, 0.05, 2.6).translate(0, 0, 1.25).rotateX(0.45).rotateY((i / 7) * Math.PI * 2).translate(0.9, 5.4, 0));
    const coco = [[0.75, 5.1, 0.25], [1.05, 5.05, -0.15], [0.85, 5.0, -0.3]].map(([x, y, z]) => new THREE.IcosahedronGeometry(0.17, 0).translate(x, y, z));
    const apples = [[1.3, 3.3, 0.6], [-1.2, 3.5, 0.5], [0.4, 4.4, 0.9], [-0.5, 2.7, 1.3], [1.0, 2.6, -1.0], [-1.1, 3.0, -0.9], [0.2, 3.9, -1.4], [1.6, 3.8, -0.2], [-0.3, 4.6, -0.5]]
      .map(([x, y, z]) => new THREE.IcosahedronGeometry(0.17, 0).translate(x, y, z));
    const specks = [[0.6, 0.75, 0.5], [-0.7, 0.6, 0.4], [0.2, 0.95, -0.5], [-0.4, 0.5, -0.7], [0.9, 0.35, -0.3], [-0.95, 0.35, -0.1]]
      .map(([x, y, z]) => new THREE.BoxGeometry(0.22, 0.22, 0.22).rotateY(x * 3).translate(x, y, z));
    const GEO = {
      pineTrunk: new THREE.CylinderGeometry(0.2, 0.3, 1.8, 6).translate(0, 0.9, 0),
      pineLeaf: mergeGeos([
        new THREE.ConeGeometry(1.7, 2.4, 7).translate(0, 2.6, 0),
        new THREE.ConeGeometry(1.3, 2.0, 7).translate(0, 3.6, 0),
        new THREE.ConeGeometry(0.85, 1.7, 7).translate(0, 4.5, 0),
      ]),
      oakTrunk: new THREE.CylinderGeometry(0.25, 0.36, 2.2, 6).translate(0, 1.1, 0),
      oakLeaf: mergeGeos([
        new THREE.IcosahedronGeometry(1.7, 0).translate(0, 3.2, 0),
        new THREE.IcosahedronGeometry(1.2, 0).translate(0.95, 2.8, 0.3),
        new THREE.IcosahedronGeometry(1.1, 0).translate(-0.8, 3.0, -0.5),
        new THREE.IcosahedronGeometry(1.0, 0).translate(0.1, 4.1, -0.2),
      ]),
      apples: mergeGeos(apples),
      palmTrunk: mergeGeos(palmTrunk),
      palmLeaf: mergeGeos(palmLeaf),
      coco: mergeGeos(coco),
      rock: new THREE.DodecahedronGeometry(1, 0).scale(1.25, 0.8, 1.05).translate(0, 0.3, 0),
      specks: mergeGeos(specks),
      bush: mergeGeos([
        new THREE.IcosahedronGeometry(0.8, 0).translate(0, 0.55, 0),
        new THREE.IcosahedronGeometry(0.6, 0).translate(0.5, 0.45, 0.2),
        new THREE.IcosahedronGeometry(0.55, 0).translate(-0.45, 0.4, -0.25),
      ]),
      berry: mergeGeos([[0.3, 1.15, 0.45], [-0.45, 0.9, 0.35], [0.75, 0.7, -0.1], [-0.2, 0.75, -0.7], [0.1, 1.3, -0.2], [-0.8, 0.6, -0.2], [0.55, 0.95, 0.5], [0.0, 0.6, 0.85]]
        .map(([x, y, z]) => new THREE.BoxGeometry(0.16, 0.16, 0.16).translate(x, y, z))),
    };
    this.GEO = GEO;
    this.matTrunk = new THREE.MeshLambertMaterial({ color: '#5e4630', flatShading: true });
    const palmTrunkMat = new THREE.MeshLambertMaterial({ color: '#9c7a4e', flatShading: true });
    const white = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
    this.matWhite = white;
    const berryMat = new THREE.MeshLambertMaterial({ color: '#3d4fd0', flatShading: true, emissive: '#0a1040' });
    const appleMat = new THREE.MeshLambertMaterial({ color: '#e0322b', flatShading: true, emissive: '#300000' });
    const cocoMat = new THREE.MeshLambertMaterial({ color: '#6b4423', flatShading: true });
    const speckMat = new THREE.MeshLambertMaterial({ color: '#f0b429', flatShading: true, emissive: '#5a3a00' });

    const kinds = { pine: [], oak: [], apple: [], palm: [], rock: [], ore: [], bush: [] };
    for (const n of nodes) { n.inst = kinds[n.kind].length; kinds[n.kind].push(n); }
    const mk = (geo, count, material, shadow = true) => {
      const im = new THREE.InstancedMesh(geo, material, Math.max(1, count));
      im.count = count;
      im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false;
      this.group.add(im);
      return im;
    };
    const K = kinds;
    this.im = {
      pine: [mk(GEO.pineTrunk, K.pine.length, this.matTrunk), mk(GEO.pineLeaf, K.pine.length, white)],
      oak: [mk(GEO.oakTrunk, K.oak.length, this.matTrunk), mk(GEO.oakLeaf, K.oak.length, white)],
      apple: [mk(GEO.oakTrunk, K.apple.length, this.matTrunk), mk(GEO.oakLeaf, K.apple.length, white), mk(GEO.apples, K.apple.length, appleMat, false)],
      palm: [mk(GEO.palmTrunk, K.palm.length, palmTrunkMat), mk(GEO.palmLeaf, K.palm.length, white), mk(GEO.coco, K.palm.length, cocoMat, false)],
      rock: [mk(GEO.rock, K.rock.length, white)],
      ore: [mk(GEO.rock, K.ore.length, white), mk(GEO.specks, K.ore.length, speckMat, false)],
      bush: [mk(GEO.bush, K.bush.length, white), mk(GEO.berry, K.bush.length, berryMat, false)],
    };
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const C = (h) => new THREE.Color(h);
    const pc = [C('#2f6b3a'), C('#285f34'), C('#3a7a40')];
    const oc = [C('#4c8a35'), C('#5a9a3a'), C('#41782e'), C('#c27a2a'), C('#d49a2a')];
    const ac = [C('#5aa83c'), C('#64b347')];
    const palmc = [C('#4f9a3a'), C('#5fae45')];
    const rc = [C('#8b8b88'), C('#7b7a76'), C('#999890')];
    const orc = [C('#5b4a3c'), C('#4e4034')];
    const bc = [C('#3f7d36'), C('#4a8c3c')];
    for (const n of K.pine) { n.col = pick(pc); this.im.pine[1].setColorAt(n.inst, n.col); }
    for (const n of K.oak) { n.col = oc[Math.random() < 0.1 ? 3 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 3)]; this.im.oak[1].setColorAt(n.inst, n.col); }
    for (const n of K.apple) { n.col = pick(ac); this.im.apple[1].setColorAt(n.inst, n.col); }
    for (const n of K.palm) { n.col = pick(palmc); this.im.palm[1].setColorAt(n.inst, n.col); }
    for (const n of K.rock) { n.col = pick(rc); this.im.rock[0].setColorAt(n.inst, n.col); }
    for (const n of K.ore) { n.col = pick(orc); this.im.ore[0].setColorAt(n.inst, n.col); }
    for (const n of K.bush) { n.col = pick(bc); this.im.bush[0].setColorAt(n.inst, n.col); }

    for (const n of nodes) {
      this.updateNode(n);
      const k = key(Math.floor(n.x / GC), Math.floor(n.z / GC));
      if (!this.nodeGrid.has(k)) this.nodeGrid.set(k, []);
      this.nodeGrid.get(k).push(n);
      if (n.kind !== 'bush') { n.coll = { type: 'c', x: n.x, z: n.z, r: n.r, node: n }; this.addCollider(n.coll); }
    }
  }

  updateNode(n) {
    const parts = this.im[n.kind];
    let tx = 0, tz = 0;
    if (n.shake > 0) {
      const k = n.shake / 0.35;
      const w = Math.sin(this.time * 55) * 0.08 * k;
      tx = w * n.sdz; tz = -w * n.sdx;
    }
    TMP.position.set(n.x, n.y - 0.15, n.z);
    TMP.rotation.set(tx, n.rot, tz);
    const g = n.grow;
    const set = (im, sx, sy, sz) => { TMP.scale.set(sx, sy, sz); TMP.updateMatrix(); im.setMatrixAt(n.inst, TMP.matrix); im.instanceMatrix.needsUpdate = true; };
    if (NODE_KINDS[n.kind].fruit) {
      const s = n.s, k = n.alive ? s * g : 0;
      set(parts[0], s, s, s); set(parts[1], s, s, s); set(parts[2], k, k, k);
    } else if (NODE_KINDS[n.kind].tree) {
      const a = n.alive, s = n.s;
      if (a) set(parts[0], s * g, s * g, s * g); else set(parts[0], s, s * 0.2, s);
      set(parts[1], a ? s * g : 0, a ? s * g : 0, a ? s * g : 0);
      if (parts[2]) set(parts[2], a ? s * g : 0, a ? s * g : 0, a ? s * g : 0);
    } else if (n.kind === 'rock' || n.kind === 'ore') {
      const k = n.alive ? n.s * (0.5 + 0.5 * n.hp / n.maxHp) * g : 0;
      for (const im of parts) set(im, k, k, k);
    } else {
      const b = n.alive ? n.s : n.s * 0.75;
      set(parts[0], b, b, b);
      const k = n.alive && n.hp >= n.maxHp ? n.s * g : 0;
      set(parts[1], k, k, k);
    }
  }

  shakeNode(n, fromX, fromZ) {
    const dx = n.x - fromX, dz = n.z - fromZ, d = Math.hypot(dx, dz) || 1;
    n.sdx = dx / d; n.sdz = dz / d; n.shake = 0.35;
    this.active.add(n);
  }

  // Sunucudan gelen düğüm durumu
  setNodeState(id, hp, alive, fromX, fromZ, instant = false) {
    const n = this.nodes[id];
    if (!n) return;
    const was = n.alive;
    n.hp = hp; n.alive = !!alive;
    if (was && !n.alive) {
      if (NODE_KINDS[n.kind].tree && !NODE_KINDS[n.kind].fruit && !instant) this.fellTree(n, fromX ?? n.x - 1, fromZ ?? n.z);
      if ((n.kind === 'rock' || n.kind === 'ore') && n.coll) n.coll.active = false;
      n.shake = 0;
    } else if (!was && n.alive) {
      n.grow = instant ? 1 : 0.02;
      if (!instant) this.active.add(n);
      if (n.coll && !NODE_KINDS[n.kind].fruit) n.coll.active = true;
    }
    this.updateNode(n);
  }

  fellTree(n, fx, fz) {
    const parts = this.im[n.kind];
    const outer = new THREE.Group();
    outer.position.set(n.x, n.y - 0.15, n.z);
    outer.rotation.y = Math.atan2(n.x - fx, n.z - fz);
    const inner = new THREE.Group(); outer.add(inner);
    const lm = new THREE.MeshLambertMaterial({ color: n.col, flatShading: true, transparent: true });
    const ms = [new THREE.Mesh(parts[0].geometry, parts[0].material), new THREE.Mesh(parts[1].geometry, lm)];
    if (parts[2]) ms.push(new THREE.Mesh(parts[2].geometry, parts[2].material));
    for (const m of ms) { m.scale.setScalar(n.s); m.rotation.y = n.rot - outer.rotation.y; m.castShadow = true; inner.add(m); }
    this.group.add(outer);
    this.anims.push({ outer, inner, lm, t: 0, n, impact: false, h: (n.kind === 'pine' ? 4.2 : n.kind === 'palm' ? 5 : 3.4) * n.s });
  }

  // ------------------------------------------------------------ çimen
  buildGrass() {
    // her yaprak iki yönlü üçgen; normaller yukarı bakar ki arka yüz kararmasın
    const pos = [];
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3, cx = Math.cos(a) * 0.13, cz = Math.sin(a) * 0.13;
      const tx = cx * 0.3 + 0.05, tz = cz * 0.3;
      pos.push(-cx, 0, -cz, cx, 0, cz, tx, 0.48, tz);
      pos.push(cx, 0, cz, -cx, 0, -cz, tx, 0.48, tz);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const nrm = []; for (let i = 0; i < pos.length / 3; i++) nrm.push(0, 1, 0);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    const uTime = this.uTime;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
        transformed.x += sin(uTime * 1.8 + ph) * 0.12 * position.y;
        transformed.z += cos(uTime * 1.4 + ph) * 0.08 * position.y;
        #endif`);
    };
    const COUNT = 16000;
    const im = new THREE.InstancedMesh(g, m, COUNT);
    const cols = [new THREE.Color('#6fae4c'), new THREE.Color('#5e9c40'), new THREE.Color('#86bf5a'), new THREE.Color('#a3c45a')];
    const flowers = [new THREE.Color('#f2e14a'), new THREE.Color('#f5f5f5'), new THREE.Color('#c77ad8')];
    let c = 0;
    for (let i = 0; i < COUNT * 4 && c < COUNT; i++) {
      // çimen çoğunlukla çayırlarda yoğun
      const zc = i % 5 === 0 ? this.spawn : i % 5 === 1 ? this.zones.farm : null;
      const x = zc ? zc.x + (Math.random() * 2 - 1) * 110 : (Math.random() * 2 - 1) * HALF * 0.9, z = zc ? zc.z + (Math.random() * 2 - 1) * 110 : (Math.random() * 2 - 1) * HALF * 0.9;
      const h = this.heightAt(x, z);
      if (h < 1.3 || h > 11 || this.slopeAt(x, z) > 2.2) continue;
      TMP.position.set(x, h - 0.05, z);
      TMP.rotation.set(0, Math.random() * 6.28, 0);
      const s = 0.7 + Math.random() * 0.8;
      TMP.scale.set(s, s * (0.8 + Math.random() * 0.6), s);
      TMP.updateMatrix();
      im.setMatrixAt(c, TMP.matrix);
      im.setColorAt(c, Math.random() < 0.03 ? flowers[Math.floor(Math.random() * 3)] : cols[Math.floor(Math.random() * 4)]);
      c++;
    }
    im.count = c;
    im.frustumCulled = false;
    this.group.add(im);
    this.grass = im;
  }

  // ------------------------------------------------------------ çarpışma
  addCollider(c) {
    if (c.active === undefined) c.active = true;
    const r = c.type === 'b' ? Math.hypot(c.hw, c.hd) : c.r;
    const x0 = Math.floor((c.x - r) / GC), x1 = Math.floor((c.x + r) / GC);
    const z0 = Math.floor((c.z - r) / GC), z1 = Math.floor((c.z + r) / GC);
    c.cells = [];
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = key(i, j);
      if (!this.colGrid.has(k)) this.colGrid.set(k, []);
      this.colGrid.get(k).push(c);
      c.cells.push(k);
    }
  }

  removeCollider(c) {
    if (!c || !c.cells) return;
    for (const k of c.cells) {
      const arr = this.colGrid.get(k);
      if (!arr) continue;
      const i = arr.indexOf(c);
      if (i >= 0) arr.splice(i, 1);
    }
    c.cells = null;
  }

  collide(x, z, r, y) {
    let sid = 0, node = null;
    for (let it = 0; it < 2; it++) {
      const cx = Math.floor(x / GC), cz = Math.floor(z / GC);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const arr = this.colGrid.get(key(cx + i, cz + j));
        if (!arr) continue;
        for (const c of arr) {
          if (!c.active) continue;
          if (y !== undefined && c.yMax !== undefined && (y >= c.yMax - 0.3 || y + 1.7 <= c.yMin)) continue;
          if (c.type === 'c') {
            const dx = x - c.x, dz = z - c.z, m = r + c.r, d2 = dx * dx + dz * dz;
            if (d2 < m * m) {
              const d = Math.sqrt(d2) || 0.0001;
              x += (dx / d) * (m - d); z += (dz / d) * (m - d);
              if (c.sid) sid = c.sid;
              if (c.node) node = c.node;
            }
          } else {
            const cs = Math.cos(c.ry), sn = Math.sin(c.ry);
            const dx = x - c.x, dz = z - c.z;
            const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
            const qx = Math.max(-c.hw, Math.min(c.hw, lx)), qz = Math.max(-c.hd, Math.min(c.hd, lz));
            const ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
            if (d2 < r * r) {
              let px, pz;
              if (d2 > 1e-8) { const d = Math.sqrt(d2); px = (ex / d) * (r - d); pz = (ez / d) * (r - d); }
              else {
                const ox = c.hw - Math.abs(lx), oz = c.hd - Math.abs(lz);
                if (ox < oz) { px = (lx >= 0 ? 1 : -1) * (ox + r); pz = 0; } else { pz = (lz >= 0 ? 1 : -1) * (oz + r); px = 0; }
              }
              x += px * cs + pz * sn; z += -px * sn + pz * cs;
              if (c.sid) sid = c.sid;
            }
          }
        }
      }
    }
    return { x, z, sid, node };
  }

  overlaps(x, z, r) {
    const p = this.collide(x, z, r);
    return Math.abs(p.x - x) > 0.001 || Math.abs(p.z - z) > 0.001;
  }

  nodesNear(x, z, r) {
    const out = [];
    const x0 = Math.floor((x - r) / GC), x1 = Math.floor((x + r) / GC);
    const z0 = Math.floor((z - r) / GC), z1 = Math.floor((z + r) / GC);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const arr = this.nodeGrid.get(key(i, j));
      if (arr) for (const n of arr) out.push(n);
    }
    return out;
  }

  // ------------------------------------------------------------ güncelleme
  update(dt) {
    this.time += dt;
    this.uTime.value = this.time;
    for (const n of this.active) {
      let busy = false;
      if (n.shake > 0) { n.shake = Math.max(0, n.shake - dt); busy = busy || n.shake > 0; }
      if (n.grow < 1) { n.grow = Math.min(1, n.grow + dt * 0.5); busy = busy || n.grow < 1; }
      this.updateNode(n);
      if (!busy) this.active.delete(n);
    }
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      a.t += dt;
      const FT = 1.6;
      if (a.t < FT) {
        const k = a.t / FT;
        a.inner.rotation.x = k * k * k * (Math.PI / 2) * 0.97;
      } else {
        a.inner.rotation.x = (Math.PI / 2) * 0.97;
        if (!a.impact) {
          a.impact = true;
          const ry = a.outer.rotation.y;
          if (this.onImpact) this.onImpact(a.n, a.n.x + Math.sin(ry) * a.h * 0.7, a.n.z + Math.cos(ry) * a.h * 0.7);
        }
        const k2 = (a.t - FT - 0.8) / 1.0;
        if (k2 > 0) { a.outer.position.y -= dt * 1.2; a.lm.opacity = Math.max(0, 1 - k2); }
        if (k2 >= 1) { this.group.remove(a.outer); a.lm.dispose(); this.anims.splice(i, 1); }
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    const seen = new Set();
    this.group.traverse((o) => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      if (o.material && !seen.has(o.material)) { seen.add(o.material); o.material.dispose(); }
    });
    for (const g of Object.values(this.GEO)) g.dispose();
    this.colGrid.clear(); this.nodeGrid.clear();
  }
}

World.C = {
  sand: new THREE.Color('#dccb8e'), wet: new THREE.Color('#a99863'),
  g1: new THREE.Color('#6aa84f'), g2: new THREE.Color('#5a9842'), g3: new THREE.Color('#82b957'),
  rock: new THREE.Color('#7f776b'), rock2: new THREE.Color('#948b7d'), snow: new THREE.Color('#eef3f6'),
};
