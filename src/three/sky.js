// 空・太陽と月・星・雲と、時間の うつりかわり（ひる → ゆうがた → 星の夜）
import * as THREE from 'three';
import { Batch, G, U, mulberry } from './batch.js';

// それぞれの 季節の 色。k＝時間（0：はじまり 〜 1：ゴールの ころ）
const P = {
  spring: [
    { k: 0, top: 0x5FAEF0, mid: 0xA9DCFF, hor: 0xFFE6EE, deep: 0x3F9FE0, shal: 0x8CEBE0, sun: 0xFFF3DF, sunI: 2.15, amb: 0xE4ECFF, gnd: 0xD8D0E4, ambI: 1.4, rim: 0xFFF4F8, cloud: 0xFFFFFF, el: 52, az: 40, night: 0 },
    { k: 0.62, top: 0x7A86D8, mid: 0xFFB9B0, hor: 0xFFE3B8, deep: 0x5479C8, shal: 0xA5DCD6, sun: 0xFFCB96, sunI: 2.25, amb: 0xE6D6F6, gnd: 0xD3B4CC, ambI: 1.25, rim: 0xFFD2A8, cloud: 0xFFE0D8, el: 40, az: 62, night: 0.25 },
    { k: 1, top: 0x1B2260, mid: 0x4A4CA2, hor: 0xB08AD0, deep: 0x2A3A8C, shal: 0x5B8FCB, sun: 0xC3CEFF, sunI: 1.55, amb: 0xA9B2FF, gnd: 0x8A7AC0, ambI: 1.35, rim: 0xA8B8FF, cloud: 0x8F90D8, el: 46, az: 88, night: 1 },
  ],
  summer: [
    { k: 0, top: 0x2C8CEC, mid: 0x78C6FF, hor: 0xDFF6FF, deep: 0x1B84DC, shal: 0x59E3DB, sun: 0xFFF7E2, sunI: 2.25, amb: 0xDCEBFF, gnd: 0xBFD3DE, ambI: 1.35, rim: 0xFFFFFF, cloud: 0xFFFFFF, el: 58, az: 38, night: 0 },
    { k: 0.62, top: 0x4E74D4, mid: 0xFFAE86, hor: 0xFFE09E, deep: 0x3A6CC4, shal: 0x8BD9CC, sun: 0xFFC385, sunI: 2.35, amb: 0xE2D2F4, gnd: 0xC9A7BE, ambI: 1.22, rim: 0xFFC68A, cloud: 0xFFD9C2, el: 40, az: 62, night: 0.25 },
    { k: 1, top: 0x101A54, mid: 0x344498, hor: 0x8A83D2, deep: 0x1C3080, shal: 0x4488C8, sun: 0xBCD0FF, sunI: 1.55, amb: 0x9FB2FF, gnd: 0x7C7CC0, ambI: 1.35, rim: 0x9CC0FF, cloud: 0x7E8AD6, el: 46, az: 88, night: 1 },
  ],
  autumn: [
    { k: 0, top: 0x4C93E0, mid: 0xA9D4F6, hor: 0xFFEFCB, deep: 0x2678C4, shal: 0x74D6CC, sun: 0xFFE9BE, sunI: 2.25, amb: 0xE6E6FA, gnd: 0xD6C3B8, ambI: 1.32, rim: 0xFFE9B8, cloud: 0xFFFDF6, el: 48, az: 42, night: 0 },
    { k: 0.55, top: 0x5A62BE, mid: 0xFF9670, hor: 0xFFD182, deep: 0x4660B0, shal: 0x9ACBBE, sun: 0xFFB36E, sunI: 2.45, amb: 0xE2CBEE, gnd: 0xC79AA6, ambI: 1.2, rim: 0xFFB060, cloud: 0xFFC9A6, el: 38, az: 64, night: 0.28 },
    { k: 1, top: 0x18164A, mid: 0x45398C, hor: 0xB57AB4, deep: 0x25306E, shal: 0x5583B4, sun: 0xD0CCFF, sunI: 1.55, amb: 0xB0AAF6, gnd: 0x8C74B4, ambI: 1.35, rim: 0xC0B0FF, cloud: 0x8A7CC6, el: 46, az: 90, night: 1 },
  ],
  winter: [
    { k: 0, top: 0x5C9EDC, mid: 0xB4D8F4, hor: 0xF2F9FF, deep: 0x2B74BC, shal: 0x86CFE4, sun: 0xFFF6EC, sunI: 2.0, amb: 0xE6EEFF, gnd: 0xD4DEEC, ambI: 1.3, rim: 0xFFFFFF, cloud: 0xFFFFFF, el: 44, az: 40, night: 0 },
    { k: 0.6, top: 0x6470C4, mid: 0xF4A8A4, hor: 0xFFDEC0, deep: 0x4264B4, shal: 0x98C6D6, sun: 0xFFC6A0, sunI: 2.2, amb: 0xE2D4F2, gnd: 0xC8B4CE, ambI: 1.2, rim: 0xFFCEB0, cloud: 0xFFDAD6, el: 34, az: 62, night: 0.28 },
    { k: 1, top: 0x101848, mid: 0x2E3E8A, hor: 0x7E88D0, deep: 0x1A2A76, shal: 0x487EC0, sun: 0xC8D4FF, sunI: 1.6, amb: 0xA6B6FF, gnd: 0x7E86C8, ambI: 1.38, rim: 0xA6C2FF, cloud: 0x828ED8, el: 46, az: 88, night: 1 },
  ],
};
const COLS = ['top', 'mid', 'hor', 'deep', 'shal', 'sun', 'amb', 'gnd', 'rim', 'cloud'];
const NUMS = ['sunI', 'ambI', 'el', 'az', 'night'];
for (const list of Object.values(P)) for (const o of list) for (const c of COLS) o[c] = new THREE.Color(o[c]);

