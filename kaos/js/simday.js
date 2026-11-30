// Ev sahibi simülasyonu: gün-gece döngüsü ve rastgele olaylar (ganimet, fırtına, mantar yağmuru).
import { HALF } from './world.js';

const r2 = (v) => Math.round(v * 100) / 100;
export const HOUR_SEC = 25; // bir oyun saati 25 sn -> bir gün 10 dakika (gece ~3.5 dk)
const EVENTS = ['meteor', 'chest', 'storm', 'supply', 'shrooms'];
export const EVENT_TEXT = {
  meteor: ['METEOR!', 'Uzağa bir göktaşı düştü — içinde cevher var!'],
  chest: ['GİZEMLİ SANDIK', 'Adada parlayan bir sandık belirdi!'],
  storm: ['FIRTINA', 'Yıldırımlar düşüyor, ağaçların altına kaçın!'],
  supply: ['ERZAK PAKETİ', 'Bir uçak yiyecek ve ok sandığı attı!'],
  shrooms: ['MANTAR YAĞMURU', 'Etrafta kırmızı mantarlar bitti… ye bakalım ne olacak!'],
};

export const DaySim = {
  initDay() {
    this.hour = 8; this.day = 1;
    this.storm = 0; this.boltT = 0;
    this.eventT = 120; this.pending = [];
  },

  isNight() { return this.hour >= 20 || this.hour < 5.5; },

  // Patlama (meteor, yıldırım): varil patlamasıyla aynı etkiler
  blast(x, z, R, power) {
    const y = this.world.heightAt(x, z);
    this.explode({ id: -1, x, y, z, by: null, R, power });
  },

  startEvent(k) {
    const ps = [...this.players.values()].filter((p) => !p.dead);
    if (!ps.length) return;
    const ref = ps[Math.floor(Math.random() * ps.length)];
    const near = (min, max) => { for (let t = 0; t < 30; t++) { const a = Math.random() * 6.28, d = min + Math.random() * (max - min); const x = ref.x + Math.cos(a) * d, z = ref.z + Math.sin(a) * d; if (Math.hypot(x, z) < HALF - 20 && this.world.heightAt(x, z) > 0.8) return { x, z }; } return { x: ref.x + 10, z: ref.z }; };
    let extra = {};
    if (k === 'meteor') { // oyunculardan uzağa düşer, kırılan kayalardan cevher çıkar
      const pt = near(35, 55); extra = pt;
      this.pending.push({ at: this.t + 2.6, fn: () => { this.blast(pt.x, pt.z, 6, 1); for (let i = 0; i < 3; i++) { const o = this.spawnProp('crate', pt.x + (Math.random() - 0.5) * 3, pt.z + (Math.random() - 0.5) * 3); o.loot = { stone: 5, ore: 2 }; o.gold = 2; } } });
    } else if (k === 'chest') {
      const pt = near(30, 55); const o = this.spawnProp('crate', pt.x, pt.z); o.gold = 1; o.hp = 40; o.loot = { wood: 12, stone: 8, fiber: 8, ore: 3, arrow: 8 }; extra = pt;
    } else if (k === 'supply') {
      const pt = near(12, 25); const o = this.spawnProp('crate', pt.x, pt.z, this.world.heightAt(pt.x, pt.z) + 35); o.gold = 1; o.hp = 30; o.vy = -1; o.loot = { steak: 2, apple: 3, berry: 4, arrow: 10 }; extra = pt;
    } else if (k === 'storm') { this.storm = 40; this.boltT = 3; }
    else if (k === 'shrooms') {
      for (let i = 0; i < 7; i++) { const pt = near(5, 18); this.addItem('redshroom', pt.x, pt.z); }
      for (let i = 0; i < 5; i++) { const pt = near(5, 18); this.addItem('mushroom', pt.x, pt.z); }
      extra = { x: ref.x, z: ref.z };
    }
    this.emit('*', { t: 'event', k, ...extra, ...(k === 'storm' ? { dur: 40 } : {}) });
  },

  updateDay(dt) {
    const prev = this.hour;
    this.hour += dt / HOUR_SEC; if (this.hour >= 24) this.hour -= 24;
    if (prev < 6 && this.hour >= 6) { this.day++; this.emit('*', { t: 'daybreak', day: this.day }); this.dawn(); }
    if (prev < 20 && this.hour >= 20) this.emit('*', { t: 'nightfall' });
    for (let i = this.pending.length - 1; i >= 0; i--) if (this.t >= this.pending[i].at) { const f = this.pending[i].fn; this.pending.splice(i, 1); f(); }
    if (this.storm > 0) {
      this.storm -= dt; this.boltT -= dt;
      const ps = [...this.players.values()].filter((p) => !p.dead);
      if (this.boltT <= 0 && ps.length) {
        this.boltT = 3 + Math.random() * 4;
        const p = ps[Math.floor(Math.random() * ps.length)], a = Math.random() * 6.28, d = 10 + Math.random() * 18;
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d;
        this.emit('*', { t: 'bolt', x: r2(x), z: r2(z), y: r2(this.world.heightAt(x, z)) });
        this.blast(x, z, 3.2, 0.7);
      }
      for (const o of this.props.values()) if (!o.carriedBy) { o.vx += 0.8 * dt; o.vz += 0.4 * dt; }
    }
    this.eventT -= dt;
    if (this.eventT <= 0) { this.eventT = 100 + Math.random() * 70; this.startEvent(EVENTS[Math.floor(Math.random() * EVENTS.length)]); }
  },
};
