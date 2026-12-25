// えんしゅつ：つぶ・光・カードごとの うごき。絵だけなので ゲームの rand() は つかわない
import * as THREE from 'three';
import { Batch, G, MAT, U } from './batch.js';

let scene, camera, amount = 1, SC = 1, clock = 0;
const R = (a, b) => a + Math.random() * (b - a), V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = a => a[Math.random() * a.length | 0];
const n_ = n => Math.max(1, Math.round(n * amount));
const PARTY = [0xFF5C7A, 0xFFC83D, 0x4CC9F0, 0x7BD94E, 0xB57BFF, 0xFF8A3D];

/* ---------- じぶん用の 時計（ゲームの 待ち時間とは べつ） ---------- */
let jobs = [];
export const after = (sec, fn) => jobs.push({ at: clock + sec, fn });
// dur 秒かけて fn(0〜1) を よぶ。さいごに end
const run = (dur, fn, end) => jobs.push({ t0: clock, dur, run: fn, end });
function stepJobs() {
  const list = jobs; jobs = [];
  for (const j of list) {
    if (j.run) { const k = Math.min(1, (clock - j.t0) / j.dur); j.run(k); if (k < 1) jobs.push(j); else j.end?.(); }
    else if (clock >= j.at) j.fn(); else jobs.push(j);
  }
}

/* ---------- 立体の つぶ（1しゅるい 1回で えがく） ---------- */
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();
class Bits {
  constructor(max, make) {
    const b = new Batch(); make(b);
    this.mesh = new THREE.InstancedMesh(Batch.merge(b.solid), MAT.world, max);
    this.mesh.setColorAt(0, _c.set(0xffffff));
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false;
    this.max = max; this.list = [];
    scene.add(this.mesh);
  }
  add(p, v, o = {}) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ p: p.clone(), v, r: [R(0, 6), R(0, 6), R(0, 6)], w: [R(-9, 9), R(-9, 9), R(-9, 9)], s: 0.1, t: 0, life: 0.6, g: 0, drag: 0, grow: 0, fade: 0.35, color: 0xffffff, ...o });
  }
  step(dt) {
    const L = this.list = this.list.filter(q => (q.t += dt) < q.life), m = this.mesh;
    m.count = L.length; m.visible = L.length > 0;
    if (!L.length) return;
    L.forEach((q, i) => {
      if (q.t >= 0) {
        q.v.y -= q.g * dt; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.p.addScaledVector(q.v, dt);
        if (q.floor != null && q.p.y < q.floor) { q.p.y = q.floor; q.v.y *= -0.45; q.v.x *= 0.6; q.v.z *= 0.6; }
        if (q.flutter) { q.p.x += Math.sin(q.t * 5 + q.r[1]) * q.flutter * dt; q.p.z += Math.cos(q.t * 4 + q.r[0]) * q.flutter * dt; }
      }
      const k = q.t / q.life, s = q.t < 0 ? 0 : q.s * (1 + q.grow * k) * Math.min(1, (1 - k) / q.fade);
      _q.setFromEuler(_e.set(q.r[0] + q.w[0] * q.t, q.r[1] + q.w[1] * q.t, q.r[2] + q.w[2] * q.t));
      m.setMatrixAt(i, _m.compose(q.p, _q, _s.setScalar(s)));
      m.setColorAt(i, _c.set(q.color));
    });
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
}

