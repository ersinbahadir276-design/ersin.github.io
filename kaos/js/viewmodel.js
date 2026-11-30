// Birinci şahıs görünümü: kameraya bağlı kol + eldeki alet. Ayrı bir sahnede, derinlik temizlenip
// dünyanın üstüne çizilir (ağaçların içine girmez). Sallanma, savurma ve yay çekme kodla.
import * as THREE from 'three';
import { makeAxe, makeBow } from './gear.js';

export class ViewModel {
  constructor(color) {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#55606a', 1.6));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.4); sun.position.set(0.5, 1, 0.3); this.scene.add(sun);
    this.light = 1;
    const skin = new THREE.MeshLambertMaterial({ color: '#e6b48a', flatShading: true });
    this.sleeve = new THREE.MeshLambertMaterial({ color, flatShading: true });
    const arm = () => {
      const g = new THREE.Group();
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.42), this.sleeve); a.position.z = 0.21; g.add(a);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.11), skin); h.position.z = 0.46; g.add(h);
      return g;
    };
    // sağ kol (yumruk/balta), sol kol (yay)
    this.right = new THREE.Group(); this.scene.add(this.right); this.right.scale.setScalar(0.75);
    this.rArm = arm(); this.rArm.rotation.y = Math.PI; this.right.add(this.rArm);
    // balta: ağzı ileri bakar, sapı öne eğik
    this.axeHold = new THREE.Group(); this.axeHold.position.set(0, 0.0, -0.47); this.axeHold.rotation.set(-0.75, 0, -0.25); this.right.add(this.axeHold);
    this.axe = makeAxe(); this.axe.position.y = -0.08; this.axe.rotation.y = Math.PI; this.axeHold.add(this.axe);
    this.left = new THREE.Group(); this.scene.add(this.left); this.left.scale.setScalar(0.75);
    this.lArm = arm(); this.lArm.rotation.y = Math.PI; this.left.add(this.lArm);
    this.bow = makeBow(); this.bow.scale.setScalar(0.8); this.bow.rotation.set(0, Math.PI, 0.42); this.bow.position.set(0, 0.02, -0.5); this.left.add(this.bow);
    this.t = 0; this.swing = 0; this.swingK = 0; this.bobT = 0; this.item = -1;
  }

  setColor(c) { this.sleeve.color.set(c); }
  resize() { this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); }
  punch(heavy) { this.swing = heavy ? 0.75 : 0.4; this.swingK = heavy ? 1 : 0; this.swingMax = this.swing; }

  update(dt, p, light) {
    this.t += dt;
    const it = p.item;
    if (it !== this.item) { this.item = it; this.axe.visible = it === 1; this.bow.visible = it === 2; this.left.visible = it === 2; this.rArm.visible = true; this.swing = 0; }
    const moving = p.onGround && p.speed > 0.5;
    this.bobT += dt * (moving ? 6 + p.speed : 1.2);
    const bob = moving ? Math.min(1, p.speed / 4.5) : 0.15;
    const bx = Math.sin(this.bobT) * 0.018 * bob, by = Math.abs(Math.cos(this.bobT)) * 0.022 * bob;
    let k = 0;
    if (this.swing > 0) { this.swing = Math.max(0, this.swing - dt); k = Math.sin((1 - this.swing / this.swingMax) * Math.PI); }
    if (it === 2) {
      // sol el yayı tutar; çekerken sağ el kirişi geri çeker
      const d = p.draw;
      this.left.position.set(-0.2 + bx + d * 0.1, -0.24 + by + d * 0.06, -0.1);
      this.left.rotation.set(0.06 + d * 0.04, 0.22 - d * 0.18, 0);
      this.bow.userData.setDraw(d, p.drawing || p.canDraw());
      this.right.visible = p.drawing;
      this.right.position.set(0.12 + bx - d * 0.06, -0.26 + by + d * 0.05, -0.42 + d * 0.3);
      this.right.rotation.set(0.1, -0.3, 0);
    } else {
      this.right.visible = true;
      this.right.position.set(it === 1 ? 0.3 + bx : 0.24 + bx, (it === 1 ? -0.33 : -0.25) + by - k * 0.05, -0.08 - k * (it === 1 ? 0.1 : 0.22));
      if (it === 1) this.right.rotation.set(0.35 - k * 1.4, 0.18 + k * 0.35, 0);
      else this.right.rotation.set(0.15 + k * 0.1, 0.14 - k * 0.3, 0);
    }
    // gece karanlıkta el de kararır
    this.light = light;
  }

  render(renderer) {
    for (const o of this.scene.children) if (o.isLight) o.intensity = (o.isHemisphereLight ? 1.6 : 1.4) * this.light;
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
    renderer.autoClear = ac;
  }
}
