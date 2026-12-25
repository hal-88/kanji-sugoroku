// 島に おく もの：木・草花・家・屋台・街灯・お城・小島・船・気球など。
// どれも Batch（まとめて 1つに する 入れもの）に 部品を 足すだけ。
import * as THREE from 'three';
import { G } from './batch.js';

const PI = Math.PI;
const WOOD = [0x7A4B2A, 0xB07C4A], WOOD2 = [0x9A6537, 0xD0995E];
const memo = {};
const once = (k, f) => (memo[k] ||= f());
// はた・ほ（よこに 6つに わけて 風で なびく）
const cloth = () => once('cloth', () => new THREE.BoxGeometry(1, 1, 1, 7, 1, 1));
// 気球の たてじま 1まい
const gore = () => once('gore', () => new THREE.SphereGeometry(1, 4, 14, 0, PI / 5));
// 半円の かべ（門・とびら）
const arch = () => once('arch', () => new THREE.CylinderGeometry(1, 1, 1, 14, 1, false, -PI / 2, PI).rotateX(-PI / 2));

/* ---------- 木 ---------- */
export function roundTree(b, m, [lo, hi], rand, { big = 1 } = {}) {
  b.at(m);
  const k = 0.9 + rand() * 0.25;
  b.add(G.cyl(0.62, 7), WOOD, { at: [0, 0.3, 0], scale: [0.1, 0.62, 0.1], line: 0.02 });
  b.add(G.cyl(0.6, 5), WOOD, { at: [0.13, 0.5, 0.02], scale: [0.045, 0.34, 0.045], rot: [0, 0, -0.75], line: 0.014 });
  b.add(G.blob(2, 0.05, 1), [lo, hi], { at: [0, 0.98 * k, 0], scale: [0.5 * big, 0.45 * big, 0.48 * big], sway: 0.8 });
  b.add(G.blob(1, 0.06, 2), [lo, hi], { at: [0.33, 0.8 * k, 0.12], scale: 0.3, sway: 0.7 });
  b.add(G.blob(1, 0.06, 3), [lo, hi], { at: [-0.32, 0.84 * k, 0.04], scale: 0.31, sway: 0.7 });
  b.add(G.blob(1, 0.06, 4), [lo, hi], { at: [0.05, 1.3 * k, -0.06], scale: 0.3, sway: 1 });
}
export function pineTree(b, m, [lo, hi], rand) {
  b.at(m);
  const r = 0.9 + rand() * 0.2;
  b.add(G.cyl(0.8, 6), WOOD, { at: [0, 0.16, 0], scale: [0.09, 0.34, 0.09], line: 0.018 });
  [[0.46, 0.6, 0.52], [0.37, 0.54, 0.88], [0.26, 0.48, 1.2]].forEach(([w, h, y], i) =>
    b.add(G.cone(9), [lo, hi], { at: [0, y, 0], scale: [w * r, h, w * r], rot: [0, i * 0.5, 0], sway: 0.25 + i * 0.3 }));
}
export function palmTree(b, m, rand) {
  b.at(m);
  let x = 0, y = 0, a = 0.08;
  for (let i = 0; i < 5; i++) {
    b.add(G.cyl(0.78, 7), i % 2 ? [0xA9794A, 0xC79A66] : [0x9A6B40, 0xB98A58], { at: [x + Math.sin(a) * 0.15, y + 0.15, 0], scale: [0.1 - i * 0.008, 0.33, 0.1 - i * 0.008], rot: [0, 0, -a], line: 0.018 });
    x += Math.sin(a) * 0.3; y += Math.cos(a) * 0.3; a += 0.09;
  }
  const n = 7;
  for (let i = 0; i < n; i++) {
    const q = i / n * PI * 2 + rand() * 0.3, c = [0x2E9E62, 0x7FDB72];
    b.add(G.ball(8, 6), c, { at: [x + Math.cos(q) * 0.27, y + 0.06, Math.sin(q) * 0.27], scale: [0.32, 0.045, 0.12], rot: [0, -q, 0.12], sway: 1.4, line: 0.016 });
    b.add(G.ball(8, 6), c, { at: [x + Math.cos(q) * 0.66, y - 0.12, Math.sin(q) * 0.66], scale: [0.27, 0.04, 0.1], rot: [0, -q, -0.72], sway: 2.2, line: 0.016 });
  }
  for (let i = 0; i < 3; i++) b.add(G.ball(8, 6), 0x7A4B2A, { at: [x + Math.cos(i * 2.1) * 0.1, y - 0.06, Math.sin(i * 2.1) * 0.1], scale: 0.075, line: 0.014 });
}
export function bush(b, m, [lo, hi], berry) {
  b.at(m);
  b.add(G.blob(1, 0.06, 2), [lo, hi], { at: [0, 0.15, 0], scale: [0.27, 0.22, 0.25], sway: 0.2, line: 0.02 });
  b.add(G.blob(1, 0.06, 4), [lo, hi], { at: [0.22, 0.11, 0.06], scale: [0.18, 0.15, 0.17], sway: 0.2, line: 0.02 });
  b.add(G.blob(1, 0.06, 5), [lo, hi], { at: [-0.2, 0.1, 0.05], scale: [0.17, 0.14, 0.16], sway: 0.2, line: 0.02 });
  if (berry) for (const [x, y, z] of [[0.08, 0.3, 0.17], [-0.1, 0.23, 0.22], [0.24, 0.2, 0.18], [-0.22, 0.18, 0.16]]) b.add(G.ball(5, 3), berry, { at: [x, y, z], scale: 0.036, line: 0 });
}
export function rock(b, m, seed = 1) {
  b.at(m);
  b.add(G.rock(seed), [0x8E8BA6, 0xC9C6D6], { at: [0, 0.1, 0], scale: [0.26, 0.2, 0.22], line: 0.02 });
  b.add(G.rock(seed + 2), [0x9A97B0, 0xD5D2E0], { at: [0.25, 0.05, 0.08], scale: [0.13, 0.1, 0.12], line: 0.016 });
}

