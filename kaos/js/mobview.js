// Yaratıkların ekrandaki hali: simülasyondan gelen anlık görüntüyü yumuşatır ve animasyonlar.
// Kurt modelinde yalnızca "Walking" ve "Idle" klipleri var; koşma, atılma, sarsılma, uluma,
// havada takla ve ölüm hareketleri bu dosyada kodla (prosedürel) eklenir.
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { Character, PLAYER_CLIPS, ONESHOT } from './character.js';
import { zombieArms } from './gear.js';
import { MOB_TYPES } from './sim.js';

const WOLF_TINTS = ['#9a9ca3', '#7a5c44', '#45454b', '#ecebe6'];
const lerp = (a, b, t) => a + (b - a) * t;
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

class WolfView {
  constructor(gltf, tint) {
    this.root = new THREE.Group();
    this.pose = new THREE.Group(); this.pose.position.y = 0.45; this.root.add(this.pose);
    this.model = skClone(gltf.scene); this.model.position.y = -0.45; this.pose.add(this.model);
    this.mats = [];
    this.model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.frustumCulled = false;
        o.material = new THREE.MeshLambertMaterial({ color: WOLF_TINTS[tint % WOLF_TINTS.length], emissive: '#000000' });
        this.mats.push(o.material);
      }
    });
    this.mixer = new THREE.AnimationMixer(this.model);
    const clip = (n) => gltf.animations.find((a) => a.name.includes(n));
    this.walk = this.mixer.clipAction(clip('Walking')); this.idle = this.mixer.clipAction(clip('Idle'));
    this.walk.play(); this.idle.play();
    this.walk.time = Math.random(); this.idle.time = Math.random();
    this.x = 0; this.y = 0; this.z = 0; this.ry = 0; this.tx = 0; this.ty = 0; this.tz = 0; this.try = 0;
    this.spd = 0; this.fl = 0; this.hp = 100; this.atk = -1; this.hit = -1; this.howl = -1;
    this.lungeT = 0; this.hitT = 0; this.howlT = 0; this.deadK = 0; this.spinX = 0; this.phase = 0; this.first = true;
  }

  set(s) {
    const [id, , x, y, z, ry, spd, fl, hp, atk, hit, howl] = s;
    if (this.first) { this.x = x; this.y = y; this.z = z; this.ry = ry; this.atk = atk; this.hit = hit; this.howl = howl; this.first = false; }
    this.tx = x; this.ty = y; this.tz = z; this.try = ry; this.spd = spd; this.fl = fl; this.hp = hp;
    if (atk !== this.atk) { this.atk = atk; this.lungeT = 0.45; }
    if (hit !== this.hit) { this.hit = hit; this.hitT = 0.3; this.showHp = 4; }
    if (howl !== this.howl) { this.howl = howl; this.howlT = 1.3; }
  }

  get dead() { return !!(this.fl & 1); }

  update(dt) {
    const k = Math.min(1, dt * 12);
    this.x = lerp(this.x, this.tx, k); this.z = lerp(this.z, this.tz, k);
    this.y = (this.fl & 2) ? lerp(this.y, this.ty, Math.min(1, dt * 20)) : lerp(this.y, this.ty, k);
    if (!(this.fl & 2)) this.ry = lerpAngle(this.ry, this.try, k);
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.ry;

    // yürüme/bekleme karışımı ve hıza göre oynatma hızı
    const sp = this.dead ? 0 : this.spd;
    const wW = Math.min(1, sp / 0.8);
    this.walk.setEffectiveWeight(wW); this.idle.setEffectiveWeight(1 - wW);
    this.walk.setEffectiveTimeScale(Math.max(0.5, Math.min(2.8, sp / 1.6)));
    this.mixer.timeScale = this.dead ? 0 : this.howlT > 0 ? 0.3 : 1;
    this.mixer.update(dt);

    // koşarken gövde zıplaması (prosedürel)
    const run = Math.max(0, Math.min(1, (sp - 2.5) / 3));
    this.phase += dt * sp * 2.1;
    let py = 0.45 + Math.abs(Math.sin(this.phase)) * 0.13 * run, pz = 0, rx = Math.sin(this.phase * 2) * 0.07 * run, rz = 0;

    if (this.lungeT > 0) { // atılıp ısırma
      this.lungeT -= dt; const a = Math.sin((1 - this.lungeT / 0.45) * Math.PI);
      pz += a * 0.55; rx += -a * 0.35; py += a * 0.18;
    }
    if (this.howlT > 0) { // başını kaldırıp uluma
      this.howlT -= dt; const a = Math.min(1, this.howlT * 3, (1.3 - this.howlT) * 4);
      rx += -0.6 * a;
    }
    if (this.hitT > 0) { // darbe sarsıntısı + kırmızı parlama
      this.hitT -= dt; const a = this.hitT / 0.3;
      rz += Math.sin(a * Math.PI * 4) * 0.3 * a;
      for (const m of this.mats) m.emissive.setRGB(0.7 * a, 0.08 * a, 0.05 * a);
    }
    if ((this.fl & 2) && !this.dead) this.spinX += dt * 11; // havada takla
    else this.spinX = lerp(this.spinX, Math.round(this.spinX / (Math.PI * 2)) * Math.PI * 2, Math.min(1, dt * 10));
    this.deadK = lerp(this.deadK, this.dead ? 1 : 0, Math.min(1, dt * 5));
    py = lerp(py, 0.2, this.deadK);
    rz = lerp(rz, Math.PI / 2, this.deadK);
    this.pose.position.set(0, py, pz);
    this.pose.rotation.set(rx + this.spinX, 0, rz);
  }
}

