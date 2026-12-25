// 3Dの舞台：島・キャラ・ぴょん移動・カメラ。ゲームの進行（game.js）からはここの関数だけを呼ぶ。
import * as THREE from 'three';
import { buildWorld, MAPS } from './board.js';
import { CHARACTERS, makeCharacter, poseCharacter } from './characters.js';
import { Batch, G, U } from './batch.js';
import { makeSky, mixSky, now } from './sky.js';
import { makeSea } from './sea.js';
import * as Fx from './fx.js';
import { sfx } from '../sfx.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
// ゴールの マス（マップで かわる。import した 先でも いまの 値が 見える）
export let GOAL = MAPS.normal.tiles - 1;
// 分かれ道（ない マップは null）。from＝分かれる マス、to＝また 1つに なる マス。その 間は 道が 2本（lane 0＝もりの道、1＝こおりの道）
export let FORK = null;
export const inZone = pos => !!FORK && pos > FORK.from && pos < FORK.to;
// p さん（pos・lane を もつ）が その マスに いる ときの 道。1本道の ところは いつも 0
export const laneAt = (p, pos = p.pos) => (inZone(pos) ? p.lane || 0 : 0);
let SC = 1, mapId = null, sun = null, hemi = null, sky = null, sea = null;
export const charDef = id => CHARACTERS.find(c => c.id === id);

let renderer, scene, camera, world, tiles, alt = null;   // alt＝こおりの道の マス（マス番号 → マス）
const tileAt = (pos, lane = 0) => (lane && alt && alt[pos]) || tiles[pos];
let actors = [];          // { def, ch, pos }
let current = -1;
let view = 'orbit';       // 'orbit'（タイトル）／'follow'／'overview'
const camPos = new THREE.Vector3(0, 24, 22), camLook = new THREE.Vector3(0, 1, 0);
const anims = new Set();
const clock = new THREE.Clock();

export async function initStage(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9FDCFF, 40, 110);
  camera = new THREE.PerspectiveCamera(40, 1, 0.3, 420);
  hemi = new THREE.HemisphereLight(0xffffff, 0x9ccfff, 1.4);
  sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);
  mixSky('summer', 0);
  sky = makeSky(scene);
  sea = makeSea(scene, sky.sunDir);
  Fx.initFx(scene, camera, REDUCED);

  await document.fonts.load('900 64px "Zen Maru Gothic"').catch(() => {});
  setMap('normal');

  addEventListener('resize', resize);
  resize();
  setupDrag(canvas);
  const g = cameraGoal(0);
  camPos.copy(g.pos);
  camLook.copy(g.look);
  camFov = g.fov; camShift = g.shift || 0;
  renderer.setAnimationLoop(frame);
}

/* ---------- きれいさの だんかい（重いときだけ 自動で 1だんずつ 下げる） ---------- */
const TIERS = [{ px: 2, shadow: 1, map: 2048 }, { px: 1.5, shadow: 1, map: 2048 }, { px: 1.25, shadow: 2, map: 1024 }, { px: 1, shadow: 3, map: 1024 }];
let tier = 0, slow = { sum: 0, n: 0, wait: 2 }, frameNo = 0;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, TIERS[tier].px));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function setTier(n) {
  tier = n;
  const m = TIERS[tier].map;
  if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  resize();
  slow.wait = 1.5;
}
function watchSpeed(raw) {
  if (slow.done || document.hidden || raw > 0.25) return;
  if (slow.wait > 0) { slow.wait -= raw; return; }   // はじまった すぐは 数えない
  slow.sum += raw; slow.n++;
  if (slow.n < 90) return;
  const avg = slow.sum / slow.n;
  slow.sum = slow.n = 0;
  if (avg <= 1 / 42) return;
  if (tier < TIERS.length - 1) { if (tier === 0) slow.first = avg; setTier(tier + 1); return; }
  // いちばん 下げても 速さが かわらない ＝ 重いのでは なく、端末が コマ数を おさえている（省電力など）→ きれいさを もどす
  if (avg > slow.first * 0.88) setTier(0);
  slow.done = true;
}

