// オリジナルのちびキャラ4人。ほねぐみつきで、うで・耳・しっぽ・顔が うごく
import * as THREE from 'three';
import { Batch, G, MAT, trs } from './batch.js';

export const CHARACTERS = [
  { id: 'tanuki', name: 'たぬき', color: 0xB98457, ui: '#B98457', ring: 0xFF8A3D },
  { id: 'neko', name: 'ねこ', color: 0xF6A04D, ui: '#F6A04D', ring: 0xFF5C7A },
  { id: 'usagi', name: 'うさぎ', color: 0xFFF1F4, ui: '#F7B6C6', ring: 0xB57BFF },
  { id: 'pengin', name: 'ペンギン', color: 0x3C4F86, ui: '#3C4F86', ring: 0x3FA9FF },
];

const S = 0.52, INK = 0x2b2233, CHEEK = 0xFF8FA6;
// ほね：[名前, 親, x, y, z]（大きさ S を かける前の 場所）
const BONES = [
  ['body', null, 0, 0, 0], ['torso', 'body', 0, 0.2, 0], ['head', 'torso', 0, 0.86, 0],
  ['earL', 'head', -0.36, 1.66, 0], ['earR', 'head', 0.36, 1.66, 0],
  ['armL', 'torso', -0.37, 0.74, 0.04], ['armR', 'torso', 0.37, 0.74, 0.04],
  ['footL', 'body', -0.2, 0.2, 0], ['footR', 'body', 0.2, 0.2, 0], ['tail', 'torso', 0, 0.42, -0.4],
  ['eyes', 'head', 0, 1.25, 0.5], ['eyesJoy', 'head', 0, 1.25, 0.5], ['eyesSad', 'head', 0, 1.25, 0.5],
  ['smile', 'head', 0, 1.05, 0.5], ['open', 'head', 0, 1.06, 0.5], ['frown', 'head', 0, 1.04, 0.5],
  ['prop', 'head', 0, 1.76, 0], ['bell', 'torso', 0, 0.8, 0.4],
];
const B = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const HEAD = { y: 1.26, s: [0.66, 0.585, 0.585] };
// 頭の 表面の 場所と 向き（顔の 部品を はりつける）
function onFace(x, y, push = 0) {
  const [a, b, c] = HEAD.s, dy = y - HEAD.y, z = c * Math.sqrt(Math.max(0.02, 1 - (x / a) ** 2 - (dy / b) ** 2));
  const n = new THREE.Vector3(x / (a * a), dy / (b * b), z / (c * c)).normalize();
  return { at: [x + n.x * push, y + n.y * push, z + n.z * push], rot: [Math.atan2(-n.y, n.z), Math.asin(n.x), 0] };
}
const darker = (c, k = 0.62) => new THREE.Color(c).multiplyScalar(k);
const lighter = (c, k = 0.4) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k);