// Zombi: oyuncu mankeninin yeşil, yırtık kıyafetli hali. Gerçek yürüme/vurma/hasar/ölüm klipleri,
// üstüne kolları öne uzatan prosedürel poz.
const Z_SKIN = ['#7fa36a', '#8fae7a', '#6d8f5e', '#9aa37a'], Z_CLOTH = ['#4b5a6e', '#6e4b3a', '#5a5a5a', '#3f5e46'];
class ZombieView {
  constructor(gltf, tint) {
    this.ch = new Character(gltf, PLAYER_CLIPS);
    this.ch.paint({ M_Main: Z_SKIN[tint % 4], M_Joints: Z_CLOTH[tint % 4], '*': Z_SKIN[tint % 4] });
    this.root = this.ch.root;
    this.mats = []; this.root.traverse((o) => { if (o.isMesh) { o.castShadow = true; this.mats.push(o.material); o.material.emissive = new THREE.Color('#000000'); } });
    const B = this.ch.bones, cloth = new THREE.MeshLambertMaterial({ color: Z_CLOTH[tint % 4], flatShading: true });
    const rag = (bone, w, h, d, y, z = 0) => { if (!B[bone]) return; const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cloth); m.position.set(0, y, z); m.castShadow = true; B[bone].add(m); };
    rag('DEF-spine002', 0.3, 0.2, 0.2, 0.08); rag('DEF-spine001', 0.27, 0.16, 0.19, 0.06); rag('DEF-upper_armL', 0.09, 0.14, 0.09, 0.06); rag('DEF-upper_armR', 0.09, 0.14, 0.09, 0.06);
    rag('DEF-thighL', 0.12, 0.3, 0.12, 0.15); rag('DEF-thighR', 0.12, 0.3, 0.12, 0.15);
    const head = this.ch.bones['DEF-head'];
    if (head) { // parlayan gözler
      const em = new THREE.MeshBasicMaterial({ color: '#d8ff4a' });
      for (const sd of [1, -1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.01), em); e.position.set(0.045 * sd, 0.12, 0.11); head.add(e); }
    }
    this.x = this.y = this.z = this.ry = 0; this.first = true; this.dead = false; this.atk = -1; this.hit = -1; this.howl = -1; this.spd = 0; this.hp = 100; this.fl = 0;
    this.t = Math.random() * 10; this.hitT = 0; this.armW = 1; this.spin = 0;
    this.ch.post = () => { if (!this.dead && this.armW > 0.01) zombieArms(this.ch, this.ry, this.t, this.armW); };
  }
  set(s) {
    const [, , x, y, z, ry, spd, fl, hp, atk, hit, howl] = s;
    if (this.first) { this.x = x; this.y = y; this.z = z; this.ry = ry; this.atk = atk; this.hit = hit; this.howl = howl; this.first = false; }
    this.tx = x; this.ty = y; this.tz = z; this.try = ry; this.spd = spd; this.hp = hp; this.fl = fl;
    const dead = !!(fl & 1);
    if (dead && !this.dead) { this.ch.play('death', ONESHOT.death); this.dead = true; }
    if (atk !== this.atk) { this.atk = atk; if (!dead) this.ch.play('attack', { ts: 1.2, fade: 0.1 }); }
    if (hit !== this.hit) { this.hit = hit; this.showHp = 5; this.hitT = 0.3; if (!dead) this.ch.play('hit', ONESHOT.hit); }
    this.howl = howl;
  }
  get burning() { return !!(this.fl & 16) && !this.dead; }
  update(dt) {
    this.t += dt;
    const k = Math.min(1, dt * 10);
    this.x = lerp(this.x, this.tx, k); this.y = (this.fl & 2) ? lerp(this.y, this.ty, Math.min(1, dt * 20)) : lerp(this.y, this.ty, k); this.z = lerp(this.z, this.tz, k); this.ry = lerpAngle(this.ry, this.try, k);
    this.root.position.set(this.x, this.y, this.z);
    if ((this.fl & 2) && !this.dead) this.spin += dt * 9; else this.spin = lerp(this.spin, Math.round(this.spin / 6.283) * 6.283, Math.min(1, dt * 10));
    this.root.rotation.set(this.spin, this.ry, Math.sin(this.t * 1.7) * 0.06);
    // saldırırken ve vurulunca kollar animasyona bırakılır
    const busy = this.ch.oneName === 'attack' || this.ch.oneName === 'hit';
    this.armW = lerp(this.armW, busy ? 0 : 1, Math.min(1, dt * 8));
    if (!this.dead) { const sp = this.spd; if (sp < 0.15) this.ch.setBase('idle', 0.6); else this.ch.setBase(sp > 3 ? 'run' : 'walk', Math.max(0.5, sp / (sp > 3 ? 4.2 : 1.6)) * 0.8); }
    if (this.hitT > 0) this.hitT -= dt;
    const hk = Math.max(0, this.hitT / 0.3);
    for (const m of this.mats) m.emissive.setRGB(this.burning ? 0.5 + Math.sin(this.t * 20) * 0.2 : 0.7 * hk, this.burning ? 0.15 : 0.05 * hk, 0);
    this.ch.update(dt);
  }
}