/* ---------- マップ（長さ・ステージ） ---------- */
export function setMap(id) {
  if (!MAPS[id]) id = 'normal';
  if (id === mapId && world) return;
  mapId = id;
  userYaw = 0; userTilt = 0; userZoom = 1;
  if (world) {
    scene.remove(world.group);
    world.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.map) { o.material.map.dispose(); o.material.dispose(); }
    });
  }
  world = buildWorld(scene, id, sea);
  tiles = world.tiles;
  alt = world.alt;
  FORK = world.map.fork ? { from: world.map.fork.from, to: world.map.fork.to } : null;
  GOAL = tiles.length - 1;
  SC = world.map.scale;
  day = dayGoal();
  Fx.clearFx();
  Fx.setSeason(world.map.theme, SC);
  // キャラは スタートへ
  actors.forEach(a => { a.pos = Math.min(a.pos, GOAL); a.lane = 0; a.ch.position.copy(spotOf(a)); });
}
export const getMap = () => mapId;

/* ---------- キャラの用意 ---------- */
export function setPlayers(charIds) {
  finale = false;
  Fx.clearFx();
  for (const a of actors) scene.remove(a.ch);
  actors = charIds.map(id => {
    const def = charDef(id);
    const ch = makeCharacter(def);
    scene.add(ch);
    return { def, ch, pos: 0, lane: 0, bombs: 0, bombWait: 0, bomb: null, bombS: 0, spark: 0 };
  });
  current = -1;
  actors.forEach(a => { a.ch.position.copy(spotOf(a)); });
}
export function setCurrent(i) { current = i; focus = null; }
// カメラだけ別の人に向ける（こうげきされた人を見せる）。null でもとにもどる
let focus = null;
export function setFocus(i) { focus = i; }
export function setView(v) {
  if (v === 'orbit' && view !== 'orbit') { userYaw = 0; userTilt = 0; userZoom = 1; }   // はじめの画面に もどったら 見え方を もとに
  view = v;
}
export function getView() { return view; }
export function tileType(i, lane = 0) { return tileAt(i, lane).type; }
// 分かれ道で えらんだ 道を おぼえる（つぎに 動く ときから その 道を 通る）
export function setLane(i, lane) { if (actors[i]) actors[i].lane = lane ? 1 : 0; }
export function posOf(i) { return actors[i].pos; }

// 3Dの位置を画面の位置にする（ポイントの数字をうかべる用）
export function screenPosOf(i) {
  const v = actors[i].ch.position.clone().add(new THREE.Vector3(0, 1.45, 0)).project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
}

function spotOf(a, pos = a.pos) {
  const here = tileAt(pos, a.lane);
  const same = actors.filter(q => q === a || (q.pos === pos && tileAt(pos, q.lane) === here));
  const base = here.pos.clone();
  if (same.length > 1) {
    const k = same.indexOf(a);
    const offs = [[-0.24, -0.24], [0.24, 0.24], [-0.24, 0.24], [0.24, -0.24]];
    base.x += offs[k][0];
    base.z += offs[k][1];
  }
  return base;
}

/* ---------- アニメのしくみ ---------- */
function tween(duration, fn) {
  return new Promise(res => anims.add({ t: 0, d: REDUCED ? Math.min(duration, 0.05) : duration, fn, res }));
}
const lerpAngle = (a, b, t) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * t; };

const dust = at => Fx.dust(at);

// 1マスぴょん（前にも後ろにも）
async function hop(a, to, step) {
  const ch = a.ch, body = ch.userData.body;
  ch.userData.busy = true;
  ch.userData.pose = 'hop';
  const from = ch.position.clone();
  const target = spotOf(a, to);
  const ang = Math.atan2(target.x - from.x, target.z - from.z);
  const r0 = ch.rotation.y;
  await tween(0.07, k => {
    body.scale.set(1 + 0.16 * k, 1 - 0.22 * k, 1 + 0.16 * k);
    ch.rotation.y = lerpAngle(r0, ang, k);
  });
  sfx('hop', step);
  const lift = 0.75 + Math.abs(target.y - from.y) * 0.5;
  await tween(0.3, k => {
    const s = Math.sin(Math.PI * k);
    ch.position.lerpVectors(from, target, k);
    ch.position.y += s * lift;
    const st = k < 0.2 ? k / 0.2 : 1;
    body.scale.set(1 + 0.16 * (1 - st) - 0.08 * s, 1 - 0.22 * (1 - st) + 0.2 * s, 1 + 0.16 * (1 - st) - 0.08 * s);
    body.rotation.x = Math.sin(Math.PI * 2 * k) * 0.15;
  });
  ch.position.copy(target);
  a.pos = to;
  dust(target);
  sfx('land');
  await tween(0.14, k => {
    const s = Math.sin(Math.PI * k);
    body.scale.set(1 + 0.2 * s, 1 - 0.26 * s, 1 + 0.2 * s);
    body.rotation.x = 0;
  });
  body.scale.set(1, 1, 1);
  mood(ch, 'idle');
}
// ポーズを hold 秒だけ つづける
function mood(ch, pose, hold = 0.25) { const u = ch.userData; u.busy = false; if (pose !== 'idle') u.pose = pose; u.hold = hold; }