/* ---------- 光の 板（ぜんぶ まとめて 1回で えがく） ---------- */
const DOT = 0, STAR = 1, HALO = 2, BEAM = 3, RAYS = 4;       // もよう
const FACE = 0, FLAT = 1, STAND = 2;                          // むき：こちら向き・地面・たて
const MAX = 720;
let glowMesh, gPos, gCol, gPar, gDir, lights = [];
function makeGlow() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  gPos = at('iPos', 3); gCol = at('iCol', 3); gPar = at('iPar', 4); gDir = at('iDir', 1);
  g.instanceCount = 0;
  glowMesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `
      attribute vec3 iPos, iCol; attribute vec4 iPar; attribute float iDir; varying vec2 q; varying vec3 c; varying float kind;
      void main(){
        q = position.xy; c = iCol; kind = iPar.w;
        float a = iPar.z; vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * (q * iPar.xy);
        vec4 p;
        if (iDir < .5) { p = modelViewMatrix * vec4(iPos, 1.); p.xy += r; p.z += .12; }
        else if (iDir < 1.5) p = modelViewMatrix * vec4(iPos + vec3(r.x, 0., r.y), 1.);
        else { vec3 side = normalize(cross(vec3(0., 1., 0.), cameraPosition - iPos)); p = modelViewMatrix * vec4(iPos + side * q.x * iPar.x + vec3(0., (q.y + 1.) * iPar.y, 0.), 1.); }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 q; varying vec3 c; varying float kind;
      void main(){
        float d = length(q), a;
        if (kind < .5) a = pow(max(0., 1. - d), 2.2) + smoothstep(.3, .05, d) * .7;
        else if (kind < 1.5) { vec2 u = abs(q); a = max(0., 1. - d) * (.045 / (u.x * u.y * 6. + .035)) * .8 + smoothstep(.25, 0., d); }
        else if (kind < 2.5) a = smoothstep(.62, .84, d) * smoothstep(1., .9, d);
        else if (kind < 3.5) a = pow(1. - abs(q.x), 1.6) * smoothstep(1., -.7, q.y) * smoothstep(-1., -.92, q.y);
        else { float w = atan(q.y, q.x); a = max(0., 1. - d) * (.35 + .65 * smoothstep(.1, .8, sin(w * 10.))) * smoothstep(.08, .3, d); }
        gl_FragColor = vec4(c * a, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  glowMesh.frustumCulled = false;
  glowMesh.renderOrder = 8;
  scene.add(glowMesh);
}
function glow(p, o = {}) {
  if (lights.length >= MAX) lights.shift();
  lights.push({ p: p.clone(), v: null, s: 0.2, s2: null, h: 0, kind: DOT, dir: FACE, a: R(0, 6), w: 0, t: 0, life: 0.6, g: 0, drag: 0, color: 0xffffff, pow: 1, in: 0.08, twinkle: 0, ...o });
}
function stepGlow(dt) {
  lights = lights.filter(q => (q.t += dt) < q.life);
  lights.forEach((q, i) => {
    const k = Math.max(0, q.t / q.life);
    if (q.v && q.t >= 0) { q.v.y -= q.g * dt; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.p.addScaledVector(q.v, dt); }
    if (q.follow) q.p.copy(q.follow).add(q.off || _s.set(0, 0, 0));
    const s = q.s2 == null ? q.s : q.s + (q.s2 - q.s) * (1 - (1 - k) * (1 - k));
    let b = q.t < 0 ? 0 : q.pow * Math.min(1, k / q.in) * (1 - k) * (1 + k);
    if (q.twinkle) b *= 0.55 + 0.45 * Math.sin(q.t * q.twinkle + q.a * 9);
    _c.set(q.color).multiplyScalar(b);
    gPos.setXYZ(i, q.p.x, q.p.y, q.p.z); gCol.setXYZ(i, _c.r, _c.g, _c.b);
    gPar.setXYZW(i, s, q.h || s, q.a + q.w * q.t, q.kind); gDir.setX(i, q.dir);
  });
  glowMesh.geometry.instanceCount = lights.length;
  glowMesh.visible = lights.length > 0;
  if (lights.length) gPos.needsUpdate = gCol.needsUpdate = gPar.needsUpdate = gDir.needsUpdate = true;
}

/* ---------- きせつの 花びら・落ち葉・ほたる ---------- */
let petals, flies;
function makeAir() {
  const N = 110, pos = [], sd = [];
  for (let i = 0; i < N; i++) { pos.push(Math.random(), Math.random(), Math.random()); sd.push(Math.random()); }
  const geo = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('sd', new THREE.Float32BufferAttribute(sd, 1)); return g; };
  const box = `uniform float uTime, uPx, uSize, uOn; uniform vec3 uC; attribute float sd; varying float vS, vR, vA;
    vec3 place(vec3 q, vec3 move, vec3 size){ vec3 lo = uC - size * .5; return lo + mod(q * size + move - lo, size); }`;
  petals = new THREE.Points(geo(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uPx: U.uPx, uNight: U.uNight, uSize: { value: 0.1 }, uOn: { value: 1 }, uC: { value: V(0, 4, 0) }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() } },
    vertexShader: `${box}
      void main(){
        float t = uTime * (.5 + sd * .5);
        vec3 w = place(position, vec3(t * .9 + sin(t + sd * 40.) * .5, -t * .8, sin(t * .8 + sd * 20.) * .7), vec3(20., 9., 20.));
        vS = sd; vR = t * 2.4 + sd * 30.;
        vec4 p = modelViewMatrix * vec4(w, 1.);
        vA = smoothstep(1.5, 3.5, -p.z) * smoothstep(0., .8, w.y) * smoothstep(0., 1., (uC.y + 4.5 - w.y)) * uOn;
        gl_Position = projectionMatrix * p; gl_PointSize = uSize * (.7 + sd * .6) * uPx / -p.z;
      }`,
    fragmentShader: `
      uniform vec3 uA, uB; uniform float uNight; varying float vS, vR, vA;
      void main(){
        vec2 q = (gl_PointCoord - .5) * 2.; q = mat2(cos(vR), sin(vR), -sin(vR), cos(vR)) * q;
        q.x /= .35 + .55 * abs(cos(vR * 1.3));
        float l = abs(q.x) - (1. - q.y * q.y) * .55;
        if (l > 0. || vA < .02) discard;
        vec3 c = mix(uA, uB, fract(vS * 7.)) * (1. - .55 * uNight) * (.86 + .14 * step(0., q.x));
        gl_FragColor = vec4(c, vA);
        #include <colorspace_fragment>
      }`,
  }));
  flies = new THREE.Points(geo(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPx: U.uPx, uNight: U.uNight, uSize: { value: 0.3 }, uOn: { value: 1 }, uC: petals.material.uniforms.uC, uA: { value: new THREE.Color(0xD8FF6A) } },
    vertexShader: `${box} uniform float uNight;
      void main(){
        float t = uTime * (.4 + sd * .4);
        vec3 w = place(position, vec3(sin(t * 1.3 + sd * 50.) * 1.6, sin(t * 1.7 + sd * 31.) * .5, cos(t + sd * 23.) * 1.6), vec3(18., 3.4, 18.));
        w.y -= 1.6; vS = sd; vR = 0.;
        vA = uOn * smoothstep(.35, .9, uNight) * pow(.5 + .5 * sin(uTime * (1.2 + sd) + sd * 60.), 2.);
        vec4 p = modelViewMatrix * vec4(w, 1.);
        gl_Position = projectionMatrix * p; gl_PointSize = vA < .02 || sd > .6 ? 0. : uSize * uPx / -p.z;
      }`,
    fragmentShader: `uniform vec3 uA; varying float vS, vR, vA;
      void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uA * vA * (pow(max(0., 1. - d), 3.) * .7 + smoothstep(.22, .05, d)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  for (const m of [petals, flies]) { m.frustumCulled = false; m.renderOrder = 6; scene.add(m); }
}
const AIR = { spring: [0xFFB7CF, 0xFFE4EE, 0.17, 1, 0.3], summer: [0x9BE07A, 0xE8FFD0, 0.1, 0.35, 1], autumn: [0xE8622C, 0xF6B93C, 0.2, 1, 0.3], winter: [0xFFFFFF, 0xD8ECFF, 0.11, 1, 0] };
export function setSeason(season, sc) {
  SC = sc;
  const [a, b, size, on, fly] = AIR[season] || AIR.summer, u = petals.material.uniforms;
  u.uA.value.set(a); u.uB.value.set(b); u.uSize.value = size; u.uOn.value = on;
  flies.material.uniforms.uOn.value = fly;
}

