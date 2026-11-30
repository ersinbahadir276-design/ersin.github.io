// KAOS ADASI — ana döngü, menü, kamera, ağ (oda kur / katıl), arayüz.
import * as THREE from 'three';
import { World, WATER } from './world.js';
import { Sky } from './sky.js';
import { Particles, LightPool } from './fx.js';
import { EVENT_TEXT, HOUR_SEC } from './simday.js';
import { showGear, bowPose, makeArrow } from './gear.js';
import { ViewModel } from './viewmodel.js';
import { loadAssets } from './assets.js';
import { HATS } from './character.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Sim } from './sim.js';
import { MobViews } from './mobview.js';
import { RemotePlayers, makePlayerCharacter } from './remote.js';
import { Net } from './net.js';
import { Structs, PIECES } from './structures.js';
import { PropViews } from './props.js';
import { BuildMode } from './build.js';
import { loadSave, RAFT_NEED, SAVE_KEY } from './simworld.js';
import { ItemViews, RES_NAMES, FOODS, FOOD, RECIPES, COOK } from './items.js';
import { RaftView } from './raft.js';
import { MiniMap } from './minimap.js';
import { EFFECTS } from './player.js';
import { initAudio, sfx, setAmbience, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const r2 = (v) => Math.round(v * 100) / 100;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const QS = new URLSearchParams(location.search);
const DEBUG = QS.has('debug');
const COARSE = window.matchMedia && matchMedia('(pointer: coarse)').matches;
const MAX_PLAYERS = 4;

// ---------------------------------------------------------------- sahne
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !COARSE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, COARSE ? 1.25 : 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1600);
const sky = new Sky(scene);
if (COARSE) sky.sun.shadow.mapSize.set(1024, 1024);
const parts = new Particles(scene, 500, false);
const glow = new Particles(scene, 400, true);
const rain = new Particles(scene, 500, true);
const lights = new LightPool(scene, 3);

const G = {
  mode: 'loading', assets: null, world: null, player: null, ch: null, sim: null, mobs: null, others: null,
  net: new Net(), isHost: false, myId: 'h', roomCode: null, pvp: false, infos: new Map(),
  yaw: 0, pitch: 0.28, camMode: 0, camD: 4.5, shake: 0, time: 0, hour: 10.5, last: performance.now(),
  name: 'Oyuncu', color: '#ff6b35', hat: 'parti', sendT: 0, snapT: 0,
  structs: null, props: null, build: null, chestId: null, storm: 0, meteors: [], bolts: [],
  inv: { wood: 4, stone: 0, fiber: 0, ore: 0, feather: 0, arrow: 0, apple: 2, berry: 0, coconut: 0, mushroom: 0, redshroom: 0, meat: 0, chicken: 0, steak: 0, cchicken: 0, axe: 0, bow: 0 },
  slot: 0, aimPitch: 0, arrows: new Map(), vm: null,
  items: null, raft: null, raftR: { wood: 0, fiber: 0, stone: 0, ore: 0 }, won: false, map: null, markers: [],
  stats: { ate: 0, wood: 0, fiber: 0, stone: 0, raftSeen: false, put: 0, cooked: 0, hunted: 0 },
};
window.KAOS = G;

function makeWorld(seed) {
  if (G.world) G.world.dispose();
  G.world = new World(seed >>> 0, scene);
  if (COARSE && G.world.grass) G.world.grass.count = Math.floor(G.world.grass.count * 0.5); // telefonda daha az çimen
}
const SEED_Q = parseInt(QS.get('seed'), 10);
makeWorld(Number.isFinite(SEED_Q) ? SEED_Q : (Math.random() * 2 ** 31) >>> 0);

const input = new Input(canvas, $('touch'));
input.enabled = false;
input.onLockChange = () => updatePause();
input.onModeChange = (on) => { updatePause(); if (on && G.mode === 'play') showHint('Sol: hareket · Sağ: kamera'); };
let hintT = 0;
function showHint(t, ms = 6000) { const h = $('hint'); h.textContent = t; h.style.opacity = '0.85'; clearTimeout(hintT); hintT = setTimeout(() => { h.style.opacity = '0'; }, ms); }

// ---------------------------------------------------------------- yükleme & menü
const COLORS = ['#ff6b35', '#f7c548', '#4ecb71', '#33b5e5', '#9b6dff', '#ff5fa2', '#e9ecef', '#3d3d3d'];
const HAT_NAMES = { parti: 'Parti şapkası', boynuz: 'Boynuzlu miğfer', tac: 'Taç', tencere: 'Tencere', pervane: 'Pervaneli şapka', kovboy: 'Kovboy şapkası' };
function setupMenu() {
  try { const p = JSON.parse(localStorage.getItem('kaos.profile') || '{}'); if (p.name) G.name = String(p.name).slice(0, 14); if (COLORS.includes(p.color)) G.color = p.color; if (HATS.includes(p.hat)) G.hat = p.hat; } catch (e) { /* yok */ }
  $('nameIn').value = G.name === 'Oyuncu' ? '' : G.name;
  const cw = $('colors');
  COLORS.forEach((c) => {
    const d = document.createElement('button'); d.className = 'sw' + (c === G.color ? ' on' : ''); d.style.background = c; d.setAttribute('aria-label', 'Renk');
    d.onclick = () => { G.color = c; [...cw.children].forEach((x) => x.classList.toggle('on', x === d)); };
    cw.appendChild(d);
  });
  const hw = $('hats');
  HATS.forEach((h) => {
    const d = document.createElement('button'); d.className = 'hatb' + (h === G.hat ? ' on' : ''); d.textContent = HAT_NAMES[h];
    d.onclick = () => { G.hat = h; [...hw.children].forEach((x) => x.classList.toggle('on', x === d)); };
    hw.appendChild(d);
  });
  const oda = (QS.get('oda') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  if (oda) { $('codeIn').value = oda; $('btnJoin').classList.add('pulse'); menuMsg('Arkadaşın seni davet etti! Adını yaz ve Katıl\'a bas.', true); }
  $('btnHost').onclick = () => { readProfile(); startHost(); };
  setupSaveOption();
  $('btnJoin').onclick = () => {
    readProfile();
    const code = $('codeIn').value.trim().toUpperCase();
    if (code.length !== 5) { menuMsg('5 haneli oda kodunu yaz.'); return; }
    startJoin(code);
  };
  $('codeIn').addEventListener('input', () => { $('codeIn').value = $('codeIn').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('btnCancel').onclick = () => { location.href = location.pathname; };
  $('btnBack').onclick = () => { location.href = location.pathname; };
  if (/Android/i.test(navigator.userAgent) && !window.Capacitor) $('apkLink').classList.remove('hidden');
}
function setupSaveOption() {
  const sv = loadSave();
  if (sv && sv.structs.length) { $('saveRow').classList.remove('hidden'); $('saveInfo').textContent = `${sv.structs.length} yapı`; }
}
function menuMsg(t, good) { const m = $('menuMsg'); m.textContent = t; m.style.color = good ? '#ffd23f' : '#ff8a7a'; }
function goFullscreen() {
  if (!COARSE) return;
  try {
    const el = document.documentElement;
    const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
    if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* yok */ } }).catch(() => {});
  } catch (e) { /* desteklenmiyor */ }
}
function readProfile() {
  goFullscreen();
  G.name = ($('nameIn').value.trim() || 'Kaosçu' + Math.floor(Math.random() * 90 + 10)).slice(0, 14);
  try { localStorage.setItem('kaos.profile', JSON.stringify({ name: G.name, color: G.color, hat: G.hat })); } catch (e) { /* yok */ }
  initAudio();
}
function myInfo() { return { id: G.myId, name: G.name, color: G.color, hat: G.hat }; }

loadAssets((p) => { $('loadBar').style.width = Math.round(p * 100) + '%'; }).then((a) => {
  G.assets = a;
  G.mode = 'menu';
  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');
}).catch((e) => { console.error(e); $('loadTxt').textContent = 'Modeller yüklenemedi. Sayfayı yenile.'; });

// ---------------------------------------------------------------- oda kur / katıl
function startHost() {
  G.isHost = true; G.myId = 'h';
  G.pvp = $('pvpIn').checked;
  const save = !$('saveRow').classList.contains('hidden') && $('saveIn').checked ? loadSave() : null;
  if (save && save.seed !== G.world.seed) makeWorld(save.seed);
  G.sim = new Sim(G.world, { pvp: G.pvp, save });
  G.sim.addPlayer('h', G.name);
  G.infos.set('h', myInfo());
  G.net.onPeerLeave = (pid) => hostRemovePlayer(pid);
  enterPlay();
  G.sim.surface = (x, z, y) => G.structs.topAt(x, z, y);
  for (const st of G.sim.structs.values()) G.structs.add(st);
  setRaft(G.sim.raft);
  if (save) showHint(`Kayıtlı ada yüklendi: ${save.structs.length} yapı`, 5000);
  $('roomCode').textContent = '…';
  G.net.startHost((code) => {
    G.roomCode = code; $('roomCode').textContent = code; $('shareBtn').classList.remove('hidden');
    showHint(`Oda kodu: ${code} — arkadaşlarına gönder!`, 9000);
  }, () => {
    $('roomCode').textContent = 'ÇEVRİMDIŞI'; $('shareBtn').classList.add('hidden');
    showHint('Bağlantı sunucusuna ulaşılamadı — tek başına oynuyorsun.', 8000);
  });
}

function startJoin(code) {
  G.mode = 'joining'; G.roomCode = code;
  $('menu').classList.add('hidden');
  $('joinScr').classList.remove('hidden');
  $('joinTxt').textContent = `${code} odasına bağlanılıyor…`;
  G.net.join(code, (id) => {
    G.myId = id;
    $('joinTxt').textContent = 'Adaya iniliyor…';
    G.net.toHost({ t: 'hello', ...myInfo() });
  }, (msg) => {
    G.mode = 'menu';
    $('joinScr').classList.add('hidden'); $('menu').classList.remove('hidden');
    menuMsg(msg);
  }, onLost);
}