// delta マス進む（マイナスならもどる）。onStep(いまのマス) が1マスごとに呼ばれる
export async function moveSteps(i, delta, onStep) {
  const a = actors[i];
  const dir = Math.sign(delta);
  for (let n = 0; n < Math.abs(delta); n++) {
    const to = a.pos + dir;
    if (to < 0 || to > GOAL) break;
    await hop(a, to, n);
    if (onStep) onStep(a.pos);
  }
  return a.pos;
}

// すぐにそのマスへ（確認用）
export function warp(i, pos, lane) { actors[i].pos = pos; if (lane != null) setLane(i, lane); }

// しゅっと消えて、べつのマスに ぽんっと出る（ワープ・いれかえカード）。lane＝出る 先の 道（分かれ道の 間だけ 使う）
export async function teleport(i, pos, lane) {
  const a = actors[i], ch = a.ch;
  ch.userData.busy = true;
  const s0 = ch.scale.x, y0 = ch.position.y, r0 = ch.rotation.y;
  sfx('hop', 3);
  ch.userData.pose = 'joy';
  Fx.warpOut(ch.position, a.def.ring);
  await tween(0.32, k => {
    ch.scale.setScalar(Math.max(0.001, s0 * (1 - k)));
    ch.position.y = y0 + k * 1.2;
    ch.rotation.y = r0 + k * Math.PI * 3;
  });
  a.pos = pos;
  if (lane != null) a.lane = lane ? 1 : 0;
  const to = spotOf(a);
  ch.position.copy(to);
  ch.position.y += 1.2;
  Fx.warpIn(to, a.def.ring);
  await tween(0.36, k => {
    const e = 1 - Math.pow(1 - k, 3);
    ch.scale.setScalar(Math.max(0.001, s0 * e));
    ch.position.y = to.y + (1 - e) * 1.2;
  });
  ch.scale.setScalar(s0);
  ch.position.copy(to);
  dust(to);
  sfx('land');
  mood(ch, 'joy', 0.5);
}

/* ---------- カードの えんしゅつ（見た目だけ。まちがっても ゲームは 止めない） ---------- */
const feet = i => actors[i].ch.position.clone();
const SHOW = {
  thunder: i => Fx.after(0.3, () => Fx.thunder(feet(i))),
  bomb: i => Fx.after(0.2, () => Fx.bombDrop(feet(i))),
  bombTo: (a, b) => { actors[b].bombWait = clockT + Fx.BOMB_FLY; Fx.bombTo(feet(a), feet(b)); },   // とどくまで、うけとる 人の 手には 出さない
  boom: i => Fx.boom(feet(i), 1.15),
  fence: i => Fx.after(0.25, () => Fx.fence(feet(i))),
  coinsTo: (a, b, n) => Fx.coinsTo(feet(a), feet(b), n),
  coins: (i, n) => Fx.coinsUp(feet(i), n),
  cardTo: (a, b) => Fx.cardTo(feet(a), feet(b)),
  cardGet: (i, n) => Fx.cardGet(feet(i), n),
  shield: i => Fx.shield(feet(i)),
  mirror: (a, b) => Fx.mirror(feet(a), b == null ? null : feet(b)),
  gift: (i, good) => Fx.gift(feet(i), good),
  egg: (i, hatch) => Fx.egg(feet(i), hatch),
  clash: (a, b) => Fx.clash(feet(a), feet(b)),
  pull: (a, b) => Fx.pull(feet(a), feet(b)),
  charge: (i, color) => Fx.charge(feet(i), color),
  gloom: i => Fx.gloom(feet(i)),
  rocks: i => Fx.rocks(feet(i), 14),
  ring: (i, color) => Fx.ringing(feet(i), color ?? actors[i].def.ring),
};
export function fx(name, ...a) {
  try { SHOW[name](...a); } catch (e) { if (import.meta.env?.DEV) console.warn('fx', name, e); }
}