let puff, coin, star, paper, rock, drop;
export function initFx(sc, cam, reduced) {
  scene = sc; camera = cam; amount = reduced ? 0.35 : 1;
  puff = new Bits(70, b => b.add(G.blob(1, 0.12, 2), [0xE9DFCF, 0xffffff], { line: 0, glow: 0.1 }));
  coin = new Bits(60, b => { b.add(G.cyl(1, 18), [0xF0A21C, 0xFFD94A], { scale: [1, 0.26, 1], line: 0, glow: 0.5 }); b.add(G.cyl(1, 16), 0xFFF0A0, { scale: [0.66, 0.32, 0.66], line: 0, glow: 0.5 }); });
  star = new Bits(70, b => b.add(G.star(0.5, 0.36), 0xffffff, { line: 0, glow: 0.7 }));
  paper = new Bits(150, b => b.add(G.box(), 0xffffff, { scale: [1, 0.06, 0.62], line: 0, glow: 0.4 }));
  rock = new Bits(50, b => b.add(G.rock(3), 0xffffff, { line: 0 }));
  drop = new Bits(50, b => b.add(G.ball(8, 6), [0x7FD3FF, 0xF2FCFF], { line: 0, glow: 0.4 }));
  makeGlow();
  makeAir();
}
export function updateFx(t, dt) {
  clock += dt;
  stepJobs();
  for (const b of [puff, coin, star, paper, rock, drop]) b.step(dt);
  stepGlow(dt);
  const c = petals.material.uniforms.uC.value, f = U.uFocus.value, k = U.uFade.value;
  c.set(f.x * k, 4 + f.y * k * 0.5, f.z * k);
}

