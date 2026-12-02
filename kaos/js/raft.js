// Kurtuluş salı: kumsaldaki şantiye. Malzeme geldikçe sal parça parça tamamlanır; bitince denize açılır.
import * as THREE from 'three';
import { RAFT_NEED } from './simworld.js';

export class RaftView {
  constructor(scene, world) {
    this.world = world;
    const R = world.zones.raft, [ux, uz] = world.zones.dir;
    this.base = { x: R.x, z: R.z, y: Math.max(world.heightAt(R.x, R.z), 0.05) };
    this.ry = Math.atan2(ux, uz);
    this.dir = { x: ux, z: uz };
    const M = (c, e) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: e || '#000000' });
    const wood = M('#a8743f'), dark = M('#6b4421'), rope = M('#d9c38a'), cloth = M('#f4efe2'), stripe = M('#ff6b35'), stone = M('#8d8d88'), metal = M('#c9a227', '#2a2000');
    this.root = new THREE.Group();
    this.raft = new THREE.Group(); this.root.add(this.raft);
    // kütükler (odun)
    this.logs = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 4.4, 7).rotateX(Math.PI / 2), i % 2 ? wood : dark);
      m.position.set(-1.75 + i * 0.5, 0.26, 0); m.castShadow = true; m.receiveShadow = true;
      this.raft.add(m); this.logs.push(m);
    }
    // bağlar (lif)
    this.ropes = [];
    for (const z of [-1.6, 0, 1.6]) { const m = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.1, 0.16), rope); m.position.set(0, 0.5, z); this.raft.add(m); this.ropes.push(m); }
    // ocak taşları (taş)
    this.stones = [];
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), stone); m.position.set(1.1 + Math.cos(a) * 0.38, 0.6, -1.2 + Math.sin(a) * 0.38); m.castShadow = true; this.raft.add(m); this.stones.push(m); }
    // direk ve yelken (lif + cevher)
    this.mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 4.2, 6), dark); this.mast.position.set(0, 2.55, 0.3); this.mast.castShadow = true; this.raft.add(this.mast);
    this.sail = new THREE.Group();
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6, 4, 4), cloth); sl.material.side = THREE.DoubleSide; sl.castShadow = true; this.sail.add(sl);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(2.62, 0.4), stripe); st.material.side = THREE.DoubleSide; st.position.set(0, -0.4, 0.01); this.sail.add(st);
    this.sail.position.set(0, 2.9, 0.4); this.sail.rotation.y = Math.PI / 2; this.raft.add(this.sail);
    this.rings = [];
    for (const y of [1.0, 4.4]) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 5, 10).rotateX(Math.PI / 2), metal); m.position.set(0, y, 0.3); this.raft.add(m); this.rings.push(m); }
    this.rudder = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 1.0), metal); this.rudder.position.set(0, 0.35, -2.45); this.raft.add(this.rudder);
    // tabela ve yön bayrağı (uzaktan görünsün)
    const sign = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.2, 5), dark); post.position.y = 1.1; sign.add(post);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 0.08), wood); board.position.y = 1.9; sign.add(board);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 7, 5), dark); pole.position.set(0.9, 3.5, 0); sign.add(pole);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), stripe); this.flag.material.side = THREE.DoubleSide; this.flag.position.set(1.55, 6.6, 0); sign.add(this.flag);
    sign.position.set(-3.6, 0, 2.2); sign.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.root.add(sign);
    // uzaktan seçilen ışık sütunu
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 60, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
    this.beam.position.set(0, 30, 0); this.root.add(this.beam);
    this.root.position.set(this.base.x, this.base.y, this.base.z);
    this.root.rotation.y = this.ry;
    scene.add(this.root);
    this.state = { wood: 0, fiber: 0, stone: 0, ore: 0 };
    this.sailT = -1; this.t = 0;
    this.set(this.state);
  }

  set(r) {
    this.state = { ...r };
    const f = (k) => Math.min(1, (r[k] || 0) / RAFT_NEED[k]);
    const w = f('wood'), fi = f('fiber'), s = f('stone'), o = f('ore');
    this.logs.forEach((m, i) => { m.visible = w >= (i + 1) / 8 - 0.001; });
    this.ropes.forEach((m, i) => { m.visible = fi >= (i + 1) / 4; });
    this.stones.forEach((m, i) => { m.visible = s >= (i + 1) / 6 - 0.001; });
    this.mast.visible = o >= 0.4 || fi >= 0.5;
    this.sail.visible = fi >= 1;
    this.rings.forEach((m, i) => { m.visible = o >= (i + 1) / 3; });
    this.rudder.visible = o >= 1;
  }

  get done() { return Object.keys(RAFT_NEED).every((k) => (this.state[k] || 0) >= RAFT_NEED[k]); }
  launch() { if (this.sailT < 0) this.sailT = 0; }

  update(dt) {
    this.t += dt;
    this.flag.rotation.y = Math.sin(this.t * 3) * 0.25;
    this.beam.material.opacity = this.done ? 0 : 0.1 + Math.sin(this.t * 2) * 0.04;
    if (this.sailT >= 0) { // denize açıl
      this.sailT += dt;
      const d = Math.min(60, this.sailT * this.sailT * 0.9);
      this.raft.position.set(0, (0.15 - this.base.y) * Math.min(1, this.sailT / 2) + Math.sin(this.t * 2.2) * 0.08, d);
      this.raft.rotation.z = Math.sin(this.t * 1.7) * 0.05;
      this.sail.scale.x = 1 + Math.sin(this.t * 2) * 0.05;
    }
  }
}
