// 島・うずまきの道・マス・お城・木や雲
import * as THREE from 'three';
import { Batch, G, MAT, U, paintedMaterial, trs, mulberry, smooth } from './batch.js';
import { coastWave } from './sea.js';
import {
  roundTree, pineTree, palmTree, bush, rock, flowers, tuft, mushroom, pumpkin, fence, lamp, house, windmill, sails,
  stall, startGate, pier, castle, topStar, lighthouse, islet, boat, balloon, gulls, whale, signpost, snowman,
} from './props.js';

export const TILE_H = 0.22;

// マップ（長さ）。島の大きさ・うずまきの まき数・季節が かわる
export const MAPS = {
  short:  { id: 'short',  name: 'みじかい', stage: 'はるの こじま',   tiles: 28, scale: 0.8,  turns: 2.3,  theme: 'spring' },
  normal: { id: 'normal', name: 'ふつう',   stage: 'なつの しま',     tiles: 40, scale: 1,    turns: 2.75, theme: 'summer' },
  long:   { id: 'long',   name: 'ながい',   stage: 'あきの おおしま', tiles: 56, scale: 1.25, turns: 3.2,  theme: 'autumn' },
  // 分かれ道の コース。from＝分かれる マス（ここまで 1本道）、to＝また 1つに なる マス。その 間は 2本の 道（どちらも 同じ マス数）
  // lanes[0]＝もりの道（内がわ・あんしん）、lanes[1]＝こおりの道（外がわ・ぼうけん）。inner / outer＝もとの 道から ずらす はば
  fork:   { id: 'fork',   name: 'わかれ道', stage: 'ふゆの ゆきしま', tiles: 46, scale: 1.18, turns: 2.9,  theme: 'winter',
    fork: { from: 15, to: 28, inner: 0.7, outer: 1.6, ease: 0.13,
      lanes: [
        ['point', 'card', 'point', 'chance', 'shop', 'point', 'card', 'point', 'chance', 'point', 'card', 'shop'],
        ['fwd', 'chance', 'back', 'again', 'fwd', 'chance', 'again', 'fwd', 'minus', 'chance', 'again', 'fwd'],
      ] } },
};
// 2本の 道の 名前と 色（lane 0・1）。画面の ボタン・かんばん・道の 色に 使う
export const LANES = [
  { name: 'もりの 道', color: 0x3FA66A, road: null, hint: 'あんしん。ポイント・カード・お店が 多い。もどる・ざんねんの マスは ないよ' },
  { name: 'こおりの 道', color: 0x55B8F0, road: [0x7FB6DC, 0xBFE3F7, 0xE6F6FF], hint: 'ぼうけん。すすむ・もう1回・チャンスが 多い。でも もどる・ざんねんも あるよ。お店は ないよ' },
];
// 季節ごとの 色。g＝草（こい→明るい）、road＝道（ふち・中・まん中）、leaf＝木の 葉（下の色→上の色）
export const THEMES = {
  spring: { wet: 0xD9BE86, beach: 0xF6E3B0, beachHi: 0xFFF1CC,
    g: [0x5FB95A, 0x86D26C, 0xA5E07E, 0xC4EE92], road: [0xC79E6A, 0xE6C795, 0xF4DEB4],
    dots: [0xFFFFFF, 0xFFC2D9, 0xFFE27A], roofs: [0xF0719A, 0x6FA8F0, 0x9A7BE8, 0xF6A04D],
    leaf: [[0xF07FAA, 0xFFD3E2], [0xF58FB4, 0xFFE3EC], [0xEB6E9E, 0xFFC4DA], [0x4FB45E, 0xB2EA7C]], pine: [0x2C8F5C, 0x7FD487], pineRate: 0.12,
    bush: [0x4DAF58, 0xA8E57A], berry: 0xFF8FB4, special: 0.62, flower: 'tulip', petals: [0xFF6F91, 0xFFD45C, 0xFFFFFF, 0xC98BFF, 0xFF9A5C] },
  summer: { wet: 0xD8B87C, beach: 0xF7DFA2, beachHi: 0xFFF0C4,
    g: [0x3FA654, 0x62C162, 0x86D66C, 0xB0E97C], road: [0xBE9560, 0xE0BE88, 0xF1D9AB],
    dots: [0xFFFFFF, 0xFFE27A, 0xFFB0C8], roofs: [0xE8604C, 0x3E8FE0, 0xF2A33C, 0x3FB59A],
    leaf: [[0x2F9E55, 0x8FE06A], [0x2B9150, 0x7BD868], [0x41AE55, 0xB2EC74]], pine: [0x1F7F55, 0x5FC67C], pineRate: 0.26,
    bush: [0x34A04F, 0x94E070], berry: 0xFF6B6B, special: 0.42, flower: 'sun', petals: [0xFF6F91, 0xFFFFFF, 0xFFD45C, 0xB57BFF, 0xFF8A4C] },
  autumn: { wet: 0xCFAE76, beach: 0xF0D59C, beachHi: 0xFAE8BE,
    g: [0x7FA744, 0xA6C158, 0xC6D26A, 0xE2DE86], road: [0xAF8656, 0xD5B07C, 0xE9CEA0],
    dots: [0xFF9A4C, 0xFFD45C, 0xE8623D, 0xFFFFFF], roofs: [0x9A5BC4, 0xD9583C, 0x3F8FC0, 0x6B8E3C],
    leaf: [[0xC93A2C, 0xFF8A4C], [0xD9691E, 0xFFC04D], [0xE09A1C, 0xFFE36A], [0xB8322E, 0xF26B4A]], pine: [0x2A7A50, 0x74BE74], pineRate: 0.2,
    bush: [0xC2702A, 0xF6B850], berry: 0xD9342B, special: 0.0, flower: 'plain', petals: [0xFF8A4C, 0xFFD45C, 0xFFFFFF, 0xC98BFF, 0xE8557A] },
  // 冬：草の かわりに 雪。木は 雪を かぶる
  winter: { wet: 0xB9CFE0, beach: 0xE6EFF6, beachHi: 0xFFFFFF,
    g: [0xBCD6E8, 0xD6E6F2, 0xEAF3FA, 0xFFFFFF], road: [0x9A8CA0, 0xC8BDCB, 0xE3DBE5],
    dots: [0xFFFFFF, 0xCFE8FF, 0xE4DCFF], roofs: [0xD9584C, 0x3E7FD0, 0x5FAE7A, 0xE8A040],
    leaf: [[0xB4D2E6, 0xFFFFFF], [0xA6C8E0, 0xFFFFFF], [0x7FB89A, 0xF4FBFF]], pine: [0x1F7558, 0xF2FAFF], pineRate: 0.58,
    bush: [0xA9CBE0, 0xFFFFFF], berry: 0xE8443C, special: 0.0, flower: 'plain', petals: [0xFFFFFF, 0xCFE8FF, 0xE4DCFF, 0xFFFFFF, 0xBFE0FF] },
};