/* ---------- よく使う うごき ---------- */
const up = (p, y) => V(p.x, p.y + y, p.z);
export function dust(at, n = 8, s = 1) {
  n = n_(n);
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(-0.2, 0.2), r = R(1.1, 1.7) * s; puff.add(V(at.x + Math.cos(a) * 0.22, at.y + 0.06, at.z + Math.sin(a) * 0.22), V(Math.cos(a) * r, R(0.35, 0.8), Math.sin(a) * r), { s: R(0.055, 0.1) * s, life: R(0.32, 0.5), drag: 3.2, grow: 0.9, fade: 0.6 }); }
}
export function sparkle(at, n = 10, color = 0xFFE27A, y = 0.7) {
  for (let i = 0; i < n_(n); i++) glow(V(at.x + R(-0.55, 0.55), at.y + y + R(-0.5, 0.6), at.z + R(-0.55, 0.55)), { kind: STAR, s: R(0.09, 0.2), life: R(0.4, 0.9), t: -R(0, 0.45), color, a: R(-0.3, 0.3), v: V(0, R(0.1, 0.45), 0) });
}
export function stars(at, n = 9, color = null, y = 0.8) {
  for (let i = 0; i < n_(n); i++) { const a = R(0, 6.283), r = R(0.8, 1.9); star.add(up(at, y), V(Math.cos(a) * r, R(1.6, 3), Math.sin(a) * r), { s: R(0.07, 0.12), life: R(0.6, 0.95), g: 6.5, drag: 0.6, color: color ?? pick(PARTY) }); }
}
export function rocks(at, n = 12, power = 1) {
  dust(at, 10, 1.2);
  for (let i = 0; i < n_(n); i++) { const a = R(0, 6.283), r = R(0.5, 1.5) * power; rock.add(up(at, 0.12), V(Math.cos(a) * r, R(1.8, 3.4) * power, Math.sin(a) * r), { s: R(0.045, 0.09), life: R(0.6, 0.95), g: 9.5, floor: at.y + 0.03, color: pick([0xA97440, 0x8A5A32, 0xC79A66]) }); }
}
export function splash(at) {
  for (let i = 0; i < n_(16); i++) { const a = R(0, 6.283), r = R(0.6, 1.7); drop.add(V(at.x, 0, at.z), V(Math.cos(a) * r, R(1.8, 3.8), Math.sin(a) * r), { s: R(0.06, 0.13), life: R(0.7, 1.1), g: 7 }); }
  for (const d of [0, 0.18]) glow(V(at.x, 0.06, at.z), { kind: HALO, dir: FLAT, s: 0.4, s2: 2.4, life: 1.1, t: -d, color: 0xBFEFFF, pow: 0.55 });
}
export function confetti(at, n = 50, y = 1.1) {
  for (let i = 0; i < n_(n); i++) { const a = R(0, 6.283), r = R(0.6, 2.4); paper.add(up(at, y), V(Math.cos(a) * r, R(2.6, 5.2), Math.sin(a) * r), { s: R(0.05, 0.085), life: R(1.5, 2.6), g: 4.2, drag: 1.5, flutter: 0.6, floor: at.y + 0.02, color: pick(PARTY) }); }
}
const ringOut = (at, color, s2 = 1.5, o = {}) => glow(up(at, 0.07), { kind: HALO, dir: FLAT, s: 0.25, s2, life: 0.6, color, pow: 0.9, ...o });
const flashAt = (p, color, s = 1, o = {}) => glow(p, { s: s * 0.4, s2: s, life: 0.35, color, in: 0.02, pow: 0.8, ...o });

/* ---------- ワープ ---------- */
export function warpOut(at, color) {
  glow(up(at, 0.02), { kind: BEAM, dir: STAND, s: 0.52, h: 1.5, life: 0.6, color, pow: 0.9 });
  for (const d of [0, 0.1, 0.2]) glow(up(at, 0.08 + d * 3), { kind: HALO, dir: FLAT, s: 0.85, s2: 0.25, life: 0.45, t: -d, color, pow: 0.9 });
  for (let i = 0; i < n_(14); i++) { const a = R(0, 6.283); glow(V(at.x + Math.cos(a) * 0.42, at.y + R(0, 0.4), at.z + Math.sin(a) * 0.42), { kind: STAR, s: R(0.07, 0.14), a: 0, life: R(0.4, 0.75), t: -R(0, 0.2), v: V(0, R(1.6, 3.2), 0), color: 0xFFF6C8 }); }
}
export function warpIn(at, color) {
  glow(up(at, 0.02), { kind: BEAM, dir: STAND, s: 0.6, h: 2.2, life: 0.75, color, pow: 1 });
  ringOut(at, color, 1.5, { t: -0.24 });
  after(0.34, () => sparkle(at, 9));
}