function buildShape(def) {
  const b = new Batch().at(trs([0, 0, 0], 0, S)), c = def.color, id = def.id, bird = id === 'pengin';
  const fur = id === 'usagi' ? [0xF7DCE4, 0xFFFFFF] : [darker(c, 0.8), lighter(c, 0.16)];
  const belly = bird ? [0xE4ECFA, 0xffffff] : id === 'usagi' ? [0xFFD3E0, 0xFFF3F6] : [0xF7D9AE, 0xFFF3DC];
  const L = 0.021, GL = 0.1;
  const put = (geo, col, bone, o = {}) => b.add(geo, col, { line: L, glow: GL, ...o, bone: B[bone] });
  const face = (geo, col, bone, x, y, scale, push = 0, o = {}) => { const f = onFace(x, y, push); put(geo, col, bone, { line: 0, scale, ...f, ...o }); };

  // からだ・頭
  put(G.ball(16, 12), fur, 'torso', { at: [0, 0.52, 0], scale: [0.47, 0.45, 0.44] });
  put(G.ball(14, 10), belly, 'torso', { at: [0, 0.48, 0.2], scale: [0.335, 0.34, 0.275], line: 0 });
  put(G.ball(20, 14), fur, 'head', { at: [0, HEAD.y, 0], scale: HEAD.s });
  // 足・うで
  for (const s of [-1, 1]) {
    const f = s < 0 ? 'footL' : 'footR', a = s < 0 ? 'armL' : 'armR';
    if (bird) {
      put(G.ball(10, 7), [0xE8801E, 0xFFB452], f, { at: [s * 0.2, 0.07, 0.12], scale: [0.18, 0.08, 0.25] });
      put(G.ball(10, 7), fur, a, { at: [s * 0.5, 0.52, 0.02], scale: [0.09, 0.29, 0.19], rot: [0, 0, s * 0.42] });
    } else {
      const paw = id === 'usagi' ? 0xffffff : id === 'neko' ? 0xFFF3DC : darker(c, 0.55);
      put(G.ball(10, 7), [darker(paw, 0.85), paw], f, { at: [s * 0.2, 0.09, 0.1], scale: [0.17, 0.115, 0.24] });
      put(G.ball(10, 7), fur, a, { at: [s * 0.45, 0.58, 0.07], scale: [0.115, 0.19, 0.12], rot: [0, 0, s * 0.42] });
      put(G.ball(9, 6), paw, a, { at: [s * 0.51, 0.45, 0.08], scale: 0.105, line: 0 });
    }
  }
  // 目：ふつう・にこにこ・しょんぼり
  const ex = 0.225, ey = 1.25;
  if (id === 'tanuki') for (const s of [-1, 1]) face(G.ball(10, 7), [0x6B4630, 0x51321F], 'head', s * 0.25, 1.225, [0.185, 0.165, 0.06], -0.012, { rot: [onFace(s * 0.25, 1.225).rot[0], onFace(s * 0.25, 1.225).rot[1], s * 0.5] });
  if (bird) {
    for (const s of [-1, 1]) face(G.ball(14, 10), 0xffffff, 'head', s * 0.2, 1.24, [0.27, 0.31, 0.09], -0.045);
    face(G.ball(14, 10), 0xffffff, 'head', 0, 1.02, [0.36, 0.23, 0.1], -0.05);
  }
  for (const s of [-1, 1]) {
    const w = id === 'tanuki' ? 0.03 : 0.012;
    if (id === 'tanuki') face(G.ball(11, 9), 0xffffff, 'eyes', s * ex, ey, [0.115, 0.15, 0.03], w - 0.004);
    face(G.ball(11, 9), [0x7A4A9A, INK], 'eyes', s * ex, ey, [0.095, 0.132, 0.036], w);
    face(G.ball(9, 7), 0xffffff, 'eyes', s * ex + 0.03, ey + 0.055, [0.036, 0.044, 0.02], w + 0.03, { glow: 0.5 });
    face(G.ball(7, 6), 0xffffff, 'eyes', s * ex - 0.03, ey - 0.055, [0.018, 0.02, 0.012], w + 0.029, { glow: 0.4 });
    const ink = id === 'tanuki' ? 0xFFF3DC : INK;
    face(G.torus(0.2, 14, Math.PI), ink, 'eyesJoy', s * ex, ey - 0.03, [0.095, 0.105, 0.11], w + 0.012);
    const q = onFace(s * ex, ey - 0.03, w + 0.012);
    put(G.torus(0.2, 14, Math.PI), ink, 'eyesSad', { at: q.at, rot: [q.rot[0], q.rot[1], Math.PI + s * 0.18], scale: [0.09, 0.075, 0.1], line: 0 });
    const br = onFace(s * (ex + 0.01), ey + 0.17, 0.016);
    put(G.ball(8, 5), id === 'tanuki' ? 0x51321F : darker(bird ? 0x3C4F86 : id === 'usagi' ? 0xF09AB4 : c, 0.6), 'eyesSad', { at: br.at, rot: [br.rot[0], br.rot[1], -s * 0.42], scale: [0.085, 0.024, 0.02], line: 0 });
    // なみだ
    const td = onFace(s * (ex + 0.07), ey - 0.14, 0.03);
    put(G.ball(8, 6), [0x5CC4FF, 0xD6F2FF], 'eyesSad', { at: td.at, scale: [0.036, 0.056, 0.026], line: 0, glow: 0.4 });
    face(G.ball(9, 6), CHEEK, 'head', s * 0.4, 1.09, [0.095, 0.062, 0.03], 0.0);
  }
  // 口
  if (!bird) {
    const muz = id === 'tanuki' ? [0xF7D9AE, 0xFFF3DC] : id === 'neko' ? [0xFFE4C4, 0xFFF8EC] : null;
    if (muz) for (const s of [-1, 1]) face(G.ball(10, 7), muz, 'head', s * 0.085, 1.06, [0.13, 0.105, 0.07], 0);
    const my = 1.04, mp = muz ? 0.068 : 0.01;
    face(G.ball(8, 6), id === 'tanuki' ? INK : 0xF2708C, 'head', 0, 1.125, [0.055, 0.04, 0.035], muz ? 0.055 : 0.012);
    for (const s of [-1, 1]) { const q = onFace(s * 0.052, my, mp); put(G.torus(0.2, 10, Math.PI), INK, 'smile', { at: q.at, rot: [q.rot[0], q.rot[1], Math.PI], scale: [0.052, 0.05, 0.06], line: 0 }); }
    face(G.ball(10, 7), [0xFF8FA0, 0x8E2F45], 'open', 0, my - 0.03, [0.085, 0.092, 0.035], mp);
    face(G.torus(0.2, 12, Math.PI), INK, 'frown', 0, my - 0.045, [0.075, 0.055, 0.07], mp);
  } else {
    put(G.cone(12), [0xF08A20, 0xFFC25A], 'head', { at: [0, 1.13, 0.66], rot: [Math.PI / 2, 0, 0], scale: [0.115, 0.19, 0.07], line: 0.014 });
    put(G.cone(10), [0xD96A12, 0xF08A20], 'open', { at: [0, 1.06, 0.62], rot: [Math.PI / 2 + 0.5, 0, 0], scale: [0.085, 0.15, 0.045], line: 0.01 });
    put(G.ball(6, 5), 0xF08A20, 'smile', { at: [0, 1.12, 0.6], scale: 0.02, line: 0 });
    put(G.ball(6, 5), 0xF08A20, 'frown', { at: [0, 1.12, 0.6], scale: 0.02, line: 0 });
  }

  switch (id) {
    case 'tanuki': {
      for (const s of [-1, 1]) {
        const e = s < 0 ? 'earL' : 'earR';
        put(G.ball(10, 7), [darker(c, 0.5), darker(c, 0.66)], e, { at: [s * 0.42, 1.74, -0.02], scale: [0.18, 0.17, 0.1] });
        put(G.ball(8, 6), 0xF7C9A0, e, { at: [s * 0.415, 1.73, 0.06], scale: [0.1, 0.1, 0.045], line: 0 });
      }
      // しましまの しっぽ
      [[0, 0.5, -0.5, 0.19, 0], [0, 0.6, -0.68, 0.235, 1], [0, 0.76, -0.8, 0.225, 0], [0, 0.93, -0.83, 0.17, 1]].forEach(([x, y, z, r, d]) => put(G.ball(11, 8), d ? darker(c, 0.5) : fur, 'tail', { at: [x, y, z], scale: r }));
      // 頭の 葉っぱ
      put(G.ball(11, 6), [0x3FAE4E, 0xA4EC6C], 'prop', { at: [0.02, 1.885, 0.08], rot: [0.12, 0.5, 0.18], scale: [0.27, 0.035, 0.17] });
      put(G.cyl(0.6, 6), 0x3B8C42, 'prop', { at: [-0.21, 1.93, -0.04], rot: [0, 0.4, 1.0], scale: [0.02, 0.15, 0.02], line: 0.01 });
      put(G.ball(8, 5), 0xD2F7A0, 'prop', { at: [0.02, 1.912, 0.085], rot: [0.12, 0.5, 0.18], scale: [0.2, 0.018, 0.018], line: 0 });
      scarf(put, [0xF0702A, 0xFFA04C], 0xD95A1C);
      break;
    }
    case 'neko': {
      for (const s of [-1, 1]) {
        const e = s < 0 ? 'earL' : 'earR';
        put(G.cone(14), fur, e, { at: [s * 0.37, 1.8, 0], rot: [0, 0, -s * 0.36], scale: [0.21, 0.38, 0.13] });
        put(G.cone(12), 0xFFA9B8, e, { at: [s * 0.363, 1.775, 0.075], rot: [0.1, 0, -s * 0.36], scale: [0.12, 0.24, 0.07], line: 0 });
        // ひげ
        for (const k of [-1, 1]) put(G.cyl(1, 5), 0xffffff, 'head', { at: [s * 0.56, 1.075 + k * 0.045, 0.36], rot: [0, s * 0.55, Math.PI / 2 + s * k * 0.16], scale: [0.009, 0.25, 0.009], line: 0 });
      }
      for (const [dx, l] of [[-0.13, 0.085], [0, 0.12], [0.13, 0.085]]) { const f = onFace(dx, 1.68, 0.004); put(G.ball(8, 7), 0xD26C1C, 'head', { ...f, scale: [0.036, l, 0.03], line: 0 }); }
      for (const s of [-1, 1]) for (const k of [0, 1]) { const f = onFace(s * 0.6, 1.33 - k * 0.12, 0.0); put(G.ball(8, 6), 0xD26C1C, 'head', { ...f, scale: [0.09, 0.028, 0.03], line: 0 }); }
      // くるんと した しっぽ
      const n = 9;
      for (let i = 0; i < n; i++) { const a = i / (n - 1), th = -0.4 + a * 3.4; put(G.ball(8, 6), i > n - 3 ? 0xFFF3DC : i % 3 === 2 ? 0xD26C1C : fur, 'tail', { at: [0.05 + 0.14 * a * a, 0.68 - Math.cos(th) * 0.3, -0.44 - Math.sin(th) * 0.24 - 0.12 * a], scale: 0.105 - 0.02 * a }); }
      // 首わと すず
      put(G.torus(0.17, 18, Math.PI * 2), [0xD9304E, 0xFF6078], 'torso', { at: [0, 0.83, 0.02], rot: [Math.PI / 2, 0, 0], scale: [0.36, 0.36, 0.42], line: 0.014 });
      put(G.ball(10, 7), [0xF0A21C, 0xFFE36A], 'bell', { at: [0, 0.755, 0.42], scale: 0.095, line: 0.014, glow: 0.25 });
      put(G.ball(8, 5), 0x8A5A10, 'bell', { at: [0, 0.73, 0.507], scale: [0.05, 0.013, 0.016], line: 0 });
      break;
    }
    case 'usagi': {
      for (const s of [-1, 1]) {
        const e = s < 0 ? 'earL' : 'earR';
        put(G.ball(11, 10), fur, e, { at: [s * 0.27, 2.06, -0.04], rot: [0, 0, -s * 0.15], scale: [0.14, 0.44, 0.095] });
        put(G.ball(8, 9), 0xFFA9BC, e, { at: [s * 0.27, 2.05, 0.028], rot: [0, 0, -s * 0.15], scale: [0.075, 0.33, 0.045], line: 0 });
      }
      put(G.blob(1, 0.16, 4), [0xF3DCE4, 0xffffff], 'tail', { at: [0, 0.42, -0.48], scale: 0.17 });
      bow(put, 'prop', [0.3, 1.77, 0.16], 0.15, [0x8A4AE8, 0xC79BFF], [0.1, 0.3, -0.45]);
      bow(put, 'bell', [0, 0.82, 0.4], 0.13, [0x8A4AE8, 0xC79BFF], [-0.3, 0, 0]);
      break;
    }
    case 'pengin': {
      for (const [x, r, h] of [[-0.05, 0.35, 0.13], [0.03, -0.1, 0.17], [0.1, -0.5, 0.12]]) put(G.ball(8, 8), fur, 'prop', { at: [x, 1.86, 0], rot: [0.25, 0, r], scale: [0.045, h, 0.045] });
      put(G.cone(10), fur, 'tail', { at: [0, 0.3, -0.46], rot: [-1.9, 0, 0], scale: [0.14, 0.24, 0.07] });
      scarf(put, [0xD9263C, 0xFF5A66], 0xFFE3E3);
      break;
    }
  }
  return { solid: Batch.merge(b.solid, true), line: Batch.merge(b.line, true) };
}
function scarf(put, col, edge) {
  put(G.torus(0.3, 18, Math.PI * 2), col, 'torso', { at: [0, 0.84, 0.03], rot: [Math.PI / 2, 0, 0], scale: [0.36, 0.36, 0.44], line: 0.016 });
  put(G.slab(0.17, 0.05, 0.3, 0.02, 0.012), [col[0], col[1]], 'bell', { at: [0.2, 0.5, 0.42], rot: [-0.16, 0.25, 0.12], line: 0.014 });
  put(G.slab(0.175, 0.056, 0.05, 0.02, 0.01), edge, 'bell', { at: [0.217, 0.5, 0.42], rot: [-0.16, 0.25, 0.12], line: 0 });
  put(G.ball(8, 6), col, 'bell', { at: [0.18, 0.8, 0.4], scale: [0.1, 0.09, 0.08], line: 0.014 });
}
function bow(put, bone, [x, y, z], s, col, rot) {
  for (const k of [-1, 1]) put(G.ball(9, 6), col, bone, { at: [x + k * s * 0.85 * Math.cos(rot[2]), y + k * s * 0.85 * Math.sin(rot[2]), z], rot: [rot[0], rot[1], rot[2] + k * 0.3], scale: [s * 0.85, s * 0.6, s * 0.4], line: 0.013 });
  put(G.ball(8, 6), col[1], bone, { at: [x, y, z + s * 0.12], scale: s * 0.38, line: 0.01 });
}

