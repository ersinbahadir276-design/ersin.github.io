// Yerden toplanan eşyalar (meyve, mantar, dal, çakıl): veri tablosu ve görünüm.
import * as THREE from 'three';

// Envanterdeki her şeyin Türkçe adı
export const RES_NAMES = {
  wood: 'odun', stone: 'taş', fiber: 'lif', ore: 'cevher', feather: 'tüy', arrow: 'ok',
  apple: 'elma', berry: 'böğürtlen', coconut: 'hindistan cevizi', mushroom: 'mantar', redshroom: 'kırmızı mantar',
  meat: 'çiğ et', chicken: 'çiğ tavuk', steak: 'pişmiş et', cchicken: 'kızarmış tavuk', axe: 'balta', bow: 'yay',
};
export const FOODS = ['steak', 'cchicken', 'apple', 'berry', 'coconut', 'mushroom', 'meat', 'chicken', 'redshroom'];
// çiğ et yenebilir ama mide bulandırır: kamp ateşinde pişir
export const FOOD = {
  apple: { food: 22, hp: 6 }, berry: { food: 10, hp: 3 }, coconut: { food: 35, hp: 12 },
  mushroom: { food: 15, hp: 4 }, redshroom: { food: 6, hp: 0 },
  meat: { food: 12, hp: -6 }, chicken: { food: 8, hp: -6 }, steak: { food: 55, hp: 25 }, cchicken: { food: 40, hp: 18 },
};
export const COOK = { meat: 'steak', chicken: 'cchicken' };
// Üretim tarifleri (ÜRET menüsü)
export const RECIPES = {
  axe: { name: 'Balta', cost: { wood: 3, stone: 2, fiber: 1 }, give: { axe: 1 } },
  bow: { name: 'Yay', cost: { wood: 5, fiber: 4 }, give: { bow: 1 } },
  arrow: { name: '6 Ok', cost: { wood: 2, stone: 1, feather: 1 }, give: { arrow: 6 } },
};
// yerdeki eşya türleri -> üstünden geçince ne verir
export const ITEM_KINDS = ['apple', 'berry', 'coconut', 'mushroom', 'redshroom', 'stick', 'pebble', 'meat', 'chicken', 'wool', 'feather', 'arrow', 'arrows'];
export const ITEM_GIVES = {
  apple: { apple: 1 }, berry: { berry: 2 }, coconut: { coconut: 1 }, mushroom: { mushroom: 1 }, redshroom: { redshroom: 1 },
  stick: { wood: 2 }, pebble: { stone: 2 }, meat: { meat: 1 }, chicken: { chicken: 1 }, wool: { fiber: 4 }, feather: { feather: 3 },
  arrow: { arrow: 1 }, arrows: { arrow: 3 },
};
export const PICK_R = 1.35;

const TMP = new THREE.Object3D();

function merge(parts) {
  const geos = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of geos) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    const p = g.getAttribute('position').array; pos.set(p, o * 3);
    const c = new THREE.Color(g.userData.color || '#ffffff');
    for (let i = 0; i < g.getAttribute('position').count; i++) { col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b; }
    o += g.getAttribute('position').count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const tint = (g, c) => { g.userData.color = c; return g; };