function onLost() {
  if (G.mode !== 'play' && G.mode !== 'joining') return;
  G.mode = 'lost';
  $('joinScr').classList.add('hidden');
  $('lost').classList.remove('hidden');
  input.enabled = false;
  if (document.exitPointerLock) document.exitPointerLock();
}

function checkWelcome() {
  const q = G.net.clientQ;
  while (q.length) {
    const m = q.shift();
    if (!m) continue;
    if (m.t === 'full') { G.mode = 'menu'; $('joinScr').classList.add('hidden'); $('menu').classList.remove('hidden'); menuMsg(`Oda dolu (en fazla ${MAX_PLAYERS} kişi).`); return; }
    if (m.t === 'welcome') {
      if (G.world.seed !== (m.seed >>> 0)) makeWorld(m.seed);
      const mine = m.players.find((i) => i.id === G.myId);
      if (mine && mine.color !== G.color) { G.color = mine.color; showHint('Bu renk alınmıştı, sana yeni bir renk verildi.', 5000); }
      G.pvp = !!m.pvp;
      enterPlay();
      for (const info of m.players) if (info.id !== G.myId) addOther(info);
      if (m.ws) {
        for (const [id, hp, alive] of m.ws.nodes) G.world.setNodeState(id, hp, alive, null, null, true);
        for (const st of m.ws.structs) G.structs.add(st);
        if (m.ws.items) G.items.add(m.ws.items);
        if (m.ws.raft) setRaft(m.ws.raft);
        if (m.ws.won) { G.won = true; G.raft.launch(); }
      }
      showHint(m.players.length > 1 ? `Odaya katıldın! ${m.players.length - 1} arkadaşın burada.` : 'Odaya katıldın!', 6000);
      return;
    }
  }
}

function enterPlay() {
  const ch = makePlayerCharacter(G.assets, myInfo());
  scene.add(ch.root);
  G.ch = ch;
  G.player = new Player(G.world, ch);
  G.player.canDraw = () => G.inv.arrow > 0;
  ch.post = () => { const pl = G.player; if (pl && pl.item === 2 && pl.drawing && pl.state !== 'dead') bowPose(ch, pl.ry, G.aimPitch, pl.draw); };
  G.vm = new ViewModel(G.color);
  G.player.x += (Math.random() - 0.5) * 4; G.player.z += (Math.random() - 0.5) * 4;
  G.player.y = G.world.heightAt(G.player.x, G.player.z);
  G.yaw = Math.atan2(-G.player.x, -G.player.z);
  G.mobs = new MobViews(scene, G.assets, $('labels'));
  G.others = new RemotePlayers(scene, G.assets, $('labels'));
  G.structs = new Structs(scene, G.world);
  G.props = new PropViews(scene);
  G.items = new ItemViews(scene, G.world);
  G.raft = new RaftView(scene, G.world);
  G.map = new MiniMap($('map'), G.world);
  G.raftLbl = document.createElement('div'); G.raftLbl.className = 'tag3d raft'; $('labels').appendChild(G.raftLbl);
  G.player.support = (x, z, y) => G.structs.topAt(x, z, y);
  G.build = new BuildMode({
    scene, world: G.world, structs: G.structs, inv: G.inv, bar: $('buildBar'),
    getPlayer: () => G.player, getYaw: () => G.yaw,
    onPlace: (b) => { sendHost({ t: 'build', k: b.k, x: r2(b.x), y: r2(b.y), z: r2(b.z), ry: r2(b.ry) }); renderInv(); },
  });
  renderInv(); renderHotbar();
  G.mode = 'play';
  input.enabled = true;
  $('menu').classList.add('hidden'); $('joinScr').classList.add('hidden');
  $('hud').classList.remove('hidden'); $('ui2').classList.remove('hidden');
  $('roomCode').textContent = G.roomCode || '…';
  $('pvpTag').classList.toggle('hidden', !G.pvp);
  if (COARSE) input.setTouchMode(true);
  input.requestLock();
  updatePause();
  renderPlayers();
  renderGoals();
  setTimeout(() => {
    banner('KAZA YERİ', 'Uçağınız adaya düştü! Sal yapıp kaçmanız lazım.', 'gold');
    setTimeout(() => showHint(COARSE ? 'Yerdeki elmaların üstünden yürü, sonra YE\'ye bas' : 'Yerdeki elmaların üstünden yürü, sonra X ile ye', 7000), 4300);
  }, 600);
}

function addOther(info) {
  G.infos.set(info.id, info);
  G.others.add(info);
  renderPlayers();
}
function removeOther(id) {
  G.infos.delete(id);
  G.others.remove(id);
  renderPlayers();
}

// ---------------------------------------------------------------- ev sahibi: mesajlar
const remoteState = new Map(); // id -> son durum satırı
const lastSeen = new Map();    // id -> son mesaj zamanı (sessizce kopanları düşürmek için)
let staleT = 0;
function hostRemovePlayer(pid) {
  if (!G.infos.has(pid)) return;
  const name = G.infos.get(pid).name;
  G.sim.removePlayer(pid);
  remoteState.delete(pid); lastSeen.delete(pid);
  G.infos.delete(pid); G.others.remove(pid); renderPlayers();
  G.net.kick(pid);
  G.net.broadcast({ t: 'leave', id: pid, name });
}
function hostOnMsg(pid, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'hello') {
    if (G.infos.has(pid)) return;
    if (G.infos.size >= MAX_PLAYERS) { G.net.sendTo(pid, { t: 'full' }); return; }
    const info = {
      id: pid, name: String(m.name || 'Oyuncu').replace(/[<>&"]/g, '').slice(0, 14) || 'Oyuncu',
      color: COLORS.includes(m.color) ? m.color : '#33b5e5', hat: HATS.includes(m.hat) ? m.hat : 'parti',
    };
    // aynı renk alınmışsa boştaki bir rengi ver (karakterler karışmasın)
    const used = new Set([...G.infos.values()].map((i) => i.color));
    if (used.has(info.color)) info.color = COLORS.find((c) => !used.has(c)) || info.color;
    G.sim.addPlayer(pid, info.name);
    G.net.sendTo(pid, { t: 'welcome', id: pid, seed: G.world.seed, pvp: G.pvp, players: [...G.infos.values(), info], ws: G.sim.worldState() });
    G.net.broadcast({ t: 'join', p: info }, pid);
    G.infos.set(pid, info);
    lastSeen.set(pid, performance.now());
    return;
  }
  if (!G.infos.has(pid)) return;
  if (pid !== 'h') lastSeen.set(pid, performance.now());
  if (m.t === 'st') {
    const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
    const row = [pid, num(m.x), num(m.y), num(m.z), num(m.ry), String(m.b || 'idle').slice(0, 12), num(m.bts, 1), String(m.o || '').slice(0, 12), num(m.q) | 0, num(m.hp, 100), num(m.fl) | 0, num(m.it) | 0, num(m.dr, -1) | 0, num(m.pt)];
    remoteState.set(pid, row);
    G.sim.setPlayer(pid, { x: row[1], y: row[2], z: row[3], ry: row[4], hp: row[9], dead: !!(row[10] & 1), crouch: !!(row[10] & 2), swim: !!(row[10] & 4), fx: (row[10] >> 3) & 15 });
  } else if (m.t === 'atk') {
    const sp = G.sim.players.get(pid);
    if (sp && Math.hypot(sp.x - m.x, sp.z - m.z) < 3) G.sim.attack(pid, m.k === 'heavy' ? 'heavy' : 'jab', m.x, m.z, m.ry, m.w | 0);
  } else if (m.t === 'shoot') G.sim.shoot(pid, m);
  else if (m.t === 'pick') { if (Array.isArray(m.ids)) for (const id of m.ids.slice(0, 20)) G.sim.pick(pid, id | 0); }
  else if (m.t === 'raft') G.sim.raftPut(pid, m.items);
  else if (m.t === 'build') G.sim.build(pid, m);
  else if (m.t === 'door') G.sim.toggleDoor(pid, m.id);
  else if (m.t === 'chest') G.sim.chestOp(pid, m);
  else if (m.t === 'grab') G.sim.grab(pid);
  else if (m.t === 'throw') { const sp = G.sim.players.get(pid); if (sp && sp.carry) G.sim.release(pid, 13, 6); }
  else if (m.t === 'escape') G.sim.escape(pid);
}

function myRow() {
  const p = G.player, ch = G.ch;
  const fl = (p.state === 'dead' ? 1 : 0) | (p.crouch ? 2 : 0) | (p.swim ? 4 : 0) | (p.fxBits << 3);
  return [G.myId, r2(p.x), r2(p.y), r2(p.z), r2(p.ry), ch.base, r2(ch.baseTs || 1), ch.oneName || '', ch.seq || 0, Math.round(p.hp), fl, p.item, p.drawing ? Math.round(p.draw * 100) : -1, r2(G.aimPitch)];
}

// ---------------------------------------------------------------- istemci: mesajlar
function clientOnMsg(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'snap':
      G.others.apply(m.p, G.myId);
      G.mobs.apply(m.m);
      if (m.o) G.props.apply(m.o);
      if (m.h !== undefined) { let dh = m.h - G.hour; if (dh > 12) dh -= 24; if (dh < -12) dh += 24; if (Math.abs(dh) > 0.05) G.hour = m.h; }
      G.storm = m.st || 0;
      break;
    case 'join': addOther(m.p); showHint(`${m.p.name} adaya düştü!`, 4000); sfx.boing(0.6); break;
    case 'leave': removeOther(m.id); showHint(`${m.name} oyundan ayrıldı`, 4000); break;
    default: onSimMsg(m);
  }
}

