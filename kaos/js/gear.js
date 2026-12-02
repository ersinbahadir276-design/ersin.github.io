// Aletler: balta, yay ve ok modelleri; karakterin elinde taşıma ve yay çekme/zombi kol pozu.
import * as THREE from 'three';

const M = (c, e) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: e || '#000000' });
const MATS = { wood: M('#8a5a2b'), dark: M('#5a3a1c'), steel: M('#b9c1c9', '#151a1f'), edge: M('#eef2f5', '#1a1a1a'), string: new THREE.LineBasicMaterial({ color: '#f2ead6' }), feather: M('#ff6b35'), tip: M('#7d858c') };
export const ITEMS = ['fist', 'axe', 'bow'];

// Balta: sap +y boyunca, ağız +z'ye bakar; orijin tutma noktası
export function makeAxe() {
  const g = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.78, 6), MATS.wood); h.position.y = 0.22; g.add(h);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.2), MATS.steel); head.position.set(0, 0.55, 0.07); g.add(head);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.05), MATS.edge); edge.position.set(0, 0.55, 0.18); g.add(edge);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.06), MATS.steel); back.position.set(0, 0.55, -0.05); g.add(back);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Ok: +z ileri, orijin gezde (kirişe takılan uç)
export function makeArrow() {
  const g = new THREE.Group();
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.78, 5).rotateX(Math.PI / 2), MATS.wood); s.position.z = 0.39; g.add(s);
  const t = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 5).rotateX(Math.PI / 2), MATS.tip); t.position.z = 0.8; g.add(t);
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.035, 0.11), MATS.feather); f.position.z = 0.07; f.rotation.z = (i / 3) * Math.PI * 2; f.translateY(0.016); g.add(f); }
  return g;
}

// Yay: tutma yeri orijinde, ok +z'ye uçar; setDraw(0..1) kirişi ve takılı oku geri çeker
export function makeBow() {
  const g = new THREE.Group(), R = 0.6;
  const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.018, 4, 16, 2.0).rotateZ(-1.0).translate(-R, 0, 0).rotateY(-Math.PI / 2), MATS.dark); arc.castShadow = true; g.add(arc);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.14, 6), MATS.wood); g.add(grip);
  const tipY = R * Math.sin(1.0), tipZ = -R * (1 - Math.cos(1.0));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const str = new THREE.Line(geo, MATS.string); g.add(str);
  const arrow = makeArrow(); g.add(arrow); arrow.visible = false;
  g.userData = { arrow, setDraw(d, loaded) {
    const z = tipZ - d * 0.5, p = geo.attributes.position.array;
    p.set([0, tipY, tipZ, 0.0, 0, z, 0, -tipY, tipZ]); geo.attributes.position.needsUpdate = true;
    arrow.visible = !!loaded; arrow.position.set(0.012, 0, z);
  } };
  g.userData.setDraw(0, false);
  return g;
}

// Karakterin ellerine balta ve yay takar. Kemiğin +y ekseni parmaklara doğru.
export function attachGear(ch) {
  const hr = ch.bones['DEF-handR'], hl = ch.bones['DEF-handL'];
  const axe = makeAxe(), bow = makeBow();
  axe.position.set(0, 0.08, 0.02); axe.rotation.set(Math.PI / 2, 0, 0);
  bow.position.set(0, 0.08, 0.0); bow.rotation.set(-Math.PI / 2, 0, 0);
  if (hr) hr.add(axe);
  if (hl) hl.add(bow);
  axe.visible = bow.visible = false;
  ch.gear = { axe, bow, item: 0 };
  return ch.gear;
}
export function showGear(ch, item, draw = 0, loaded = false) {
  const g = ch.gear; if (!g) return;
  g.axe.visible = item === 1; g.bow.visible = item === 2;
  if (item === 2) g.bow.userData.setDraw(draw, loaded);
  g.item = item;
}

// ---------------------------------------------------------------- kemik yönlendirme (kol pozları)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion();
// bone -> child doğrultusunu dünya uzayında dir'e çevir (w: karışım)
export function pointBone(bone, child, dir, w = 1) {
  if (!bone || !child || !bone.parent) return;
  bone.getWorldPosition(_a); child.getWorldPosition(_b);
  const cur = _b.sub(_a); if (cur.lengthSq() < 1e-8) return; cur.normalize();
  _q.setFromUnitVectors(cur, dir);
  bone.getWorldQuaternion(_qw); _qw.premultiply(_q);
  bone.parent.getWorldQuaternion(_qp); _qp.invert().multiply(_qw);
  bone.quaternion.slerp(_qp, w);
  bone.updateMatrixWorld(true);
}
const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _t = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();

// Yay pozu: sol kol nişan yönüne uzanır, sağ el kirişi yanağa çeker. yaw/pitch dünya açıları.
export function bowPose(ch, yaw, pitch, draw, w = 1) {
  const B = ch.bones;
  const cp = Math.cos(pitch);
  _d.set(Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp).normalize();
  _r.set(-Math.cos(yaw), 0, Math.sin(yaw)); // karakterin sağı
  if (B['DEF-spine003']) { /* gövde düz kalır */ }
  _f.copy(_d).addScaledVector(_r, 0.12).normalize();
  pointBone(B['DEF-upper_armL'], B['DEF-forearmL'], _f, w);
  pointBone(B['DEF-forearmL'], B['DEF-handL'], _f, w);
  // sağ dirsek yana ve geriye açılır, el kirişle birlikte geri gelir
  _e.copy(_r).multiplyScalar(0.55).addScaledVector(_d, 0.9 - 1.3 * draw).normalize();
  pointBone(B['DEF-upper_armR'], B['DEF-forearmR'], _e, w);
  const head = B['DEF-head'], hand = B['DEF-handL'], fr = B['DEF-forearmR'];
  if (head && hand && fr) {
    head.getWorldPosition(_t); hand.getWorldPosition(_a);
    // hedef: sol el ile çene arasında, çekiş arttıkça çeneye yaklaşır
    _t.y -= 0.12; _t.lerp(_a, 0.85 - 0.75 * draw);
    fr.getWorldPosition(_b); _t.sub(_b).normalize();
    pointBone(fr, B['DEF-handR'], _t, w);
  }
}

// Zombi pozu: iki kol öne uzanmış, hafif sallanır
export function zombieArms(ch, yaw, t, w = 1) {
  const B = ch.bones;
  _d.set(Math.sin(yaw), -0.12, Math.cos(yaw)).normalize();
  _r.set(-Math.cos(yaw), 0, Math.sin(yaw));
  for (const [s, side] of [['L', -1], ['R', 1]]) {
    _f.copy(_d).addScaledVector(_r, side * 0.08).setY(-0.12 + Math.sin(t * 2.3 + side) * 0.08).normalize();
    pointBone(B['DEF-upper_arm' + s], B['DEF-forearm' + s], _f, w);
    _f.y -= 0.05;
    pointBone(B['DEF-forearm' + s], B['DEF-hand' + s], _f.normalize(), w);
  }
}