/* ---------- カードごとの こもの（1回 つくって 使いまわす） ---------- */
const props = new Map();
function prop(name, make, mat, lineMat) {
  if (!props.has(name)) props.set(name, []);
  const pool = props.get(name);
  let o = pool.find(x => !x.visible);
  if (!o) {
    if (mat) o = make(); else { const b = new Batch(); make(b); o = b.build(); }
    pool.push(o); scene.add(o);
  }
  o.visible = true; o.scale.setScalar(1); o.rotation.set(0, 0, 0);
  return o;
}
const pop = k => (k < 0.7 ? k / 0.7 * 1.18 : 1.18 - (k - 0.7) / 0.3 * 0.18);          // ぽんっと 出る
const popInOut = k => (k < 0.16 ? pop(k / 0.16) : k > 0.86 ? (1 - k) / 0.14 : 1);
const face = o => { o.rotation.y = Math.atan2(camera.position.x - o.position.x, camera.position.z - o.position.z); };
export const bombShape = b => {
  b.add(G.ball(20, 16), [0x1F1B33, 0x4A4470], { at: [0, 0.3, 0], scale: 0.3 });
  b.add(G.ball(10, 8), 0xE8E4FF, { at: [-0.11, 0.42, 0.21], scale: [0.06, 0.045, 0.03], line: 0 });
  b.add(G.cyl(0.9, 14), [0x8E86B8, 0xC9C2EC], { at: [0.03, 0.61, 0], scale: [0.09, 0.09, 0.09], line: 0.014 });
  b.add(G.cyl(1, 8), 0xD9B27C, { at: [0.07, 0.71, 0], rot: [0, 0, -0.5], scale: [0.022, 0.16, 0.022], line: 0.01 });
};
const cardShape = b => {
  b.add(G.slab(0.42, 0.58, 0.045, 0.07, 0.012, 4), 0xffffff, { at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], line: 0.016, glow: 0.3 });
  for (const z of [0.043, -0.004]) b.add(G.slab(0.33, 0.49, 0.006, 0.05, 0.002, 3), [0xFF7A3D, 0xFFC83D], { at: [0, 0, z], rot: [Math.PI / 2, 0, 0], line: 0, glow: 0.3 });
  for (const z of [0.05, -0.005]) b.add(G.star(0.5, 0.1), 0xffffff, { at: [0, 0, z], scale: 0.115, line: 0, glow: 0.5 });
};
// 山なりに とばす
function toss(o, a, b, high, dur, { spin = 0, end } = {}) {
  o.position.copy(a);
  run(dur, k => { o.position.lerpVectors(a, b, k); o.position.y += Math.sin(k * Math.PI) * high; if (spin) { o.rotation.x = k * spin; } }, () => { o.visible = false; end?.(); });
}