// ---------------------------------------------------------------- simülasyon olayları (ses, efekt)
const att = (x, z, max = 40) => Math.max(0, 1 - Math.hypot(x - G.player.x, z - G.player.z) / max);
const COMIC = ['PAT!', 'ÇAT!', 'POF!', 'TAK!', 'BAM!'];
function onSimMsg(m) {
  const p = G.player;
  switch (m.t) {
    case 'dmg':
      p.hurt(m.amt, m.kx, m.kz, m.src, m.lift);
      if (m.amt > 0) floatText('-' + m.amt, p.x, p.y + 2.1, p.z, 'bad');
      break;
    case 'mhit': {
      const big = m.dmg >= 20;
      if (m.head) floatText('KAFA!', m.x, m.y + 1.2, m.z, 'big');
      sfx.pow(att(m.x, m.z)); sfx.yelp(att(m.x, m.z));
      if (big) sfx.boing(att(m.x, m.z));
      parts.emit(m.x, m.y + 0.6, m.z, { n: big ? 18 : 8, color: '#ffe066', spread: 0.4, speed: big ? 6 : 3.5, up: 3, size: 0.12, life: 0.45, grav: -6 });
      floatText(big ? 'GÜM!' : COMIC[Math.floor(Math.random() * COMIC.length)], m.x, m.y + 1.4, m.z, big ? 'big' : 'pow');
      if (m.by === G.myId) floatText('-' + m.dmg, m.x + 0.4, m.y + 1.1, m.z, '');
      break;
    }
    case 'phit': {
      sfx.pow(att(m.x, m.z)); if (m.big) sfx.boing(att(m.x, m.z));
      parts.emit(m.x, m.y + 1.2, m.z, { n: m.big ? 14 : 6, color: '#ffe066', spread: 0.4, speed: 4, up: 3, size: 0.1, life: 0.45, grav: -6 });
      floatText(m.big ? 'UÇTUN!' : COMIC[Math.floor(Math.random() * COMIC.length)], m.x, m.y + 2.2, m.z, m.big ? 'big' : 'pow');
      break;
    }
    case 'mdie': {
      const v = G.mobs.views.get(m.id), a = v ? att(v.x, v.z, 40) : 0.5;
      if (m.type === 'wolf') sfx.yelp(a); else if (m.type === 'zombie') { (sfx.groan || sfx.growl)(a); if (v) parts.emit(v.x, v.y + 1, v.z, { n: 16, color: '#5d7a4a', spread: 0.6, speed: 3, up: 3, size: 0.15, life: 0.8, grav: -8 }); }
      else (sfx.animal || sfx.yelp)(m.type, a);
      sfx.thud(0.4 * a);
      if (m.by === G.myId && m.type !== 'zombie' && m.type !== 'wolf') { G.stats.hunted++; if (v) floatText('ET DÜŞTÜ!', v.x, v.y + 1.5, v.z, 'food'); }
      break;
    }
    case 'arrow': {
      const mesh = makeArrow(); scene.add(mesh);
      mesh.position.set(m.x, m.y, m.z);
      G.arrows.set(m.id, { mesh, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz, t: 0, stuck: false });
      if (m.by !== G.myId) sfx.swing(att(m.x, m.z, 40) * 0.8);
      break;
    }
    case 'ahit': {
      const a = G.arrows.get(m.id);
      if (a) { a.stuck = true; a.st = a.t; a.x = m.x; a.y = m.y; a.z = m.z; a.mesh.position.set(m.x, m.y, m.z); if (m.mob) { a.st = a.t - 4.6; } }
      sfx.chop(att(m.x, m.z, 30) * 0.5);
      if (!m.mob) parts.emit(m.x, m.y + 0.05, m.z, { n: 4, color: '#c9b48a', spread: 0.2, speed: 1.5, up: 1.5, size: 0.06, life: 0.4, grav: -6 });
      break;
    }
    case 'groan': { const v = G.mobs.views.get(m.id); if (v) (sfx.groan || sfx.growl)(att(v.x, v.z, 35)); break; }
    case 'zbite': sfx.bite(1); (sfx.groan || sfx.growl)(0.7); break;
    case 'zbash': { const v = G.mobs.views.get(m.id); if (v) sfx.chop(att(v.x, v.z, 30)); break; }
    case 'rise': { const v = att(m.x, m.z, 50); parts.emit(m.x, G.world.heightAt(m.x, m.z) + 0.2, m.z, { n: 18, color: '#5b4a36', spread: 0.6, speed: 2.5, up: 3, size: 0.18, life: 0.9, grav: -8 }); if (v > 0.05) (sfx.groan || sfx.growl)(v); break; }
    case 'heal': p.heal(m.amt); floatText('+' + m.amt, p.x, p.y + 2.1, p.z, 'heal'); sfx.pickup(); break;
    case 'give': {
      let row = 0;
      for (const [k, n] of Object.entries(m.items || {})) {
        if (!(k in G.inv) || !(n > 0)) continue;
        G.inv[k] += n; if (k in G.stats) G.stats[k] += n;
        floatText(`+${n} ${RES_NAMES[k]}`, p.x, p.y + 2.2 + row * 0.4, p.z, FOODS.includes(k) ? 'food' : 'give'); row++;
      }
      if (row) { sfx.pickup(); renderInv(); renderGoals(); }
      break;
    }
    case 'node': {
      const n = G.world.nodes[m.id];
      if (!n) break;
      const v = att(n.x, n.z, 40);
      if (m.by && n.alive) { G.world.shakeNode(n, m.x, m.z); nodeFx(n, v); }
      if (n.alive && !m.alive && (n.kind === 'pine' || n.kind === 'oak' || n.kind === 'palm')) sfx.creak(v);
      if (n.alive && !m.alive && n.kind === 'apple') { sfx.bush(v); floatText('ELMALAR!', n.x, n.y + 4, n.z, 'food'); }
      G.world.setNodeState(m.id, m.hp, m.alive, m.x, m.z);
      break;
    }
    case 'struct': { const r = G.structs.add(m.s); sfx.build(att(r.x, r.z, 40)); parts.emit(r.x, r.y + 0.4, r.z, { n: 12, color: '#b08a5a', spread: 1.2, speed: 2.5, up: 2.5, size: 0.14, life: 0.6, grav: -6 }); break; }
    case 'sup': { const r = G.structs.update(m); if (r) { if (m.fire) sfx.spring(att(r.x, r.z, 40)); if (m.open !== undefined) sfx.creak(att(r.x, r.z, 25) * 0.6); if (m.hp !== undefined) { sfx.chop(att(r.x, r.z, 30)); parts.emit(r.x, r.y + 1, r.z, { n: 6, color: '#9a6a3c', spread: 1, speed: 2.5, up: 2.5, size: 0.12, life: 0.5, grav: -8 }); } if (m.inv && G.chestId === m.id) renderChest(); } break; }
    case 'sdel': { const r = G.structs.remove(m.id); if (r) { sfx.thud(att(r.x, r.z, 40)); parts.emit(r.x, r.y + 1, r.z, { n: 24, color: '#9a6a3c', spread: 1.6, speed: 4, up: 4, size: 0.2, life: 1, grav: -10 }); } if (G.chestId === m.id) closeChest(); break; }
    case 'ohit': sfx.pow(att(m.x, m.z) * 0.8); floatText(COMIC[Math.floor(Math.random() * COMIC.length)], m.x, m.y + 1.2, m.z, 'pow'); break;
    case 'obreak': if (m.gold) { sfx.task(); glow.emit(m.x, m.y + 0.6, m.z, { n: 30, color: '#ffd23f', spread: 0.6, speed: 5, up: 5, size: 0.1, life: 1, grav: -6 }); } sfx.chop(att(m.x, m.z)); parts.emit(m.x, m.y + 0.4, m.z, { n: 20, color: '#b07a45', spread: 0.8, speed: 4, up: 4, size: 0.18, life: 0.9, grav: -12 }); break;
    case 'boom': {
      const v = att(m.x, m.z, 80); sfx.boom(v);
      const rs = (m.r || 5.2) / 5.2;
      parts.emit(m.x, m.y + 0.5, m.z, { n: Math.round(40 * rs), color: '#ffb02a', spread: 1.2, speed: 9 * rs, up: 6, size: 0.25, life: 0.6, grav: -4 });
      glow.emit(m.x, m.y + 0.8, m.z, { n: 20, color: '#ffe066', spread: 1, speed: 7 * rs, up: 5, size: 0.15, life: 0.5, grav: -2 });
      parts.emit(m.x, m.y + 0.8, m.z, { n: 26, color: '#4a4a4a', spread: 1.5, speed: 3, up: 3, size: 0.6, life: 1.6, grav: 1, grow: true });
      floatText('KABUM!', m.x, m.y + 2, m.z, 'big');
      G.shake = Math.max(G.shake, 0.7 * v);
      break;
    }
    case 'event': {
      const [big, small] = EVENT_TEXT[m.k] || [m.k, ''];
      banner(big, small, m.k === 'storm' ? 'warn' : 'gold');
      if (m.k === 'storm') sfx.night(); else sfx.task();
      if (m.k === 'meteor') G.meteors.push({ x: m.x, z: m.z, t: 0 });
      if (m.k === 'chest' || m.k === 'supply' || m.k === 'meteor') {
        G.markers.push({ x: m.x, z: m.z, t: 90, color: m.k === 'meteor' ? '#9aa3ad' : '#ffd23f' });
        setTimeout(() => showHint(`Haritada parlayan noktaya bak: ${dirName(m.x, m.z)} (${Math.round(Math.hypot(m.x - G.player.x, m.z - G.player.z))} m)`, 7000), 4300);
      }
      break;
    }
    case 'iadd': G.items.add(m.l || []); break;
    case 'idel': {
      const it = G.items.remove(m.id);
      if (it) glow.emit(it.x, it.y + 0.3, it.z, { n: 8, color: FOODS.includes(it.k) ? '#ffe066' : '#ffffff', spread: 0.2, speed: 2.5, up: 3, size: 0.08, life: 0.5, grav: -4 });
      break;
    }
    case 'raft': {
      setRaft(m.r);
      const v = att(G.raft.base.x, G.raft.base.z, 60);
      sfx.build(Math.max(0.3, v)); parts.emit(G.raft.base.x, G.raft.base.y + 0.6, G.raft.base.z, { n: 16, color: '#b08a5a', spread: 1.6, speed: 3, up: 3, size: 0.15, life: 0.7, grav: -6 });
      if (m.by !== G.myId) { const who = G.infos.get(m.by); showHint(`${who ? who.name : 'Bir arkadaşın'} sala ${m.n} malzeme koydu!`, 4000); }
      else floatText('SALA EKLENDİ!', G.raft.base.x, G.raft.base.y + 2.5, G.raft.base.z, 'big');
      break;
    }
    case 'win': showWin(m); break;
    case 'bolt': G.bolts.push({ x: m.x, y: m.y, z: m.z, t: 0 }); flashSky(); break;
    case 'daybreak': banner(`${m.day}. GÜN`, 'Güneş doğdu, zombiler yanıyor! Hayatta kaldınız.', 'gold'); sfx.day(); break;
    case 'nightfall': banner('GECE ÇÖKTÜ', 'Zombiler topraktan çıkıyor! Ateşin yanında kalın, okla vurun.', 'warn'); sfx.night(); break;
    case 'grab': if (m.by === G.myId) { p.carrying = true; sfx.grunt(1); } else sfx.grunt(att(p.x, p.z) * 0.5); updateInteract(); break;
    case 'throw': if (m.by === G.myId) p.carrying = false; if (m.big) sfx.boing(0.6); updateInteract(); break;
    case 'carried': p.carriedBy = m.by; p.escapeN = 0; showHint('Biri seni kaldırdı! Kurtulmak için 3 kez ZIPLA', 4000); break;
    case 'release': p.carriedBy = null; p.vx = 0; p.vz = 0; p.hurt(0, m.kx, m.kz, 'throw', m.lift); break;
    case 'howl': { const v = G.mobs.views.get(m.id); sfx.howl(v ? att(v.x, v.z, 90) : 0.5); break; }
    case 'bite': sfx.bite(1); sfx.growl(0.6); break;
    case 'thud': { const v = G.mobs.views.get(m.id); if (v) { sfx.thud(att(v.x, v.z, 30) * 0.6); parts.emit(v.x, v.y + 0.1, v.z, { n: 10, color: '#c9b48a', spread: 0.6, speed: 2.5, up: 1.6, size: 0.14, life: 0.6, grav: -4 }); } break; }
  }
}