/* ---------- 草花 ---------- */
export function flowers(b, m, kind, color, rand) {
  b.at(m);
  const n = kind === 'sun' ? 3 : 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2 + rand(), r = 0.08 + rand() * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (kind === 'sun') {   // ひまわり
      const h = 0.42 + rand() * 0.2, q = a * 0.3;
      b.add(G.cyl(0.8, 5), 0x3E9E4E, { at: [x, h / 2, z], scale: [0.02, h, 0.02], sway: 0.5, line: 0 });
      b.add(G.ball(6, 4), 0x58BE5A, { at: [x + 0.06, h * 0.45, z], scale: [0.08, 0.015, 0.04], rot: [0, 0, 0.4], sway: 0.5, line: 0 });
      b.add(G.bloom(0.7, 7), [0xFF9F1C, 0xFFD93B], { at: [x, h, z + 0.02], scale: 0.125, rot: [-0.45, q, 0], sway: 0.6, line: 0.012 });
      b.add(G.ball(7, 4), 0x7A4320, { at: [x, h + 0.015, z + 0.05], scale: [0.052, 0.052, 0.03], rot: [-0.45, q, 0], sway: 0.6, line: 0 });
    } else {
      const h = 0.14 + rand() * 0.12, c = Array.isArray(color) ? color[i % color.length] : color;
      b.add(G.cone(4), 0x4FAF52, { at: [x, h / 2, z], scale: [0.018, h * 1.1, 0.018], sway: 0.35, line: 0 });
      if (kind === 'tulip') b.add(G.ball(7, 6), [c, 0xFFE4EE], { at: [x, h + 0.03, z], scale: [0.05, 0.065, 0.05], sway: 0.4, line: 0.011 });
      else {
        b.add(G.bloom(), c, { at: [x, h + 0.01, z], scale: 0.062, rot: [-1.2, 0, a], sway: 0.4, line: 0.011 });
        b.add(G.ball(5, 3), 0xFFE27A, { at: [x, h + 0.032, z], scale: 0.022, sway: 0.4, line: 0 });
      }
    }
  }
}
export function tuft(b, m, [lo, hi], rand) {
  b.at(m);
  for (let i = 0; i < 4; i++) {
    const a = rand() * 6.3, h = 0.13 + rand() * 0.1;
    b.add(G.cone(4), [lo, hi], { at: [Math.cos(a) * 0.06, h / 2, Math.sin(a) * 0.06], scale: [0.024, h, 0.024], rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], sway: 0.3, line: 0 });
  }
}
export function mushroom(b, m, c = 0xFF6B6B) {
  b.at(m);
  for (const [x, z, s] of [[0, 0, 1], [0.16, 0.06, 0.62], [-0.1, 0.13, 0.5]]) {
    b.add(G.cyl(0.8, 7), 0xFFF3E0, { at: [x, 0.08 * s, z], scale: [0.045 * s, 0.17 * s, 0.045 * s], line: 0.012 });
    b.add(G.ball(9, 6), [0xD94A56, c], { at: [x, 0.17 * s, z], scale: [0.12 * s, 0.085 * s, 0.12 * s], line: 0.014 });
    b.add(G.ball(5, 4), 0xffffff, { at: [x + 0.05 * s, 0.235 * s, z + 0.04 * s], scale: 0.022 * s, line: 0 });
    b.add(G.ball(5, 4), 0xffffff, { at: [x - 0.045 * s, 0.225 * s, z + 0.06 * s], scale: 0.018 * s, line: 0 });
  }
}
export function pumpkin(b, m, s = 1) {
  b.at(m);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2;
    b.add(G.ball(8, 7), [0xD9601E, 0xFFA23D], { at: [Math.cos(a) * 0.075 * s, 0.12 * s, Math.sin(a) * 0.075 * s], scale: [0.1 * s, 0.125 * s, 0.1 * s], line: 0.016 });
  }
  b.add(G.cyl(0.6, 5), 0x5E8A3A, { at: [0, 0.27 * s, 0], scale: [0.026 * s, 0.09 * s, 0.026 * s], rot: [0, 0, 0.3], line: 0.01 });
}
export function fence(b, m, n = 3) {
  b.at(m);
  for (let i = 0; i <= n; i++) b.add(G.box(), WOOD2, { at: [(i - n / 2) * 0.34, 0.14, 0], scale: [0.06, 0.3, 0.06], line: 0.014 });
  for (const y of [0.1, 0.21]) b.add(G.box(), 0xD6A56B, { at: [0, y, 0], scale: [n * 0.34 + 0.08, 0.045, 0.035], line: 0.012 });
}