/* ---------- どっかんリレーの ばくだん（もっている 人が 両手で かかえる） ---------- */
let bombProto = null;
const BOMB = { at: [0, 0.035, 0.31], s: 0.52 }, fuseTip = new THREE.Vector3();
// counts＝人ごとの、もっている ばくだんの 数
export function setBombs(counts) { actors.forEach((a, i) => { a.bombs = counts[i] || 0; }); }
function carryBomb(a, t, dt) {
  const u = a.ch.userData, hold = a.bombs > 0 && t >= a.bombWait;
  u.carry = hold;
  if (!a.bomb) {
    if (!hold) return;
    if (!bombProto) { const b = new Batch(); Fx.bombShape(b); bombProto = b.build(); }
    a.bomb = bombProto.clone();
    a.bomb.position.fromArray(BOMB.at);
    u.bone.torso.add(a.bomb);
  }
  const o = a.bomb;
  a.bombS += ((hold ? BOMB.s * (a.bombs > 1 ? 1.14 : 1) : 0) - a.bombS) * Math.min(1, dt * 14);
  o.visible = a.bombS > 0.01;
  if (!o.visible) return;
  o.scale.setScalar(a.bombS * (1 + Math.sin(t * 9 + u.phase) * 0.035));   // どきどき ふくらむ
  o.rotation.z = Math.sin(t * 5 + u.phase) * 0.07;
  if (hold && (a.spark -= dt) < 0) {
    a.spark = 0.09;
    o.updateWorldMatrix(true, false);
    Fx.fuseSpark(o.localToWorld(fuseTip.set(0.11, 0.8, 0)));
  }
}

/* ---------- おとしあな ---------- */
let holes = [];
// いま ある あなを ぜんぶ かきなおす（list＝{ pos＝マスの番号, lane＝道 } の ならび。数だけでも よい）
export function setHoles(list) {
  for (const g of holes) { scene.remove(g); g.traverse(o => o.geometry?.dispose()); }
  holes = list.map(h => {
    const { pos, lane = 0 } = typeof h === 'number' ? { pos: h } : h;
    const b = new Batch();
    b.add(G.cyl(1, 26), 0x8A5A32, { at: [0, 0.016, 0], scale: [0.41, 0.022, 0.41], line: 0.014 });
    b.add(G.cyl(1, 26), 0x4A2F1C, { at: [0, 0.03, 0], scale: [0.35, 0.02, 0.35], line: 0 });
    b.add(G.cyl(1, 24), 0x1A1320, { at: [0, 0.04, 0.02], scale: [0.295, 0.02, 0.28], line: 0 });
    // まわりの 土の かたまりと 草
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2 + 0.3, s = 0.055 + (k % 3) * 0.018;
      b.add(G.blob(1, 0.16, k), k % 2 ? [0x8A5A32, 0xB98050] : [0xA97440, 0xD9AC74], { at: [Math.cos(a) * 0.385, 0.05, Math.sin(a) * 0.385], scale: [s * 1.2, s * 0.8, s], line: 0.011 });
    }
    const g = b.build();
    g.position.copy(tileAt(pos, lane).pos);
    scene.add(g);
    return g;
  });
}
// あなに ストンと おちて、ぴょこっと 出てくる
export async function fall(i) {
  const a = actors[i], ch = a.ch;
  ch.userData.busy = true;
  ch.userData.pose = 'hit';
  const s0 = ch.scale.x, r0 = ch.rotation.y, from = ch.position.clone(), hole = tileAt(a.pos, a.lane).pos, back = spotOf(a);
  await tween(0.4, k => {   // ふらふら
    ch.position.lerpVectors(from, hole, k);
    ch.rotation.y = r0 + Math.sin(k * Math.PI * 4) * 0.5;
  });
  await tween(0.35, k => {
    ch.position.y = hole.y - k * k * 1.1;
    ch.scale.setScalar(Math.max(0.001, s0 * (1 - 0.75 * k)));
    ch.rotation.y = r0 + k * Math.PI * 2;
  });
  sfx('land');
  Fx.rocks(hole, 12);
  ch.visible = false;
  await tween(0.35, () => {});
  ch.visible = true;
  await tween(0.4, k => {
    ch.position.lerpVectors(hole, back, k);
    ch.position.y += Math.sin(Math.PI * k) * 0.9 - (1 - k) * 0.5;
    ch.scale.setScalar(s0 * (0.3 + 0.7 * k));
  });
  ch.scale.setScalar(s0);
  ch.rotation.y = r0;
  ch.position.copy(back);
  dust(back);
  mood(ch, 'sad', 0.9);
}