const shapes = new Map();
const RING = new THREE.RingGeometry(0.36, 0.47, 48);
export function makeCharacter(def) {
  if (!shapes.has(def.id)) shapes.set(def.id, buildShape(def));
  const shape = shapes.get(def.id), root = new THREE.Group(), bone = {};
  const list = BONES.map(([name, parent, x, y, z]) => {
    const o = new THREE.Bone(), p = parent ? BONES[B[parent]] : null;
    o.position.set(x - (p ? p[2] : 0), y - (p ? p[3] : 0), z - (p ? p[4] : 0)).multiplyScalar(S);
    (p ? bone[parent] : root).add(o);
    bone[name] = o;
    return o;
  });
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  for (const [geo, mat] of [[shape.solid, MAT.chibi], [shape.line, MAT.chibiLine]]) {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = mat === MAT.chibi;
    root.add(m);
    m.bind(skeleton, new THREE.Matrix4());
  }
  // 足もとの輪（自分の番のときに光る）
  const ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: def.ring, transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025;
  ring.renderOrder = 2;
  root.add(ring);
  root.userData = { def, body: bone.body, bone, ring, skeleton, phase: Math.random() * 6.28, busy: false, pose: 'idle', hold: 0, now: { ...POSE.idle, carry: 0 }, carry: false, blink: 1 + Math.random() * 3, twitch: 2 + Math.random() * 4 };
  poseCharacter(root, 0, 1);
  return root;
}