function itemGeo(k) {
  switch (k) {
    case 'apple': return merge([tint(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 0.92, 1).translate(0, 0.2, 0), '#e0322b'), tint(new THREE.CylinderGeometry(0.015, 0.02, 0.1, 4).translate(0, 0.42, 0), '#5a3a1a'), tint(new THREE.BoxGeometry(0.12, 0.02, 0.06).translate(0.06, 0.42, 0), '#4caf50')]);
    case 'berry': return merge([[0, 0.1, 0], [0.13, 0.09, 0.05], [-0.08, 0.09, 0.11], [0.03, 0.2, 0.04]].map(([x, y, z]) => tint(new THREE.IcosahedronGeometry(0.09, 0).translate(x, y, z), '#3d4fd0')).concat([tint(new THREE.BoxGeometry(0.22, 0.02, 0.12).translate(0, 0.28, 0), '#4a8c3c')]));
    case 'coconut': return merge([tint(new THREE.IcosahedronGeometry(0.24, 1).translate(0, 0.22, 0), '#6b4423'), tint(new THREE.CircleGeometry(0.05, 6).rotateX(-0.3).translate(0, 0.38, 0.17), '#2a1a0a')]);
    case 'mushroom': return merge([tint(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 6).translate(0, 0.11, 0), '#efe6d2'), tint(new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).translate(0, 0.2, 0), '#a8794c')]);
    case 'redshroom': return merge([tint(new THREE.CylinderGeometry(0.07, 0.09, 0.26, 6).translate(0, 0.13, 0), '#ffffff'), tint(new THREE.SphereGeometry(0.25, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1).translate(0, 0.24, 0), '#e8202a'),
      ...[[0.1, 0.4, 0.05], [-0.09, 0.39, 0.08], [0.02, 0.43, -0.1], [-0.13, 0.33, -0.08], [0.16, 0.32, -0.07]].map(([x, y, z]) => tint(new THREE.IcosahedronGeometry(0.035, 0).translate(x, y, z), '#ffffff'))]);
    case 'meat': return merge([tint(new THREE.BoxGeometry(0.34, 0.14, 0.26).translate(0, 0.08, 0), '#c0392b'), tint(new THREE.BoxGeometry(0.3, 0.05, 0.22).translate(0, 0.17, 0), '#f5d0c5'), tint(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 5).rotateZ(Math.PI / 2).translate(0.24, 0.08, 0), '#f2efe6')]);
    case 'chicken': return merge([tint(new THREE.IcosahedronGeometry(0.15, 0).scale(1.2, 0.8, 1).translate(0, 0.1, 0), '#f0c0a0'), tint(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 5).rotateZ(1.1).translate(0.18, 0.15, 0), '#f2efe6')]);
    case 'wool': return merge([[0, 0.14, 0], [0.12, 0.12, 0.06], [-0.1, 0.12, 0.07], [0.02, 0.22, -0.05]].map(([x, y, z]) => tint(new THREE.IcosahedronGeometry(0.13, 0).translate(x, y, z), '#f4f1ea')));
    case 'feather': return merge([tint(new THREE.BoxGeometry(0.06, 0.02, 0.4).rotateY(0.4).translate(0, 0.05, 0), '#ffffff'), tint(new THREE.BoxGeometry(0.05, 0.02, 0.36).rotateY(-0.3).translate(0.1, 0.07, 0.05), '#f3e3c3')]);
    case 'arrow': case 'arrows': return merge([tint(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4).rotateZ(Math.PI / 2).translate(0, 0.05, 0), '#a8743f'), tint(new THREE.ConeGeometry(0.04, 0.12, 4).rotateZ(-Math.PI / 2).translate(0.42, 0.05, 0), '#8d8d88'), tint(new THREE.BoxGeometry(0.12, 0.01, 0.07).translate(-0.33, 0.05, 0), '#e8e0c8')]
      .concat(k === 'arrows' ? [tint(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4).rotateZ(Math.PI / 2).rotateY(0.5).translate(0, 0.09, 0.06), '#a8743f'), tint(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 4).rotateZ(Math.PI / 2).rotateY(-0.4).translate(0, 0.12, -0.05), '#a8743f')] : []));
    case 'stick': return merge([tint(new THREE.CylinderGeometry(0.04, 0.05, 1.0, 5).rotateZ(Math.PI / 2).translate(0, 0.06, 0), '#8a5a2b'), tint(new THREE.CylinderGeometry(0.025, 0.03, 0.35, 4).rotateZ(Math.PI / 2).rotateY(0.6).translate(0.25, 0.07, 0.1), '#8a5a2b')]);
    default: return merge([tint(new THREE.DodecahedronGeometry(0.16, 0).scale(1.2, 0.75, 1).translate(0, 0.1, 0), '#9a9a96'), tint(new THREE.DodecahedronGeometry(0.11, 0).translate(0.2, 0.07, 0.08), '#86857f')]);
  }
}

// İstemci tarafı görünüm: her tür için bir InstancedMesh, yemekler yavaşça döner
export class ItemViews {
  constructor(scene, world) {
    this.world = world;
    this.map = new Map(); // id -> {id, k, x, y, z, ph}
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#1a1a1a' });
    this.ims = {};
    this.group = new THREE.Group();
    scene.add(this.group);
    for (const k of ITEM_KINDS) {
      const im = new THREE.InstancedMesh(itemGeo(k), this.mat, 400);
      im.count = 0; im.castShadow = true; im.frustumCulled = false;
      this.group.add(im); this.ims[k] = im;
    }
    this.dirty = true; this.pending = new Map(); // id -> istek zamanı
  }
  add(list) {
    for (const [id, ki, x, z] of list) {
      const k = ITEM_KINDS[ki]; if (!k) continue;
      this.map.set(id, { id, k, x, z, y: this.world.heightAt(x, z), ph: (id * 2.39) % 6.28 });
    }
    this.dirty = true;
  }
  remove(id) { const it = this.map.get(id); this.map.delete(id); this.pending.delete(id); this.dirty = true; return it; }
  clear() { this.map.clear(); this.pending.clear(); this.dirty = true; }
  // oyuncunun üstünden geçtiği eşyalar (tekrar tekrar istek atmamak için 1 sn bekler)
  touching(x, y, z, now) {
    const out = [];
    for (const it of this.map.values()) {
      const dx = it.x - x, dz = it.z - z;
      if (dx * dx + dz * dz > PICK_R * PICK_R || Math.abs(it.y - y) > 2) continue;
      const t = this.pending.get(it.id);
      if (t && now - t < 1000) continue;
      this.pending.set(it.id, now); out.push(it.id);
    }
    return out;
  }
  update(time) {
    const counts = {};
    for (const k of ITEM_KINDS) counts[k] = 0;
    for (const it of this.map.values()) {
      const im = this.ims[it.k], i = counts[it.k]++;
      if (i >= 400) continue;
      const food = FOODS.includes(it.k);
      TMP.position.set(it.x, it.y + (food ? 0.05 + Math.sin(time * 2.5 + it.ph) * 0.05 : 0), it.z);
      TMP.rotation.set(0, food ? time * 1.2 + it.ph : it.ph, 0);
      const s = food ? 1.15 : 1; TMP.scale.set(s, s, s);
      TMP.updateMatrix(); im.setMatrixAt(i, TMP.matrix);
    }
    for (const k of ITEM_KINDS) { const im = this.ims[k]; im.count = Math.min(400, counts[k]); im.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.group.parent && this.group.parent.remove(this.group); for (const im of Object.values(this.ims)) im.geometry.dispose(); this.mat.dispose(); }
}