export async function happy(i, times = 2) {
  const ch = actors[i].ch, body = ch.userData.body;
  ch.userData.busy = true;
  ch.userData.pose = 'joy';
  if (times >= 3 && actors[i].pos === GOAL) startFinale(i); else Fx.sparkle(ch.position, 10);
  const y0 = ch.position.y, r0 = ch.rotation.y;
  for (let n = 0; n < times; n++) {
    await tween(0.45, k => {
      const s = Math.sin(Math.PI * k);
      ch.position.y = y0 + s * 0.9;
      ch.rotation.y = r0 + (1 - (1 - k) * (1 - k)) * Math.PI * 2;
      body.scale.set(1 - 0.06 * s, 1 + 0.12 * s, 1);
    });
  }
  ch.position.y = y0;
  body.scale.set(1, 1, 1);
  mood(ch, 'joy', finale ? 1e9 : 0.7);
}

// しょんぼり（まちがえたとき）
export async function sad(i) {
  const ch = actors[i].ch, body = ch.userData.body;
  ch.userData.pose = 'sad';
  ch.userData.hold = 1.5;
  await tween(0.5, k => { const s = Math.sin(Math.PI * k); body.scale.set(1 + 0.1 * s, 1 - 0.15 * s, 1 + 0.1 * s); body.rotation.x = 0.25 * s; });
  body.rotation.x = 0;
}

/* ---------- ゆびで 島を 回す・大きくする（タイトルと「ぜんたい」のとき） ---------- */
let userYaw = 0, userTilt = 0, userZoom = 1;
const canTurn = () => view === 'orbit' || view === 'overview' || current < 0;
function setupDrag(canvas) {
  const pts = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', e => {
    if (!canTurn()) return;
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
  });
  canvas.addEventListener('pointermove', e => {
    const old = pts.get(e.pointerId);
    if (!old || !canTurn()) return;
    const now = { x: e.clientX, y: e.clientY };
    pts.set(e.pointerId, now);
    if (pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) userZoom = Math.min(1.6, Math.max(0.5, userZoom * pinch / d));
      pinch = d;
      return;
    }
    userYaw -= (now.x - old.x) * 0.008;
    userTilt = Math.min(0.5, Math.max(-0.45, userTilt + (now.y - old.y) * 0.004));
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    if (!canTurn()) return;
    e.preventDefault();
    userZoom = Math.min(1.6, Math.max(0.5, userZoom * (e.deltaY > 0 ? 1.1 : 0.9)));
  }, { passive: false });
}
// 上から見る 位置を、回した 角度・かたむき・大きさで かえる
function turned(h, d, yaw) {
  const rho = Math.hypot(h, d) * userZoom;
  const phi = Math.min(1.4, Math.max(0.35, Math.atan2(h, d) + userTilt));
  const a = yaw + userYaw;
  return new THREE.Vector3(Math.sin(a) * Math.cos(phi) * rho, Math.sin(phi) * rho, Math.cos(a) * Math.cos(phi) * rho);
}