/* ---------- カードの えんしゅつ ---------- */
// ばくだん（ドカン）
export function boom(at, size = 1) {
  const p = up(at, 0.4);
  flashAt(p, 0xFFB03A, 1.7 * size, { pow: 0.75 });
  glow(p, { kind: RAYS, s: 0.5, s2: 1.9 * size, life: 0.5, color: 0xFF7A2A, w: 0.6 });
  ringOut(at, 0xFFD08A, 2.1 * size);
  for (let i = 0; i < n_(16); i++) { const a = R(0, 6.283), e = R(-0.2, 1.2), r = R(1.2, 2.6) * size; puff.add(p, V(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r + 0.6, Math.sin(a) * Math.cos(e) * r), { s: R(0.12, 0.24) * size, life: R(0.55, 0.95), drag: 3.4, grow: 0.8, fade: 0.7, color: pick([0xFF9A3D, 0xFFC25A, 0x6A6078, 0x8C829C]) }); }
  stars(at, 6, 0xFFE27A, 0.5);
  rocks(at, 6, 1.1);
}
export function bombDrop(at) {
  const o = prop('bomb', bombShape), a = up(at, 5), b = up(at, 0.15);
  o.position.copy(a);
  run(0.42, k => { o.position.lerpVectors(a, b, k * k); o.rotation.z = k * 2.4; glow(up(o.position, 0.75), { kind: STAR, s: 0.2, life: 0.16, color: 0xFFD23D }); }, () => { o.visible = false; boom(at); });
}
// どっかんリレー：ばくだんを つぎの 人へ 山なりに ほうる
export const BOMB_FLY = 0.5;
export function bombTo(a, b) {
  const o = prop('bomb', bombShape);
  o.scale.setScalar(0.52);
  toss(o, up(a, 0.3), up(b, 0.3), 1.25, BOMB_FLY, { spin: 6.283 });
  run(BOMB_FLY, () => glow(up(o.position, 0.42), { kind: STAR, s: 0.16, life: 0.16, color: 0xFFD23D }));
}
// もっている ばくだんの どうかせんの 火（ちかちか）
export function fuseSpark(p) { glow(p, { kind: STAR, s: R(0.09, 0.16), life: 0.18, color: pick([0xFFD23D, 0xFF8A2A, 0xFFF3A0]) }); }
// じゃまだて：かみなり
function boltGeo() {
  const s = new THREE.Shape();
  [[0.1, 1], [0.42, 1], [0.2, 0.56], [0.44, 0.56], [-0.12, 0], [0.04, 0.42], [-0.2, 0.42]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }).translate(-0.1, 0, -0.045);
}
export function thunder(at) {
  const cl = prop('cloud', b => { for (const [x, y, s] of [[-0.5, 0, 0.36], [0, 0.12, 0.48], [0.5, 0, 0.36], [0.2, -0.1, 0.34], [-0.22, -0.08, 0.34]]) b.add(G.blob(2, 0.05, 3), [0x5B5675, 0x9A94B8], { at: [x, y, 0], scale: s, line: 0.02 }); });
  cl.position.copy(up(at, 2.7));
  run(1.15, k => { face(cl); cl.scale.setScalar(popInOut(k)); }, () => { cl.visible = false; });
  after(0.24, () => {
    const o = prop('bolt', b => b.add(boltGeo(), [new THREE.Color(0xFFC21A).multiplyScalar(1.75), new THREE.Color(0xFFF3A0).multiplyScalar(1.6)], { line: 0.03, glow: 1 }));
    o.position.copy(up(at, 0.75));
    run(0.42, k => { face(o); o.scale.set(1.2, 1.75, 1.2).multiplyScalar(k < 0.12 ? k / 0.12 : k > 0.72 ? (1 - k) / 0.28 : 1); }, () => { o.visible = false; });
    flashAt(up(at, 0.9), 0xFFE98A, 1.5);
    ringOut(at, 0xFFE27A, 1.7);
    stars(at, 8, 0xFFE27A);
    dust(at, 8, 1.2);
  });
}
// とおせんぼ：さくが おちてくる
export function fence(at) {
  const o = prop('fence', b => {
    for (const x of [-0.4, 0.4]) b.add(G.slab(0.13, 0.13, 0.66, 0.03, 0.02), [0xA9743F, 0xD9A366], { at: [x, 0, 0] });
    for (const [y, r] of [[0.22, 0.12], [0.47, -0.1]]) b.add(G.slab(1.08, 0.07, 0.13, 0.02, 0.015), [0xE8483F, 0xFF7A66], { at: [0, y, 0.08], rot: [0, 0, r] });
    b.add(G.cyl(1, 20), 0xffffff, { at: [0, 0.42, 0.14], rot: [Math.PI / 2, 0, 0], scale: [0.2, 0.05, 0.2], line: 0.016 });
    b.add(G.slab(0.25, 0.02, 0.075, 0.02, 0.005), 0xE8483F, { at: [0, 0.385, 0.17], line: 0 });
  });
  const y = V(camera.position.x - at.x, 0, camera.position.z - at.z).normalize().multiplyScalar(0.55).add(at);
  o.position.copy(y); face(o);
  run(1.9, k => { const f = Math.min(1, k / 0.1); o.position.y = y.y + (1 - f * f) * 3; o.scale.set(1, k < 0.1 ? 1.15 : 1 - Math.exp(-(k - 0.1) * 26) * 0.32 * Math.cos((k - 0.1) * 60), 1).multiplyScalar(k > 0.9 ? (1 - k) / 0.1 : 1); }, () => { o.visible = false; });
  after(0.19, () => { dust(at, 10, 1.4); ringOut(at, 0xFF9A8A, 1.5); });
}
// ポイントが とんでいく／ふえる
export function coinsTo(a, b, n = 9) {
  for (let i = 0; i < n_(n); i++) after(i * 0.055, () => {
    const p0 = up(a, 0.9), p1 = up(b, 0.8), side = V(R(-0.4, 0.4), 0, R(-0.4, 0.4)), dur = 0.55, q = p0.clone();
    coin.add(q, V(0, 0, 0), { s: 0.12, life: dur, fade: 0.05, w: [7, 0, 5] });
    const c = coin.list[coin.list.length - 1];
    run(dur, k => { c.p.lerpVectors(p0, p1, k).addScaledVector(side, Math.sin(k * Math.PI)); c.p.y += Math.sin(k * Math.PI) * (0.9 + p0.distanceTo(p1) * 0.12); }, () => flashAt(p1, 0xFFD94A, 0.45));
  });
  after(0.6, () => sparkle(b, 8));
}
export function coinsUp(at, n = 7) {
  for (let i = 0; i < n_(n); i++) { const a = R(0, 6.283), r = R(0.4, 1.1); coin.add(up(at, 0.9), V(Math.cos(a) * r, R(2.4, 3.8), Math.sin(a) * r), { s: R(0.09, 0.13), life: 0.95, g: 8, floor: at.y + 0.08, t: -i * 0.03 }); }
  sparkle(at, 6);
}
// カードが とぶ・ふえる
export function cardTo(a, b) {
  const o = prop('card', cardShape), p0 = up(a, 1.3), p1 = up(b, 1.1), d = 0.62;
  run(d, k => { o.position.lerpVectors(p0, p1, k); o.position.y += Math.sin(k * Math.PI) * 1.1; o.rotation.set(0, k * 12.566, 0.25); if (Math.random() < 0.6) glow(o.position, { kind: STAR, s: 0.12, life: 0.4, color: 0xFFE27A }); }, () => { o.visible = false; sparkle(b, 9); });
}
export function cardGet(at, n = 1) {
  for (let i = 0; i < n; i++) after(i * 0.16, () => {
    const o = prop('card', cardShape), x = (i - (n - 1) / 2) * 0.55, e = V(camera.position.z - at.z, 0, at.x - camera.position.x).normalize();
    run(0.95, k => { o.position.copy(at).addScaledVector(e, x); o.position.y += 1.15 + Math.min(1, k * 2.4) * 0.65; face(o); o.rotation.y += (1 - Math.min(1, k * 2)) * 6.283; o.scale.setScalar(popInOut(k)); }, () => { o.visible = false; });
    after(0.3, () => sparkle(at, 5, 0xFFE27A, 1.7));
  });
}
// おまもり・はねかえし：光の 玉
const bubbleMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uTime: U.uTime },
  vertexShader: 'varying vec3 n, v, o; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; o = position; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 n, v, o; uniform vec3 uC; uniform float uA, uTime;
    void main(){ float f = 1. - abs(dot(normalize(n), normalize(v))); float w = smoothstep(.9, 1., sin(o.y * 7. - uTime * 5.)) * .25; gl_FragColor = vec4(uC * (pow(f, 2.2) * .9 + .05 + w * f) * uA, 1.);
    #include <colorspace_fragment>
    }` });
export function shield(at, color = 0x6FD0FF) {
  const o = prop('bubble', () => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), bubbleMat()); m.renderOrder = 7; return m; }, true), u = o.material.uniforms;
  u.uC.value.set(color); o.position.copy(up(at, 0.62));
  run(1.15, k => { o.scale.setScalar(0.92 * (k < 0.2 ? pop(k / 0.2) : 1 + Math.sin(k * 16) * 0.015)); u.uA.value = k > 0.7 ? (1 - k) / 0.3 : 1; }, () => { o.visible = false; });
  ringOut(at, color, 1.4);
  sparkle(at, 10, color);
}
export function mirror(a, b) {
  shield(a, 0xE08AFF);
  if (b) for (let i = 0; i < 10; i++) after(0.18 + i * 0.03, () => glow(up(a, 0.7).lerp(up(b, 0.7), i / 9), { kind: STAR, s: 0.24, life: 0.45, color: 0xF0B8FF }));
}
// びっくりプレゼント
export function gift(at, good = true) {
  const o = prop('gift', b => {
    b.add(G.slab(0.52, 0.52, 0.4, 0.04, 0.02), [0xE8405C, 0xFF7A8C], {}); b.add(G.slab(0.6, 0.6, 0.13, 0.04, 0.02), [0xFF6078, 0xFF9AA8], { at: [0, 0.4, 0] });
    b.add(G.slab(0.12, 0.615, 0.545, 0.01, 0.005), [0xF0B020, 0xFFE27A], { line: 0 }); b.add(G.slab(0.615, 0.12, 0.544, 0.01, 0.005), [0xF0B020, 0xFFE27A], { line: 0 });
    for (const s of [-1, 1]) b.add(G.ball(12, 9), [0xF0B020, 0xFFE27A], { at: [s * 0.14, 0.62, 0], rot: [0, 0, s * 0.45], scale: [0.15, 0.09, 0.08], line: 0.014 });
  }), p = up(at, 1.35);
  o.position.copy(p);
  run(0.85, k => { face(o); o.position.y = p.y + Math.sin(k * 3.14) * 0.15; o.rotation.z = k > 0.4 ? Math.sin(k * 60) * 0.12 : 0; o.scale.setScalar(k < 0.25 ? pop(k / 0.25) : k > 0.9 ? 1 + (k - 0.9) * 3 : 1); }, () => { o.visible = false; const q = V(p.x, p.y - 0.9, p.z); if (good) { confetti(q, 30, 1); flashAt(p, 0xFFE27A, 1.1); } else { dust(p, 12, 1.4); for (let i = 0; i < 8; i++) puff.add(p, V(R(-1, 1), R(0.2, 1.4), R(-1, 1)), { s: R(0.12, 0.2), life: 0.8, drag: 3, grow: 0.8, fade: 0.7, color: 0x8C829C }); } });
}
// ふしぎなたまご
export function egg(at, hatch = false) {
  const o = prop('egg', b => { b.add(G.ball(20, 16), [0xFFE9B8, 0xFFFBEF], { at: [0, 0.34, 0], scale: [0.27, 0.35, 0.27] }); for (const [x, y, z, c] of [[0.1, 0.44, 0.215, 0xFF8FA6], [-0.13, 0.32, 0.225, 0x6FD0FF], [0.08, 0.2, 0.22, 0x9BE07A], [-0.04, 0.58, 0.17, 0xFFC83D]]) b.add(G.ball(10, 8), c, { at: [x, y, z], scale: [0.06, 0.06, 0.03], line: 0 }); }), p = up(at, 1.3);
  o.position.copy(p);
  run(hatch ? 0.9 : 1.1, k => { face(o); o.rotation.z = Math.sin(k * (hatch ? 50 : 14)) * (hatch ? 0.18 * k + 0.05 : 0.14); o.scale.setScalar(hatch ? (k < 0.15 ? pop(k / 0.15) : 1) : popInOut(k)); }, () => { o.visible = false; if (hatch) { flashAt(up(p, 0.3), 0xFFD67A, 0.95, { pow: 0.6 }); glow(up(p, 0.3), { kind: RAYS, s: 0.5, s2: 1.5, life: 0.8, color: 0xFFE27A, w: 0.8 }); confetti(at, 36, 1.6); } });
  sparkle(at, 8, 0xFFF3C0, 1.6);
}
// はたしじょう：あいだで 星が ぶつかる
export function clash(a, b) {
  const m = a.clone().lerp(b, 0.5); m.y = Math.max(a.y, b.y) + 0.4;
  for (const p of [a, b]) { ringOut(p, 0xFF5C5C, 1.3); for (let i = 0; i < 8; i++) after(i * 0.035, () => glow(up(p, 0.7).lerp(up(m, 0.5), i / 7), { kind: STAR, s: 0.22, life: 0.4, color: 0xFF9A5C })); }
  after(0.32, () => { const q = up(m, 0.5); flashAt(q, 0xFFE27A, 1.3); glow(q, { kind: RAYS, s: 0.4, s2: 1.6, life: 0.5, color: 0xFF7A3D }); stars(m, 10, 0xFFD23D, 0.5); });
}
// ひっぱりあげる：光の ひも
export function pull(a, b) {
  for (let r = 0; r < 3; r++) after(r * 0.14, () => { for (let i = 0; i < 12; i++) { const k = i / 11, p = up(a, 0.8).lerp(up(b, 0.8), k); p.y += Math.sin(k * Math.PI) * 0.8; glow(p, { s: 0.13, life: 0.5, t: -k * 0.2, color: 0x9BF06A }); } });
  sparkle(b, 8, 0xC8FF9A);
}
// じぶんを パワーアップ（サイコロ・ジャンプ など）
export function charge(at, color = 0xFFC83D) {
  glow(up(at, 0.02), { kind: BEAM, dir: STAND, s: 0.5, h: 0.95, life: 0.8, color, pow: 0.65 });
  for (const d of [0, 0.14]) ringOut(at, color, 1.25, { t: -d });
  for (let i = 0; i < n_(10); i++) { const a = R(0, 6.283); glow(V(at.x + Math.cos(a) * 0.45, at.y + 0.1, at.z + Math.sin(a) * 0.45), { kind: STAR, s: R(0.08, 0.15), a: 0, life: R(0.5, 0.85), t: -R(0, 0.25), v: V(0, R(0.9, 1.9), 0), color }); }
}
// ずーんと 落ちこむ
export function gloom(at) {
  for (let i = 0; i < n_(5); i++) puff.add(V(at.x + R(-0.35, 0.35), at.y + 1.2, at.z + R(-0.35, 0.35)), V(R(-0.15, 0.15), R(0.15, 0.4), R(-0.15, 0.15)), { s: R(0.07, 0.12), life: R(0.7, 1.1), grow: 0.7, fade: 0.7, t: -i * 0.07, color: 0x8F88B0 });
}
export function ringing(at, color) { ringOut(at, color, 1.4); }

/* ---------- ゴールの 花火 ---------- */
function burst(p, size) {
  const c = pick(PARTY), c2 = Math.random() < 0.5 ? 0xFFF3C0 : pick(PARTY), n = n_(46);
  flashAt(p, c, 2.4 * size, { pow: 0.45 });
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, inner = i % 3 === 0, v = R(3.3, 3.8) * size * (inner ? 0.55 : 1);
    glow(p, { s: (inner ? 0.17 : 0.2) * size, life: R(1.1, 1.65), v: V(Math.cos(a) * r * v, y * v, Math.sin(a) * r * v), g: 1.5, drag: 1.25, color: inner ? c2 : c, pow: 1.5, in: 0.01, twinkle: i % 4 === 0 ? 26 : 0 });
  }
}
export function fireworks(top, dir, sc) {
  const side = V(dir.z, 0, -dir.x);
  for (let i = 0; i < n_(13); i++) after(0.25 + i * 0.52 + R(0, 0.2), () => {
    const p = top.clone().addScaledVector(dir, -R(2.5, 7)).addScaledVector(side, (i % 2 ? 1 : -1) * R(0.4, 6) * Math.max(1, sc)); p.y += R(1.4, 5.4);
    const a = p.clone(); a.y = 0.5;
    run(0.5, k => glow(V(a.x, a.y + (p.y - a.y) * (1 - (1 - k) * (1 - k)), a.z), { s: 0.16, life: 0.4, color: 0xFFE9B0 }), () => burst(p, R(0.85, 1.3)));
  });
}
export function clearFx() { jobs = []; lights = []; for (const b of [puff, coin, star, paper, rock, drop]) b.list = []; for (const l of props.values()) l.forEach(o => (o.visible = false)); }