let SC = 1;   // いまの 島の 大きさ（ふつう＝1）
export const groundY = r => 0.35 + 2.4 * (1 - smooth(1.4, 9.6 * SC, r));

// マスの種類（ふつうの マスは なし。ぜんぶ なにかが おきる）
export const TILE_TYPES = {
  normal: { color: 0xFFF8EA, label: '' },
  start:  { color: 0x7BD88F, label: 'スタート' },
  goal:   { color: 0xFFD45C, label: 'ゴール' },
  point:  { color: 0x6EC1FF, label: '＋10' },
  minus:  { color: 0xFF7A7A, label: '−10' },
  card:   { color: 0xFFD45C, label: 'カード' },
  shop:   { color: 0xC39BFF, label: 'お店' },
  fwd:    { color: 0x7BD88F, label: '＋2' },
  back:   { color: 0xFFA45C, label: '−2' },
  chance: { color: 0xFF9AD5, label: 'チャンス' },
  again:  { color: 0x5FD3C8, label: 'もう1回' },
};

// マスの ならびを 作る。お店は 7マスごと、ほかは わりあいで まぜる（いつも 同じ ならびに なる）
// fixed＝先に きめておく マス（マス番号 → 種類）、also＝ほかにも まもりたい きまり（分かれ道の コース用）
export function makeLayout(n, fixed = null, also = null) {
  const out = Array(n).fill(null);
  out[0] = 'start';
  out[n - 1] = 'goal';
  const free = [];
  for (let i = 1; i < n - 1; i++) {
    if (fixed && fixed[i]) out[i] = fixed[i];
    else if (i % 7 === 6 && i < n - 2) out[i] = 'shop';
    else free.push(i);
  }
  const RATE = [['card', 0.27], ['point', 0.19], ['chance', 0.14], ['minus', 0.09], ['fwd', 0.08], ['back', 0.08], ['again', 0.06]];
  const bag = [];
  for (const [t, r] of RATE) for (let k = 0; k < Math.round(free.length * r); k++) bag.push(t);
  while (bag.length < free.length) bag.push(bag.length % 2 ? 'point' : 'card');
  bag.length = free.length;
  const rand = mulberry(n * 97 + 13);
  const bad = new Set(['minus', 'back']);
  for (let tries = 0; tries < (fixed ? 20000 : 400); tries++) {
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    free.forEach((i, k) => { out[i] = bag[k]; });
    // おなじ マスが となりあわない・はじめの 2マスと ゴールの 前は わるい マスに しない・すすむ／もどる が となりあわない
    let ok = !bad.has(out[1]) && !bad.has(out[2]) && !bad.has(out[n - 2]);
    for (let i = 1; ok && i < n - 2; i++) {
      if (out[i] === out[i + 1]) ok = false;
      if (bad.has(out[i]) && bad.has(out[i + 1])) ok = false;
      if ((out[i] === 'fwd' || out[i] === 'back') && (out[i + 1] === 'fwd' || out[i + 1] === 'back')) ok = false;
    }
    if (ok && also && !also(out)) ok = false;
    if (ok) break;
  }
  return out;
}

// コースの マスの ならび。main＝1本道（分かれ道の 間は もりの道）、alt＝こおりの道（マス番号 → 種類。分かれ道が なければ null）
export function makeCourse(map) {
  const f = map.fork;
  if (!f) return { main: makeLayout(map.tiles), alt: null };
  const fixed = {}, alt = {}, move = new Set(['fwd', 'back']);
  f.lanes[0].forEach((t, k) => { fixed[f.from + 1 + k] = t; });
  f.lanes[1].forEach((t, k) => { alt[f.from + 1 + k] = t; });
  // こおりの道の はじめ・おわりも、となりの マスと 同じ 種類に しない（すすむ／もどる も つづけない）
  const clash = (a, b) => a === b || (move.has(a) && move.has(b));
  const main = makeLayout(map.tiles, fixed, out => !clash(out[f.from], alt[f.from + 1]) && !clash(out[f.to], alt[f.to - 1]));
  return { main, alt };
}