// ---------------------------------------------------------------- olay görselleri
let bannerT = 0;
function banner(big, small, cls) {
  $('bnBig').textContent = big; $('bnSmall').textContent = small || ''; $('banner').className = 'show ' + (cls || '');
  clearTimeout(bannerT); bannerT = setTimeout(() => { $('banner').className = ''; }, 4200);
}
function dirName(x, z) {
  const p = G.player, a = Math.atan2(x - p.x, z - p.z) - G.yaw; // kameraya göre
  const d = ((a % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
  return Math.abs(d) < 0.6 ? 'tam önünde' : Math.abs(d) > 2.5 ? 'arkanda' : d > 0 ? 'solunda' : 'sağında';
}
function flashColor(c) { const h = $('hurt'); h.style.background = `radial-gradient(ellipse at center, rgba(0,0,0,0) 35%, ${c})`; h.style.transition = 'none'; h.style.opacity = '1'; requestAnimationFrame(() => { h.style.transition = 'opacity 0.6s'; h.style.opacity = '0'; setTimeout(() => { h.style.background = ''; }, 650); }); }
function flashSky() { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = '0.75'; requestAnimationFrame(() => { f.style.transition = 'opacity 0.35s'; f.style.opacity = '0'; }); sfx.boom(0.35); }
const meteorMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: '#ff8a2a' }));
const boltMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 60, 5), new THREE.MeshBasicMaterial({ color: '#e8f4ff', transparent: true }));
meteorMesh.visible = false; boltMesh.visible = false; scene.add(meteorMesh); scene.add(boltMesh);
function updateFx(dt) {
  const p = G.player;
  // meteorlar: 2.6 sn'de gökten iner
  meteorMesh.visible = false;
  for (let i = G.meteors.length - 1; i >= 0; i--) {
    const m = G.meteors[i]; m.t += dt; const k = Math.min(1, m.t / 2.6), gy = G.world.heightAt(m.x, m.z);
    const x = m.x + (1 - k) * 40, y = gy + (1 - k) * 90, z = m.z + (1 - k) * 25;
    meteorMesh.visible = true; meteorMesh.position.set(x, y, z); meteorMesh.rotation.x += dt * 5;
    glow.emit(x, y, z, { n: 3, color: '#ffb02a', spread: 0.8, speed: 1, up: 1, size: 0.35, life: 0.5, grav: 0 });
    parts.emit(x, y, z, { n: 1, color: '#555', spread: 0.6, speed: 0.5, up: 1, size: 0.6, life: 1.4, grav: 0, grow: true });
    if (m.t > 2.7) G.meteors.splice(i, 1);
  }
  // yıldırım
  boltMesh.visible = false;
  for (let i = G.bolts.length - 1; i >= 0; i--) { const b = G.bolts[i]; b.t += dt; boltMesh.visible = true; boltMesh.position.set(b.x, b.y + 30, b.z); boltMesh.material.opacity = Math.max(0, 1 - b.t * 4); if (b.t > 0.3) G.bolts.splice(i, 1); }
  // yağmur
  if (G.storm) { for (let i = 0; i < 10; i++) rain.emit(p.x + (Math.random() - 0.5) * 40, p.y + 14, p.z + (Math.random() - 0.5) * 40, { n: 1, color: '#7fa8d8', spread: 0, speed: 0.5, up: -26, grav: -20, life: 0.7, size: 0.05 }); }
  // enkazdan tüten duman, yanan zombiler
  const sm = G.world.smokeAt;
  if (sm && Math.random() < dt * 6 && Math.hypot(sm.x - p.x, sm.z - p.z) < 150) parts.emit(sm.x, G.world.heightAt(sm.x, sm.z) + 1.5, sm.z, { n: 1, color: '#555555', spread: 0.4, speed: 0.4, up: 1.6, size: 0.7, life: 3.2, grav: 0.3, grow: true });
  for (const v of G.mobs.views.values()) if (v.type === 'zombie' && v.burning && Math.random() < dt * 14) glow.emit(v.x + (Math.random() - 0.5) * 0.5, v.y + 0.4 + Math.random() * 1.4, v.z + (Math.random() - 0.5) * 0.5, { n: 1, color: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23a', spread: 0.1, speed: 0.4, up: 1.8, size: 0.2, life: 0.6, grav: 1 });
  rain.update(dt); glow.update(dt);
  // ışıklar: kamp ateşleri
  const src = [];
  for (const r of G.structs.map.values()) if (r.k === 'fire') src.push({ x: r.x, y: r.y + 1.2, z: r.z, i: 30 + Math.random() * 4, d: 22 });
  lights.update(src, p.x, p.z);
}

// ---------------------------------------------------------------- ağ + simülasyon döngüsü
function netTick(dt) {
  const net = G.net;
  if (G.isHost) {
    if (net.hostQ.length) { const batch = net.hostQ.splice(0, net.hostQ.length); for (const [pid, m] of batch) { try { hostOnMsg(pid, m); } catch (e) { console.error(e); } } }
    const p = G.player, S = G.sim;
    S.setPlayer('h', { x: p.x, y: p.y, z: p.z, ry: p.ry, hp: p.hp, dead: p.state === 'dead', crouch: p.crouch, swim: p.swim, fx: p.fxBits });
    S.update(dt);
    for (const e of S.events) { if (e.to === '*') net.broadcast(e.m); else net.sendTo(e.to, e.m); }
    S.events.length = 0;
    G.mobs.apply(S.snapshot());
    G.props.apply(S.propSnapshot());
    G.hour = S.hour; G.storm = S.storm > 0 ? 1 : 0;
    const rows = [myRow(), ...remoteState.values()];
    G.others.apply(rows, 'h');
    staleT -= dt;
    if (staleT <= 0) { staleT = 1; const now = performance.now(); for (const [pid, t] of lastSeen) if (now - t > 10000) hostRemovePlayer(pid); }
    G.snapT -= dt;
    if (G.snapT <= 0 && net.peerCount > 0) {
      G.snapT = 1 / 15;
      for (const pid of net.conns.keys()) {
        const sp = S.players.get(pid);
        net.sendTo(pid, { t: 'snap', p: rows, m: S.snapshot(sp ? sp.x : undefined, sp ? sp.z : undefined), o: S.propSnapshot(), h: r2(S.hour), st: S.storm > 0 ? 1 : 0 });
      }
    }
  } else {
    G.sendT -= dt;
    if (G.sendT <= 0) {
      G.sendT = 1 / 15;
      const row = myRow();
      net.toHost({ t: 'st', x: row[1], y: row[2], z: row[3], ry: row[4], b: row[5], bts: row[6], o: row[7], q: row[8], hp: row[9], fl: row[10], it: row[11], dr: row[12], pt: row[13] });
    }
    if (performance.now() - net.lastHostMsg > 12000) { onLost(); return; }
  }
  const q = net.clientQ;
  while (q.length && G.mode === 'play') { const m = q.shift(); try { clientOnMsg(m); } catch (e) { console.error(e); } }
  G.mobs.update(dt);
  G.others.update(dt);
  G.props.update(dt, G.time);
  G.structs.tick(dt, G.time);
  // oyuncu kurtların ve arkadaşlarının içinden geçemesin (arkadaşını itebilirsin)
  const p = G.player;
  const push = (x, z, m) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < m && d > 1e-4) { p.x += (dx / d) * (m - d); p.z += (dz / d) * (m - d); } };
  for (const v of G.mobs.views.values()) if (!v.dead) push(v.x, v.z, 0.8);
  for (const r of G.others.list.values()) if (!r.dead && !p.carriedBy && r.id !== p.carriedBy) push(r.x, r.z, 0.6);
  for (const o of G.props.list.values()) if (!(o.fl & 2) && Math.abs(o.y - p.y) < 1.2) push(o.x, o.z, 0.42 + 0.35);
}