/* ---------- カメラ ---------- */
let camFov = 40, camShift = 0, finale = false, finaleI = 0, finaleT = 0;
function startFinale(i) {
  finale = true; finaleI = i; finaleT = 0;
  Fx.fireworks(world.castleTop, world.goalDir, SC);
  Fx.confetti(actors[i].ch.position, 60);
  actors.forEach((a, k) => { if (k !== i) { a.ch.userData.pose = 'joy'; a.ch.userData.hold = 8; } });
}
let step = 0, free = null;   // 確認用
function cameraGoal(t) {
  if (free) return free;
  const narrow = innerWidth / innerHeight < 1;
  if (view === 'orbit' || current < 0) {
    // 島と 空を いっしょに 見せる。設定の パネルに かくれないように 左へ よせる
    return { pos: turned((narrow ? 24 : 12) * SC, (narrow ? 34 : 28.5) * SC, t * 0.05 + 0.5), look: new THREE.Vector3(0, narrow ? 1.5 : 2.4, 0), fov: 38, shift: narrow ? 0 : 0.17 };
  }
  if (view === 'overview') return { pos: turned((narrow ? 34 : 21) * SC, (narrow ? 26 : 19) * SC, 0), look: new THREE.Vector3(0, 0.6, 0), fov: 38 };
  const p = actors[finale ? finaleI : focus ?? current].ch.position;
  const out = new THREE.Vector3(p.x, 0, p.z);
  if (out.lengthSq() < 0.01) out.set(0, 0, 1);
  out.normalize();
  if (finale) {   // ゴール：ゆっくり 下がりながら お城と 花火を 見上げる
    const e = Math.min(1, finaleT / 5);
    return { pos: p.clone().addScaledVector(out, (narrow ? 11 : 7.5) + e * 3).add(new THREE.Vector3(0, 2.2 + e * 0.6, 0)), look: new THREE.Vector3(0, p.y + 2.2 + e * 0.5, 0), fov: 46 };
  }
  const d = narrow ? 9.6 : 7.4;
  return { pos: p.clone().addScaledVector(out, d).add(new THREE.Vector3(0, narrow ? 6.4 : 5.3, 0)), look: p.clone().addScaledVector(out, -0.55).add(new THREE.Vector3(0, 0.6, 0)), fov: 42 };
}

/* ---------- 光と 時間（先頭の 人が 進むほど 夕方→夜に なる） ---------- */
let day = 0;
function dayGoal() {
  if (view === 'orbit' || current < 0 || !actors.length) return 0;
  return Math.min(1, Math.max(0, (Math.max(...actors.map(a => a.pos)) / GOAL - 0.12) / 0.83));
}
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _c = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function light(t, dt) {
  day += (dayGoal() - day) * (1 - Math.exp(-dt * 0.7));
  mixSky(world.map.theme, day);
  hemi.color.copy(now.amb); hemi.groundColor.copy(now.gnd); hemi.intensity = now.ambI;
  sun.color.copy(now.sun); sun.intensity = now.sunI;
  scene.fog.color.copy(now.hor);
  scene.fog.near = 34 * SC; scene.fog.far = 150 * SC;
  // かげは 見ている ところに しぼって くっきり させる
  const near = view === 'follow' && current >= 0 && !finale, R = near ? 10.5 : 14.5 * SC;
  const c = _c.copy(near ? camLook : _x.set(0, 0, 0)), d = now.dir, cam = sun.shadow.camera;
  if (cam.right !== R) { Object.assign(cam, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 60 * Math.max(1, SC) }); cam.updateProjectionMatrix(); }
  _x.crossVectors(UP, d).normalize(); _y.crossVectors(d, _x);
  const tx = 2 * R / sun.shadow.mapSize.x, a = c.dot(_x), b = c.dot(_y);   // 1画素ずつ 動かして ちらつきを ふせぐ
  c.addScaledVector(_x, Math.round(a / tx) * tx - a).addScaledVector(_y, Math.round(b / tx) * tx - b);
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(d, 30 * Math.max(1, SC));
  U.uTime.value = t;
  U.uFade.value += ((view === 'follow' && current >= 0 && !finale ? 1 : 0) - U.uFade.value) * Math.min(1, dt * 3);
  if (current >= 0 && actors.length) U.uFocus.value.copy(actors[finale ? finaleI : focus ?? current].ch.position);
  U.uActors.value.forEach((v, i) => { if (actors[i] && actors[i].ch.visible) v.copy(actors[i].ch.position).setY(actors[i].ch.position.y + 0.5); else v.set(0, -99, 0); });
}

/* ---------- まいフレーム ---------- */
function stepAnims(dt) {
  for (const a of [...anims]) {
    a.t += dt;
    const k = Math.min(1, a.t / a.d);
    a.fn(k);
    if (k >= 1) { anims.delete(a); a.res(); }
  }
}
// 画面が かくれて 絵が 止まっても、動きの とちゅうで 止まらないように すすめる
// （オンラインで ゲームが 先へ 進めなくなるのを ふせぐ）
let lastFrame = performance.now();
setInterval(() => { if (anims.size && performance.now() - lastFrame > 300) stepAnims(0.1); }, 100);

