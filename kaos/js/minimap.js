// Mini harita: ada, sal yeri, kamp ateşleri, arkadaşlar, tehlikeli bölgeler. Dokununca büyür.
import { HALF } from './world.js';

const RES = 180;

export class MiniMap {
  constructor(canvas, world) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.big = false;
    this.t = 0;
    this.setWorld(world);
  }

  setWorld(world) {
    this.world = world;
    const base = document.createElement('canvas');
    base.width = base.height = RES;
    const g = base.getContext('2d');
    const img = g.createImageData(RES, RES);
    const W = world, k = (HALF * 2) / RES;
    for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
      const x = -HALF + (i + 0.5) * k, z = -HALF + (j + 0.5) * k;
      const h = W.heightAt(x, z);
      let c;
      if (h < -2.5) c = [33, 92, 140];
      else if (h < 0) c = [52, 130, 178];
      else if (h < 0.9) c = [220, 203, 142];
      else if (h > 19) c = [238, 243, 246];
      else if (h > 12) c = [148, 139, 125];
      else c = [106, 168, 79];
      // tepe gölgesi
      const sh = h > 0 ? Math.max(-0.25, Math.min(0.25, (W.heightAt(x - k, z - k) - h) * -0.12)) : 0;
      const o = (j * RES + i) * 4;
      img.data[o] = c[0] * (1 + sh); img.data[o + 1] = c[1] * (1 + sh); img.data[o + 2] = c[2] * (1 + sh); img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const P = (v) => ((v + HALF) / (HALF * 2)) * RES;
    for (const n of W.nodes) {
      if (n.kind === 'pine' || n.kind === 'oak') { g.fillStyle = 'rgba(38,84,40,0.85)'; g.fillRect(P(n.x) - 0.7, P(n.z) - 0.7, 1.6, 1.6); }
      else if (n.kind === 'palm') { g.fillStyle = 'rgba(70,130,50,0.9)'; g.fillRect(P(n.x) - 0.6, P(n.z) - 0.6, 1.3, 1.3); }
    }
    for (const n of W.nodes) {
      if (n.kind === 'apple') { g.fillStyle = '#e8322a'; g.beginPath(); g.arc(P(n.x), P(n.z), 1.5, 0, 6.29); g.fill(); }
      else if (n.kind === 'ore') { g.fillStyle = '#ffc928'; g.fillRect(P(n.x) - 1.2, P(n.z) - 1.2, 2.4, 2.4); }
    }
    // uçak enkazı
    g.fillStyle = '#ffffff'; g.fillRect(P(W.wreck.x) - 2, P(W.wreck.z) - 2, 4, 4);
    this.base = base;
  }

  toggle() { this.big = !this.big; this.c.classList.toggle('big', this.big); }

  draw(G, dt) {
    this.t += dt;
    const c = this.c, ctx = this.ctx, W = this.world;
    const css = this.big ? 270 : 118, S = css * 2;
    if (c.width !== S) { c.width = S; c.height = S; }
    const P = (v) => ((v + HALF) / (HALF * 2)) * S;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, 6.29); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.base, 0, 0, S, S);
    const u = S / 240; // simge ölçeği
    // tehlikeli bölgeler
    const Z = W.zones;
    ctx.lineWidth = 2 * u;
    ctx.setLineDash([5 * u, 4 * u]);
    ctx.strokeStyle = 'rgba(200,30,30,0.75)';
    ctx.beginPath(); ctx.arc(P(Z.forest.x), P(Z.forest.z), (55 / (HALF * 2)) * S, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
    const label = (txt, x, z, col) => { ctx.font = `bold ${Math.round(11 * u)}px Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(txt, P(x) + u, P(z) + u); ctx.fillStyle = col; ctx.fillText(txt, P(x), P(z)); };
    if (this.big) { label('KURTLAR', Z.forest.x, Z.forest.z, '#ffb3a8'); label('KÖY', Z.village.x, Z.village.z - 16, '#d8ff9a'); label('DAĞ', Z.peak.x, Z.peak.z - 14, '#ffffff'); label('ÇİFTLİK', Z.farm.x, Z.farm.z - 12, '#fff3c0'); }
    // terk edilmiş köy ve mezarlık (zombiler), karlı dağ
    const gv = W.graveyard;
    ctx.fillStyle = '#6a5a4a'; ctx.fillRect(P(Z.village.x) - 6 * u, P(Z.village.z) - 6 * u, 12 * u, 12 * u);
    ctx.strokeStyle = '#a6ff4d'; ctx.lineWidth = 1.5 * u; ctx.strokeRect(P(Z.village.x) - 6 * u, P(Z.village.z) - 6 * u, 12 * u, 12 * u);
    if (gv) { ctx.fillStyle = '#c9c7bf'; ctx.fillRect(P(gv.x) - 1.5 * u, P(gv.z) - 5 * u, 3 * u, 10 * u); ctx.fillRect(P(gv.x) - 4 * u, P(gv.z) - 2.5 * u, 8 * u, 3 * u); }
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(P(Z.peak.x), P(Z.peak.z) - 7 * u); ctx.lineTo(P(Z.peak.x) - 7 * u, P(Z.peak.z) + 5 * u); ctx.lineTo(P(Z.peak.x) + 7 * u, P(Z.peak.z) + 5 * u); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#6b6b6b'; ctx.stroke();
    // kamp ateşleri
    if (G.structs) for (const r of G.structs.map.values()) if (r.k === 'fire') { ctx.fillStyle = '#ff8c1a'; ctx.beginPath(); ctx.arc(P(r.x), P(r.z), 3.2 * u, 0, 6.29); ctx.fill(); }
    // olay işaretleri (sandık, erzak, meteor)
    for (const m of G.markers) { if ((this.t * 3) % 1 < 0.75) { ctx.fillStyle = m.color; ctx.beginPath(); ctx.arc(P(m.x), P(m.z), 4.5 * u, 0, 6.29); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * u; ctx.stroke(); } }
    // sal yeri
    const R = Z.raft, pul = 1 + Math.sin(this.t * 4) * 0.15;
    ctx.fillStyle = '#ff6b35'; ctx.beginPath(); ctx.arc(P(R.x), P(R.z), 7 * u * pul, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(P(R.x) - 1 * u, P(R.z) - 4.5 * u); ctx.lineTo(P(R.x) - 1 * u, P(R.z) + 2.5 * u); ctx.lineTo(P(R.x) + 4 * u, P(R.z) + 2.5 * u); ctx.fill();
    if (this.big) label('SAL', R.x, R.z + 18, '#ffffff');
    // canavarlar: yakındaki kurtlar, ejderha, dev
    const me = G.player;
    if (G.mobs) for (const v of G.mobs.views.values()) {
      if (v.dead) continue;
      const d = Math.hypot(v.x - me.x, v.z - me.z);
      if (v.type === 'wolf' || v.type === 'zombie') { if (d > 50) continue; ctx.fillStyle = v.type === 'zombie' ? '#8cff3a' : '#ff3b3b'; ctx.beginPath(); ctx.arc(P(v.x), P(v.z), 2.6 * u, 0, 6.29); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 0.8 * u; ctx.stroke(); }
      else if (d < 90) { ctx.fillStyle = '#fff3c0'; ctx.beginPath(); ctx.arc(P(v.x), P(v.z), (v.type === 'cow' ? 2.4 : 1.7) * u, 0, 6.29); ctx.fill(); }
    }
    // arkadaşlar
    if (G.others) for (const r of G.others.list.values()) {
      const info = G.infos.get(r.id);
      ctx.fillStyle = info ? info.color : '#33b5e5'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.arc(P(r.x), P(r.z), 4 * u, 0, 6.29); ctx.fill(); ctx.stroke();
    }
    // ben: bakış yönünü gösteren ok
    const fx = Math.sin(G.yaw), fz = Math.cos(G.yaw), x = P(me.x), z = P(me.z), L = 8 * u;
    ctx.fillStyle = G.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(x + fx * L, z + fz * L);
    ctx.lineTo(x - fx * L * 0.6 + fz * L * 0.6, z - fz * L * 0.6 - fx * L * 0.6);
    ctx.lineTo(x - fx * L * 0.25, z - fz * L * 0.25);
    ctx.lineTo(x - fx * L * 0.6 - fz * L * 0.6, z - fz * L * 0.6 + fx * L * 0.6);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, 6.29); ctx.stroke();
  }
}