/* ---------- 街灯 ---------- */
export function lamp(b, m, glows, pos) {
  b.at(m);
  b.add(G.cyl(0.7, 8), 0x5C5478, { at: [0, 0.05, 0], scale: [0.09, 0.1, 0.09], line: 0.014 });
  b.add(G.cyl(0.8, 6), [0x5C5478, 0x7C74A0], { at: [0, 0.46, 0], scale: [0.03, 0.8, 0.03], line: 0.014 });
  b.add(G.ball(9, 7), [0xFFE3A0, 0xFFF7DC], { at: [0, 0.93, 0], scale: [0.095, 0.11, 0.095], glow: 1, line: 0.016 });
  b.add(G.cone(8), 0x5C5478, { at: [0, 1.07, 0], scale: [0.12, 0.1, 0.12], line: 0.014 });
  glows.push([pos.x, pos.y + 0.93, pos.z, 1.5]);
}

/* ---------- 家・風車・屋台 ---------- */
export function house(b, m, wall, roof, rand) {
  b.at(m);
  const tall = rand() < 0.4 ? 1.25 : 1;
  b.add(G.slab(1, 0.9, 0.1, 0.08, 0.03), 0xBDB4C8, { at: [0, 0, 0], line: 0.016 });
  b.add(G.box(), [new THREE.Color(wall).multiplyScalar(0.86), wall], { at: [0, 0.08 + 0.3 * tall, 0], scale: [0.82, 0.6 * tall, 0.7], line: 0.022 });
  for (const x of [-0.4, 0.4]) b.add(G.box(), 0xB07C4A, { at: [x, 0.08 + 0.3 * tall, 0.34], scale: [0.06, 0.6 * tall, 0.05], line: 0 });
  const y = 0.08 + 0.6 * tall, hi = new THREE.Color(roof).lerp(new THREE.Color(0xffffff), 0.18);
  b.add(G.roof(), [0xE9DEC8, 0xFFF8EA], { at: [0, y, 0], scale: [0.82, 0.44, 0.7], line: 0 });
  for (const s of [-1, 1]) b.add(G.box(), [roof, hi], { at: [s * 0.25, y + 0.22, 0], scale: [0.66, 0.075, 0.9], rot: [0, 0, -s * 0.82], line: 0.022 });
  b.add(G.box(), [0xB98A86, 0xD8AFA8], { at: [0.24, y + 0.42, -0.15], scale: [0.13, 0.34, 0.13], line: 0.016 });
  // とびらと まど（夜は あかりが つく）
  b.add(G.box(), 0x8A5A3A, { at: [-0.17, 0.27, 0.355], scale: [0.2, 0.32, 0.03], line: 0.012 });
  b.add(arch(), 0x8A5A3A, { at: [-0.17, 0.43, 0.355], scale: [0.1, 0.1, 0.03], line: 0.012 });
  b.add(G.ball(5, 4), 0xFFD45C, { at: [-0.11, 0.28, 0.38], scale: 0.018, line: 0 });
  b.add(G.box(), 0xffffff, { at: [0.2, 0.4, 0.352], scale: [0.25, 0.23, 0.025], line: 0.01 });
  b.add(G.box(), [0x8FD0F5, 0xCDEEFF], { at: [0.2, 0.4, 0.36], scale: [0.2, 0.18, 0.025], glow: 1, line: 0 });
  b.add(G.box(), 0xffffff, { at: [0.2, 0.4, 0.37], scale: [0.022, 0.18, 0.02], line: 0 });
  b.add(G.box(), 0xB07C4A, { at: [0.2, 0.255, 0.39], scale: [0.28, 0.055, 0.07], line: 0.01 });
  for (const [x, c] of [[0.1, 0xFF7B9C], [0.2, 0xFFD45C], [0.3, 0xFF7B9C]]) b.add(G.ball(6, 5), c, { at: [x, 0.305, 0.4], scale: 0.036, line: 0 });
  b.add(G.cyl(1, 12), [0x8FD0F5, 0xCDEEFF], { at: [0, y + 0.17, 0.352], scale: [0.075, 0.02, 0.075], rot: [PI / 2, 0, 0], glow: 1, line: 0.012 });
}
export function windmill(b, m) {
  b.at(m);
  b.add(G.cyl(1, 14), 0xBDB4C8, { at: [0, 0.06, 0], scale: [0.52, 0.12, 0.52], line: 0.018 });
  b.add(G.cyl(0.7, 14), [0xEADFCB, 0xFFFBF0], { at: [0, 0.72, 0], scale: [0.42, 1.25, 0.42], line: 0.024 });
  b.add(G.cone(14), [0xD8524E, 0xFF8A72], { at: [0, 1.58, 0], scale: [0.4, 0.5, 0.4], line: 0.024 });
  b.add(G.box(), 0x8A5A3A, { at: [0, 0.26, 0.375], scale: [0.2, 0.34, 0.06], rot: [-0.1, 0, 0], line: 0.012 });
  b.add(G.box(), [0x8FD0F5, 0xCDEEFF], { at: [0, 0.8, 0.325], scale: [0.13, 0.16, 0.05], rot: [-0.1, 0, 0], glow: 1, line: 0.012 });
  b.add(G.cyl(1, 8), 0x8A5A3A, { at: [0, 1.32, 0.36], scale: [0.045, 0.2, 0.045], rot: [PI / 2, 0, 0], line: 0.012 });
}
export function sails(b) {   // 風車の はね（べつに まわす）
  b.at();
  b.add(G.ball(8, 6), 0xFFD45C, { scale: 0.075, line: 0.014 });
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2, c = Math.cos(a), s = Math.sin(a);
    b.add(G.box(), 0x8A5A3A, { at: [-s * 0.4, c * 0.4, 0], scale: [0.035, 0.8, 0.03], rot: [0, 0, a], line: 0.01 });
    b.add(G.box(), i % 2 ? 0xFFF8EA : 0xFFB3A8, { at: [-s * 0.5 + c * 0.1, c * 0.5 + s * 0.1, 0.01], scale: [0.18, 0.55, 0.02], rot: [0, 0, a], line: 0.012 });
  }
}
// お店の 屋台（しましまの 屋根・+z が 正面）
export function stall(b, m, glows, pos) {
  b.at(m);
  b.add(G.slab(1.34, 0.86, 0.07, 0.1, 0.02), 0xC7BBD6, { line: 0.016 });
  b.add(G.box(), [0x8E5BC4, 0xB98AF0], { at: [0, 0.27, 0.12], scale: [1.12, 0.42, 0.36], line: 0.02 });
  b.add(G.box(), WOOD2, { at: [0, 0.5, 0.14], scale: [1.24, 0.06, 0.48], line: 0.016 });
  for (let i = 0; i < 4; i++) b.add(G.box(), 0xE5D2FF, { at: [-0.42 + i * 0.28, 0.27, 0.305], scale: [0.13, 0.3, 0.012], line: 0 });
  for (const x of [-0.58, 0.58]) for (const z of [-0.3, 0.3]) b.add(G.cyl(1, 6), WOOD2, { at: [x, 0.6, z], scale: [0.032, 1.12, 0.032], line: 0.014 });
  b.add(G.box(), [0x6F47A0, 0x9468CC], { at: [0, 0.62, -0.31], scale: [1.14, 1.05, 0.04], line: 0.016 });
  // しましまの 屋根と ひらひら
  const n = 7, w = 1.44 / n;
  for (let i = 0; i < n; i++) {
    const x = -0.72 + w * (i + 0.5), c = i % 2 ? [0xF3EAFF, 0xffffff] : [0x9A5FE0, 0xC39BFF];
    b.add(G.box(), c, { at: [x, 1.26, 0.06], scale: [w, 0.05, 1.04], rot: [0.32, 0, 0], line: 0.018 });
    b.add(G.cyl(1, 10), c[1], { at: [x, 1.06, 0.56], scale: [w / 2, 0.035, w / 2], rot: [PI / 2, 0, 0], line: 0.012 });
  }
  // かんばんの コイン
  b.add(G.cyl(1, 18), [0xF0A51E, 0xFFD94A], { at: [0, 1.62, -0.1], scale: [0.22, 0.07, 0.22], rot: [PI / 2, 0, 0], line: 0.02 });
  b.add(G.star(0.48, 0.3), 0xFFF6CF, { at: [0, 1.62, -0.05], scale: [0.11, 0.11, 0.08], line: 0 });
  // ならんだ しなもの（カード・玉・びん）
  [[-0.42, 0xFF7A9A], [-0.3, 0x6EC1FF], [-0.18, 0xFFD45C]].forEach(([x, c], i) => b.add(G.slab(0.11, 0.16, 0.02, 0.02, 0.006), c, { at: [x, 0.6, 0.18], rot: [1.2, 0.1 * i, 0], line: 0.01 }));
  b.add(G.ball(9, 7), [0x3FC0B4, 0x9BF0E6], { at: [0.06, 0.61, 0.2], scale: 0.075, line: 0.012 });
  b.add(G.ball(9, 7), [0xF0803C, 0xFFC07A], { at: [0.22, 0.6, 0.22], scale: 0.065, line: 0.012 });
  b.add(G.cyl(0.7, 8), [0x6CC96E, 0xC8F5B8], { at: [0.4, 0.62, 0.18], scale: [0.06, 0.16, 0.06], line: 0.012 });
  b.add(G.ball(6, 5), 0xB07C4A, { at: [0.4, 0.72, 0.18], scale: 0.035, line: 0 });
  // ちょうちん
  for (const x of [-0.66, 0.66]) {
    b.add(G.ball(9, 7), [0xFF9A5C, 0xFFD9A0], { at: [x, 0.92, 0.5], scale: [0.08, 0.1, 0.08], glow: 1, line: 0.014 });
    const v = new THREE.Vector3(x, 0.92, 0.5).applyMatrix4(m);
    glows.push([v.x, v.y, v.z, 1.3]);
  }
}
// スタートの 門（まく つき）
export function startGate(b, m) {
  b.at(m);
  for (const x of [-0.78, 0.78]) {
    b.add(G.cyl(0.9, 8), 0xffffff, { at: [x, 0.7, 0], scale: [0.06, 1.4, 0.06], line: 0.016 });
    for (let i = 0; i < 3; i++) b.add(G.cyl(1, 8), 0x46B86A, { at: [x, 0.25 + i * 0.42, 0], scale: [0.064, 0.16, 0.064], line: 0 });
    b.add(G.ball(9, 7), [0xF0A51E, 0xFFE27A], { at: [x, 1.46, 0], scale: 0.1, line: 0.016 });
  }
  b.add(G.box(), [0x3FA862, 0x7BD88F], { at: [0, 1.3, 0], scale: [1.5, 0.26, 0.05], line: 0.018 });
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) b.add(G.box(), 0xffffff, { at: [-0.63 + i * 0.14, 1.3 + (i % 2 ? 0.045 : -0.045), s * 0.026], scale: [0.14, 0.09, 0.012], line: 0, glow: 0.2 });
  for (let i = 0; i < 7; i++) b.add(G.cone(3), [0xFF7A9A, 0xFFD45C, 0x6EC1FF][i % 3], { at: [-0.6 + i * 0.2, 1.1, 0], scale: [0.075, 0.13, 0.02], rot: [PI, 0, 0], line: 0.01 });
}
export function pier(b, m) {
  b.at(m);
  for (let i = 0; i < 8; i++) b.add(G.box(), i % 2 ? 0xCB9862 : 0xBE8A54, { at: [0, 0.2, i * 0.27], scale: [0.86, 0.06, 0.24], line: 0.014 });
  for (const x of [-0.42, 0.42]) for (const z of [0.1, 0.95, 1.85]) b.add(G.cyl(0.9, 7), WOOD, { at: [x, 0.08, z], scale: [0.055, 0.62, 0.055], line: 0.014 });
}