function sendHost(m) {
  if (G.isHost) hostOnMsg('h', m); else G.net.toHost(m);
}
function sendAttack(kind) {
  const p = G.player, w = p.item === 1 ? 1 : 0;
  if (G.isHost) return G.sim.attack('h', kind, p.x, p.z, p.ry, w);
  G.net.toHost({ t: 'atk', k: kind, x: r2(p.x), z: r2(p.z), ry: r2(p.ry), w });
  return 1;
}
// Ok at: nişangâhın (ekran ortası) gösterdiği noktaya doğru
const _cd = new THREE.Vector3();
function shootArrow(pw) {
  const p = G.player;
  if (!(G.inv.arrow > 0)) return;
  G.inv.arrow--; renderHotbar();
  camera.getWorldDirection(_cd);
  // hedef: bakış ışınının ilk değdiği yaratık ya da arazi (yoksa 45 m ileri)
  let D = 45;
  const C = camera.position;
  for (const v of G.mobs.views.values()) {
    if (v.dead) continue;
    const hh = v.type === 'cow' ? 0.9 : v.type === 'zombie' ? 1.1 : v.type === 'chicken' ? 0.3 : 0.6;
    const vx = v.x - C.x, vy = v.y + hh - C.y, vz = v.z - C.z, along = vx * _cd.x + vy * _cd.y + vz * _cd.z;
    if (along < 1 || along > D) continue;
    const off = Math.hypot(vx - _cd.x * along, vy - _cd.y * along, vz - _cd.z * along);
    if (off < (v.type === 'cow' ? 1.1 : 0.8)) D = along;
  }
  for (let d = 2; d < D; d += 1) { const x = C.x + _cd.x * d, y = C.y + _cd.y * d, z = C.z + _cd.z * d; if (y < G.world.heightAt(x, z)) { D = d; break; } }
  const tx = camera.position.x + _cd.x * D, ty = camera.position.y + _cd.y * D, tz = camera.position.z + _cd.z * D;
  const fp = G.camMode === 2, rx = -Math.cos(G.yaw), rz = Math.sin(G.yaw);
  const ox = fp ? camera.position.x + _cd.x * 0.5 : p.x + rx * 0.15 + Math.sin(p.ry) * 0.5, oy = fp ? camera.position.y - 0.08 : p.y + 1.45, oz = fp ? camera.position.z + _cd.z * 0.5 : p.z + rz * 0.15 + Math.cos(p.ry) * 0.5;
  let dx = tx - ox, dy = ty - oy, dz = tz - oz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  // uzak hedefe ok düşmesin diye biraz yukarı nişan (yerçekimi telafisi)
  const sp = 14 + 34 * pw; dy += Math.min(0.25, (11 * D) / (2 * sp * sp));
  sendHost({ t: 'shoot', x: r2(ox), y: r2(oy), z: r2(oz), dx: r2(dx), dy: r2(dy), dz: r2(dz), pw: r2(pw) });
  sfx.twang ? sfx.twang() : sfx.swing(1.4);
  G.shake = Math.max(G.shake, 0.05);
}
// Uçan okların görüntüsü (sunucudaki fizikle aynı)
function updateArrows(dt) {
  for (const [id, a] of G.arrows) {
    a.t += dt;
    if (!a.stuck) {
      for (let s = 0; s < 3; s++) { const h = dt / 3; a.vy -= 11 * h; a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h; }
      a.mesh.position.set(a.x, a.y, a.z);
      _cd.set(a.x + a.vx, a.y + a.vy, a.z + a.vz); a.mesh.lookAt(_cd);
      if (a.y < G.world.heightAt(a.x, a.z) - 0.2 || a.t > 6) a.stuck = true;
    }
    if ((a.stuck && a.t > (a.st || 0) + 5) || a.t > 12) { scene.remove(a.mesh); G.arrows.delete(id); }
  }
}