// 線の 長さ（はじめからの きょり）と、きょり s の 点
const arcLens = line => { const l = [0]; for (let i = 1; i < line.length; i++) l.push(l[i - 1] + line[i].distanceTo(line[i - 1])); return l; };
function sample(line, lens, s) {
  let lo = 0, hi = lens.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lens[m] <= s) lo = m; else hi = m - 1; }
  return line[lo].clone().lerp(line[lo + 1], Math.min(1, Math.max(0, (s - lens[lo]) / (lens[lo + 1] - lens[lo] || 1))));
}
// うずまきの道を、同じ間かくで n こに分ける。分かれ道が あれば、その 間は 内がわ（もりの道）と 外がわ（こおりの道）の 2本に なる
// もどり値：pts＝1本道の マス、alt＝こおりの道の マス（マス番号 → 点）、roads＝地面に かく 道の 線
export function coursePoints(map) {
  SC = map.scale;
  const dense = [];
  const N = map.tiles, f = map.fork;
  const turns = Math.PI * map.turns, r0 = 9.4 * map.scale, r1 = 1.75;
  for (let i = 0; i <= 2000; i++) {
    const u = i / 2000, th = -Math.PI * 0.35 + u * turns, r = r0 - (r0 - r1) * u;
    dense.push(new THREE.Vector3(Math.cos(th) * r, 0, Math.sin(th) * r));
  }
  const lens = arcLens(dense), total = lens[lens.length - 1];
  const lift = p => { p.y = groundY(Math.hypot(p.x, p.z)); return p; };
  const pts = Array.from({ length: N }, (_, k) => lift(sample(dense, lens, total * k / (N - 1))));
  if (!f) return { pts, alt: null, roads: [{ line: dense }] };
  // 分かれ道：もとの 道を 内へ・外へ ずらした 2本。マスは それぞれの 道の 上に 同じ 間かくで おく
  const sF = total * f.from / (N - 1), sJ = total * f.to / (N - 1), n = f.to - f.from - 1;
  const lane = d => {
    const line = [];
    for (let i = 0; i <= 400; i++) {
      const t = i / 400, p = sample(dense, lens, sF + (sJ - sF) * t), r = Math.hypot(p.x, p.z);
      const k = 1 + d * smooth(0, f.ease, t) * smooth(0, f.ease, 1 - t) / r;
      line.push(new THREE.Vector3(p.x * k, 0, p.z * k));
    }
    const ll = arcLens(line), tot = ll[ll.length - 1];
    return { line, pts: Array.from({ length: n }, (_, k) => lift(sample(line, ll, tot * (k + 1) / (n + 1)))) };
  };
  const A = lane(-f.inner), B = lane(f.outer), alt = {};
  A.pts.forEach((p, k) => { pts[f.from + 1 + k] = p; });
  B.pts.forEach((p, k) => { alt[f.from + 1 + k] = p; });
  const before = dense.filter((_, i) => lens[i] < sF), after = dense.filter((_, i) => lens[i] > sJ);
  return { pts, alt, roads: [{ line: B.line, lane: 1 }, { line: [...before, ...A.line, ...after] }] };
}

/* ---------- 島の 形 ---------- */
const COAST = 11.9;                                  // 海岸まで（ふつうの 島）
const coastR = a => (COAST + coastWave(a)) * SC;
// 地面の 高さ（海岸の でこぼこも 入れる）
function landY(x, z) {
  const r = Math.hypot(x, z);
  if (r < 9.8 * SC) return groundY(r);
  const c = coastR(Math.atan2(z, x));
  return groundY(r) - 0.42 * smooth(c - 1.5 * SC, c + 0.15 * SC, r) - 0.75 * smooth(c - 0.1 * SC, c + 1.6 * SC, r);
}
const hex = c => (typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c);
const rgba = (c, a) => `rgba(${c >> 16 & 255},${c >> 8 & 255},${c & 255},${a})`;