/* ---------- お城（+z が 門） ---------- */
export function castle(b, m, glows) {
  b.at(m);
  const W = [0xE6DCEB, 0xFFFDF6], RED = [0xE0486E, 0xFF92A6], BLUE = [0x4A86E0, 0x9CD2FF], WIN = [0xFFC65C, 0xFFE9A8];
  b.add(G.cyl(0.97, 26), [0x9C93B4, 0xCFC6DC], { at: [0, 0.1, 0], scale: [1.24, 0.34, 1.24], line: 0.022 });
  b.add(G.cyl(0.98, 24), W, { at: [0, 0.66, 0], scale: [1.0, 0.82, 1.0], line: 0.022 });
  b.add(G.torus(0.05, 26), 0xD9C6A0, { at: [0, 1.05, 0], scale: [1.0, 1.0, 1.0], rot: [PI / 2, 0, 0], line: 0 });
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * PI * 2; b.add(G.box(), W, { at: [Math.sin(a) * 0.95, 1.14, Math.cos(a) * 0.95], scale: [0.17, 0.16, 0.12], rot: [0, a, 0], line: 0.014 }); }
  // すみの 塔
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + i * PI / 2, x = Math.sin(a) * 0.95, z = Math.cos(a) * 0.95, h = i === 0 || i === 3 ? 1.5 : 1.75;
    b.add(G.cyl(0.92, 14), W, { at: [x, 0.24 + h / 2, z], scale: [0.25, h, 0.25], line: 0.02 });
    b.add(G.cyl(1, 14), 0xE7D3A8, { at: [x, 0.24 + h, z], scale: [0.28, 0.09, 0.28], line: 0.014 });
    b.add(G.cone(14), BLUE, { at: [x, 0.24 + h + 0.36, z], scale: [0.33, 0.66, 0.33], line: 0.022 });
    b.add(G.ball(8, 6), [0xF0A51E, 0xFFE27A], { at: [x, 0.24 + h + 0.72, z], scale: 0.055, line: 0.012 });
    b.add(G.slab(0.1, 0.2, 0.03, 0.05, 0.006), WIN, { at: [x + Math.sin(a) * 0.23, 0.24 + h * 0.72, z + Math.cos(a) * 0.23], rot: [PI / 2, 0, -a], glow: 1, line: 0.012 });
  }
  // 本丸
  b.add(G.cyl(0.93, 20), W, { at: [0, 1.68, 0], scale: [0.62, 1.32, 0.62], line: 0.022 });
  b.add(G.cyl(1, 20), 0xE7D3A8, { at: [0, 2.34, 0], scale: [0.7, 0.12, 0.7], line: 0.018 });
  b.add(G.cone(20), RED, { at: [0, 2.94, 0], scale: [0.8, 1.12, 0.8], line: 0.026 });
  b.add(G.torus(0.09, 20), 0xFFD9E0, { at: [0, 2.44, 0], scale: [0.77, 0.77, 0.5], rot: [PI / 2, 0, 0], line: 0 });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * PI * 2;
    b.add(G.slab(0.13, 0.28, 0.03, 0.06, 0.006), WIN, { at: [Math.sin(a) * 0.585, 1.92, Math.cos(a) * 0.585], rot: [PI / 2, 0, -a], glow: 1, line: 0.014 });
  }
  // よこに つき出た 小さい 塔
  for (const s of [-1, 1]) {
    b.add(G.cyl(0.94, 12), W, { at: [s * 0.56, 2.06, 0.16], scale: [0.2, 0.72, 0.2], line: 0.018 });
    b.add(G.cone(12), W[0], { at: [s * 0.56, 1.6, 0.16], scale: [0.2, 0.24, 0.2], rot: [PI, 0, 0], line: 0.014 });
    b.add(G.cone(12), RED, { at: [s * 0.56, 2.68, 0.16], scale: [0.27, 0.52, 0.27], line: 0.02 });
    b.add(G.ball(7, 5), [0xF0A51E, 0xFFE27A], { at: [s * 0.56, 2.96, 0.16], scale: 0.045, line: 0.01 });
    b.add(G.slab(0.08, 0.16, 0.03, 0.04, 0.006), WIN, { at: [s * 0.56, 2.16, 0.35], rot: [PI / 2, 0, 0], glow: 1, line: 0.01 });
  }
  // 門と かいだん
  b.add(G.box(), [0xD5C9DE, 0xF6EFF2], { at: [0, 0.62, 0.93], scale: [0.72, 0.76, 0.3], line: 0.02 });
  b.add(arch(), [0xEFE6EE, 0xFFFDF6], { at: [0, 1.0, 0.93], scale: [0.36, 0.3, 0.3], line: 0.02 });
  b.add(G.box(), [0x7B4A2A, 0xA8703E], { at: [0, 0.5, 1.075], scale: [0.42, 0.5, 0.04], line: 0.014 });
  b.add(arch(), [0xA8703E, 0xB97E48], { at: [0, 0.75, 1.075], scale: [0.21, 0.21, 0.04], line: 0.014 });
  b.add(G.box(), 0x5E3820, { at: [0, 0.58, 1.1], scale: [0.02, 0.66, 0.02], line: 0 });
  for (const s of [-1, 1]) b.add(G.ball(6, 5), 0xFFD45C, { at: [s * 0.05, 0.54, 1.11], scale: 0.025, line: 0 });
  b.add(G.star(0.48, 0.3), [0xF0A51E, 0xFFE27A], { at: [0, 1.13, 1.1], scale: [0.1, 0.1, 0.08], glow: 0.6, line: 0.012 });
  for (let i = 0; i < 2; i++) b.add(G.box(), 0xCFC6DC, { at: [0, 0.2 - i * 0.09, 1.16 + i * 0.07], scale: [0.6, 0.09, 0.12], line: 0.012 });
  // はた
  for (const s of [-1, 1]) {
    b.add(G.cyl(1, 5), 0xB07C4A, { at: [s * 0.33, 1.44, 0.98], scale: [0.016, 0.62, 0.016], line: 0.008 });
    b.add(cloth(), s < 0 ? 0xFFD45C : 0x7BD88F, { at: [s * 0.33 + 0.16, 1.64, 0.98], scale: [0.32, 0.2, 0.012], flag: 0.8, line: 0.01 });
  }
  for (const [x, y, z, s] of [[0, 1.95, 0.75, 2.6], [0, 0.8, 1.35, 1.6]]) { const v = new THREE.Vector3(x, y, z).applyMatrix4(m); glows.push([v.x, v.y, v.z, s]); }
}
export function topStar(b, v) {   // てっぺんで まわる 星
  b.at().center(v, 0);
  b.add(G.star(0.48, 0.3), [0xFFB01E, 0xFFEE8A], { at: v.toArray(), scale: 0.2, glow: 0.8, line: 0.026 });
  b.center(null);
}