// ---------------------------------------------------------------- kaynak, envanter, etkileşim
function nodeFx(n, v) {
  if (v < 0.02) return;
  if (n.kind === 'pine' || n.kind === 'oak' || n.kind === 'palm' || n.kind === 'apple') {
    parts.emit(n.x, n.y + 1.1, n.z, { n: 7, color: '#a0703c', spread: 0.6, speed: 3, up: 3, size: 0.12, life: 0.7 });
    parts.emit(n.x, n.y + (n.kind === 'palm' ? 5 : 3.2) * n.s, n.z, { n: 5, color: '#' + n.col.getHexString(), spread: 2.2, speed: 1, up: 0.5, size: 0.16, life: 1.5, grav: -3 });
    if (n.kind === 'apple') sfx.bush(v); else sfx.chop(v);
  } else if (n.kind === 'rock' || n.kind === 'ore') {
    parts.emit(n.x, n.y + 0.8 * n.s, n.z, { n: 8, color: n.kind === 'ore' ? '#f0b429' : '#a5a5a5', spread: 0.8, speed: 4, up: 3.5, size: 0.13, life: 0.6 });
    sfx.stone(v);
  } else {
    parts.emit(n.x, n.y + 0.7, n.z, { n: 8, color: '#4a8c3c', spread: 1, speed: 2, up: 2.5, size: 0.12, life: 0.8 });
    sfx.bush(v);
  }
}
function renderInv() {
  const I = G.inv;
  $('inv').innerHTML = ['wood', 'stone', 'fiber', 'ore', 'feather'].map((k) => `<span class="res ${k}${I[k] > 0 || k !== 'feather' ? '' : ' zero'}" title="${RES_NAMES[k]}">${I[k]}</span>`).join('');
  const fl = FOODS.filter((k) => I[k] > 0);
  $('food').innerHTML = fl.length ? fl.map((k) => `<button class="fd ${k}" data-k="${k}" title="${RES_NAMES[k]}">${I[k]}</button>`).join('') : '<span class="fdnone">yiyecek yok</span>';
  if (G.build) G.build.renderBar();
  renderHotbar();
}
// Alet çubuğu: El / Balta / Yay (+ ok üret). Yoksa tıklayınca üretir.
const SLOTS = [{ k: null, name: 'El' }, { k: 'axe', name: 'Balta' }, { k: 'bow', name: 'Yay' }];
const costTxt = (c) => Object.entries(c).map(([k, n]) => `${n} ${RES_NAMES[k]}`).join(', ');
const canPay = (c) => Object.entries(c).every(([k, n]) => G.inv[k] >= n);
function renderHotbar() {
  if (!G.player) return;
  const I = G.inv;
  const html = SLOTS.map((s, i) => {
    const own = !s.k || I[s.k] > 0, sel = G.slot === i;
    const sub = !own ? `<em>ÜRET</em><small>${costTxt(RECIPES[s.k].cost)}</small>` : s.k === 'bow' ? `<small>${I.arrow} ok</small>` : '';
    return `<button class="hb ${s.k || 'fist'}${sel ? ' on' : ''}${own ? '' : ' lock'}${!own && canPay(RECIPES[s.k].cost) ? ' can' : ''}" data-i="${i}"><kbd>${i + 1}</kbd><b>${s.name}</b>${sub}</button>`;
  }).join('') + `<button class="hb arrowc${canPay(RECIPES.arrow.cost) ? ' can' : ''}" data-craft="arrow"><b>+6 OK</b><small>${costTxt(RECIPES.arrow.cost)}</small></button>`;
  if ($('hotbar')._h !== html) { $('hotbar')._h = html; $('hotbar').innerHTML = html; }
}
function craft(k) {
  const R = RECIPES[k];
  if (!canPay(R.cost)) {
    const miss = Object.entries(R.cost).filter(([kk, n]) => G.inv[kk] < n).map(([kk, n]) => `${n - G.inv[kk]} ${RES_NAMES[kk]}`).join(', ');
    showHint(`${R.name} için eksik: ${miss}${k === 'arrow' && G.inv.feather < 1 ? ' (tavuk avla, tüy düşer)' : ''}`, 3500); sfx.deny(); return false;
  }
  for (const [kk, n] of Object.entries(R.cost)) G.inv[kk] -= n;
  for (const [kk, n] of Object.entries(R.give)) G.inv[kk] += n;
  sfx.craft(); floatText(`${R.name} üretildi!`, G.player.x, G.player.y + 2.3, G.player.z, 'give');
  renderInv(); renderGoals();
  return true;
}
function selectSlot(i) {
  i = ((i % SLOTS.length) + SLOTS.length) % SLOTS.length;
  const s = SLOTS[i];
  if (s.k && !(G.inv[s.k] > 0)) { if (!craft(s.k)) return; }
  G.slot = i; G.player.item = i; sfx.ui();
  if (i === 2) showHint(COARSE ? 'VUR\'u basılı tut: yayı ger · bırak: at' : 'Sol tık basılı tut: yayı ger · bırak: at', 3000);
  renderHotbar();
}
$('hotbar').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.hb'); if (!b) return;
  e.stopPropagation(); e.preventDefault();
  if (b.dataset.craft) craft(b.dataset.craft); else selectSlot(+b.dataset.i);
});
// Kamp ateşinde çiğ etleri pişir
function cookAll() {
  let n = 0;
  for (const [raw, done] of Object.entries(COOK)) { n += G.inv[raw]; G.inv[done] += G.inv[raw]; G.inv[raw] = 0; }
  if (!n) return;
  G.stats.cooked += n;
  const f = G.structs.near(G.player.x, G.player.z, 3.5, 'fire');
  if (f) { parts.emit(f.x, f.y + 1, f.z, { n: 14, color: '#777', spread: 0.4, speed: 1, up: 2.5, size: 0.4, life: 1.4, grav: 0.5, grow: true }); glow.emit(f.x, f.y + 0.8, f.z, { n: 12, color: '#ffb02a', spread: 0.3, speed: 2, up: 3, size: 0.1, life: 0.6, grav: -2 }); }
  (sfx.sizzle || sfx.burn)(1);
  floatText(`${n} et pişti!`, G.player.x, G.player.y + 2.3, G.player.z, 'food');
  renderInv(); renderGoals();
}
function setRaft(r) { G.raftR = { ...r }; if (G.raft) G.raft.set(r); renderGoals(); }
// En uygun yiyeceği (ya da seçileni) ye
function eatFood(k) {
  const p = G.player;
  if (!p || p.state === 'dead') return;
  if (!k) k = ['steak', 'cchicken', 'apple', 'coconut', 'berry', 'mushroom', 'redshroom', 'meat', 'chicken'].find((f) => G.inv[f] > 0);
  if (!k || !(G.inv[k] > 0)) { showHint('Yiyeceğin yok! Elma topla ya da hayvan avlayıp etini ateşte pişir.', 3500); sfx.deny(); return; }
  G.inv[k]--;
  const fx = p.eat(k);
  G.stats.ate++;
  floatText(`+${FOOD[k].food} tokluk`, p.x, p.y + 2.2, p.z, 'food');
  if (FOOD[k].hp < 0) { p.hp = Math.max(5, p.hp + FOOD[k].hp); p.lastHurt = p.time; showHint('Çiğ et! Midem bulandı… Kamp ateşinde pişir.', 3500); sfx.hurt(0.6); }
  if (fx) {
    const E = EFFECTS[fx];
    banner(E.name, E.sub, 'gold'); sfx.boing(1); sfx.boing(0.6);
    glow.emit(p.x, p.y + 1.2, p.z, { n: 26, color: '#ff5fa2', spread: 0.6, speed: 4, up: 3, size: 0.12, life: 0.8, grav: -2 });
  }
  renderInv(); renderGoals();
}
$('food').addEventListener('pointerdown', (e) => { const b = e.target.closest('.fd'); if (b) { e.stopPropagation(); e.preventDefault(); eatFood(b.dataset.k); } });
$('map').addEventListener('pointerdown', (e) => { e.stopPropagation(); G.map && G.map.toggle(); });
function raftItems() {
  const out = {}; let n = 0;
  for (const k in RAFT_NEED) { const c = Math.min(G.inv[k], RAFT_NEED[k] - (G.raftR[k] || 0)); if (c > 0) { out[k] = c; n += c; } }
  return n ? out : null;
}
// Görev listesi: adım adım ne yapacağını söyler, salın ilerlemesini hep gösterir
function renderGoals() {
  if (!G.player) return;
  const S = G.stats, R = G.raftR, I = G.inv;
  let step;
  if (G.won) step = 'Kurtuldunuz! İstersen adada takılmaya devam et.';
  else if (!S.ate) step = COARSE ? 'Yerdeki elmaları topla, YE\'ye bas' : 'Yerdeki elmaları topla, X ile ye';
  else if (!I.axe) step = 'Odun, taş ve lif (çalı) topla, BALTA üret (alttaki çubuk)';
  else if (!S.cooked) step = 'Bir tavuk, koyun ya da inek avla; eti kamp ateşinde PİŞİR';
  else if (!I.bow) step = 'YAY üret (5 odun, 4 lif); tavuk tüyüyle ok yap';
  else if (!S.raftSeen) step = 'Sal yerine git (haritada turuncu nokta)';
  else if (R.ore < RAFT_NEED.ore && I.ore + R.ore < RAFT_NEED.ore) step = 'Cevher: koyu, sarı benekli kayaları kır (haritada sarı)';
  else if (R.stone < RAFT_NEED.stone && I.stone + R.stone < RAFT_NEED.stone) step = 'Taş: gri kayalara vur';
  else step = 'Malzemeleri sala götür ve TUT/E ile koy';
  const parts = Object.keys(RAFT_NEED).map((k) => { const ok = R[k] >= RAFT_NEED[k]; return `<span class="${ok ? 'ok' : ''}">${RES_NAMES[k]} ${Math.min(R[k], RAFT_NEED[k])}/${RAFT_NEED[k]}</span>`; }).join('');
  const html = `<div class="gs">${esc(step)}</div><div class="gr"><b>SAL</b>${parts}</div>`;
  if ($('goal')._h !== html) { $('goal')._h = html; $('goal').innerHTML = html; }
}
function showWin(m) {
  G.won = true; G.raft.launch(); renderGoals();
  const mins = Math.max(1, Math.round((m.secs || 0) / 60));
  $('winTxt').innerHTML = `Sal tamamlandı ve denize açıldı!<br><b>${m.day || 1}. gün</b>, yaklaşık <b>${mins} dakika</b> sürdü.`;
  setTimeout(() => { $('win').classList.remove('hidden'); if (document.exitPointerLock) document.exitPointerLock(); }, 2500);
  sfx.day(); sfx.task();
  for (let i = 0; i < 6; i++) setTimeout(() => { const b = G.raft.base; glow.emit(b.x + (Math.random() - 0.5) * 8, b.y + 4 + Math.random() * 4, b.z + (Math.random() - 0.5) * 8, { n: 30, color: ['#ff6b35', '#ffd23f', '#4ecb71', '#33b5e5'][i % 4], spread: 0.5, speed: 7, up: 4, size: 0.12, life: 1.2, grav: -5 }); sfx.pow(0.6); }, i * 350);
}
$('btnStay').onclick = () => { $('win').classList.add('hidden'); input.requestLock(); };
$('btnNew').onclick = () => { if (G.isHost) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* yok */ } } location.href = location.pathname; };
let interactWhat = null;
function updateInteract() {
  const p = G.player;
  let what = null, label = 'TUT';
  const R = G.world.zones.raft;
  if (p.carrying) { what = { kind: 'drop' }; label = 'BIRAK'; }
  else if (!G.won && Math.hypot(p.x - R.x, p.z - R.z) < 7 && raftItems()) { what = { kind: 'raft' }; label = 'SALA KOY'; }
  else {
    const door = G.structs.near(p.x, p.z, 2.7, 'door');
    const chest = G.structs.near(p.x, p.z, 2.7, 'chest');
    const fire = (G.inv.meat || G.inv.chicken) && G.structs.near(p.x, p.z, 3.2, 'fire');
    if (fire) { what = { kind: 'cook' }; label = 'PİŞİR'; }
    else if (door) { what = { kind: 'door', id: door.id }; label = door.open ? 'KAPAT' : 'AÇ'; }
    else if (chest) { what = { kind: 'chest', id: chest.id }; label = 'SANDIK'; }
    else what = { kind: 'grab' };
  }
  interactWhat = what;
  const b = $('btnInteract');
  if (b._l !== label) { b._l = label; b.textContent = label; }
}
function doInteract() {
  const w = interactWhat;
  if (!w || G.player.state === 'dead') return;
  if (w.kind === 'raft') {
    const items = raftItems();
    if (!items) return;
    for (const k in items) G.inv[k] -= items[k];
    renderInv(); sendHost({ t: 'raft', items });
  } else if (w.kind === 'cook') cookAll();
  else if (w.kind === 'door') sendHost({ t: 'door', id: w.id });
  else if (w.kind === 'chest') openChest(w.id);
  else sendHost({ t: 'grab' });
}
function openChest(id) { G.chestId = id; $('chest').classList.remove('hidden'); renderChest(); if (document.exitPointerLock) document.exitPointerLock(); }
function closeChest() { G.chestId = null; $('chest').classList.add('hidden'); input.requestLock(); }
function renderChest() {
  const r = G.structs.map.get(G.chestId);
  if (!r) return;
  const list = (o) => Object.entries(o || {}).filter(([, n]) => n > 0).map(([k, n]) => `<b>${n}</b> ${RES_NAMES[k] || k}`).join(', ') || 'boş';
  $('chestTxt').innerHTML = `Sandıkta: ${list(r.inv)}<br>Sende: ${list(G.inv)}`;
}
$('chestPut').onclick = () => { if (!G.chestId) return; const items = {}; for (const k in G.inv) if (k !== 'axe' && k !== 'bow') { items[k] = G.inv[k]; G.inv[k] = 0; } renderInv(); sendHost({ t: 'chest', id: G.chestId, op: 'put', items }); renderChest(); };
$('chestTake').onclick = () => { if (G.chestId) sendHost({ t: 'chest', id: G.chestId, op: 'take' }); };
$('chestClose').onclick = closeChest;
$('buildBar').addEventListener('pointerdown', (e) => { const b = e.target.closest('.bp'); if (b) { e.stopPropagation(); G.build.select(+b.dataset.i); } });
addEventListener('keydown', (e) => {
  if (G.mode === 'play' && G.build && !G.build.on && /^Digit[1-3]$/.test(e.code)) { selectSlot(+e.code[5] - 1); return; }
  if (G.mode === 'play' && G.build && !G.build.on && e.code === 'KeyT') { craft('arrow'); return; }
  if (G.mode !== 'play' || !G.build || !G.build.on) return;
  if (/^Digit\d$/.test(e.code)) { const n = +e.code[5]; G.build.select(n === 0 ? 9 : n - 1); }
  if (e.code === 'Minus') G.build.select(10);
});
addEventListener('wheel', (e) => {
  if (G.mode !== 'play' || !G.build) return;
  if (G.build.on) G.build.select(G.build.sel + (e.deltaY > 0 ? 1 : -1));
  else { let i = G.slot; for (let t = 0; t < 3; t++) { i = (i + (e.deltaY > 0 ? 1 : -1) + 3) % 3; if (!SLOTS[i].k || G.inv[SLOTS[i].k] > 0) break; } if (i !== G.slot) selectSlot(i); }
}, { passive: true });