// 地面の 絵（草・道・すなはま・石だたみ）を 1まいに えがく
function paintGround(th, roads, shades, E) {
  const N = 2048, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), k = N / (2 * E), rand = mulberry(5);
  const X = x => (x + E) * k, blob = (x, z, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(x), X(z), r * k, 0, 7); g.fill(); };
  const shore = (off, wob, col) => {   // 海岸に そった 形
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i <= 240; i++) {
      const a = i / 240 * Math.PI * 2, r = coastR(a) + (off + wob * (Math.sin(a * 23) * 0.5 + Math.sin(a * 37 + 1) * 0.5)) * SC;
      g.lineTo(X(Math.cos(a) * r), X(Math.sin(a) * r));
    }
    g.closePath(); g.fill();
  };
  // すなはま
  g.fillStyle = hex(th.wet); g.fillRect(0, 0, N, N);
  shore(-0.35, 0, hex(th.beach));
  shore(-0.62, 0.05, hex(th.beachHi));
  for (let i = 0; i < 1500; i++) {
    const a = rand() * 6.283, r = coastR(a) - rand() * 2 * SC;
    blob(Math.cos(a) * r, Math.sin(a) * r, 0.012 + rand() * 0.02, rand() < 0.5 ? rgba(0xffffff, 0.5) : rgba(0xB98F55, 0.28));
  }
  // 草（ふちは こい色→明るい色）
  shore(-1.32, 0.09, rgba(th.g[0], 0.35));
  shore(-1.4, 0.09, hex(th.g[0]));
  shore(-1.58, 0.09, hex(th.g[1]));
  // 丘の だんだん（高いほど 明るい）
  [[7.9, 0.5], [5.4, 0.5], [3.2, 0.55]].forEach(([r0, al], i) => {
    g.fillStyle = rgba(th.g[2 + (i > 1 ? 1 : 0)], al * 0.62); g.beginPath();
    for (let j = 0; j <= 160; j++) { const a = j / 160 * 6.2832, r = (r0 + 0.32 * Math.sin(a * 4 + i * 2) + 0.18 * Math.sin(a * 9 + i)) * SC; g.lineTo(X(Math.cos(a) * r), X(Math.sin(a) * r)); }
    g.closePath(); g.fill();
  });
  // 草の むら
  for (let i = 0; i < 260; i++) {
    const r = Math.sqrt(rand()) * 9.6 * SC, a = rand() * 6.283, s = 0.4 + rand() * 1.0, x = X(Math.cos(a) * r), z = X(Math.sin(a) * r);
    const q = g.createRadialGradient(x, z, 0, x, z, s * k), c = rand() < 0.5 ? th.g[0] : th.g[3];
    q.addColorStop(0, rgba(c, 0.26)); q.addColorStop(1, rgba(c, 0));
    g.fillStyle = q; g.fillRect(x - s * k, z - s * k, s * k * 2, s * k * 2);
  }
  // 草の 線と 小さな 花
  g.lineCap = 'round';
  for (let i = 0; i < 5200 * SC * SC; i++) {
    const r = Math.sqrt(rand()) * 10 * SC, a = rand() * 6.283, x = X(Math.cos(a) * r), z = X(Math.sin(a) * r), l = (0.05 + rand() * 0.07) * k;
    g.strokeStyle = rgba(rand() < 0.55 ? th.g[0] : th.g[3], 0.55); g.lineWidth = 0.022 * k;
    g.beginPath(); g.moveTo(x - l * 0.5, z - l * 0.5); g.lineTo(x, z + l * 0.3); g.lineTo(x + l * 0.45, z - l * 0.6); g.stroke();
  }
  for (let i = 0; i < 520 * SC * SC; i++) {
    const r = Math.sqrt(rand()) * 9.9 * SC, a = rand() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r, c = th.dots[Math.floor(rand() * th.dots.length)];
    for (let j = 0; j < 4; j++) blob(x + Math.cos(j * 1.57) * 0.022, z + Math.sin(j * 1.57) * 0.022, 0.018, hex(c));
  }
  // 道
  // （分かれ道の こおりの道は 色を かえる。1本道を あとから かくので、つなぎ目は 1本道の 色に なる）
  for (const { line, lane } of roads) {
    const c = (lane != null && LANES[lane].road) || th.road, ice = c !== th.road;
    const road = (w, col) => { g.strokeStyle = col; g.lineWidth = w * k; g.lineJoin = 'round'; g.beginPath(); line.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p.x), X(p.z))); g.stroke(); };
    road(1.74, rgba(ice ? c[0] : th.g[0], 0.45));
    road(1.56, hex(c[0]));
    road(1.42, hex(c[1]));
    road(1.1, hex(c[2]));
    for (let i = 0; i < line.length; i += 3) for (let j = 0; j < 2; j++) {
      const p = line[i], o = (rand() - 0.5) * 1.3, q = Math.atan2(p.z, p.x), r = Math.hypot(p.x, p.z) + o;
      blob(Math.cos(q) * r, Math.sin(q) * r, 0.02 + rand() * 0.035, rand() < 0.5 ? rgba(0xffffff, ice ? 0.8 : 0.55) : rgba(ice ? 0x5E9CC8 : 0xA97F4E, 0.3));
    }
  }
  // お城の まわりの 石だたみ
  blob(0, 0, 2.52, rgba(0x8B7BA8, 0.4));
  blob(0, 0, 2.42, '#E4D9E8');
  for (let ring = 0; ring < 5; ring++) {
    const r = 1.12 + ring * 0.28, n = Math.round(r * 13);
    for (let i = 0; i < n; i++) {
      const a = (i + (ring % 2) * 0.5) / n * 6.2832;
      g.strokeStyle = ['#D3C6DC', '#DDD1E4', '#EADFF0', '#CDBFD8'][Math.floor(rand() * 4)]; g.lineWidth = 0.22 * k;
      g.beginPath(); g.arc(X(0), X(0), r * k, a + 0.03 / r, a + 6.2832 / n - 0.05 / r); g.stroke();
    }
  }
  // 木や 家の 足もとの やわらかい かげ
  for (const [x, z, r] of shades) {
    const q = g.createRadialGradient(X(x), X(z), r * k * 0.2, X(x), X(z), r * k);
    q.addColorStop(0, rgba(0x2C4A5A, 0.42)); q.addColorStop(1, rgba(0x2C4A5A, 0));
    g.fillStyle = q; g.fillRect(X(x - r), X(z - r), r * 2 * k, r * 2 * k);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function landMesh(map, E) {
  const A = 128, R = 54, max = 14.2 * SC, pos = [0, landY(0, 0), 0], uv = [0.5, 0.5], idx = [];
  for (let j = 1; j <= R; j++) for (let i = 0; i < A; i++) {
    const a = i / A * Math.PI * 2, r = max * Math.pow(j / R, 0.92), x = Math.cos(a) * r, z = Math.sin(a) * r;
    pos.push(x, landY(x, z), z);
    uv.push(Math.min(1, Math.max(0, x / (2 * E) + 0.5)), Math.min(1, Math.max(0, 0.5 - z / (2 * E))));
  }
  for (let i = 0; i < A; i++) idx.push(0, 1 + (i + 1) % A, 1 + i);
  for (let j = 0; j < R - 1; j++) for (let i = 0; i < A; i++) {
    const a = 1 + j * A + i, b = 1 + j * A + (i + 1) % A, c = a + A, d = b + A;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(), n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, paintedMaterial(map));
  m.receiveShadow = true;
  return m;
}

/* ---------- マス ---------- */
// ぜんぶの 文字を 1まいの 絵に ならべる（4×4）
const LABELS = ['start', 'goal', 'point', 'minus', 'card', 'shop', 'fwd', 'back', 'chance', 'again'];
function labelAtlas() {
  const S = 320, cv = document.createElement('canvas');
  cv.width = cv.height = S * 4;
  const g = cv.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  LABELS.forEach((id, i) => {
    const x = (i % 4 + 0.5) * S, y = (Math.floor(i / 4) + 0.5) * S, text = TILE_TYPES[id].label, big = text.length <= 3;
    g.font = `900 ${big ? 116 : 78}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
    g.lineWidth = 24; g.strokeStyle = '#ffffff'; g.strokeText(text, x, y + 8);
    g.fillStyle = '#2B2233'; g.fillText(text, x, y + 8);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function labelMesh(tiles) {
  const pos = [], uv = [], idx = [], h = 0.46;
  tiles.forEach(t => {
    const li = LABELS.indexOf(t.type), a = Math.atan2(t.pos.x, t.pos.z), c = Math.cos(a), s = Math.sin(a), n = pos.length / 3;
    // 字の 上が 島の 中心を 向く ＝ 外側（カメラ側）から 読める
    for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) {
      const lx = u * h, lz = -v * h;
      pos.push(t.pos.x + lx * c + lz * s, t.pos.y + 0.008, t.pos.z - lx * s + lz * c);
      uv.push((li % 4 + (u + 1) / 2) / 4, 1 - (Math.floor(li / 4) + (1 - v) / 2) / 4);
    }
    idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: labelAtlas(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.renderOrder = 1;
  return m;
}
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k);
const tint = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k);
function tileBody(b, p, rot, type) {
  const c = TILE_TYPES[type].color, big = type === 'goal' || type === 'start';
  b.at(trs([p.x, p.y, p.z], rot));
  b.add(G.slab(1.04, 1.04, 0.13, 0.2, 0.035), [shade(c, 0.5), shade(c, 0.66)], { line: 0.03, ink: shade(c, 0.2) });
  b.add(G.slab(0.98, 0.98, 0.17, 0.19, 0.04), [tint(c, 0.55), 0xffffff], { at: [0, 0.03, 0], line: 0 });
  b.add(G.slab(0.86, 0.86, 0.12, 0.17, 0.03), [c, tint(c, big ? 0.24 : 0.12)], { at: [0, TILE_H - 0.12, 0], line: 0, glow: 0.1 });
}
// マスの 上で くるくる まわる 目じるし
function tileIcon(b, p, type, i) {
  const y = p.y + TILE_H + 0.62, v = new THREE.Vector3(p.x, y, p.z), at = [p.x, y, p.z];
  const put = (dx, dy, dz) => [at[0] + dx, at[1] + dy, at[2] + dz];
  b.at().center(v, i * 0.9);
  const L = 0.02;
  switch (type) {
    case 'point':
      b.add(G.cyl(1, 20), [0xF29A12, 0xFFD23F], { at, scale: [0.17, 0.06, 0.17], rot: [Math.PI / 2, 0, 0], glow: 0.35, line: L });
      b.add(G.cyl(1, 20), 0xFFF0A8, { at, scale: [0.125, 0.07, 0.125], rot: [Math.PI / 2, 0, 0], glow: 0.35, line: 0 });
      b.add(G.star(0.48, 0.3), 0xF29A12, { at, scale: [0.08, 0.08, 0.13], glow: 0.3, line: 0 });
      break;
    case 'card':
      b.add(G.slab(0.23, 0.31, 0.03, 0.05, 0.008), [0xE8A31C, 0xFFD45C], { at: put(0, 0, -0.045), rot: [Math.PI / 2, 0.22, 0], glow: 0.3, line: L });
      b.add(G.slab(0.23, 0.31, 0.03, 0.05, 0.008), [0xEFE8FF, 0xffffff], { at: put(0, 0, 0.0), rot: [Math.PI / 2, -0.12, 0], glow: 0.3, line: L });
      for (const s of [-1, 1]) b.add(G.star(0.48, 0.3), 0x8E5BF0, { at: put(0, 0, 0.015 + s * 0.024), scale: [0.066, 0.066, 0.02], glow: 0.3, line: 0 });
      break;
    case 'chance':
      b.add(G.star(0.5, 0.34), [0xF0559F, 0xFFB3DC], { at, scale: 0.175, glow: 0.5, line: 0.024 });
      break;
    case 'fwd':
      b.add(G.arrow(), [0x26A65B, 0x9BF0A0], { at, scale: [0.17, 0.185, 0.2], glow: 0.4, line: L });
      break;
    case 'back':
      b.add(G.arrow(), [0xFFC07A, 0xE8641E], { at, scale: [0.17, 0.185, 0.2], rot: [0, 0, Math.PI], glow: 0.4, line: L });
      break;
    case 'again': {
      b.add(G.torus(0.26, 18, Math.PI * 1.5), [0x159E97, 0x7FF0E4], { at, scale: 0.14, rot: [0, 0, 0.9], glow: 0.4, line: L });
      b.add(G.cone(10), 0x159E97, { at: put(Math.cos(0.9) * 0.14, Math.sin(0.9) * 0.14, 0), scale: [0.085, 0.13, 0.085], rot: [0, 0, 0.9 + Math.PI], glow: 0.4, line: L });
      break;
    }
    case 'minus': {
      b.add(G.ball(12, 9), [0x4A2A66, 0x8A5AB0], { at, scale: 0.115, glow: 0.2, line: L });
      const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.6, 0.55], [-0.6, 0.6, 0.55], [0.6, 0.6, -0.55], [-0.6, 0.6, -0.55], [0.6, -0.6, 0.55], [-0.6, -0.6, 0.55]];
      for (const d of D) {
        const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d).normalize()));
        b.add(G.cone(6), [0x8A5AB0, 0xFF8FA8], { at: put(d[0] * 0.14, d[1] * 0.14, d[2] * 0.14), scale: [0.034, 0.1, 0.034], rot: [e.x, e.y, e.z], glow: 0.2, line: 0.012 });
      }
      break;
    }
  }
  b.center(null);
}

/* ---------- 夜の あかり ---------- */
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
// 地面に おちる まるい 光（夜だけ）
function lightPools(pools) {
  const pos = [], lv = [], idx = [], A = 16, RS = [0.3, 0.62, 1];
  for (const [x, z, r] of pools) {
    const n = pos.length / 3;
    pos.push(x, landY(x, z) + 0.05, z); lv.push(1);
    RS.forEach(q => { for (let i = 0; i < A; i++) { const a = i / A * 6.2832, px = x + Math.cos(a) * r * q, pz = z + Math.sin(a) * r * q; pos.push(px, landY(px, pz) + 0.05, pz); lv.push((1 - q) * (1 - q)); } });
    for (let i = 0; i < A; i++) {
      const j = (i + 1) % A;
      idx.push(n, n + 1 + j, n + 1 + i);
      for (let k = 0; k < 2; k++) { const p = n + 1 + k * A; idx.push(p + i, p + j, p + A + i, p + j, p + A + j, p + A + i); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('lv', new THREE.Float32BufferAttribute(lv, 1));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uNight: U.uNight }, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: 'attribute float lv; varying float v; void main(){ v = lv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uNight; varying float v; void main(){ gl_FragColor = vec4(vec3(1., .62, .26) * v * .62 * uNight, 1.); }' }));
  m.renderOrder = 1;
  m.frustumCulled = false;
  return m;
}
// 街灯や まどの まわりの ぼうっとした 光（夜だけ）
function glowPoints(glows) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(glows.flatMap(q => [q[0], q[1], q[2]]), 3));
  g.setAttribute('sz', new THREE.Float32BufferAttribute(glows.map(q => q[3]), 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...ADD, uniforms: { uNight: U.uNight, uPx: U.uPx, uTime: U.uTime },
    vertexShader: `attribute float sz; uniform float uPx, uTime, uNight; varying float v;
      void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); p.z += .35; v = .86 + .14 * sin(uTime * 2.3 + position.x * 5. + position.z * 3.);
      gl_Position = projectionMatrix * p; gl_PointSize = uNight < .02 ? 0. : min(260., sz * 1.15 * uPx / -p.z); }`,
    fragmentShader: `uniform float uNight; varying float v;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); a = a * a * a * .75 + smoothstep(.22, 0., d) * .35; gl_FragColor = vec4(vec3(1., .72, .36) * a * v * uNight, 1.); }` }));
  m.renderOrder = 5;
  m.frustumCulled = false;
  return m;
}

/* ---------- 島を 組みたてる ---------- */
export function buildWorld(scene, mapId = 'normal', sea = null) {
  const map = MAPS[mapId] || MAPS.normal, th = THEMES[map.theme];
  SC = map.scale;
  const LAYOUT = makeCourse(map), world = new THREE.Group(), rand = mulberry(7 + map.tiles), fk = map.fork;
  scene.add(world);
  const { pts: mainPts, alt: altPts, roads } = coursePoints(map);
  const solid = new Batch(), small = new Batch(), tall = new Batch(), icons = new Batch(), glows = [], pools = [], shades = [], taken = [];

  // マス（prev・next＝その マスの 前と 次。向きを きめる）
  const tile = (p, type, prev, next, i, phase = i) => {
    tileBody(solid, p, Math.atan2(next.x - prev.x, next.z - prev.z), type);
    tileIcon(icons, p, type, phase);
    shades.push([p.x, p.z, 0.86]);
    return { index: i, type, pos: p.clone().setY(p.y + TILE_H) };
  };
  const tiles = mainPts.map((p, i) => tile(p, LAYOUT.main[i], mainPts[Math.max(i - 1, 0)], mainPts[Math.min(i + 1, mainPts.length - 1)], i));
  // 分かれ道の もう1本（こおりの道）。alt[マス番号]
  const alt = {}, laneB = altPts ? [mainPts[fk.from], ...Object.keys(altPts).map(k => altPts[k]), mainPts[fk.to]] : [];
  if (altPts) Object.keys(altPts).forEach((k, n) => { alt[k] = tile(altPts[k], LAYOUT.alt[k], laneB[n], laneB[n + 2], +k, +k + 0.5); });
  const pts = [...mainPts, ...laneB.slice(1, -1)];   // ぜんぶの マスの 場所（ものを おくとき よける）
  const outward = (p, d) => { const r = Math.hypot(p.x, p.z) || 1, x = p.x * (1 + d / r), z = p.z * (1 + d / r); return new THREE.Vector3(x, landY(x, z), z); };
  const facing = p => Math.atan2(p.x, p.z);
  // マスと マスの あいだの ふみ石（はなれて いる ところは 2つ）
  for (const line of [mainPts, laneB]) for (let i = 0; i < line.length - 1; i++) {
    const far = line[i].distanceTo(line[i + 1]) > 1.45;
    for (const f of far ? [0.4, 0.6] : [0.5]) {
      const m = line[i].clone().lerp(line[i + 1], f), y = landY(m.x, m.z);
      solid.at(trs([m.x, y, m.z], rand() * 6));
      solid.add(G.cyl(0.86, 8), [0xB9A6C2, 0xEFE6F2], { at: [0, 0.03, 0], scale: [0.13, 0.08, 0.11], line: 0.014 });
      if (line === laneB) taken.push([m.x, m.z, 0.3]);   // こおりの道は マスが はなれて いるので、あいだにも 木や しげみを おかない
    }
  }

  // もの おき場所を さがす：マスに かさならない・マスの 手前（カメラ側）を ふさがない
  const free = (x, z, near, front, own) => {
    const r = Math.hypot(x, z);
    if (r < 2.75 + own * 0.5) return false;
    for (const p of pts) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < near) return false;
      const q = Math.hypot(p.x, p.z), out = (dx * p.x + dz * p.z) / q, side = Math.abs(dx * p.z - dz * p.x) / q;
      if (out > 0 && out < front && side < 0.75 + own) return false;
    }
    return taken.every(([a, c, w]) => Math.hypot(a - x, c - z) > w + own);
  };
  const spot = (tries, r0, r1, near, front, own) => {
    for (let n = 0; n < tries; n++) {
      const r = Math.sqrt(r0 * r0 + rand() * (r1 * r1 - r0 * r0)), a = rand() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (free(x, z, near, front, own)) { taken.push([x, z, own]); return new THREE.Vector3(x, landY(x, z), z); }
    }
    return null;
  };

  // お店の 屋台（マスの 内側に、外を 向けて）
  [...tiles, ...Object.values(alt)].filter(t => t.type === 'shop').forEach(t => {
    const mine = p => Math.hypot(p.x - t.pos.x, p.z - t.pos.z) < 0.01;
    const r = Math.hypot(t.pos.x, t.pos.z), inside = r - 1.05 > 2.9 && pts.every(p => mine(p) || p.distanceTo(outward(t.pos, -1.1)) > 1.05);
    const p = outward(t.pos, inside ? -1.08 : 1.2);
    const m = trs(p.toArray(), facing(p), 0.94);
    stall(tall, m, glows, p);
    pools.push([p.x, p.z, 1.7]);
    shades.push([p.x, p.z, 1.0]);
    taken.push([p.x, p.z, 0.85]);
  });
  // スタートの 門・さん橋・小舟
  const s0 = mainPts[0], gate = outward(s0, -0.82);
  startGate(tall, trs(gate.toArray(), facing(s0), 1.02));
  taken.push([gate.x, gate.z, 0.8]);
  const sa = Math.atan2(s0.z, s0.x) + 0.16, pr = coastR(sa) - 0.75;
  const pierAt = new THREE.Vector3(Math.cos(sa) * pr, 0, Math.sin(sa) * pr);
  pier(solid, trs(pierAt.toArray(), facing(pierAt), 1.1));
  taken.push([pierAt.x, pierAt.z, 1.0]);
  // 街灯（道の 内側）
  for (let i = 2; i < mainPts.length - 2; i += 4) {
    const p = outward(mainPts[i].clone().lerp(mainPts[i + 1], 0.5), -0.92);
    if (!free(p.x, p.z, 0.72, 0, 0.15)) continue;
    lamp(tall, trs(p.toArray(), 0, 0.92), glows, p);
    pools.push([p.x, p.z, 1.5]);
    shades.push([p.x, p.z, 0.3]);
    taken.push([p.x, p.z, 0.25]);
  }
  // お城
  const goal = mainPts[mainPts.length - 1];
  const cm = trs([0, groundY(0) - 0.02, 0], facing(goal), 1.06);
  castle(solid, cm, glows);
  topStar(icons, new THREE.Vector3(0, 3.86, 0).applyMatrix4(cm));
  shades.push([0, 0, 1.9]);
  pools.push([goal.x, goal.z, 2.2]);
  // 分かれ道の かんばん（2本の 道の あいだ。やじるしの 色＝道の 色）
  if (fk) {
    const a1 = mainPts[fk.from + 1], a2 = mainPts[fk.from + 2], b1 = altPts[fk.from + 1], b2 = altPts[fk.from + 2];
    const at = a1.clone().add(b1).multiplyScalar(0.3).add(a2.clone().add(b2).multiplyScalar(0.2));
    at.y = landY(at.x, at.z);
    // やじるしは 進む 向きを もとに、内がわ（もりの道）・外がわ（こおりの道）へ 少し ひらく
    const go = a2.clone().add(b2).sub(a1).sub(b1).setY(0).normalize(), out = new THREE.Vector3(at.x, 0, at.z).normalize();
    const yaw = k => { const d = go.clone().addScaledVector(out, k); return Math.atan2(d.x, d.z); };
    signpost(tall, trs(at.toArray(), 0, 1.15), yaw(-0.45), yaw(0.45), LANES[0].color, LANES[1].color);
    taken.push([at.x, at.z, 0.3]);
    shades.push([at.x, at.z, 0.3]);
  }

  // 風車と 家
  const movers = [];
  const wp = spot(900, 3.4 * SC, 8.6 * SC, 1.45, 2.7, 0.7);
  if (wp) {
    const m = trs(wp.toArray(), facing(wp) + 0.35, 1.15);
    windmill(tall, m);
    const sb = new Batch();
    sails(sb);
    const mesh = sb.build(MAT.tall, MAT.tallLine);
    mesh.position.copy(new THREE.Vector3(0, 1.32, 0.47).applyMatrix4(m));
    mesh.rotation.y = facing(wp) + 0.35;
    mesh.scale.setScalar(1.15);
    world.add(mesh);
    movers.push(t => { mesh.rotation.z = -t * 0.55; });
    shades.push([wp.x, wp.z, 0.95]);
  }
  for (let i = 0; i < Math.round(6 * SC * SC); i++) {
    const p = spot(500, 3 * SC, 9 * SC, 1.3, 1.95, 0.72);
    if (!p) break;
    house(tall, trs(p.toArray(), facing(p) + (rand() - 0.5) * 0.7, 0.98), 0xFFF8EA, th.roofs[i % th.roofs.length], rand);
    glows.push([p.x + Math.sin(facing(p)) * 0.4, p.y + 0.5, p.z + Math.cos(facing(p)) * 0.4, 1.2]);
    shades.push([p.x, p.z, 0.85]);
  }
  // 木
  let made = 0;
  for (let i = 0; i < 90 && made < Math.round(44 * SC * SC); i++) {
    const s = 0.92 + rand() * 0.42, p = spot(60, 2.9, 9.7 * SC, 1.12, 1.75 * s, 0.4 * s);
    if (!p) continue;
    made++;
    const m = trs(p.toArray(), rand() * 6, s), c = th.leaf[Math.floor(rand() * th.leaf.length)];
    if (rand() < th.pineRate) pineTree(tall, m, th.pine, rand); else roundTree(tall, m, c, rand);
    shades.push([p.x, p.z, 0.62 * s]);
  }
  // すなはまの 木・岩
  for (let i = 0; i < Math.round(9 * SC); i++) {
    const a = rand() * 6.283, r = coastR(a) - (0.75 + rand() * 0.4) * SC, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (taken.some(([p, q, w]) => Math.hypot(p - x, q - z) < w + 1.2) || pts.some(p => Math.hypot(p.x - x, p.z - z) < 1.4)) continue;
    taken.push([x, z, 0.5]);
    const m = trs([x, landY(x, z) - 0.03, z], Math.atan2(-z, x) + (rand() - 0.5), 0.95 + rand() * 0.25);
    if (map.theme === 'summer' || rand() < 0.35) { if (map.theme === 'autumn' || map.theme === 'winter') rock(solid, m, 1 + i % 3); else palmTree(tall, m, rand); shades.push([x, z, 0.5]); }
    else rock(solid, m, 1 + i % 3);
  }
  // 草花・しげみ・岩・きのこ（ひくい もの）
  for (let i = 0; i < Math.round(20 * SC * SC); i++) {
    const p = spot(60, 2.9, 9.9 * SC, 0.98, 0.6, 0.3);
    if (!p) continue;
    bush(solid, trs(p.toArray(), rand() * 6, 0.85 + rand() * 0.4), th.bush, th.berry);
    shades.push([p.x, p.z, 0.42]);
  }
  for (let i = 0; i < Math.round(60 * SC * SC); i++) {
    const p = spot(40, 2.8, 10 * SC, 0.84, 0, 0.16);
    if (!p) continue;
    const m = trs(p.toArray(), rand() * 6, 1), q = rand();
    if (q < 0.1) rock(solid, trs(p.toArray(), rand() * 6, 0.75), 1 + i % 3);
    else if (q < 0.2 && map.theme === 'winter') snowman(solid, trs(p.toArray(), facing(p), 0.95 + rand() * 0.3));
    else if (q < 0.2 && map.theme !== 'spring') map.theme === 'autumn' ? pumpkin(solid, m, 0.9 + rand() * 0.6) : mushroom(small, m);
    else flowers(small, trs(p.toArray(), facing(p), 1.1), rand() < th.special ? th.flower : 'plain', th.petals, rand);
  }
  for (let i = 0; i < Math.round(130 * SC * SC); i++) {
    const p = spot(12, 2.7, 10.1 * SC, 0.8, 0, 0.05);
    if (p) tuft(small, trs(p.toArray(), 0, 1.1), [th.g[0], th.g[3]], rand);
  }
  for (let i = 0; i < 5; i++) {
    const p = spot(80, 4 * SC, 9.4 * SC, 1.0, 0.5, 0.5);
    if (p) fence(solid, trs(p.toArray(), facing(p) + (rand() - 0.5) * 0.6, 1), 3);
  }

  // まわりの 小島
  const islets = [[-10.5 * SC, -17.5 * SC, 1.7], [20.5 * SC, -8 * SC, 1.35], [-19.5 * SC, 9.5 * SC, 1.3]];
  lighthouse(solid, trs([islets[0][0], 0, islets[0][1]], 0.4, 1.12), glows);
  islets.slice(1).forEach(([x, z], i) => {
    islet(solid, trs([x, 0, z], i * 2, 1), [th.g[0], th.g[3]]);
    const m = trs([x, 0.36, z], i * 2.2, 1.2);
    map.theme === 'summer' ? palmTree(solid, m, rand) : roundTree(solid, m, th.leaf[i], rand);
    solid.at();
  });

  // 地面
  const E = 14.2 * SC;
  world.add(landMesh(paintGround(th, roads, shades, E), E));
  if (sea) sea.set(COAST * SC, SC, islets);
  const add = (m) => { world.add(m); return m; };
  add(solid.build());
  add(small.build(MAT.world, MAT.worldLine, { cast: false }));   // 草花の かげは はぶいて かるく する
  add(tall.build(MAT.tall, MAT.tallLine));
  const im = add(icons.build(MAT.icon, MAT.iconLine, { cast: false, receive: false }));
  im.frustumCulled = false;
  add(labelMesh([...tiles, ...Object.values(alt)]));
  add(lightPools(pools));
  add(glowPoints(glows));

  // うごく もの：ヨット・気球・かもめ・クジラ
  const piece = (fn, scale = 1, opt) => { const b = new Batch(); fn(b); const m = b.build(undefined, undefined, opt); m.scale.setScalar(scale); return add(m); };
  const sail = [0xE8624A, 0x4A8AE8].map((c, i) => ({ m: piece(b => boat(b, c), 1.15), r: (17 + i * 5) * SC, a: 1.2 + i * 2.6, v: 0.022 - i * 0.007 }));
  const dinghy = piece(b => boat(b, 0x4FB878), 0.72);
  const dp = pierAt.clone().normalize();
  dinghy.position.set(pierAt.x + dp.x * 1.9 - dp.z * 1.15, 0, pierAt.z + dp.z * 1.9 + dp.x * 1.15);
  dinghy.rotation.y = facing(pierAt);
  const balls = [0, 1].map(i => ({ m: piece(balloon, 1.05 - i * 0.2, { cast: false }), r: (15.5 + i * 7) * SC, a: 4.1 + i * 2.7, y: 7 + i * 3.5 }));
  const birds = piece(b => gulls(b, rand));
  birds.position.y = 6.2 * SC;
  birds.frustumCulled = false;
  const wh = piece(whale, 1.15);
  wh.visible = false;
  let whT = 6, whA = 0, whUp = false;

  return {
    group: world, map, theme: th, tiles, alt: altPts ? alt : null, goalDir: new THREE.Vector3(goal.x, 0, goal.z).normalize(),
    castleTop: new THREE.Vector3(0, 3.86, 0).applyMatrix4(cm),
    update(t, dt, splash) {
      for (const f of movers) f(t);
      for (const s of sail) {
        s.a += s.v * dt;
        s.m.position.set(Math.cos(s.a) * s.r, 0.02 + Math.sin(t * 1.1 + s.r) * 0.06, Math.sin(s.a) * s.r);
        s.m.rotation.set(Math.sin(t * 0.9 + s.r) * 0.04, -s.a, Math.sin(t * 1.2) * 0.05);
      }
      dinghy.position.y = Math.sin(t * 1.4) * 0.04;
      dinghy.rotation.z = Math.sin(t * 1.1) * 0.05;
      balls.forEach((b, i) => {
        const a = b.a + t * 0.012;
        b.m.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.4 + i * 2) * 0.5, Math.sin(a) * b.r);
        b.m.rotation.y = t * 0.08;
      });
      birds.rotation.y = -t * 0.075;
      // クジラが ときどき はねる
      whT -= dt;
      if (whT <= 0 && !wh.visible) { wh.visible = true; whA = Math.random() * 6.283; whUp = false; whT = -1e-6; }
      if (wh.visible) {
        const k = -whT / 2.6, r = 18.5 * SC, a = whA + (k - 0.5) * 0.34, y = Math.sin(Math.PI * k) * 4.2 - 1.7;
        wh.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        wh.rotation.set(-Math.cos(Math.PI * k) * 0.95, -a, 0, 'YXZ');
        if (splash && !whUp && k > 0.13) { whUp = true; splash(wh.position); }
        if (k >= 1) { wh.visible = false; if (splash) splash(wh.position); whT = 24 + Math.random() * 26; }
      }
    },
  };
}
