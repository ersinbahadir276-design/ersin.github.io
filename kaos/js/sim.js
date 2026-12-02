// Ev sahibi simülasyonu: kurtlar, zombiler, çiftlik hayvanları, oklar ve savaş. Tek oyunculuda yerelde,
// çok oyunculuda odayı kuranın cihazında çalışır; istemciler yalnızca anlık görüntü (snapshot) alır.
import { HALF } from './world.js';
import { WorldSim } from './simworld.js';
import { DaySim } from './simday.js';

export const MOB_TYPES = ['wolf', 'zombie', 'cow', 'sheep', 'chicken'];
// r: çarpışma yarıçapı, h: boy (ok isabeti için)
export const MOB = {
  wolf: { hp: 40, r: 0.45, h: 0.9 },
  zombie: { hp: 60, r: 0.4, h: 1.85 },
  cow: { hp: 45, r: 0.75, h: 1.45, walk: 1.0, flee: 4.6 },
  sheep: { hp: 30, r: 0.55, h: 1.05, walk: 1.1, flee: 5.2 },
  chicken: { hp: 8, r: 0.25, h: 0.55, walk: 0.9, flee: 4.6 },
};
// Kurtlar yalnızca uzaktaki ormanda yaşar; aynı anda tek kurt saldırır, kamp ateşinden korkar
const WOLF = { walk: 1.6, chase: 5.6, lunge: 8.2, retreat: 4.2, bite: 5, ring: 3.2, detect: 11, leash: 42, safe: 38 };
// Zombiler: geceleri her yerde, gündüz yalnızca köy ve mezarlıkta. Yavaşlar ama kalabalıklar.
const ZOMBIE = { walk: 0.8, chase: 2.4, runner: 3.7, reach: 1.45, dmg: 8, cd: 1.7, detect: 16, nightDetect: 24 };
// el ve balta vuruşları ([yumruk, balta]). chop = ağaç/kayaya verdiği güç
export const ATTACKS = {
  jab: [{ dmg: 9, reach: 1.9, arc: 0.5, knock: 4, lift: 1.5, chop: 1 }, { dmg: 18, reach: 2.2, arc: 0.4, knock: 4.5, lift: 1.5, chop: 2 }],
  heavy: [{ dmg: 18, reach: 2.5, arc: 0.2, knock: 8, lift: 8, chop: 2 }, { dmg: 32, reach: 2.8, arc: 0.2, knock: 8, lift: 8, chop: 4 }],
};
const DROPS = { cow: [['meat', 3]], sheep: [['meat', 2], ['wool', 1]], chicken: [['chicken', 1], ['feather', 1]] };
const HERDS = { cow: 5, sheep: 5, chicken: 6 };