/* ---------- ポーズと 表情 ---------- */
const POSE = {
  idle: { armX: 0.05, armZ: 0.12, head: 0, ear: 0, foot: 0, tail: 0, lean: 0, face: 'n' },
  hop:  { armX: 0.25, armZ: 1.4, head: -0.14, ear: 0.45, foot: 0.75, tail: 0.5, lean: 0.06, face: 'joy' },
  joy:  { armX: 0.25, armZ: 1.5, head: -0.16, ear: -0.12, foot: 0.12, tail: 0.45, lean: 0, face: 'joy' },
  sad:  { armX: -0.45, armZ: -0.1, head: 0.36, ear: 0.95, foot: 0, tail: -0.35, lean: 0.16, face: 'sad' },
  hit:  { armX: 0.2, armZ: 1.35, head: -0.3, ear: 0.7, foot: 0.4, tail: -0.2, lean: -0.22, face: 'sad' },
};
const KEYS = ['armX', 'armZ', 'head', 'ear', 'foot', 'tail', 'lean'];
const CARRY = { armX: -1.25, armZ: -0.7 };   // ものを 両手で かかえる ときの うで（u.carry が true の あいだ）
const show = (b, on) => b.scale.setScalar(on ? 1 : 0.0001);
// いまの ポーズに なめらかに 近づける（u.pose を かえると うごく）
export function poseCharacter(ch, t, dt) {
  const u = ch.userData, b = u.bone, n = u.now;
  if (u.hold > 0 && !u.busy) { u.hold -= dt; if (u.hold <= 0) u.pose = 'idle'; }
  const p = POSE[u.pose] || POSE.idle, k = 1 - Math.pow(0.00002, dt);
  for (const q of KEYS) n[q] += (p[q] - n[q]) * k;
  const T = t + u.phase, idle = u.pose === 'idle', joy = u.pose === 'joy';
  const wave = joy ? Math.sin(T * 16) * 0.3 : Math.sin(T * 2.2) * 0.06;
  // かかえて いる あいだは、どの ポーズでも うでを 前へ まわして 手を そえる
  n.carry += ((u.carry ? 1 : 0) - n.carry) * k;
  const c = n.carry, ax = n.armX + (CARRY.armX - n.armX) * c, az = n.armZ + (CARRY.armZ - n.armZ) * c;
  const swing = (idle ? Math.sin(T * 1.6) * 0.1 : 0) * (1 - c), wv = wave * (1 - c);
  b.armL.rotation.set(ax + swing, 0, -az - wv);
  b.armR.rotation.set(ax - swing, 0, az - (joy ? -wv : wv));
  b.head.rotation.set(n.head + Math.sin(T * 1.5) * 0.025, idle ? Math.sin(T * 0.7) * 0.14 : 0, Math.sin(T * 0.9) * 0.05 + (joy ? Math.sin(T * 8) * 0.07 : 0));
  u.twitch -= dt;
  const tw = u.twitch < 0.35 ? Math.sin(u.twitch / 0.35 * Math.PI * 3) * 0.24 : 0;
  if (u.twitch < 0) u.twitch = 2.5 + Math.random() * 5;
  b.earL.rotation.set(-n.ear * 0.5, 0, n.ear * 0.75 + Math.sin(T * 1.9) * 0.03);
  b.earR.rotation.set(-n.ear * 0.5, 0, -n.ear * 0.75 + tw - Math.sin(T * 1.9 + 1) * 0.03);
  b.footL.rotation.x = n.foot;
  b.footR.rotation.x = n.foot * 0.7;
  b.tail.rotation.set(-n.tail * 0.5, Math.sin(T * (joy ? 13 : 3.1)) * (joy ? 0.55 : 0.28), 0);
  b.torso.rotation.x = n.lean;
  b.prop.rotation.set(Math.sin(T * 2.4) * 0.05 - n.foot * 0.2, 0, Math.sin(T * 1.8) * 0.06);
  b.bell.rotation.x = Math.sin(T * 2.8) * 0.06 - n.foot * 0.45;
  // まばたき
  u.blink -= dt;
  const bl = u.blink < 0.13 ? 0.1 + 0.9 * Math.abs(u.blink / 0.065 - 1) : 1;
  if (u.blink < 0) u.blink = Math.random() < 0.2 ? 0.25 : 1.8 + Math.random() * 3.4;
  const f = p.face;
  show(b.eyes, f === 'n'); if (f === 'n') b.eyes.scale.y = Math.min(1, bl);
  show(b.eyesJoy, f === 'joy'); show(b.eyesSad, f === 'sad');
  show(b.smile, f === 'n'); show(b.open, f === 'joy'); show(b.frown, f === 'sad');
}