/* ---------- 海の まわり ---------- */
export function lighthouse(b, m, glows) {
  b.at(m);
  b.add(G.blob(2, 0.07, 3), [0xD9B77E, 0xF8E7B5], { at: [0, -0.1, 0], scale: [1.7, 0.42, 1.5], line: 0 });
  b.add(G.blob(2, 0.05, 2), [0x58B45E, 0xA2E07A], { at: [-0.1, 0.2, -0.1], scale: [1.1, 0.36, 0.95], line: 0 });
  b.add(G.rock(1), [0x8E8BA6, 0xC9C6D6], { at: [1.1, 0.12, 0.6], scale: [0.36, 0.3, 0.3], line: 0.03 });
  for (let i = 0; i < 5; i++) b.add(G.cyl(0.91, 14), i % 2 ? [0xE04A50, 0xFF7F78] : [0xEDE4EE, 0xffffff], { at: [0, 0.68 + i * 0.42, 0], scale: [0.4 - i * 0.034, 0.43, 0.4 - i * 0.034], line: 0.026 });
  b.add(G.cyl(1, 14), 0x5C5478, { at: [0, 2.6, 0], scale: [0.36, 0.08, 0.36], line: 0.02 });
  b.add(G.cyl(1, 10), [0xFFE08A, 0xFFF6CF], { at: [0, 2.8, 0], scale: [0.19, 0.34, 0.19], glow: 1, line: 0.018 });
  b.add(G.cone(14), [0xD23A48, 0xFF7F78], { at: [0, 3.14, 0], scale: [0.31, 0.36, 0.31], line: 0.022 });
  const v = new THREE.Vector3(0, 2.8, 0).applyMatrix4(m);
  glows.push([v.x, v.y, v.z, 5]);
}
export function islet(b, m, c) {
  b.at(m);
  b.add(G.blob(2, 0.07, 4), [0xD9B77E, 0xF8E7B5], { at: [0, -0.12, 0], scale: [1.35, 0.4, 1.15], line: 0 });
  b.add(G.blob(2, 0.05, 2), c, { at: [0, 0.16, 0], scale: [0.85, 0.3, 0.75], line: 0 });
  b.add(G.rock(2), [0x8E8BA6, 0xC9C6D6], { at: [-0.9, 0.08, 0.4], scale: [0.25, 0.22, 0.22], line: 0.026 });
}
export function boat(b, hull = 0xE8624A) {
  b.at();
  b.add(G.ball(14, 8), [new THREE.Color(hull).multiplyScalar(0.7), hull], { at: [0, 0.08, 0], scale: [0.42, 0.3, 1.0], line: 0.03 });
  b.add(G.cyl(1, 16), 0xD0995E, { at: [0, 0.26, 0], scale: [0.4, 0.09, 0.94], line: 0.024 });
  b.add(G.cyl(0.9, 6), WOOD, { at: [0, 1.15, 0.08], scale: [0.045, 1.9, 0.045], line: 0.02 });
  b.add(G.roof(), [0xF2E4EE, 0xffffff], { at: [0, 0.48, -0.34], scale: [0.035, 1.45, 0.86], line: 0.028 });
  b.add(G.ball(12, 10), [0xF2E4EE, 0xffffff], { at: [0.05, 1.05, 0.48], scale: [0.12, 0.56, 0.36], line: 0.028 });
  b.add(G.star(0.48, 0.3), 0xFFB23D, { at: [0.17, 1.08, 0.48], scale: [0.14, 0.14, 0.05], rot: [0, PI / 2, 0], line: 0 });
  b.add(cloth(), 0xFF7A9A, { at: [0.2, 2.02, 0.08], scale: [0.4, 0.2, 0.02], flag: 0.9, line: 0.02 });
}
export function balloon(b) {
  b.at();
  const c = [[0xE04E6E, 0xFF8FA0], [0xF2E9EE, 0xffffff]];
  for (let i = 0; i < 10; i++) b.add(gore(), c[i % 2], { at: [0, 2.2, 0], scale: [1.18, 1.3, 1.18], rot: [0, i * PI / 5, 0], line: 0 });
  b.add(G.ball(16, 12), 0xFFB0BC, { at: [0, 2.2, 0], scale: [1.165, 1.285, 1.165], line: 0.045 });
  b.add(G.cone(12), [0xE04E6E, 0xE04E6E], { at: [0, 1.06, 0], scale: [0.6, 0.7, 0.6], rot: [PI, 0, 0], line: 0.03 });
  for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.add(G.cyl(1, 4), 0x8A6A4A, { at: [x * 0.24, 0.62, z * 0.24], scale: [0.014, 0.8, 0.014], line: 0 });
  b.add(G.cyl(1.15, 10), [0x9A6537, 0xD0995E], { at: [0, 0.18, 0], scale: [0.3, 0.42, 0.3], line: 0.03 });
  b.add(G.torus(0.16, 14), 0xE8C48A, { at: [0, 0.4, 0], scale: [0.34, 0.34, 0.34], rot: [PI / 2, 0, 0], line: 0 });
}
export function gulls(b, rand) {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + rand() * 0.6, r = 9 + rand() * 6;
    b.at(new THREE.Matrix4().makeRotationY(-a).setPosition(Math.cos(a) * r, rand() * 2.4, Math.sin(a) * r));
    b.add(G.ball(8, 6), 0xffffff, { scale: [0.1, 0.09, 0.26], line: 0.024 });
    b.add(G.cone(5), 0xFFA23D, { at: [0, 0, 0.3], scale: [0.035, 0.12, 0.035], rot: [PI / 2, 0, 0], line: 0 });
    for (const s of [-1, 1]) b.add(cloth(), [0xBFC8E0, 0xffffff], { at: [s * 0.31, 0.05, 0], scale: [0.56, 0.02, 0.17], rot: [0, s < 0 ? PI : 0, 0], line: 0.02, wing: 0.42 });
  }
}
export function whale(b) {
  b.at();
  const D = [0x3E6FC0, 0x6FA8EE];
  b.add(G.ball(18, 12), D, { scale: [0.95, 0.85, 1.5], line: 0.045 });
  b.add(G.ball(14, 10), [0xffffff, 0xE8F2FF], { at: [0, -0.22, 0.2], scale: [0.82, 0.68, 1.26], line: 0 });
  b.add(G.cone(12), [D[1], D[0]], { at: [0, 0.18, -1.55], scale: [0.5, 1.1, 0.42], rot: [-1.9, 0, 0], line: 0.04 });
  for (const s of [-1, 1]) {
    b.add(G.ball(9, 7), D, { at: [s * 0.4, 0.52, -2.0], scale: [0.48, 0.09, 0.24], rot: [0.3, s * 0.5, 0], line: 0.035 });
    b.add(G.ball(9, 7), D, { at: [s * 0.95, -0.25, 0.3], scale: [0.45, 0.09, 0.24], rot: [0, s * 0.5, -s * 0.5], line: 0.035 });
    b.add(G.ball(8, 6), 0x2b2233, { at: [s * 0.72, 0.1, 0.98], scale: [0.08, 0.11, 0.09], line: 0 });
    b.add(G.ball(5, 4), 0xffffff, { at: [s * 0.76, 0.15, 1.03], scale: 0.035, line: 0 });
  }
}