// Çiftlik hayvanları: kutu parçalardan yapılmış, bacak sallama, otlama, kaçma ve ölüm prosedürel
const ANIMAL_COLORS = {
  cow: [['#f4f1ea', '#2b2b2b'], ['#7a4a2a', '#f4f1ea'], ['#3a2a22', '#f4f1ea']],
  sheep: [['#f4f1ea', '#3a3330'], ['#e8e2d6', '#3a3330'], ['#5a514a', '#2a2522']],
  chicken: [['#ffffff', '#e8a020'], ['#c98a4a', '#e8a020'], ['#f2e6c8', '#e8a020']],
};
class AnimalView {
  constructor(type, tint) {
    this.type = type;
    const [c1, c2] = ANIMAL_COLORS[type][tint % 3];
    const L = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: '#000000' });
    const body = L(c1), alt = L(c2), pink = L('#f0a8a0'), dark = L('#2b2522'), red = L('#d8261c'), beak = L('#f0a020');
    this.mats = [body, alt];
    this.root = new THREE.Group(); this.pose = new THREE.Group(); this.root.add(this.pose);
    const box = (w, h, d, mat, x, y, z, parent = this.pose) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    const leg = (x, z, h, w, mat) => { const g = new THREE.Group(); g.position.set(x, h, z); this.pose.add(g); box(w, h, w, mat, 0, -h / 2, 0, g); return g; };
    this.legs = []; this.head = new THREE.Group(); this.pose.add(this.head);
    if (type === 'cow') {
      box(0.85, 0.7, 1.55, body, 0, 1.0, 0);
      box(0.86, 0.3, 0.5, alt, 0, 1.12, 0.25); box(0.6, 0.32, 0.4, alt, 0.14, 0.95, -0.45);
      for (const [x, z] of [[-0.3, 0.6], [0.3, 0.6], [-0.3, -0.6], [0.3, -0.6]]) this.legs.push(leg(x, z, 0.68, 0.2, alt));
      this.head.position.set(0, 1.25, 0.85);
      box(0.5, 0.5, 0.5, body, 0, 0, 0.12, this.head); box(0.42, 0.26, 0.2, pink, 0, -0.12, 0.42, this.head);
      for (const sd of [1, -1]) { box(0.06, 0.18, 0.06, L('#efe6d2'), 0.2 * sd, 0.3, 0.05, this.head); box(0.2, 0.08, 0.1, body, 0.33 * sd, 0.12, 0.0, this.head); box(0.06, 0.06, 0.02, dark, 0.14 * sd, 0.08, 0.38, this.head); }
      box(0.08, 0.5, 0.08, body, 0, 1.0, -0.8);
      this.legLen = 0.68; this.bob = 0.03;
    } else if (type === 'sheep') {
      const wool = body;
      box(0.75, 0.6, 1.0, wool, 0, 0.75, 0); box(0.82, 0.45, 0.75, wool, 0, 0.85, 0);
      for (const [x, z] of [[-0.22, 0.32], [0.22, 0.32], [-0.22, -0.32], [0.22, -0.32]]) this.legs.push(leg(x, z, 0.48, 0.13, alt));
      this.head.position.set(0, 0.95, 0.55);
      box(0.32, 0.36, 0.4, alt, 0, 0, 0.12, this.head); box(0.42, 0.2, 0.25, wool, 0, 0.18, 0.02, this.head);
      for (const sd of [1, -1]) { box(0.16, 0.06, 0.1, alt, 0.22 * sd, 0.05, 0.05, this.head); box(0.05, 0.05, 0.02, L('#f4f1ea'), 0.1 * sd, 0.06, 0.33, this.head); }
      this.legLen = 0.48; this.bob = 0.03;
    } else {
      box(0.32, 0.32, 0.42, body, 0, 0.38, 0); this.wings = [box(0.08, 0.26, 0.3, body, 0.18, 0.4, -0.02), box(0.08, 0.26, 0.3, body, -0.18, 0.4, -0.02)];
      box(0.22, 0.24, 0.12, body, 0, 0.5, -0.25);
      for (const x of [-0.08, 0.08]) this.legs.push(leg(x, 0.02, 0.22, 0.05, beak));
      this.head.position.set(0, 0.62, 0.2);
      box(0.18, 0.22, 0.18, body, 0, 0, 0, this.head); box(0.08, 0.06, 0.1, beak, 0, -0.02, 0.13, this.head);
      box(0.04, 0.1, 0.12, red, 0, 0.14, 0.02, this.head); box(0.05, 0.08, 0.04, red, 0, -0.1, 0.1, this.head);
      for (const sd of [1, -1]) box(0.03, 0.03, 0.02, dark, 0.09 * sd, 0.04, 0.08, this.head);
      this.legLen = 0.22; this.bob = 0.05;
    }
    this.x = this.y = this.z = this.ry = 0; this.first = true; this.fl = 0; this.hp = 100; this.hit = -1; this.spd = 0;
    this.phase = Math.random() * 6; this.graze = 0; this.deadK = 0; this.hitT = 0; this.spin = 0; this.t = Math.random() * 9;
  }
  set(s) {
    const [, , x, y, z, ry, spd, fl, hp, , hit] = s;
    if (this.first) { this.x = x; this.y = y; this.z = z; this.ry = ry; this.hit = hit; this.first = false; }
    this.tx = x; this.ty = y; this.tz = z; this.try = ry; this.spd = spd; this.fl = fl; this.hp = hp;
    if (hit !== this.hit) { this.hit = hit; this.hitT = 0.3; this.showHp = 4; }
  }
  get dead() { return !!(this.fl & 1); }
  update(dt) {
    this.t += dt;
    const k = Math.min(1, dt * 10);
    this.x = lerp(this.x, this.tx, k); this.z = lerp(this.z, this.tz, k);
    this.y = (this.fl & 2) ? lerp(this.y, this.ty, Math.min(1, dt * 20)) : lerp(this.y, this.ty, k);
    if (!(this.fl & 2)) this.ry = lerpAngle(this.ry, this.try, k);
    this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.ry;
    const sp = this.dead ? 0 : this.spd;
    this.phase += dt * (2.5 + sp * (this.type === 'chicken' ? 7 : 3.2));
    const sw = Math.min(1, sp / 1.2) * (this.type === 'chicken' ? 0.9 : 0.55);
    this.legs.forEach((l, i) => { l.rotation.x = Math.sin(this.phase + (i % 2 === (i < 2 ? 0 : 1) ? 0 : Math.PI)) * sw; });
    // otlarken baş yere iner
    this.graze = lerp(this.graze, (this.fl & 32) && sp < 0.2 && !this.dead ? 1 : 0, Math.min(1, dt * 3));
    const peck = this.type === 'chicken' ? Math.max(0, Math.sin(this.t * 5)) * this.graze : 0;
    this.head.rotation.x = this.graze * (this.type === 'chicken' ? 0.4 + peck * 0.6 : 0.85) + Math.sin(this.t * 1.3) * 0.05;
    if (this.wings) { const flap = (this.fl & 8) || (this.fl & 2) ? Math.sin(this.t * 30) * 0.6 : 0; this.wings[0].rotation.z = flap; this.wings[1].rotation.z = -flap; }
    let py = Math.abs(Math.sin(this.phase)) * this.bob * Math.min(1, sp);
    if ((this.fl & 2) && !this.dead) this.spin += dt * 10; else this.spin = lerp(this.spin, Math.round(this.spin / 6.283) * 6.283, Math.min(1, dt * 10));
    this.deadK = lerp(this.deadK, this.dead ? 1 : 0, Math.min(1, dt * 5));
    let rz = this.deadK * Math.PI / 2;
    if (this.hitT > 0) { this.hitT -= dt; const a = this.hitT / 0.3; rz += Math.sin(a * 12) * 0.2 * a; for (const m of this.mats) m.emissive.setRGB(0.6 * a, 0.05 * a, 0.03 * a); }
    py += this.deadK * 0.05;
    this.pose.position.y = py;
    this.pose.rotation.set(this.spin, 0, rz);
  }
}