let clockT = 0;
function frame() {
  lastFrame = performance.now();
  const raw = step || clock.getDelta(), dt = Math.min(raw, 0.05), t = clockT += dt;
  watchSpeed(raw);
  stepAnims(dt);
  actors.forEach((a, i) => {
    const u = a.ch.userData;
    if (!u.busy) {
      // おなじマスに何人いても重ならないように、すこしずつ自分の場所へ
      a.ch.position.lerp(spotOf(a), Math.min(1, dt * 8));
      const s = Math.sin(t * 3 + u.phase);
      u.body.scale.set(1 - s * 0.012, 1 + s * 0.025, 1 - s * 0.012);
      u.body.rotation.z = Math.sin(t * 1.7 + u.phase) * 0.035;
      const yaw = Math.atan2(camera.position.x - a.ch.position.x, camera.position.z - a.ch.position.z);
      a.ch.rotation.y = lerpAngle(a.ch.rotation.y, yaw, Math.min(1, dt * 4));
    } else u.body.rotation.z = 0;
    carryBomb(a, t, dt);
    poseCharacter(a.ch, t, dt);
    const on = i === current && !finale;
    u.ring.material.opacity += ((on ? 0.95 : 0) - u.ring.material.opacity) * 0.15;
    u.ring.scale.setScalar(1 + (on ? Math.sin(t * 4) * 0.08 : 0));
  });
  if (finale) finaleT += dt;
  world.update(t, dt, p => Fx.splash(p));
  const g = cameraGoal(t);
  const slowCam = view === 'orbit' || finale;
  camPos.lerp(g.pos, slowCam ? 1 - Math.pow(0.2, dt) : 1 - Math.pow(0.02, dt));
  camLook.lerp(g.look, 1 - Math.pow(finale ? 0.25 : 0.01, dt));
  camFov += (g.fov - camFov) * (1 - Math.pow(0.1, dt));
  camShift += ((g.shift || 0) - camShift) * (1 - Math.pow(0.1, dt));
  camera.position.copy(camPos);
  camera.lookAt(camLook);
  camera.fov = camFov;
  if (Math.abs(camShift) > 0.001) camera.setViewOffset(innerWidth, innerHeight, camShift * innerWidth, 0, innerWidth, innerHeight); else { camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  U.uPx.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camFov / 2)));
  light(t, dt);
  sky.update(camera, dt, SC);
  Fx.updateFx(t, dt);
  renderer.shadowMap.needsUpdate = frameNo++ % TIERS[tier].shadow === 0;
  renderer.render(scene, camera);
}

/* ---------- キャラの顔アイコン（画像）を作る ---------- */
export function makePortraits(size = 256) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(size, size, false);
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0xbfd8ff, 1.7));
  const l = new THREE.DirectionalLight(0xffffff, 2.0);
  l.position.set(2, 3, 4);
  sc.add(l);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  cam.position.set(0, 0.8, 2.3);
  cam.lookAt(0, 0.67, 0);
  const keep = { night: U.uNight.value, rim: U.uRim.value.clone() };
  U.uNight.value = 0; U.uRim.value.setHex(0xffffff);
  const out = {};
  for (const def of CHARACTERS) {
    const ch = makeCharacter(def);
    ch.userData.ring.visible = false;
    ch.rotation.y = -0.25;
    ch.userData.blink = 9;
    poseCharacter(ch, 0.4 - ch.userData.phase, 0.001);
    if (def.id === 'usagi') ch.scale.setScalar(0.88);
    sc.add(ch);
    r.render(sc, cam);
    out[def.id] = cv.toDataURL('image/png');
    sc.remove(ch);
  }
  U.uNight.value = keep.night; U.uRim.value.copy(keep.rim);
  r.dispose();
  r.forceContextLoss();
  return out;
}

// 確認用（npm run dev のときだけ）：画面が かくれていても 1まい 描いて 画像に する
if (import.meta.env.DEV) {
  window.__stage = {
    shot(frames = 30) {
      step = 1 / 60;   // いつも 同じ 速さで 進める
      for (let i = 0; i < frames; i++) frame();
      step = 0;
      return renderer.domElement.toDataURL('image/jpeg', 0.8);
    },
    setMap, setView, Fx, set free(v) { free = v; if (v) { camPos.copy(v.pos); camLook.copy(v.look); camFov = v.fov; camShift = 0; } },
    get tier() { return tier; }, set day(v) { day = v; }, get cam() { return camera; }, get actors() { return actors; }, get renderer() { return renderer; }, get scene() { return scene; },
  };
}