// いまの 空の ようす（海や 島も これを 見る）
export const now = Object.fromEntries([...COLS.map(c => [c, new THREE.Color()]), ...NUMS.map(n => [n, 0])]);
now.dir = new THREE.Vector3(0, 1, 0);
export function mixSky(season, k) {
  const L = P[season];
  let i = 0;
  while (i < L.length - 2 && k > L[i + 1].k) i++;
  const a = L[i], b = L[i + 1], t = Math.min(1, Math.max(0, (k - a.k) / (b.k - a.k))), e = t * t * (3 - 2 * t);
  for (const c of COLS) now[c].lerpColors(a[c], b[c], e);
  for (const n of NUMS) now[n] = a[n] + (b[n] - a[n]) * e;
  const el = THREE.MathUtils.degToRad(now.el), az = THREE.MathUtils.degToRad(now.az);
  now.dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  U.uNight.value = now.night;
  U.uRim.value.copy(now.rim);
  return now;
}

export function makeSky(scene) {
  const uni = {
    uTop: { value: now.top }, uMid: { value: now.mid }, uHor: { value: now.hor }, uSun: { value: now.sun },
    uDir: { value: new THREE.Vector3(0.5, 0.2, -0.8) }, uNight: U.uNight, uTime: U.uTime,
  };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: uni,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); }',
    fragmentShader: `
      varying vec3 d; uniform vec3 uTop, uMid, uHor, uSun, uDir; uniform float uNight, uTime;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(d);
        float y = n.y;
        vec3 c = mix(uHor, uMid, smoothstep(-0.02, 0.24, y));
        c = mix(c, uTop, smoothstep(0.18, 0.78, y));
        float s = dot(n, normalize(uDir));
        // 太陽（夜は 月）と 光の わ
        float disc = smoothstep(0.9968, 0.9974, s);
        c += uSun * (0.30 * pow(max(s, 0.0), 14.0) + 0.16 * smoothstep(0.985, 0.9865, s)) * (1.0 - 0.45 * uNight);
        c = mix(c, mix(vec3(1.0, 0.98, 0.88), vec3(1.0, 0.97, 0.82), uNight), disc);
        // 星
        if (uNight > 0.3 && y > 0.0) {
          vec3 g = n * 46.0, id = floor(g), f = fract(g) - 0.5;
          float r = h3(id);
          float tw = 0.6 + 0.4 * sin(uTime * (1.0 + r * 3.0) + r * 40.0);
          float st = smoothstep(0.12 * r, 0.0, length(f - (vec3(h3(id + 1.0), h3(id + 2.0), h3(id + 3.0)) - 0.5) * 0.6)) * step(0.86, r);
          c += vec3(1.0, 0.96, 0.86) * st * tw * smoothstep(0.35, 1.0, uNight) * smoothstep(0.02, 0.2, y);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);

  // もくもくの 雲（ぜんぶ まとめて 1つ）。遠くの 空を ゆっくり 回る
  const mat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, fog: false });
  const cloudU = { uC: { value: now.cloud }, uS: { value: now.mid } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, cloudU);
    s.vertexShader = 'varying float vY;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vY = normal.y;');
    s.fragmentShader = 'varying float vY; uniform vec3 uC; uniform vec3 uS;\n' + s.fragmentShader
      .replace('#include <opaque_fragment>', `
        outgoingLight = mix(mix(uC, uS, 0.55), uC, smoothstep(-0.18, 0.02, vY) * 0.55 + smoothstep(0.38, 0.5, vY) * 0.45);
        #include <opaque_fragment>`);
  };
  const clouds = new THREE.Group();
  const rand = mulberry(21);
  const b = new Batch();
  for (let i = 0; i < 13; i++) {
    const a = i / 13 * Math.PI * 2 + rand() * 0.3, r = 70 + rand() * 45, y = 5 + rand() * 17, sz = 3.4 + rand() * 3.6;
    const m = new THREE.Matrix4().makeRotationY(-a + Math.PI / 2).setPosition(Math.cos(a) * r, y, Math.sin(a) * r);
    b.at(m);
    const n = 4 + Math.floor(rand() * 3);
    for (let j = 0; j < n; j++) {
      const u = (j / (n - 1) - 0.5) * 2, h = 1 - u * u * 0.75;
      const s = sz * (0.38 + 0.5 * h) * (0.85 + rand() * 0.3);
      b.add(G.blob(2, 0.05, 1 + j % 3), 0xffffff, { at: [u * sz * 1.7, s * 0.45, rand() * 1.2], scale: [s * 1.15, s * 0.82, s * 0.8], line: 0 });
    }
  }
  const cm = b.build(mat, null, { cast: false, receive: false });
  clouds.add(cm);
  scene.add(clouds);
  return {
    clouds,
    // 太陽が 見える 向き（絵としての 位置。光の 向きとは べつに、低い 空に おく）
    sunDir: uni.uDir.value,
    update(cam, dt, sc) {
      dome.position.copy(cam.position);
      clouds.rotation.y += dt * 0.004;
      clouds.scale.setScalar(Math.max(1, sc));
    },
  };
}
