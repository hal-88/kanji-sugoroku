// 3Dの土台：たくさんの部品を 1つに まとめて えがく（iPad を 軽くする）。
// 材質は アニメ風の 光（toon）＋ 色つきの ふちどり。風・夜の あかり・じゃまな木を すかす しくみ入り。
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// どの材質からも 見える 値（stage.js が まいフレーム 入れる）
export const U = {
  uPx: { value: 900 },   // たての 画素の 数 ÷ (2×tan(fov/2))。光の 点の 大きさに 使う
  uTime: { value: 0 },
  uNight: { value: 0 },                       // 0＝ひる 1＝よる
  uRim: { value: new THREE.Color(0xffffff) }, // ふちの 光の 色
  uFocus: { value: new THREE.Vector3() },     // カメラが 見ている キャラ
  uFade: { value: 0 },                        // 1＝手前の 木を すかす
  uActors: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, -99, 0)) },
};

// 光の だんだん（かげ→ひなた）。境目を 少しだけ やわらかく
const RAMP = (() => {
  const N = 64, d = new Uint8Array(N), st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) { const x = i / (N - 1); d[i] = 84 + 96 * st(0.44, 0.52, x) + 75 * st(0.66, 0.76, x); }
  const t = new THREE.DataTexture(d, N, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

const VERT_HEAD = `
attribute vec4 aFx;      // x:風 y:夜の あかり（ふちどりでは 太さ） z:はた w:はばたく 羽
uniform float uTime;
varying float vGlow;
varying vec3 vWp;
#ifdef ICON
attribute vec4 aCtr;
uniform vec3 uActors[4];
#endif
`;
const VERT_MOVE = `
vec3 wBase = vec3(0.0);
#ifdef USE_INSTANCING
  wBase = instanceMatrix[3].xyz;
#else
  wBase = transformed;
#endif
{
  float w = aFx.x;
  float ph = wBase.x * 0.55 + wBase.z * 0.4;
  transformed.x += (sin(uTime * 1.5 + ph) + 0.4 * sin(uTime * 3.7 + ph * 2.3)) * 0.05 * w;
  transformed.z += cos(uTime * 1.2 + ph * 1.3) * 0.03 * w;
  float f = aFx.z;
  transformed.y += sin(uTime * 5.0 - f * 5.5) * 0.06 * f;
  transformed.z += cos(uTime * 4.2 - f * 5.0) * 0.10 * f;
  transformed.y += sin(uTime * 6.5 + floor(wBase.z * 0.8) * 1.7) * aFx.w;
}
#ifdef ICON
{
  float a = uTime * 1.5 + aCtr.w;
  vec3 q = transformed - aCtr.xyz;
  float near = 9.0;
  for (int i = 0; i < 4; i++) near = min(near, distance(uActors[i].xz, aCtr.xz));
  float s = smoothstep(0.55, 1.05, near);
  q.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xz;
  transformed = aCtr.xyz + q * s + vec3(0.0, sin(uTime * 2.2 + aCtr.w) * 0.05, 0.0);
}
#endif
`;
// じゃまな もの（カメラと キャラの あいだの 木など）を あみ目に すかす
const FADE_HEAD = `
varying float vGlow;
varying vec3 vWp;
uniform float uNight;
uniform float uFade;
uniform vec3 uFocus;
uniform vec3 uRim;
`;
const FADE = `
#ifdef FADE
if (uFade > 0.01) {
  vec3 ax = uFocus - cameraPosition;
  float L = length(ax); ax /= L;
  vec3 v = vWp - cameraPosition;
  float t = dot(v, ax), off = length(v - ax * t);
  float cut = uFade * (1.0 - smoothstep(0.9, 1.9, off)) * (1.0 - smoothstep(L - 1.6, L - 0.9, t));
  cut = max(cut, uFade * (1.0 - smoothstep(1.2, 2.6, t)));
  vec2 g = mod(floor(gl_FragCoord.xy), 4.0);
  float b = mod(g.x * 5.0 + g.y * 11.0 + floor(g.x * 0.5) * 3.0, 16.0) / 16.0;
  if (cut * 0.94 > b) discard;
}
#endif
`;

function patch(mat, { fade = false, icon = false, rim = 0.35, line = false, glowColor = 'vec3(1.0, 0.66, 0.26)' } = {}) {
  mat.defines = { ...(mat.defines || {}), ...(fade ? { FADE: 1 } : {}), ...(icon ? { ICON: 1 } : {}) };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = VERT_HEAD + s.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vGlow = aFx.y;\n${VERT_MOVE}`)
      .replace('#include <project_vertex>', `${line ? `
        {
          vec4 lp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            lp = instanceMatrix * lp;
          #endif
          float dep = -(modelViewMatrix * lp).z;
          #ifdef USE_SKINNING
            vec3 ln = normalize(objectNormal);
          #else
            vec3 ln = normal;
          #endif
          transformed += ln * aFx.y * clamp(dep * 0.085, 0.55, 2.4);
        }` : ''}
        #include <project_vertex>
        {
          vec4 wq = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wq = instanceMatrix * wq;
          #endif
          vWp = (modelMatrix * wq).xyz;
        }`);
    s.fragmentShader = FADE_HEAD + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FADE}`);
    if (!line) {
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float rimK = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
          totalEmissiveRadiance += uRim * rimK * ${rim.toFixed(2)} * (0.35 + diffuseColor.rgb);
          totalEmissiveRadiance += ${glowColor} * vGlow * smoothstep(0.25, 0.9, uNight) * 1.05;
          diffuseColor.rgb *= 1.0 - 0.75 * vGlow * uNight;
        }`);
    } else {
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 1.0 - 0.45 * uNight;');
    }
  };
  mat.customProgramCacheKey = () => ['kz', fade, icon, rim, line, glowColor].join('|');
  return mat;
}

const mk = opts => patch(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP }), opts);
const mkLine = opts => patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), { ...opts, line: true });
export const MAT = {
  world: mk({}), worldLine: mkLine({}),
  tall: mk({ fade: true }), tallLine: mkLine({ fade: true }),
  icon: mk({ icon: true, rim: 0.6 }), iconLine: mkLine({ icon: true }),
  chibi: mk({ rim: 0.75 }), chibiLine: mkLine({}),
};
// 絵を はった 地面用
export function paintedMaterial(map) { return patch(new THREE.MeshToonMaterial({ map, gradientMap: RAMP, vertexColors: true }), { rim: 0 }); }

/* ---------- まとめる ---------- */
const hulls = new WeakMap();
// 角の われない ふちどり用の 形（となりの 面と つないだ 向き）
function hullOf(geo) {
  if (hulls.has(geo)) return hulls.get(geo);
  let g = geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
  g = mergeVertices(g, 1e-3);
  g.computeVertexNormals();
  hulls.set(geo, g);
  return g;
}
const INK = new THREE.Color(0x2b2233);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _n = new THREE.Matrix3(), _v = new THREE.Vector3();
const C = c => (c instanceof THREE.Color ? c : new THREE.Color(c));

export function trs(at = [0, 0, 0], rotY = 0, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(s, s, s));
}

export class Batch {
  constructor() { this.solid = []; this.line = []; this.base = new THREE.Matrix4(); this.ctr = null; }
  // つぎに 足す 部品の おき場所（親）
  at(m) { this.base = m || new THREE.Matrix4(); return this; }
  // アイコン用：まわる 中心
  center(v, phase = 0) { this.ctr = v ? [v.x, v.y, v.z, phase] : null; return this; }
  /**
   * color：色（または [下の色, 上の色] の だんだん）
   * line：ふちどりの 太さ（0で なし） sway：風 glow：夜の あかり flag：はた
   */
  add(geo, color, { at = [0, 0, 0], rot, scale = 1, line = 0.026, sway = 0, glow = 0, flag = 0, wing = 0, bone = 0, ink } = {}) {
    _e.set(...(rot || [0, 0, 0]));
    _q.setFromEuler(_e);
    Array.isArray(scale) ? _s.set(...scale) : _s.setScalar(scale);
    const m = new THREE.Matrix4().multiplyMatrices(this.base, _m.compose(_p.set(...at), _q, _s));
    const grad = Array.isArray(color);
    const c0 = C(grad ? color[0] : color), c1 = grad ? C(color[1]) : null;
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.solid.push({ geo, m, c0, c1, fx: [sway, glow, flag, wing], ctr: this.ctr, bone });
    if (line) this.line.push({ geo: hullOf(geo), m, c0: ink ? C(ink) : INK.clone().lerp(c1 || c0, 0.16), c1: null, fx: [sway, line, flag, wing], ctr: this.ctr, bone });
    return this;
  }
  static merge(list, skinned = false) {
    let nv = 0, ni = 0;
    for (const o of list) { nv += o.geo.attributes.position.count; ni += o.geo.index ? o.geo.index.count : o.geo.attributes.position.count; }
    if (!nv) return null;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), fx = new Float32Array(nv * 4);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const si = skinned ? new Uint16Array(nv * 4) : null, sw = skinned ? new Float32Array(nv * 4) : null;
    const hasCtr = list.some(o => o.ctr), ctr = hasCtr ? new Float32Array(nv * 4) : null;
    let v = 0, k = 0;
    const c = new THREE.Color();
    for (const o of list) {
      const P = o.geo.attributes.position, N = o.geo.attributes.normal, bb = o.geo.boundingBox, start = v;
      _n.getNormalMatrix(o.m);
      const flip = o.m.determinant() < 0;
      for (let i = 0; i < P.count; i++, v++) {
        const ly = P.getY(i), lx = P.getX(i);
        _v.fromBufferAttribute(P, i).applyMatrix4(o.m).toArray(pos, v * 3);
        _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize().toArray(nor, v * 3);
        c.copy(o.c0);
        if (o.c1) c.lerp(o.c1, (ly - bb.min.y) / (bb.max.y - bb.min.y || 1));
        c.toArray(col, v * 3);
        fx[v * 4] = o.fx[0]; fx[v * 4 + 1] = o.fx[1];
        fx[v * 4 + 2] = o.fx[2] ? o.fx[2] * Math.max(0, lx) : 0;
        fx[v * 4 + 3] = o.fx[3] ? o.fx[3] * Math.abs(lx) : 0;
        if (ctr && o.ctr) ctr.set(o.ctr, v * 4);
        if (skinned) { si[v * 4] = o.bone; sw[v * 4] = 1; }
      }
      const n = o.geo.index ? o.geo.index.count : P.count;
      for (let i = 0; i < n; i += 3) {
        const a = o.geo.index ? o.geo.index.getX(i) : i, b = o.geo.index ? o.geo.index.getX(i + 1) : i + 1, d = o.geo.index ? o.geo.index.getX(i + 2) : i + 2;
        idx[k++] = start + a; idx[k++] = start + (flip ? d : b); idx[k++] = start + (flip ? b : d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aFx', new THREE.BufferAttribute(fx, 4));
    if (ctr) g.setAttribute('aCtr', new THREE.BufferAttribute(ctr, 4));
    if (skinned) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }
  // まとめた メッシュ（ふちどりは 子どもとして つく）
  build(mat = MAT.world, lineMat = MAT.worldLine, { cast = true, receive = true } = {}) {
    const g = Batch.merge(this.solid);
    if (!g) return new THREE.Group();
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    const lg = Batch.merge(this.line);
    if (lg) mesh.add(new THREE.Mesh(lg, lineMat));
    return mesh;
  }
}

/* ---------- よく使う 形 ---------- */
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const G = {
  ball: (w = 12, h = 9) => memo(`b${w},${h}`, () => new THREE.SphereGeometry(1, w, h)),
  // すこし でこぼこの 玉（木の葉・雲・岩）
  blob: (d = 2, k = 0.06, seed = 1) => memo(`l${d},${k},${seed}`, () => {
    let g = new THREE.IcosahedronGeometry(1, d);
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-3);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const n = 1 + k * (Math.sin(x * 4.1 + seed * 1.7) + Math.sin(y * 4.7 + seed * 2.9) + Math.sin(z * 4.3 + seed * 0.7));
      P.setXYZ(i, x * n, y * n, z * n);
    }
    g.computeVertexNormals();
    return g;
  }),
  rock: (seed = 1) => memo(`r${seed}`, () => { const g = G.blob(1, 0.16, seed).toNonIndexed(); g.computeVertexNormals(); return g; }),
  box: () => memo('box', () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (top = 1, n = 10) => memo(`c${top},${n}`, () => new THREE.CylinderGeometry(top, 1, 1, n)),
  cone: (n = 10) => memo(`k${n}`, () => new THREE.ConeGeometry(1, 1, n)),
  torus: (t = 0.2, n = 18, arc = Math.PI * 2) => memo(`t${t},${n},${arc}`, () => new THREE.TorusGeometry(1, t, 7, n, arc)),
  plane: (n = 1) => memo(`p${n}`, () => new THREE.PlaneGeometry(1, 1, n, 1)),
  // 三角の 屋根（よこ1・たて1・おくゆき1）
  roof: () => memo('roof', () => {
    const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0, 1); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); g.deleteAttribute('uv'); return g;
  }),
  // 角の まるい 板（w×d×h・上の角を おとす）
  slab: (w, d, h, r = 0.14, bevel = 0.05, seg = 3) => memo(`s${w},${d},${h},${r},${bevel},${seg}`, () => {
    const R = Math.max(r, bevel + 0.004), M = (seg + 1) * 4, pos = [], nor = [], idx = [];
    // [内がわへ よせる, 高さ, 外むき, 上むき]
    const rings = [[bevel, 0, 0.5, -0.86], [0, bevel, 1, 0], [0, h - bevel, 1, 0], [bevel * 0.3, h - bevel * 0.3, 0.7, 0.7], [bevel, h, 0, 1]];
    const put = (inset, y, o, u) => { for (let i = 0; i < M; i++) {
      const c = i / (seg + 1) | 0, a = (c + (i % (seg + 1)) / seg) * Math.PI / 2, sx = c === 0 || c === 3 ? 1 : -1, sz = c < 2 ? 1 : -1;
      pos.push(sx * (w / 2 - R) + Math.cos(a) * (R - inset), y, sz * (d / 2 - R) + Math.sin(a) * (R - inset)); nor.push(Math.cos(a) * o, u, Math.sin(a) * o);
    } };
    rings.forEach(q => put(...q));
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < M; i++) { const a = k * M + i, b = k * M + (i + 1) % M; idx.push(a, a + M, b, b, a + M, b + M); }
    const T = (rings.length - 1) * M, B = pos.length / 3;
    put(bevel, 0, 0, -1);
    for (let i = 1; i < M - 1; i++) { idx.push(T, T + i + 1, T + i); idx.push(B, B + i, B + i + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    return g;
  }),
  // 花びら：まん中が もりあがった かるい 星
  bloom: (inner = 0.62, n = 5) => memo(`bl${inner},${n}`, () => {
    const pos = [], P = i => { const a = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? inner : 1; return [Math.cos(a) * r, Math.sin(a) * r, 0]; };
    for (let i = 0; i < n * 2; i++) pos.push(0, 0, 0.3, ...P(i), ...P(i + 1), 0, 0, -0.12, ...P(i + 1), ...P(i));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  }),
  // 5つの とがりの 星
  star: (inner = 0.48, depth = 0.3) => memo(`st${inner},${depth}`, () => {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? inner : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2 });
    g.translate(0, 0, -depth / 2); g.deleteAttribute('uv'); return g;
  }),
  // やじるし（上むき）
  arrow: () => memo('arrow', () => {
    const s = new THREE.Shape(); [[0, 1], [0.85, 0.1], [0.36, 0.1], [0.36, -0.9], [-0.36, -0.9], [-0.36, 0.1], [-0.85, 0.1]].forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
    g.translate(0, 0, -0.15); g.deleteAttribute('uv'); return g;
  }),
};
export function mulberry(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