/* ---------- 分かれ道の かんばん・雪だるま ---------- */
// 2まいの やじるし。yawA・yawB＝それぞれの 道の 向き（m の 中での 角度）、colA・colB＝道の 色
export function signpost(b, m, yawA, yawB, colA, colB) {
  b.at(m);
  b.add(G.cyl(0.8, 6), WOOD, { at: [0, 0.62, 0], scale: [0.05, 1.24, 0.05], line: 0.016 });
  b.add(G.ball(8, 6), WOOD2, { at: [0, 1.27, 0], scale: 0.075, line: 0.014 });
  [[yawA, colA, 1.06], [yawB, colB, 0.68]].forEach(([yaw, c, y]) => {
    const dx = Math.sin(yaw), dz = Math.cos(yaw), lo = new THREE.Color(c).multiplyScalar(0.72), hi = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35);
    b.add(G.arrow(), [lo, hi], { at: [dx * 0.26, y, dz * 0.26], rot: [0, yaw - PI / 2, -PI / 2], scale: [0.17, 0.3, 0.1], glow: 0.3, line: 0.022 });
  });
}
export function snowman(b, m) {
  b.at(m);
  b.add(G.ball(12, 9), [0xDCEBF5, 0xFFFFFF], { at: [0, 0.2, 0], scale: [0.24, 0.22, 0.24], line: 0.018 });
  b.add(G.ball(12, 9), [0xE6F1F8, 0xFFFFFF], { at: [0, 0.52, 0], scale: 0.17, line: 0.018 });
  b.add(G.cone(7), 0xF08A2C, { at: [0, 0.52, 0.2], scale: [0.03, 0.12, 0.03], rot: [PI / 2, 0, 0], line: 0.01 });
  for (const s of [-1, 1]) b.add(G.ball(6, 5), 0x2B2233, { at: [s * 0.06, 0.58, 0.15], scale: 0.022, line: 0 });
  b.add(G.cyl(1, 10), 0xD9584C, { at: [0, 0.39, 0], scale: [0.15, 0.05, 0.15], line: 0.012 });   // マフラー
  b.add(G.cyl(0.9, 8), [0x3B3345, 0x5C5478], { at: [0, 0.74, 0], scale: [0.11, 0.14, 0.11], line: 0.014 });   // ぼうし
  b.add(G.cyl(1, 10), 0x3B3345, { at: [0, 0.67, 0], scale: [0.16, 0.02, 0.16], line: 0.012 });
}