const r2 = (v) => Math.round(v * 100) / 100;
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Sim {
  constructor(world, opts = {}) {
    this.world = world;
    this.t = 0;
    this.players = new Map();
    this.mobs = new Map(); this.mid = 1;
    this.packs = []; this.pid = 1;
    this.herds = []; this.hid = 1;
    this.arrows = new Map(); this.aid = 1;
    this.events = []; // {to: oyuncu id | '*', m: mesaj}
    this.pvp = !!opts.pvp;
    this.respawnT = 0; this.zombieT = 2; this.groanT = 0;
    this.fires = [];
    this.initWorld(opts);
    this.initDay();
    for (let i = 0; i < 2; i++) this.spawnPack();
    // çiftlik hayvanları: tavuklar kaza yerinin yakınında, inek ve koyunlar çayırlarda
    const W = this.world, sp = W.spawn, F = W.zones.farm;
    this.spawnHerd('chicken', sp, 22, 40); this.spawnHerd('chicken', sp, 35, 60); this.spawnHerd('sheep', sp, 45, 75);
    this.spawnHerd('cow', F, 0, 30); this.spawnHerd('cow', F, 20, 50); this.spawnHerd('sheep', F, 10, 40); this.spawnHerd('sheep', F, 25, 55); this.spawnHerd('chicken', F, 0, 30);
    for (const k in HERDS) while (this.herds.filter((h) => h.type === k).length < HERDS[k]) if (!this.spawnHerd(k, null, 0, 0)) break;
    // köyde gündüz de dolaşan birkaç zombi
    const V = W.zones.village;
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; this.spawnZombie(V.x + Math.cos(a) * 12, V.z + Math.sin(a) * 12, false); }
  }

  addPlayer(id, name) { this.players.set(id, { id, name, x: this.world.spawn.x, y: 0, z: this.world.spawn.z, ry: 0, hp: 100, dead: false, crouch: false, swim: false, fx: 0 }); }
  removePlayer(id) {
    const p = this.players.get(id);
    if (p && p.carry) this.release(id, 0, 0);
    if (p && p.carriedBy) this.release(p.carriedBy, 0, 0);
    this.players.delete(id);
    for (const pk of this.packs) if (pk.target === id) pk.target = null;
    for (const m of this.mobs.values()) if (m.target === id) m.target = null;
  }
  setPlayer(id, s) { const p = this.players.get(id); if (p) Object.assign(p, s); }
  emit(to, m) { this.events.push({ to, m }); }

  // oyuncu kamp ateşinin ya da başlangıç kampının yakınında mı (kurtlar oraya gelmez)
  safeAt(x, z) {
    const c = this.world.camp;
    if (Math.hypot(x - c.x, z - c.z) < WOLF.safe) return true;
    for (const f of this.fires) if (Math.hypot(x - f.x, z - f.z) < 12) return true;
    return false;
  }

  newMob(type, x, z, extra) {
    const M = MOB[type], W = this.world;
    const m = {
      id: this.mid++, type, x, z, y: W.heightAt(x, z), ry: Math.random() * 6.28,
      vx: 0, vz: 0, vy: 0, kx: 0, kz: 0, air: false, spd: 0, hp: M.hp, maxHp: M.hp,
      st: 'idle', stT: Math.random() * 3, cd: 0, wx: x, wz: z, atk: 0, hit: 0, howl: 0, dead: false, deadT: 0, spin: 0, target: null, ...extra,
    };
    this.mobs.set(m.id, m);
    return m;
  }

  // --------------------------------------------------------- doğurma
  spawnPack() {
    const W = this.world, sp = W.spawn, F = W.zones.forest;
    for (let tries = 0; tries < 60; tries++) {
      const a = Math.random() * 6.28, r = Math.random() * (tries < 40 ? 55 : 80);
      const x = F.x + Math.cos(a) * r, z = F.z + Math.sin(a) * r;
      const h = W.heightAt(x, z);
      if (h < 1 || h > 16 || W.slopeAt(x, z) > 1.6 || Math.hypot(x, z) > HALF - 25) continue;
      if (Math.hypot(x - sp.x, z - sp.z) < 90 || this.safeAt(x, z)) continue;
      if ([...this.players.values()].some((p) => Math.hypot(p.x - x, p.z - z) < 35)) continue;
      const pack = { id: this.pid++, den: { x, z }, members: [], target: null, alertT: 0, ringA: Math.random() * 6.28, tint: Math.floor(Math.random() * 4) };
      const n = 2 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) pack.members.push(this.newMob('wolf', x + (Math.random() - 0.5) * 4, z + (Math.random() - 0.5) * 4, { pack, slot: i }));
      this.packs.push(pack);
      return pack;
    }
    return null;
  }

  // c verilirse merkezden rMin-rMax arasına, yoksa adanın açık bir çayırına
  spawnHerd(type, c, rMin, rMax) {
    const W = this.world;
    for (let t = 0; t < 50; t++) {
      let x, z;
      if (c) { const a = Math.random() * 6.28, r = rMin + Math.random() * (rMax - rMin); x = c.x + Math.cos(a) * r; z = c.z + Math.sin(a) * r; }
      else { x = (Math.random() * 2 - 1) * HALF * 0.7; z = (Math.random() * 2 - 1) * HALF * 0.7; }
      const h = W.heightAt(x, z);
      if (h < 1.2 || h > 10 || W.slopeAt(x, z) > 1.4 || W.overlaps(x, z, 1)) continue;
      if (Math.hypot(x - W.zones.village.x, z - W.zones.village.z) < 60 || Math.hypot(x - W.zones.forest.x, z - W.zones.forest.z) < 55) continue;
      if (!c && [...this.players.values()].some((p) => Math.hypot(p.x - x, p.z - z) < 60)) continue;
      const herd = { id: this.hid++, type, home: { x, z }, members: [] };
      const n = type === 'cow' ? 3 + Math.floor(Math.random() * 2) : 4 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) herd.members.push(this.newMob(type, x + (Math.random() - 0.5) * 5, z + (Math.random() - 0.5) * 5, { herd, st: 'graze', tint: Math.floor(Math.random() * 3) }));
      this.herds.push(herd);
      return herd;
    }
    return null;
  }

  spawnZombie(x, z, night) {
    return this.newMob('zombie', x, z, { night, st: 'wander', runner: Math.random() < 0.18, burn: 0, tint: Math.floor(Math.random() * 4), home: { x, z } });
  }

  // geceleri oyuncuların çevresinde, ateşlerden uzakta zombi çıkar
  spawnNightZombie() {
    const W = this.world, ps = [...this.players.values()].filter((p) => !p.dead);
    if (!ps.length) return;
    const p = ps[Math.floor(Math.random() * ps.length)];
    for (let t = 0; t < 20; t++) {
      const a = Math.random() * 6.28, d = 38 + Math.random() * 30, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
      const h = W.heightAt(x, z);
      if (h < 0.6 || h > 22 || Math.hypot(x, z) > HALF - 15 || W.overlaps(x, z, 0.5)) continue;
      if (ps.some((q) => Math.hypot(q.x - x, q.z - z) < 30) || this.fires.some((f) => Math.hypot(f.x - x, f.z - z) < 22)) continue;
      const m = this.spawnZombie(x, z, true);
      this.emit('*', { t: 'rise', id: m.id, x: r2(x), z: r2(z) });
      return;
    }
  }

  // gün doğunca gece zombileri yanarak yok olur
  dawn() { for (const m of this.mobs.values()) if (m.type === 'zombie' && m.night && !m.dead) m.burn = 0.5 + Math.random() * 2; }

  // --------------------------------------------------------- savaş
  // Oyuncu saldırısı: konum/yön ev sahibinde doğrulanır, menzildeki her hedef vurulur
  attack(pid, kind, x, z, ry, w) {
    const p = this.players.get(pid);
    const set = ATTACKS[kind];
    if (!set || !p || p.dead) return 0;
    let A = set[w === 1 ? 1 : 0];
    if (p.fx & 1) A = { ...A, dmg: Math.round(A.dmg * 1.8), knock: A.knock * 1.6, lift: A.lift * 1.4, reach: A.reach * 1.5 }; // dev mantarı
    const fx = Math.sin(ry), fz = Math.cos(ry);
    let hits = 0;
    for (const m of this.mobs.values()) {
      if (m.dead) continue;
      const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz);
      if (d > A.reach + MOB[m.type].r || Math.abs(m.y - p.y) > 2.2) continue;
      if (d > 0.6 && (dx * fx + dz * fz) / d < A.arc) continue;
      this.damageMob(m, A, pid, d > 0.01 ? dx / d : fx, d > 0.01 ? dz / d : fz);
      hits++;
    }
    // arkadaşlar: itme ve fırlatma her zaman var (komik kısım), can kaybı sadece oda ayarı açıksa
    for (const q of this.players.values()) {
      if (q.id === pid || q.dead) continue;
      const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz);
      if (d > A.reach + 0.4 || Math.abs(q.y - p.y) > 2) continue;
      if (d > 0.6 && (dx * fx + dz * fz) / d < A.arc) continue;
      const ux = d > 0.01 ? dx / d : fx, uz = d > 0.01 ? dz / d : fz;
      this.emit(q.id, { t: 'dmg', amt: this.pvp ? Math.round(A.dmg * 0.6) : 0, kx: r2(ux * A.knock / 6), kz: r2(uz * A.knock / 6), lift: A.lift * 0.9, src: 'p:' + (p.name || 'oyuncu') });
      this.emit('*', { t: 'phit', id: q.id, by: pid, x: r2(q.x), y: r2(q.y), z: r2(q.z), big: A.lift > 3 ? 1 : 0 });
      hits++;
    }
    hits += this.attackWorld(pid, A, kind, x, z, ry, p);
    return hits;
  }

  damageMob(m, A, pid, ux, uz, head) {
    m.hp -= A.dmg; m.hit++;
    const heavy = m.type === 'cow' ? 0.45 : m.type === 'zombie' ? 0.8 : 1;
    m.kx = ux * A.knock * heavy; m.kz = uz * A.knock * heavy;
    if (A.lift > 3) { m.vy = A.lift * heavy; m.air = true; m.spin = (Math.random() < 0.5 ? -1 : 1) * 9; m.st = 'launched'; }
    this.emit('*', { t: 'mhit', id: m.id, dmg: A.dmg, by: pid, x: r2(m.x), y: r2(m.y + MOB[m.type].h * 0.6), z: r2(m.z), head: head ? 1 : 0, kind: m.type });
    if (m.type === 'wolf') {
      const pack = m.pack;
      if (!pack.target && this.players.has(pid)) { pack.target = pid; pack.alertT = 0; for (const o of pack.members) if (!o.dead && o.st !== 'launched') o.st = 'chase'; }
    } else if (m.type === 'zombie') { if (this.players.has(pid)) m.target = pid; }
    else { // hayvanlar: vurulan ve sürüsü kaçar
      for (const o of m.herd.members) if (!o.dead) { o.fleeX = m.x - ux * 3; o.fleeZ = m.z - uz * 3; if (o.st !== 'launched') o.st = 'flee'; o.stT = 4 + Math.random() * 2; }
      m.fleeX = m.x - ux * 3; m.fleeZ = m.z - uz * 3; m.stT = 5;
    }
    if (m.hp <= 0) this.killMob(m, pid);
    else if (m.type === 'wolf' && m.hp < m.maxHp * 0.25 && m.st !== 'launched') { m.st = 'flee'; m.stT = 5; }
  }

  killMob(m, by) {
    m.dead = true; m.hp = 0; m.deadT = 0; m.st = 'dead';
    this.emit('*', { t: 'mdie', id: m.id, by, type: m.type });
    const drops = DROPS[m.type];
    if (drops) for (const [k, n] of drops) this.dropItems(k, m.x, m.z, n, 0.3, 1.3);
    if (m.type === 'zombie' && !m.burnKill && Math.random() < 0.45) this.dropItems('arrows', m.x, m.z, 1, 0.2, 1);
    if (m.type === 'wolf' && Math.random() < 0.6) this.dropItems('meat', m.x, m.z, 1, 0.2, 1);
  }

  // --------------------------------------------------------- ok ve yay
  shoot(pid, m) {
    const p = this.players.get(pid);
    if (!p || p.dead) return;
    const x = +m.x, y = +m.y, z = +m.z;
    let dx = +m.dx, dy = +m.dy, dz = +m.dz;
    if (![x, y, z, dx, dy, dz].every(isFinite) || Math.hypot(x - p.x, z - p.z) > 3.5) return;
    const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
    const pw = Math.max(0.15, Math.min(1, +m.pw || 0)), sp = 14 + 34 * pw;
    const a = { id: this.aid++, x, y, z, vx: dx * sp, vy: dy * sp, vz: dz * sp, by: pid, t: 0, pw };
    this.arrows.set(a.id, a);
    this.emit('*', { t: 'arrow', id: a.id, x: r2(x), y: r2(y), z: r2(z), vx: r2(a.vx), vy: r2(a.vy), vz: r2(a.vz), by: pid });
  }

  updateArrows(dt) {
    const W = this.world, G = 11;
    for (const a of [...this.arrows.values()]) {
      a.t += dt;
      const steps = 3, h = dt / steps;
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        a.vy -= G * h;
        a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
        // yaratıklar
        for (const m of this.mobs.values()) {
          if (m.dead) continue;
          const M = MOB[m.type], dx = a.x - m.x, dz = a.z - m.z;
          if (dx * dx + dz * dz > (M.r + 0.25) * (M.r + 0.25) || a.y < m.y - 0.1 || a.y > m.y + M.h + 0.1) continue;
          const sp = Math.hypot(a.vx, a.vy, a.vz), head = m.type === 'zombie' && a.y > m.y + 1.45;
          const dmg = Math.round((12 + 30 * Math.min(1, sp / 48)) * (head ? 1.8 : 1));
          const ux = a.vx / (Math.hypot(a.vx, a.vz) || 1), uz = a.vz / (Math.hypot(a.vx, a.vz) || 1);
          this.damageMob(m, { dmg, knock: 3, lift: 0 }, a.by, ux, uz, head);
          this.emit('*', { t: 'ahit', id: a.id, x: r2(a.x), y: r2(a.y), z: r2(a.z), mob: m.id });
          done = true; break;
        }
        if (done) break;
        // arkadaşlar (yalnızca dost ateşi açıksa)
        if (this.pvp) for (const q of this.players.values()) {
          if (q.id === a.by || q.dead || Math.hypot(a.x - q.x, a.z - q.z) > 0.45 || a.y < q.y || a.y > q.y + 1.8) continue;
          this.emit(q.id, { t: 'dmg', amt: Math.round(10 + 15 * a.pw), kx: r2(a.vx / 40), kz: r2(a.vz / 40), lift: 0, src: 'p:ok' });
          this.emit('*', { t: 'ahit', id: a.id, x: r2(a.x), y: r2(a.y), z: r2(a.z) });
          done = true; break;
        }
        if (done) break;
        // varil ve sandıklar
        for (const o of this.props.values()) {
          if (o.carriedBy || Math.hypot(a.x - o.x, a.z - o.z) > 0.55 || a.y < o.y || a.y > o.y + 1) continue;
          o.hp -= 15; o.by = a.by; o.vx += a.vx * 0.05; o.vz += a.vz * 0.05;
          this.emit('*', { t: 'ohit', id: o.id, x: r2(o.x), y: r2(o.y), z: r2(o.z) });
          if (o.hp <= 0 || o.k === 'barrel') this.breakProp(o, a.by);
          this.emit('*', { t: 'ahit', id: a.id, x: r2(a.x), y: r2(a.y), z: r2(a.z) });
          done = true; break;
        }
        if (done) break;
        // ağaç, duvar, kaya ve zemin: saplanır; yere saplanan ok geri toplanabilir
        const gh = W.heightAt(a.x, a.z);
        const c = W.collide(a.x, a.z, 0.05, a.y - 0.8);
        if (a.y <= gh || Math.abs(c.x - a.x) + Math.abs(c.z - a.z) > 0.001 || this.surface(a.x, a.z, a.y + 0.05) >= a.y) {
          this.emit('*', { t: 'ahit', id: a.id, x: r2(a.x), y: r2(Math.max(a.y, gh)), z: r2(a.z), stick: 1 });
          if (a.y <= gh + 0.05 && Math.random() < 0.85) this.addItem('arrow', a.x, a.z);
          done = true;
        }
      }
      if (done || a.t > 6 || Math.hypot(a.x, a.z) > HALF) this.arrows.delete(a.id);
    }
  }

  // --------------------------------------------------------- yapay zekâ
  update(dt) {
    this.t += dt;
    const W = this.world;
    const alive = [...this.players.values()].filter((p) => !p.dead);
    this.fires = [...this.structs.values()].filter((s) => s.k === 'fire');

    for (const pack of this.packs) {
      const live = pack.members.filter((m) => !m.dead);
      if (!live.length) continue;
      pack.ringA += dt * 0.35;
      let tgt = pack.target ? this.players.get(pack.target) : null;
      if (tgt && (tgt.dead || this.safeAt(tgt.x, tgt.z) || Math.hypot(tgt.x - pack.den.x, tgt.z - pack.den.z) > WOLF.leash || live.every((m) => Math.hypot(m.x - tgt.x, m.z - tgt.z) > 30))) {
        pack.target = null; tgt = null;
        for (const m of live) if (m.st !== 'launched' && m.st !== 'flee') { m.st = 'home'; m.stT = 0; }
      }
      if (!tgt) {
        let best = null, bd = 1e9;
        for (const p of alive) {
          if (p.swim || this.safeAt(p.x, p.z) || Math.hypot(p.x - pack.den.x, p.z - pack.den.z) > WOLF.leash - 5) continue;
          const r = WOLF.detect * (p.crouch ? 0.5 : 1) * (this.isNight() ? 1.45 : 1);
          for (const m of live) { const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < r && d < bd) { bd = d; best = p; } }
        }
        if (best) {
          pack.target = best.id; tgt = best; pack.alertT = 0.9;
          const leader = live[0]; leader.howl++;
          this.emit('*', { t: 'howl', id: leader.id, x: r2(leader.x), z: r2(leader.z) });
          for (const m of live) if (m.st !== 'launched') { m.st = 'alert'; m.stT = 0.9; }
        }
      }
      pack.attackers = live.filter((m) => m.st === 'lunge').length;
      pack.liveN = live.length;
    }

    for (const m of [...this.mobs.values()]) {
      if (m.type === 'wolf') this.updateWolf(m, dt, W);
      else if (m.type === 'zombie') this.updateZombie(m, dt, W, alive);
      else this.updateAnimal(m, dt, W, alive);
    }
    this.updateArrows(dt);
    this.updateWorld(dt);
    this.updateDay(dt);

    // birbirlerinin içine girmesinler
    const list = [...this.mobs.values()].filter((m) => !m.dead);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], dx = b.x - a.x, dz = b.z - a.z, mr = MOB[a.type].r + MOB[b.type].r, d2 = dx * dx + dz * dz;
      if (d2 < mr * mr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (mr - d) * 0.5; a.x -= (dx / d) * k; a.z -= (dz / d) * k; b.x += (dx / d) * k; b.z += (dz / d) * k; }
    }

    // gece zombi sayısı oyuncu sayısıyla artar
    const night = this.isNight();
    this.zombieT -= dt;
    if (this.zombieT <= 0) {
      this.zombieT = 2.5;
      const nz = [...this.mobs.values()].filter((m) => m.type === 'zombie' && m.night && !m.dead).length;
      const want = night ? Math.min(16, 4 + 3 * alive.length + Math.min(4, this.day - 1)) : 0;
      if (nz < want) this.spawnNightZombie();
      const vz = [...this.mobs.values()].filter((m) => m.type === 'zombie' && !m.night && !m.dead).length;
      if (vz < 3) { const V = W.zones.village, a = Math.random() * 6.28; if (!alive.some((p) => Math.hypot(p.x - V.x, p.z - V.z) < 40)) this.spawnZombie(V.x + Math.cos(a) * 14, V.z + Math.sin(a) * 14, false); }
    }

    // ölenler temizlenir, sürüler yeniden gelir
    this.respawnT -= dt;
    if (this.respawnT <= 0) {
      this.respawnT = 20;
      for (const m of [...this.mobs.values()]) if (m.dead && m.deadT > 12) this.mobs.delete(m.id);
      this.packs = this.packs.filter((p) => p.members.some((m) => this.mobs.has(m.id)));
      this.herds = this.herds.filter((h) => h.members.some((m) => this.mobs.has(m.id)));
      if (this.packs.length < (night ? 3 : 2)) this.spawnPack();
      for (const k in HERDS) if (this.herds.filter((h) => h.type === k).length < HERDS[k]) this.spawnHerd(k, null, 0, 0);
    }
  }

  // ateş kaçışı: r metre içindeyse dışarı doğru it
  fireAvoid(m, r, mv) {
    for (const f of this.fires) {
      const dx = m.x - f.x, dz = m.z - f.z, d = Math.hypot(dx, dz);
      if (d < r && d > 0.01) { const k = (r - d) / r; mv.x = mv.x * (1 - k) + (dx / d) * k * 1.5; mv.z = mv.z * (1 - k) + (dz / d) * k * 1.5; mv.s = Math.max(mv.s, 2.5); }
    }
  }

  updateZombie(m, dt, W, alive) {
    if (m.dead) { m.deadT += dt; this.physics(m, dt, W, 0, 0, 0); return; }
    if (m.burn > 0) { m.burn -= dt; if (m.burn <= 0) { m.burnKill = true; m.burning = true; } }
    if (m.burning) { m.hp -= 14 * dt; if (m.hp <= 0) { this.killMob(m, null); return; } }
    m.cd -= dt; m.stT -= dt;
    let tgt = m.target ? this.players.get(m.target) : null;
    if (tgt && (tgt.dead || Math.hypot(tgt.x - m.x, tgt.z - m.z) > 42 || (!m.night && Math.hypot(tgt.x - m.home.x, tgt.z - m.home.z) > 70))) { tgt = null; m.target = null; }
    if (!tgt) {
      const R = this.isNight() ? ZOMBIE.nightDetect : ZOMBIE.detect;
      let bd = 1e9;
      for (const p of alive) { if (p.swim) continue; const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < R * (p.crouch ? 0.55 : 1) && d < bd) { bd = d; tgt = p; } }
      if (tgt) { m.target = tgt.id; m.howl++; this.emit('*', { t: 'groan', id: m.id }); }
    }
    const mv = { x: 0, z: 0, s: 0 };
    let face = null;
    if (m.st === 'launched') { if (!m.air) { m.st = 'wander'; m.spin = 0; m.stT = 0.6; } }
    else if (tgt) {
      const dx = tgt.x - m.x, dz = tgt.z - m.z, d = Math.hypot(dx, dz) || 0.01;
      face = Math.atan2(dx, dz);
      if (d < ZOMBIE.reach && Math.abs(tgt.y - m.y) < 1.7) {
        if (m.cd <= 0) {
          m.cd = ZOMBIE.cd; m.atk++;
          this.emit(tgt.id, { t: 'dmg', amt: ZOMBIE.dmg, kx: r2((dx / d) * 0.7), kz: r2((dz / d) * 0.7), lift: 0, src: 'zombie' });
          this.emit('*', { t: 'zbite', id: m.id });
        }
      } else { mv.x = dx / d; mv.z = dz / d; mv.s = (m.runner && this.isNight() ? ZOMBIE.runner : ZOMBIE.chase) * (m.burning ? 1.3 : 1); }
      this.groanT -= dt;
      if (this.groanT <= 0 && Math.random() < dt * 0.5) { this.groanT = 1.5; this.emit('*', { t: 'groan', id: m.id }); }
    } else {
      if (m.stT <= 0) {
        // gece zombileri oyuncuların kokusunu alır: yavaşça en yakın oyuncuya doğru sürüklenir
        let c = m.night ? m : m.home, bd = 130;
        if (m.night) for (const p of alive) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < bd) { bd = d; c = p; } }
        const a = Math.random() * 6.28, r = c === m || c === m.home ? 3 + Math.random() * 12 : 4 + Math.random() * 8;
        m.wx = c.x + Math.cos(a) * r; m.wz = c.z + Math.sin(a) * r; m.stT = 5 + Math.random() * 6;
      }
      const dx = m.wx - m.x, dz = m.wz - m.z, d = Math.hypot(dx, dz);
      if (d > 0.8) { mv.x = dx / d; mv.z = dz / d; mv.s = ZOMBIE.walk; }
    }
    this.fireAvoid(m, 6, mv);
    const c = this.physics(m, dt, W, mv.x, mv.z, mv.s);
    if (c && c.sid && tgt) { const s = this.structs.get(c.sid); if (s && s.k !== 'fire') { this.damageStruct(s, 18 * dt); if (Math.random() < dt) this.emit('*', { t: 'zbash', id: m.id }); } }
    if (face !== null) m.ry = lerpAngle(m.ry, face, Math.min(1, dt * 6));
    else if (m.spd > 0.3) m.ry = lerpAngle(m.ry, Math.atan2(m.vx, m.vz), Math.min(1, dt * 5));
  }

  updateAnimal(m, dt, W, alive) {
    if (m.dead) { m.deadT += dt; this.physics(m, dt, W, 0, 0, 0); return; }
    const M = MOB[m.type], H = m.herd.home;
    m.stT -= dt;
    // tavuklar yaklaşan oyuncudan kaçar; inek ve koyun yalnızca vurulunca ya da çarpılınca
    if (m.st !== 'flee' && m.st !== 'launched') for (const p of alive) {
      const d = Math.hypot(p.x - m.x, p.z - m.z);
      if ((m.type === 'chicken' && d < 3.2) || d < 1.6) { m.st = 'flee'; m.fleeX = p.x; m.fleeZ = p.z; m.stT = 2.5 + Math.random() * 1.5; break; }
    }
    let mx = 0, mz = 0, speed = 0;
    if (m.st === 'launched') { if (!m.air) { m.st = 'flee'; m.stT = 3; m.spin = 0; } }
    else if (m.st === 'flee') {
      const dx = m.x - m.fleeX, dz = m.z - m.fleeZ, d = Math.hypot(dx, dz) || 1;
      mx = dx / d + Math.sin(this.t * 3 + m.id) * 0.35; mz = dz / d + Math.cos(this.t * 2.6 + m.id) * 0.35; speed = M.flee;
      if (m.stT <= 0) { m.st = 'graze'; m.stT = 2 + Math.random() * 3; }
    } else if (m.st === 'wander') {
      const dx = m.wx - m.x, dz = m.wz - m.z, d = Math.hypot(dx, dz);
      if (d < 0.6 || m.stT <= 0) { m.st = 'graze'; m.stT = 3 + Math.random() * 6; } else { mx = dx / d; mz = dz / d; speed = M.walk; }
    } else if (m.stT <= 0) { // otla, ara sıra sürünün yakınında dolaş
      const a = Math.random() * 6.28, r = 2 + Math.random() * 10;
      m.wx = H.x + Math.cos(a) * r; m.wz = H.z + Math.sin(a) * r; m.st = 'wander'; m.stT = 9;
    }
    const mv = { x: mx, z: mz, s: speed };
    this.fireAvoid(m, 4, mv);
    this.physics(m, dt, W, mv.x, mv.z, mv.s);
    if (m.spd > 0.3) m.ry = lerpAngle(m.ry, Math.atan2(m.vx, m.vz), Math.min(1, dt * 6));
  }

  updateWolf(m, dt, W) {
    if (m.dead) { m.deadT += dt; m.spd = 0; this.physics(m, dt, W, 0, 0, 0); return; }
    m.cd -= dt; m.stT -= dt;
    const pack = m.pack;
    const tgt = pack.target ? this.players.get(pack.target) : null;
    let mx = 0, mz = 0, speed = 0, face = null;

    switch (m.st) {
      case 'launched':
        if (!m.air) { m.st = tgt ? 'chase' : 'idle'; m.stT = 0.7; m.spin = 0; }
        break;
      case 'alert':
        if (tgt) face = Math.atan2(tgt.x - m.x, tgt.z - m.z);
        if (m.stT <= 0) m.st = tgt ? 'chase' : 'idle';
        break;
      case 'flee':
        if (tgt) { const dx = m.x - tgt.x, dz = m.z - tgt.z, d = Math.hypot(dx, dz) || 1; mx = dx / d; mz = dz / d; speed = WOLF.chase * 0.9; }
        if (m.stT <= 0) { m.st = 'home'; }
        break;
      case 'home': {
        const dx = pack.den.x - m.x, dz = pack.den.z - m.z, d = Math.hypot(dx, dz);
        if (d < 4) { m.st = 'idle'; m.stT = 2; m.hp = Math.min(m.maxHp, m.hp + 10); }
        else { mx = dx / d; mz = dz / d; speed = WOLF.walk * 1.8; }
        if (tgt) m.st = 'chase';
        break;
      }
      case 'chase': case 'circle': case 'retreat': case 'lunge': {
        if (!tgt) { m.st = 'home'; break; }
        const dx = tgt.x - m.x, dz = tgt.z - m.z, d = Math.hypot(dx, dz) || 0.01;
        if (m.st === 'lunge') {
          mx = dx / d; mz = dz / d; speed = WOLF.lunge; face = Math.atan2(dx, dz);
          if (Math.abs(tgt.y - m.y) > 1.6) { m.st = 'circle'; m.cd = 1; }
          else if (d < 1.25) {
            m.atk++; m.cd = 3.2 + Math.random() * 1.6; m.st = 'retreat'; m.stT = 0.9;
            this.emit(tgt.id, { t: 'dmg', amt: WOLF.bite, kx: r2(dx / d), kz: r2(dz / d), lift: 0, src: 'wolf' });
            this.emit('*', { t: 'bite', id: m.id });
          } else if (m.stT <= 0) { m.st = 'circle'; m.cd = 1; }
          break;
        }
        if (m.st === 'retreat') {
          mx = -dx / d; mz = -dz / d; speed = WOLF.retreat; face = Math.atan2(dx, dz);
          if (m.stT <= 0) m.st = 'circle';
          break;
        }
        const a = pack.ringA + (m.slot / Math.max(1, pack.liveN)) * Math.PI * 2;
        const gx = tgt.x + Math.cos(a) * WOLF.ring, gz = tgt.z + Math.sin(a) * WOLF.ring;
        const ex = gx - m.x, ez = gz - m.z, ed = Math.hypot(ex, ez);
        if (d > WOLF.ring + 4) { mx = dx / d; mz = dz / d; speed = WOLF.chase; m.st = 'chase'; }
        else {
          m.st = 'circle';
          if (ed > 0.4) { mx = ex / ed; mz = ez / ed; speed = Math.min(WOLF.chase, 1.5 + ed * 2); }
          face = Math.atan2(dx, dz);
          if (m.cd <= 0 && pack.attackers < 1 && !tgt.swim && Math.abs(tgt.y - m.y) < 1.6) { m.st = 'lunge'; m.stT = 1.2; pack.attackers++; }
        }
        break;
      }
      default: {
        if (tgt) { m.st = 'chase'; break; }
        if (m.stT <= 0) {
          if (Math.random() < 0.5) { m.st = 'idle'; m.stT = 2 + Math.random() * 4; }
          else { const a = Math.random() * 6.28, r = 3 + Math.random() * 10; m.wx = pack.den.x + Math.cos(a) * r; m.wz = pack.den.z + Math.sin(a) * r; m.st = 'wander'; m.stT = 8; }
        }
        if (m.st === 'wander') {
          const dx = m.wx - m.x, dz = m.wz - m.z, d = Math.hypot(dx, dz);
          if (d < 0.8) { m.st = 'idle'; m.stT = 2 + Math.random() * 3; } else { mx = dx / d; mz = dz / d; speed = WOLF.walk; }
        }
      }
    }
    const mv = { x: mx, z: mz, s: speed };
    this.fireAvoid(m, 10, mv);
    this.physics(m, dt, W, mv.x, mv.z, mv.s);
    if (face !== null) m.ry = lerpAngle(m.ry, face, Math.min(1, dt * 10));
    else if (m.spd > 0.3) m.ry = lerpAngle(m.ry, Math.atan2(m.vx, m.vz), Math.min(1, dt * 8));
  }

  physics(m, dt, W, mx, mz, speed) {
    const acc = m.air ? 0.5 : 9, R = MOB[m.type].r;
    m.vx += (mx * speed - m.vx) * Math.min(1, acc * dt);
    m.vz += (mz * speed - m.vz) * Math.min(1, acc * dt);
    let nx = m.x + (m.vx + m.kx) * dt, nz = m.z + (m.vz + m.kz) * dt;
    const kd = Math.max(0, 1 - dt * (m.air ? 0.8 : 6)); m.kx *= kd; m.kz *= kd;
    if (W.heightAt(nx, nz) < -0.4 || Math.hypot(nx, nz) > HALF - 8) { nx = m.x; nz = m.z; m.vx *= -0.3; m.vz *= -0.3; if (m.st === 'wander') m.stT = 0; }
    const c = W.collide(nx, nz, R, m.y);
    nx = c.x; nz = c.z;
    m.spd = Math.hypot(nx - m.x, nz - m.z) / Math.max(dt, 1e-4);
    m.x = nx; m.z = nz;
    const gh = Math.max(W.heightAt(m.x, m.z), this.surface(m.x, m.z, m.y + 0.5), -0.4);
    if (m.air) {
      m.vy -= 20 * dt; m.y += m.vy * dt;
      if (m.y <= gh) { m.y = gh; m.vy = 0; m.air = false; if (!m.dead) this.emit('*', { t: 'thud', id: m.id }); }
    } else m.y = gh;
    return c;
  }

  // --------------------------------------------------------- ağ için anlık görüntü
  // [id, tip, x, y, z, ry, hız, durumBitleri, can%, saldırıSayacı, hasarSayacı, ulumaSayacı, renk]
  snapshot(cx, cz, radius = 150) {
    const out = [];
    for (const m of this.mobs.values()) {
      if (cx !== undefined && Math.hypot(m.x - cx, m.z - cz) > radius) continue;
      const fl = (m.dead ? 1 : 0) | (m.air ? 2 : 0) | (m.st === 'alert' ? 4 : 0) | (m.st === 'lunge' || m.st === 'flee' ? 8 : 0) | (m.burning ? 16 : 0) | (m.st === 'graze' ? 32 : 0) | (m.target ? 64 : 0);
      out.push([m.id, MOB_TYPES.indexOf(m.type), r2(m.x), r2(m.y), r2(m.z), r2(m.ry), r2(m.spd), fl, Math.round((100 * m.hp) / m.maxHp), m.atk, m.hit, m.howl, m.pack ? m.pack.tint : m.tint || 0]);
    }
    return out;
  }
}

Object.assign(Sim.prototype, WorldSim, DaySim);