export class MobViews {
  constructor(scene, assets, labels) {
    this.scene = scene; this.assets = assets; this.labels = labels;
    this.views = new Map();
  }

  apply(snap) {
    const seen = new Set();
    for (const s of snap) {
      const id = s[0];
      seen.add(id);
      let v = this.views.get(id);
      if (!v) {
        const type = MOB_TYPES[s[1]] || 'wolf';
        v = type === 'zombie' ? new ZombieView(this.assets.player, s[12] || 0) : type === 'wolf' ? new WolfView(this.assets.wolf, s[12] || 0) : new AnimalView(type, s[12] || 0);
        v.id = id; v.type = type;
        const el = document.createElement('div'); el.className = 'mobhp'; el.innerHTML = '<i></i>'; el.style.display = 'none';
        this.labels.appendChild(el); v.el = el; v.hpEl = el.firstChild; v.showHp = 0;
        this.scene.add(v.root);
        this.views.set(id, v);
      }
      v.set(s);
    }
    for (const [id, v] of this.views) if (!seen.has(id)) this.remove(id);
  }

  remove(id) {
    const v = this.views.get(id);
    if (!v) return;
    this.scene.remove(v.root);
    v.el.remove();
    this.views.delete(id);
  }

  update(dt) { for (const v of this.views.values()) { v.update(dt); v.showHp -= dt; } }
}