// ---------------------------------------------------------------- oyuncu olayları -> ses & efekt
function handleEvents() {
  const p = G.player;
  for (const e of p.events) {
    switch (e) {
      case 'step': sfx.step(); break;
      case 'jump': sfx.swing(0.6); dust(p, 6); break;
      case 'land': sfx.thud(0.35); dust(p, 12); G.shake = Math.max(G.shake, 0.08); break;
      case 'roll': sfx.swing(1); dust(p, 10); break;
      case 'attack': sfx.swing(1); G.vm.punch(false); break;
      case 'heavy': sfx.swing(1.2); G.vm.punch(true); break;
      case 'impactJab': sendAttack('jab'); break;
      case 'shoot': shootArrow(p.shotPw); break;
      case 'drawStart': sfx.creak(0.25); break;
      case 'noArrow': showHint(G.inv.bow ? 'Okun yok! Ok üret (odun + taş + tüy) ya da yerdeki okları topla.' : 'Yayın yok.', 3000); sfx.deny(); break;
      case 'throw': sendHost({ t: 'throw' }); sfx.swing(1.3); break;
      case 'struggle': sfx.grunt(1); if (p.escapeN >= 3) { p.escapeN = 0; sendHost({ t: 'escape' }); } break;
      case 'impactHeavy': sendAttack('heavy'); sfx.thud(0.5); dust(p, 14); G.shake = Math.max(G.shake, 0.15); break;
      case 'splash': sfx.splash(); parts.emit(p.x, WATER, p.z, { n: 16, color: '#d8efff', spread: 0.8, speed: 3, up: 4, size: 0.12, life: 0.7 }); break;
      case 'hurt': sfx.hurt(); G.shake = 0.25; flash(); break;
      case 'die': sfx.die(); setTimeout(() => { if (G.player.state === 'dead') $('dead').classList.remove('hidden'); }, 1200); break;
      case 'eat': sfx.eat(); break;
      case 'fxEnd': showHint('Mantarın etkisi geçti.', 2500); sfx.boing(0.5); break;
    }
  }
  p.events.length = 0;
}
function dust(p, n) { if (!p.swim) parts.emit(p.x, p.y + 0.1, p.z, { n, color: '#c9b48a', spread: 0.6, speed: 2.2, up: 1.5, size: 0.14, life: 0.6, grav: -4 }); }
function flash() { const h = $('hurt'); h.style.transition = 'none'; h.style.opacity = '1'; requestAnimationFrame(() => { h.style.transition = 'opacity 0.6s'; h.style.opacity = '0'; }); }
// en yakın kamp ateşinde uyan (eşyalar kaybolmaz)
$('btnRespawn').onclick = () => {
  const p = G.player; let best = null, bd = 1e9;
  for (const r of G.structs.map.values()) if (r.k === 'fire') { const d = Math.hypot(r.x - p.x, r.z - p.z); if (d < bd) { bd = d; best = r; } }
  $('dead').classList.add('hidden'); p.respawn(best ? { x: best.x, z: best.z } : null); input.requestLock();
};

// ---------------------------------------------------------------- kamera
const camT = new THREE.Vector3();
function camBlock(t, dx, dy, dz, dist) {
  const W = G.world, steps = 10;
  for (let i = 2; i <= steps; i++) {
    const d = (dist * i) / steps, x = t.x + dx * d, y = t.y + dy * d, z = t.z + dz * d;
    if (y < W.heightAt(x, z) + 0.3) return Math.max(1.2, (dist * (i - 1)) / steps);
  }
  return dist;
}
const _look = new THREE.Vector3();
function updateCamera(dt) {
  const p = G.player;
  const aim = p.drawing ? 0.55 : 1; // yay çekerken kamera daha hassas
  G.yaw -= input.look.dx * aim;
  if (input.consume('camera')) {
    G.camMode = (G.camMode + 1) % 3;
    showHint(['Kamera: omuz üstü', 'Kamera: uzak', 'Kamera: birinci şahıs (gözünden)'][G.camMode], 2000);
    if (G.camMode === 2) G.pitch = clamp(G.pitch - 0.28, -1.35, 1.35); else G.pitch = clamp(G.pitch + 0.28, -0.5, 1.2);
  }
  const FP = G.camMode === 2 && p.state !== 'dead' && !p.carriedBy;
  G.ch.root.visible = !FP;
  if (FP) {
    G.pitch = clamp(G.pitch + input.look.dy * aim, -1.35, 1.35);
    const cp = Math.cos(G.pitch), sp = Math.sin(G.pitch), sc = G.ch.root.scale.x;
    camera.position.set(p.x + Math.sin(G.yaw) * 0.12, p.y + (p.swim ? 1.25 : p.crouch ? 1.05 : 1.62) * sc, p.z + Math.cos(G.yaw) * 0.12);
    if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt); const s = G.shake * 0.25; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
    _look.set(camera.position.x + Math.sin(G.yaw) * cp, camera.position.y - sp, camera.position.z + Math.cos(G.yaw) * cp);
    camera.lookAt(_look);
    G.aimPitch = G.pitch;
    const fov = p.drawing ? 60 - 14 * p.draw : p.sprinting && p.speed > 6 ? 76 : 70;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 8)); camera.updateProjectionMatrix(); }
    p.fp = true;
    return;
  }
  p.fp = false;
  G.pitch = clamp(G.pitch + input.look.dy * aim, -0.5, 1.2);
  const bowAim = p.item === 2 && p.drawing;
  const dist = bowAim ? 2.6 : [4.5, 7.5, 4.5][G.camMode];
  const fx = Math.sin(G.yaw), fz = Math.cos(G.yaw), rx = -fz, rz = fx;
  const ty = p.y + (p.swim ? 1.2 : p.crouch ? 1.1 : p.state === 'dead' ? 0.7 : 1.55);
  G.shoulder = lerp(G.shoulder || 0.45, bowAim ? 0.75 : 0.45, Math.min(1, dt * 6));
  camT.set(p.x + rx * G.shoulder, lerp(camT.y || ty, ty, Math.min(1, dt * 12)), p.z + rz * G.shoulder);
  const cp = Math.cos(G.pitch), sp = Math.sin(G.pitch);
  const want = camBlock(camT, -fx * cp, sp, -fz * cp, dist);
  G.camD = want < G.camD ? want : lerp(G.camD, want, Math.min(1, dt * 3));
  const cx = camT.x - fx * G.camD * cp, cz = camT.z - fz * G.camD * cp;
  let cy = camT.y + G.camD * sp;
  const gh = Math.max(G.world.heightAt(cx, cz), WATER - 0.1) + 0.35;
  if (cy < gh) cy = gh;
  camera.position.set(cx, cy, cz);
  if (G.shake > 0) { G.shake = Math.max(0, G.shake - dt); const s = G.shake * 0.5; camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; }
  camera.lookAt(camT.x + fx * 1.5, camT.y, camT.z + fz * 1.5);
  camera.getWorldDirection(_look); G.aimPitch = -Math.asin(clamp(_look.y, -1, 1));
  const fov = bowAim ? 60 - 10 * p.draw : p.sprinting && p.speed > 6 ? 68 : 60;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 6)); camera.updateProjectionMatrix(); }
}

// ---------------------------------------------------------------- arayüz
function updatePause() {
  const show = G.mode === 'play' && !input.touchMode && !input.locked && !DEBUG;
  $('pause').classList.toggle('hidden', !show);
}
$('pause').addEventListener('mousedown', (e) => { if (e.target.closest('.nolock')) return; input.requestLock(); });
$('muteBtn').onclick = () => { setMuted(!isMuted()); $('muteBtn').textContent = isMuted() ? 'Ses: kapalı' : 'Ses: açık'; };
$('sens').oninput = () => { input.sens = parseFloat($('sens').value); };
$('shareBtn').onclick = async () => {
  // APK içinden paylaşılan link de herkesin açabileceği web adresine gitsin
  const base = window.Capacitor || location.hostname === 'localhost' ? 'https://ersinbahadir276-design.github.io/ersin.github.io/kaos/' : location.origin + location.pathname;
  const url = base + '?oda=' + G.roomCode;
  try {
    if (navigator.share) await navigator.share({ title: 'Kaos Adası', text: `Kaos Adası'na gel! Oda kodu: ${G.roomCode}`, url });
    else { await navigator.clipboard.writeText(url); showHint('Davet linki kopyalandı!', 3000); }
  } catch (e) { /* kullanıcı vazgeçti */ }
};

function renderPlayers() {
  const rows = [...G.infos.values()];
  if (!G.isHost) rows.unshift(myInfo());
  $('players').innerHTML = rows.map((i) => `<div><span class="dot" style="background:${esc(i.color)}"></span>${esc(i.name)}${i.id === G.myId ? ' (sen)' : ''}</div>`).join('');
}

const hud = { hp: $('hpBar'), st: $('stBar'), fd: $('fdBar') };
let fpsT = 0, fpsN = 0;
function updateHUD(dt) {
  const p = G.player;
  hud.hp.style.width = Math.max(0, p.hp) + '%';
  hud.st.style.width = p.stam + '%';
  hud.st.parentElement.classList.toggle('tired', p.exhausted);
  hud.fd.style.width = p.food + '%';
  hud.fd.parentElement.classList.toggle('low', p.food < 20);
  if (p.food < 20 && !G.hungryHint) { G.hungryHint = true; showHint('Karnın acıktı! Bir şey ye (' + (COARSE ? 'YE' : 'X') + ').', 4000); }
  if (p.food > 40) G.hungryHint = false;
  fpsT += dt; fpsN++;
  if (fpsT > 0.5) { const fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; if (DEBUG || $('dbg').dataset.on) $('dbg').textContent = `${fps} FPS · ${G.ch.status().name}`; }
}
$('dbg').onclick = () => { $('dbg').dataset.on = $('dbg').dataset.on ? '' : '1'; if (!$('dbg').dataset.on) $('dbg').textContent = 'FPS'; };

