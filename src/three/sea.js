// 海：浅いところ→深いところの 色、よせる 波、水の あみ目、日の 光の きらきら（1まいの 板で えがく）
import * as THREE from 'three';
import { U } from './batch.js';
import { now } from './sky.js';

// 海岸線の でこぼこ（島の 形と 海の 色で 同じ 式を つかう）
export const coastWave = a => 0.42 * Math.sin(a * 3 + 1.0) + 0.26 * Math.sin(a * 5 + 2.3) + 0.16 * Math.sin(a * 9 + 0.6);
const COAST = 'float coastWave(float a){ return 0.42 * sin(a * 3.0 + 1.0) + 0.26 * sin(a * 5.0 + 2.3) + 0.16 * sin(a * 9.0 + 0.6); }';

// くりかえし はれる 水の もよう（赤：あみ目、緑・青：ゆらぎ）
function waterTexture() {
  const N = 256, CELL = 8, pts = [];
  let s = 11;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) pts.push([(x + 0.15 + rnd() * 0.7) / CELL, (y + 0.15 + rnd() * 0.7) / CELL]);
  const d = new Uint8Array(N * N * 4), T = Math.PI * 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, cx = Math.floor(u * CELL), cy = Math.floor(v * CELL);
    let a = 9, b = 9;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const gx = cx + i, gy = cy + j, q = pts[((gy + CELL) % CELL) * CELL + (gx + CELL) % CELL];
      const dx = q[0] + Math.floor(gx / CELL) - u, dy = q[1] + Math.floor(gy / CELL) - v, l = Math.hypot(dx, dy) * CELL;
      if (l < a) { b = a; a = l; } else if (l < b) b = l;
    }
    const k = (y * N + x) * 4;
    d[k] = 255 * Math.min(1, Math.max(0, 1 - (b - a) * 3.2));
    d[k + 1] = 127 + 60 * Math.sin(T * (u * 2 + Math.sin(T * v) * 0.18)) + 60 * Math.sin(T * (v * 3 + Math.sin(T * u * 2) * 0.12));
    d[k + 2] = 127 + 60 * Math.sin(T * (v * 2 + Math.cos(T * u) * 0.2)) + 60 * Math.sin(T * (u * 3 - v + Math.cos(T * v) * 0.1));
    d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export function makeSea(scene, sunDir) {
  const uni = {
    uTime: U.uTime, uNight: U.uNight, uTex: { value: waterTexture() }, uR: { value: 12 }, uSc: { value: 1 },
    uDeep: { value: now.deep }, uShal: { value: now.shal }, uHor: { value: now.hor }, uSunC: { value: now.sun }, uSunD: { value: sunDir },
    uIslets: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -1)) },   // 小島（x, z, 半径）
  };
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `
      varying vec3 w;
      uniform sampler2D uTex; uniform float uTime, uNight, uR, uSc; uniform vec3 uDeep, uShal, uHor, uSunC, uSunD, uIslets[4];
      ${COAST}
      void main(){
        float r = length(w.xz), a = atan(w.z, w.x);
        float d = r - (uR + coastWave(a) * uSc);              // 海岸からの きょり
        for (int i = 0; i < 4; i++) if (uIslets[i].z > 0.0) d = min(d, distance(w.xz, uIslets[i].xy) - uIslets[i].z);
        vec4 n1 = texture2D(uTex, w.xz * 0.055 + vec2(uTime * 0.012, uTime * 0.007));
        vec2 wob = (n1.gb - 0.5);
        vec4 n2 = texture2D(uTex, w.xz * 0.12 + wob * 0.10 - vec2(uTime * 0.010, uTime * 0.016));
        vec4 n3 = texture2D(uTex, w.xz * 0.21 - wob * 0.08 + vec2(uTime * 0.013, -uTime * 0.011));
        float dd = d + wob.x * 1.1;
        vec3 far = normalize(cameraPosition - w);
        float dist = distance(cameraPosition, w);
        // 色：すな → 浅い → 深い（だんだんに 分けて 絵本みたいに）
        vec3 c = mix(uShal, uDeep, smoothstep(0.6, 7.5, dd) * 0.82 + 0.18 * smoothstep(7.0, 26.0, dd));
        c = mix(c, uShal * 1.06, (1.0 - smoothstep(2.3, 2.7, dd)) * 0.55);
        c = mix(vec3(0.98, 0.93, 0.76) * mix(1.0, 0.62, uNight), c, smoothstep(-0.5, 0.9, dd));
        // 水の あみ目
        float web = smoothstep(0.62, 0.86, n2.r) * 0.6 + smoothstep(0.66, 0.9, n3.r) * 0.5;
        float nearK = 1.0 - smoothstep(16.0, 58.0, dist);
        c += (uShal * 0.32 + 0.06) * web * nearK * mix(1.0, 0.35, smoothstep(3.0, 14.0, dd));
        // よせる 波（海岸に そった 白い 線）
        float ph = dd * 1.55 + uTime * 0.55;
        float crest = smoothstep(0.80, 0.93, sin(ph * 1.6 + wob.y * 3.0));
        float band = crest * (1.0 - smoothstep(0.4, 3.4, dd)) * step(0.32, n3.g + 0.3 * (1.0 - smoothstep(0.0, 2.4, dd)));
        float edge = 1.0 - smoothstep(0.16, 0.24, d - 0.12 - 0.16 * sin(uTime * 1.1 + a * 6.0) - wob.x * 0.4);
        float foam = clamp(max(band * 0.8, edge), 0.0, 1.0);
        c = mix(c, mix(vec3(1.0), vec3(0.72, 0.80, 1.0), uNight), foam * 0.92);
        // 日の 光（月あかり）の きらきら
        vec3 nrm = normalize(vec3((n1.g - 0.5) * 0.34 + (n3.b - 0.5) * 0.34, 1.0, (n1.b - 0.5) * 0.34 + (n2.g - 0.5) * 0.34));
        float sp = max(dot(reflect(-far, nrm), normalize(uSunD)), 0.0);
        c += uSunC * (smoothstep(0.955, 0.985, sp) * 0.55 + pow(sp, 9.0) * 0.16) * smoothstep(0.5, 2.0, dd);
        // 遠くは 空の 色へ
        c = mix(c, uHor, smoothstep(34.0 * uSc, 150.0 * uSc, dist) * 0.96);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    mesh,
    set(R, sc, islets = []) {
      uni.uR.value = R; uni.uSc.value = sc;
      mesh.scale.setScalar(260 * sc);
      uni.uIslets.value.forEach((v, i) => (islets[i] ? v.set(...islets[i]) : v.set(0, 0, -1)));
    },
  };
}