const pv = new THREE.Vector3();
function placeEl(el, x, y, z) {
  pv.set(x, y, z).project(camera);
  if (pv.z > 1 || Math.abs(pv.x) > 1.2 || Math.abs(pv.y) > 1.2) { if (el._vis !== false) { el.style.display = 'none'; el._vis = false; } return false; }
  if (el._vis !== true) { el.style.display = ''; el._vis = true; }
  el.style.transform = `translate(${(((pv.x + 1) / 2) * innerWidth).toFixed(1)}px, ${(((1 - pv.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
  return true;
}
const floats = [];
function floatText(text, x, y, z, cls) {
  const e = document.createElement('div'); e.className = 'float ' + (cls || ''); e.textContent = text;
  $('labels').appendChild(e);
  floats.push({ e, x: x + (Math.random() - 0.5) * 0.5, y, z, t: 0 });
  if (floats.length > 24) floats.shift().e.remove();
}
function updateLabels(dt) {
  const p = G.player;
  for (const v of G.mobs.views.values()) {
    if (v.showHp > 0 && !v.dead && Math.hypot(v.x - p.x, v.z - p.z) < 40) { if (placeEl(v.el, v.x, v.y + (v.type === 'zombie' ? 2.2 : v.type === 'cow' ? 1.9 : v.type === 'chicken' ? 0.9 : 1.3), v.z)) v.hpEl.style.width = v.hp + '%'; }
    else if (v.el._vis !== false) { v.el.style.display = 'none'; v.el._vis = false; }
  }
  for (const r of G.others.list.values()) {
    if (Math.hypot(r.x - p.x, r.z - p.z) < 70) { if (placeEl(r.el, r.x, r.y + 2.25, r.z)) r.hpEl.style.width = Math.max(0, r.hp) + '%'; }
    else if (r.el._vis !== false) { r.el.style.display = 'none'; r.el._vis = false; }
  }
  if (G.raft) {
    const b = G.raft.base, d = Math.hypot(b.x - p.x, b.z - p.z);
    if (d < 90 && !G.won) {
      const tot = Object.keys(RAFT_NEED).reduce((a, k) => a + Math.min(G.raftR[k], RAFT_NEED[k]), 0), need = Object.values(RAFT_NEED).reduce((a, n) => a + n, 0);
      const txt = `KURTULUŞ SALI %${Math.round((100 * tot) / need)}`;
      if (G.raftLbl._t !== txt) { G.raftLbl._t = txt; G.raftLbl.textContent = txt; }
      placeEl(G.raftLbl, b.x, b.y + 4.2, b.z);
    } else if (G.raftLbl._vis !== false) { G.raftLbl.style.display = 'none'; G.raftLbl._vis = false; }
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt; f.y += dt * 1.3;
    placeEl(f.e, f.x, f.y, f.z);
    f.e.style.opacity = f.t < 0.55 ? 1 : Math.max(0, 1 - (f.t - 0.55) / 0.45);
    f.e.style.scale = String(Math.max(1, 1.4 - f.t * 3));
    if (f.t > 1) { f.e.remove(); floats.splice(i, 1); }
  }
}

// ---------------------------------------------------------------- döngü
function step(dt) {
  G.time += dt;
  input.update(dt);
  const p = G.player;
  if (input.consume('build')) { G.build.toggle(); if (G.build.on) showHint('İnşa: parça seç, VUR/tık ile koy, DÖNDÜR/R ile çevir', 4000); }
  if (G.build.on) {
    if (input.consume('rotate')) G.build.rotate();
    if (input.consume('attack') | input.consume('heavy')) { if (G.build.place()) sfx.ui(); else sfx.ui(); }
  } else input.consume('rotate');
  if (input.consume('interact')) doInteract();
  if (input.consume('eat')) eatFood();
  if (input.consume('swap')) { let i = G.slot; for (let t = 0; t < 3; t++) { i = (i + 1) % 3; if (!SLOTS[i].k || G.inv[SLOTS[i].k] > 0) break; } selectSlot(i); }
  if (input.consume('map')) G.map.toggle();
  p.update(dt, input, G.yaw);
  // üstünden geçilen eşyaları topla
  if (p.state !== 'dead' && !p.carriedBy) { const ids = G.items.touching(p.x, p.y, p.z, performance.now()); if (ids.length) sendHost({ t: 'pick', ids }); }
  if (!G.stats.raftSeen && Math.hypot(p.x - G.world.zones.raft.x, p.z - G.world.zones.raft.z) < 12) { G.stats.raftSeen = true; renderGoals(); showHint('Burası sal yeri! Malzemeleri getir ve SALA KOY\'a bas.', 6000); }
  if (p.carriedBy) {
    const c = G.others.list.get(p.carriedBy);
    if (c) { p.x = c.x; p.y = c.y + 2.0; p.z = c.z; p.ry = c.ry; p.ch.root.position.set(p.x, p.y, p.z); }
    else p.carriedBy = null;
  }
  if (G.structs.near(p.x, p.z, 3.5, 'fire')) p.heal(5 * dt);
  G.build.update();
  updateInteract();
  handleEvents();
  netTick(dt);
  if (G.mode !== 'play') return;
  updateCamera(dt);
  G.world.update(dt);
  parts.update(dt);
  if (G.ch.hat && G.ch.hat.userData.spin) G.ch.hat.userData.spin.rotation.y += dt * (6 + G.player.speed * 4);
  if (!G.isHost) { G.hour += dt / HOUR_SEC; if (G.hour >= 24) G.hour -= 24; }
  sky.update(G.hour, camera, G.player);
  if (G.storm) { sky.sun.intensity *= 0.35; sky.hemi.intensity *= 0.55; scene.fog.near *= 0.5; scene.fog.far *= 0.55; }
  setAmbience(Math.max(sky.night, G.storm ? 0.6 : 0));
  updateFx(dt);
  updateHUD(dt);
  updateLabels(dt);
  G.items.update(G.time);
  G.raft.update(dt);
  updateArrows(dt);
  showGear(G.ch, p.item, p.draw, p.drawing || G.inv.arrow > 0);
  if (G.camMode === 2) G.vm.update(dt, p, Math.max(0.25, 1 - sky.night * 0.7));
  $('cross').classList.toggle('hidden', !(G.camMode === 2 || (p.item === 2 && p.drawing)) || p.state === 'dead');
  $('cross').classList.toggle('draw', p.drawing);
  if (p.drawing) $('cross').style.setProperty('--d', String(1 - p.draw));
  G.mapT = (G.mapT || 0) - dt;
  if (G.mapT <= 0) { G.mapT = 0.1; G.map.draw(G, 0.1); for (let i = G.markers.length - 1; i >= 0; i--) { G.markers[i].t -= 0.1; if (G.markers[i].t <= 0) G.markers.splice(i, 1); } }
  G.goalT = (G.goalT || 0) - dt;
  if (G.goalT <= 0) { G.goalT = 0.5; renderGoals(); }
  input.endFrame();
}

function menuView(dt) {
  G.time += dt;
  const W = G.world, sp = W.spawn, h = W.heightAt(sp.x, sp.z), a = G.time * 0.05;
  camera.position.set(sp.x + Math.cos(a) * 40, h + 20, sp.z + Math.sin(a) * 40);
  camera.lookAt(sp.x, h + 3, sp.z);
  W.update(dt);
  sky.update(G.hour, camera, { x: sp.x, y: h, z: sp.z });
}

// FPS düşükse kaliteyi kademeli düşür (yalnızca düşürür, gidip gelmez)
const perf = { t: 0, n: 0, level: 0 };
function perfGovernor(raw) {
  if (G.mode !== 'play' || document.hidden || DEBUG || raw > 0.5) return;
  perf.t += raw; perf.n++;
  if (perf.t < 4) return;
  const fps = perf.n / perf.t; perf.t = 0; perf.n = 0;
  if (fps >= 40 || perf.level >= 3) return;
  perf.level++;
  if (perf.level === 1) { renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); }
  else if (perf.level === 2) { sky.sun.shadow.mapSize.set(512, 512); if (sky.sun.shadow.map) { sky.sun.shadow.map.dispose(); sky.sun.shadow.map = null; } if (G.world.grass) G.world.grass.count = Math.floor(G.world.grass.count / 2); }
  else if (perf.level === 3) { renderer.setPixelRatio(0.8); renderer.setSize(innerWidth, innerHeight); sky.sun.castShadow = false; }
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0.0001, (now - G.last) / 1000);
  const dt = Math.min(0.05, raw);
  G.last = now;
  perfGovernor(raw);
  if (G.mode === 'play') step(dt);
  else if (G.mode !== 'lost') { if (G.mode === 'joining') checkWelcome(); menuView(dt); }
  renderer.render(scene, camera);
  if (G.mode === 'play' && G.camMode === 2 && G.player && G.player.state !== 'dead' && !G.player.carriedBy && G.vm) G.vm.render(renderer);
}

// sekme arka plandayken ev sahibi dünyayı yönetmeye devam etsin
(function backgroundTicker() {
  let last = performance.now();
  try {
    const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},50)'], { type: 'text/javascript' })));
    wk.onmessage = () => {
      const now = performance.now(), dt = Math.min(0.2, (now - last) / 1000); last = now;
      if (!document.hidden || G.mode !== 'play') return;
      netTick(dt);
    };
  } catch (e) { /* worker yok */ }
})();

addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); if (G.vm) G.vm.resize(); });
addEventListener('beforeunload', (e) => { if (G.mode === 'play' && G.isHost && G.net.peerCount > 0) { e.preventDefault(); e.returnValue = ''; } });
if (DEBUG) { window.KAOS_CAM = camera; window.KAOS_SCENE = scene; window.KAOS_STEP = (n, dt = 1 / 30) => { for (let i = 0; i < n && G.mode === 'play'; i++) step(dt); }; window.KAOS_INPUT = input; }
setupMenu();
setAmbience(0);
requestAnimationFrame(frame);
