import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* =====================================================================
   AETHERIA: THE LOST REALMS  -  Step 1: Aurelis Ruins map
   ===================================================================== */

const MODEL_URL = 'models/aetheria.glb';   // put your character here
const MODEL_YAW_OFFSET = 0;                // set to Math.PI if the character walks backwards
const PLAYER_HEIGHT = 1.75;
const CASTLE_URL = 'models/castle.glb';    // the castle landmark
const CASTLE_WIDTH = 36;                   // metres (longest side)
const CASTLE_YAW = 0;                      // turn the castle: 0, Math.PI/2, Math.PI ...

const $ = (id) => document.getElementById(id);
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia('(pointer:coarse)').matches;
const Q = isMobile
  ? { shadow: 1024, grass: 1300, flowers: 260, trees: 110, rocks: 45, pr: 1.5 }
  : { shadow: 2048, grass: 3200, flowers: 600, trees: 170, rocks: 70, pr: 2 };

/* ---------- small helpers ---------- */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = mulberry32(20261219);
const rr = (a, b) => a + (b - a) * rand();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

function toast(msg, ms = 6000) {
  const t = $('toast'); t.textContent = msg; t.style.display = 'block';
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.style.display = 'none'; }, ms);
}

/* ---------- renderer / scene ---------- */
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
const FOG_COLOR = 0xcfe4f4;
scene.fog = new THREE.Fog(FOG_COLOR, 90, 560);
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2200);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

/* ---------- light ---------- */
const hemi = new THREE.HemisphereLight(0xdff0ff, 0x6d8a4a, 1.25);
scene.add(hemi);
const sunDir = new THREE.Vector3(0.55, 0.6, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xfff0d0, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 170 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

/* ---------- sky ---------- */
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'varying vec3 vP; uniform vec3 sunDir;',
      'void main(){',
      '  vec3 d = normalize(vP); float h = d.y;',
      '  vec3 hor = vec3(.81,.89,.96); vec3 top = vec3(.33,.62,.90);',
      '  vec3 col = mix(hor, top, pow(clamp(h,0.,1.), .5));',
      '  if (h < 0.) col = mix(hor, vec3(.6,.75,.85), clamp(-h*3.,0.,1.));',
      '  float s = max(dot(d, normalize(sunDir)), 0.);',
      '  col += vec3(1.,.85,.6) * pow(s, 24.) * .35 + vec3(1.,.95,.8) * pow(s, 900.) * 2.;',
      '  gl_FragColor = vec4(col, 1.);',
      '}'
    ].join('\n')
  })
);
sky.renderOrder = -1;
scene.add(sky);

// soft clouds
{
  const cc = document.createElement('canvas'); cc.width = cc.height = 128;
  const g = cc.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,.95)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const ct = new THREE.CanvasTexture(cc); ct.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 14; i++) {
    const a = rr(0, Math.PI * 2), d = rr(380, 620);
    for (let k = 0; k < 4; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ct, transparent: true, opacity: rr(.55, .85), depthWrite: false, fog: false }));
      s.position.set(Math.cos(a) * d + rr(-40, 40), rr(110, 210) + rr(-8, 8), Math.sin(a) * d + rr(-40, 40));
      s.scale.set(rr(120, 200), rr(45, 70), 1);
      scene.add(s);
    }
  }
}

/* ---------- canvas textures ---------- */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const cobbleTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#5f5a4f'; g.fillRect(0, 0, w, h);
  const rows = 8, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = -(r % 2) * 18;
    while (x < w) {
      const bw = rr(28, 46), sh = rr(150, 198) | 0;
      g.fillStyle = `rgb(${sh},${(sh - 8) | 0},${(sh - 24) | 0})`;
      g.fillRect(x + 1.5, r * rh + 1.5, bw - 3, rh - 3);
      x += bw;
    }
  }
}, true);
const stoneTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#6b685f'; g.fillRect(0, 0, w, h);
  const rows = 6, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = -(r % 2) * 30;
    while (x < w) {
      const bw = rr(48, 80), sh = rr(168, 208) | 0;
      g.fillStyle = `rgb(${sh},${(sh - 4) | 0},${(sh - 16) | 0})`;
      g.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
      x += bw;
    }
  }
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(60,80,40,${rr(.04, .16)})`; g.fillRect(rr(0, w), rr(0, h), rr(4, 18), rr(2, 8)); }
}, true);
cobbleTex.repeat.set(1, 1);
stoneTex.repeat.set(1, 1);

const stoneMat = new THREE.MeshLambertMaterial({ map: stoneTex });

/* =====================================================================
   WORLD SHAPE  (all height / path maths lives here)
   ===================================================================== */
const WORLD = 240, HALF = WORLD / 2;
const START = { x: 0, z: 46 };
const OBS = { x: -14, z: -58 };
const CASTLE = { x: 30, z: -70 };
const CASTLE_GATE = { x: 30, z: -52 };
const LAKE = { x: -52, z: -6, s: 15 };
const WATER_Y = -1.5;
const PATH_PTS = [[0, 46], [7, 33], [2, 21], [-8, 9], [-4, -6], [7, -18], [3, -32], [-9, -44], [-14, -58]];
const pathCurve = new THREE.CatmullRomCurve3(PATH_PTS.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'catmullrom', 0.5);
const pathPts = pathCurve.getSpacedPoints(180);
// road from the observatory to the castle gate
const PATH2_PTS = [[-14, -58], [-2, -54], [12, -52], [24, -50.5], [30, -49]];
const pathCurve2 = new THREE.CatmullRomCurve3(PATH2_PTS.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'catmullrom', 0.5);
const pathPts2 = pathCurve2.getSpacedPoints(70);

function segMin2(arr, x, z, best) {
  for (let i = 0; i < arr.length - 1; i++) {
    const a = arr[i], b = arr[i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const t = clamp(((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1), 0, 1);
    const dx = x - (a.x + abx * t), dz = z - (a.z + abz * t);
    const d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return best;
}
function distToPath(x, z) {
  return Math.sqrt(segMin2(pathPts2, x, z, segMin2(pathPts, x, z, 1e9)));
}

function terrainH(x, z, dp = distToPath(x, z)) {
  const dO = Math.max(0, Math.hypot(x - OBS.x, z - OBS.z) - 8.5);
  const dS = Math.max(0, Math.hypot(x - START.x, z - START.z) - 7);
  const m = smooth(5, 20, Math.min(dp, dO, dS));           // 0 = flat near path, 1 = full hills
  let h = (Math.sin(x * .07 + 1) * Math.cos(z * .06) * 3 + Math.sin(x * .15 + z * .11) * 1.1 + Math.sin(z * .21 - x * .13) * .55 + 1.6) * m;
  const r = Math.hypot(x, z);
  const north = smooth(-40, -75, z);
  h += smooth(78, 108, r) * (1 - north) * 13;              // valley walls east / west / south
  h -= smooth(70, 100, r) * north * 9;                     // north shore sinks into the water
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  h -= 7 * Math.exp(-(dl * dl) / (2 * LAKE.s * LAKE.s));   // lake
  const mc = smooth(24, 40, Math.hypot(x - CASTLE.x, z - CASTLE.z));
  h = h * mc + .05 * (1 - mc);                              // flat ground under the castle
  return h;
}
function groundAt(x, z) {
  if (inside) return 0;
  let h = terrainH(x, z);
  if (Math.hypot(x - OBS.x, z - OBS.z) < 8) h = Math.max(h, 0.12);
  return h;
}
function pathFrame(t) {
  const p = pathCurve.getPointAt(t), tg = pathCurve.getTangentAt(t);
  tg.y = 0; tg.normalize();
  return { p, tg, nx: -tg.z, nz: tg.x, ang: Math.atan2(tg.x, tg.z) };  // +n = right-hand side
}

/* ---------- terrain mesh ---------- */
{
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, 120, 120);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(0x6fae3c), cB = new THREE.Color(0x9ccc4a), cDirt = new THREE.Color(0x8d7b52),
        cSand = new THREE.Color(0xd9c98f), cRock = new THREE.Color(0x8b8f8a), tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const dp = distToPath(x, z);
    const h = terrainH(x, z, dp);
    pos.setY(i, h);
    const n = Math.sin(x * .5) * Math.sin(z * .43) * .5 + .5;
    tmp.copy(cA).lerp(cB, clamp(n * .6 + h * .05, 0, 1));
    if (h < -0.2) tmp.lerp(cSand, smooth(-0.2, -1.4, h));
    if (h > 8) tmp.lerp(cRock, smooth(8, 13, h));
    if (dp < 7) tmp.lerp(cDirt, smooth(7, 3.5, dp) * .35);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  terrain.receiveShadow = true;
  scene.add(terrain);
}

/* ---------- water ---------- */
{
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: 0x3f9ec2, transparent: true, opacity: .86, shininess: 90, specular: 0xffffff })
  );
  water.position.y = WATER_Y;
  scene.add(water);
}

/* ---------- cobblestone path ---------- */
function buildRibbon(pts) {
  const W = 2.1, N = pts.length;
  const P = [], UV = [], IDX = [];
  let acc = 0;
  for (let i = 0; i < N; i++) {
    const p = pts[i], q = pts[Math.min(i + 1, N - 1)], o = pts[Math.max(i - 1, 0)];
    const tx = q.x - o.x, tz = q.z - o.z, l = Math.hypot(tx, tz) || 1;
    const nx = -tz / l, nz = tx / l;
    if (i > 0) acc += p.distanceTo(pts[i - 1]);
    P.push(p.x + nx * W, 0.06, p.z + nz * W, p.x - nx * W, 0.06, p.z - nz * W);
    UV.push(0, acc / 3, (W * 2) / 3, acc / 3);
  }
  for (let i = 0; i < N - 1; i++) { const a = 2 * i, b = a + 1, c = a + 2, d = a + 3; IDX.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(IDX); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: cobbleTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = true; scene.add(m);
}
buildRibbon(pathPts); buildRibbon(pathPts2);
{
  // start plaza
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(6.2, 28).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: cobbleTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  plaza.material.map = cobbleTex.clone(); plaza.material.map.repeat.set(3, 3); plaza.material.map.needsUpdate = true;
  plaza.position.set(START.x, 0.055, START.z); plaza.receiveShadow = true; scene.add(plaza);
}

/* =====================================================================
   PROPS
   ===================================================================== */
const colliders = [];                 // {x,z,r}
const ivyBlobs = [];                  // {x,y,z,s}
const dummy = new THREE.Object3D();

function scatter(n, o) {
  const out = []; let tries = 0;
  while (out.length < n && tries < n * 40) {
    tries++;
    const x = rr(-95, 95), z = rr(-100, 95);
    if (Math.hypot(x, z) > o.maxR) continue;
    const dp = distToPath(x, z);
    if (dp < o.minP || dp > (o.maxP || 1e9)) continue;
    const h = terrainH(x, z, dp);
    if (h < (o.minH ?? -0.3) || h > (o.maxH ?? 9)) continue;
    if (Math.hypot(x - OBS.x, z - OBS.z) < (o.obsR ?? 12)) continue;
    if (Math.hypot(x - START.x, z - START.z) < 7.5) continue;
    if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < 21) continue;
    out.push({ x, y: h, z, dp });
  }
  return out;
}

/* ---------- trees ---------- */
{
  const pts = scatter(Q.trees, { minP: 7, maxR: 92, maxH: 7 });
  const trunkG = new THREE.CylinderGeometry(.18, .28, 2.4, 6).translate(0, 1.2, 0);
  const can1G = new THREE.IcosahedronGeometry(1.7, 0).scale(1, 1.25, 1).translate(0, 3.3, 0);
  const can2G = new THREE.IcosahedronGeometry(1.15, 0).translate(0, 4.7, 0);
  const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x6b4a2e, flatShading: true }), pts.length);
  const can1 = new THREE.InstancedMesh(can1G, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), pts.length);
  const can2 = new THREE.InstancedMesh(can2G, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), pts.length);
  const c = new THREE.Color();
  pts.forEach((p, i) => {
    const s = rr(.8, 1.5);
    dummy.position.set(p.x, p.y - .1, p.z); dummy.rotation.set(0, rr(0, 6.28), 0); dummy.scale.setScalar(s); dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix); can1.setMatrixAt(i, dummy.matrix); can2.setMatrixAt(i, dummy.matrix);
    c.setHSL(rr(.25, .33), rr(.45, .6), rr(.3, .42));
    can1.setColorAt(i, c); can2.setColorAt(i, c);
    colliders.push({ x: p.x, z: p.z, r: .35 * s });
  });
  for (const m of [trunk, can1, can2]) { m.castShadow = true; m.receiveShadow = false; scene.add(m); }
}

/* ---------- grass, flowers, rocks ---------- */
{
  const gp = scatter(Q.grass, { minP: 2.8, maxR: 90, minH: -0.2, maxH: 7, obsR: 8 });
  const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.09, .6, 4).translate(0, .3, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), gp.length);
  const c = new THREE.Color();
  gp.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(rr(-.25, .25), rr(0, 6.28), rr(-.25, .25));
    const s = rr(.6, 1.6); dummy.scale.set(s, s * rr(.8, 1.4), s); dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    c.setHSL(rr(.22, .3), rr(.5, .65), rr(.3, .5)); grass.setColorAt(i, c);
  });
  scene.add(grass);

  const fp = scatter(Q.flowers, { minP: 3, maxP: 34, maxR: 90, minH: -0.1, maxH: 6, obsR: 8 });
  const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.11, 0).translate(0, .42, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), fp.length);
  const palette = [0xffffff, 0xffffff, 0xffffff, 0xf7e26b, 0xf5a3c7];
  fp.forEach((p, i) => {
    dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(rr(.8, 1.4)); dummy.updateMatrix();
    flowers.setMatrixAt(i, dummy.matrix); flowers.setColorAt(i, c.set(palette[(rand() * palette.length) | 0]));
  });
  scene.add(flowers);

  const rp = scatter(Q.rocks, { minP: 4, maxR: 90, maxH: 8 });
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8c8f88, flatShading: true }), rp.length);
  rp.forEach((p, i) => {
    const sx = rr(.5, 1.7), sy = rr(.4, 1.1), sz = rr(.5, 1.7);
    dummy.position.set(p.x, p.y + sy * .3, p.z); dummy.rotation.set(rr(0, 3), rr(0, 6), rr(0, 3)); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    colliders.push({ x: p.x, z: p.z, r: .7 * Math.max(sx, sz) });
  });
  rocks.castShadow = true; rocks.receiveShadow = true; scene.add(rocks);
}

/* ---------- ruins ---------- */
const PG = {
  base: new THREE.BoxGeometry(1.3, .45, 1.3),
  shaft: new THREE.CylinderGeometry(.42, .5, 1, 8).translate(0, .5, 0),
  cap: new THREE.BoxGeometry(1.25, .4, 1.25),
  box: new THREE.BoxGeometry(1, 1, 1)
};
function shadowAll(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); }

function pillar(x, z, h, broken = false, y0) {
  const y = y0 ?? terrainH(x, z);
  const g = new THREE.Group(); g.position.set(x, y, z);
  const base = new THREE.Mesh(PG.base, stoneMat); base.position.y = .2;
  const shaft = new THREE.Mesh(PG.shaft, stoneMat); shaft.position.y = .4; shaft.scale.y = h - .4;
  g.add(base, shaft);
  if (!broken) {
    const cap = new THREE.Mesh(PG.cap, stoneMat); cap.position.y = h + .2; g.add(cap);
  } else {
    const ch = new THREE.Mesh(PG.box, stoneMat); ch.scale.set(.7, .5, .6); ch.position.y = h + .1; ch.rotation.set(.1, rr(0, 3), .4); g.add(ch);
    for (let i = 0; i < 3; i++) {
      const a = rr(0, 6.28), d = rr(.8, 1.4), s = rr(.3, .6);
      const rb = new THREE.Mesh(PG.box, stoneMat); rb.scale.set(s, s * .7, s * 1.2); rb.position.set(Math.cos(a) * d, .15, Math.sin(a) * d); rb.rotation.y = rr(0, 3); g.add(rb);
    }
  }
  shadowAll(g); scene.add(g);
  colliders.push({ x, z, r: .6 });
  for (let k = 0; k < 3; k++) ivyBlobs.push({ x: x + rr(-.5, .5), y: y + rr(.4, h * .7), z: z + rr(-.5, .5), s: rr(.3, .6) });
}

function arch(t, broken) {
  const f = pathFrame(t), R = 3.0, H = 4.4;
  for (const side of [-1, 1]) {
    const left = broken && side === -1;
    pillar(f.p.x + f.nx * side * R, f.p.z + f.nz * side * R, left ? 2.2 : H, left);
  }
  const arc = broken ? Math.PI * .62 : Math.PI;
  const tor = new THREE.Mesh(new THREE.TorusGeometry(R, .34, 6, 18, arc), stoneMat);
  tor.position.set(f.p.x, H, f.p.z); tor.rotation.y = f.ang + (broken ? Math.PI : 0);
  shadowAll(tor); scene.add(tor);
  for (let k = 0; k < 5; k++) {
    const a = rr(.2, arc - .2);
    const sg = broken ? -1 : 1;
    ivyBlobs.push({ x: f.p.x + sg * Math.cos(a) * R * Math.cos(f.ang), y: H + Math.sin(a) * R, z: f.p.z - sg * Math.cos(a) * R * Math.sin(f.ang), s: rr(.35, .6) });
  }
}
arch(.2, false); arch(.46, true); arch(.72, false);

for (const t of [.1, .32, .58, .85]) {
  const f = pathFrame(t);
  for (const side of [-1, 1]) {
    const broken = rand() < .5;
    pillar(f.p.x + f.nx * side * 3.6, f.p.z + f.nz * side * 3.6, broken ? rr(1.6, 3) : 4, broken);
  }
}

// low walls
for (let i = 0; i < 16; i++) {
  const t = rr(.05, .95), side = rand() < .5 ? -1 : 1, off = 4.8 + rr(0, 1), len = rr(2.6, 5.5), h = rr(.6, 1.6);
  const f = pathFrame(t);
  const cx = f.p.x + f.nx * side * off, cz = f.p.z + f.nz * side * off;
  const m = new THREE.Mesh(new THREE.BoxGeometry(.8, h, len), stoneMat);
  m.position.set(cx, terrainH(cx, cz) + h / 2 - .1, cz); m.rotation.y = f.ang;
  shadowAll(m); scene.add(m);
  const sx = Math.sin(f.ang), sz = Math.cos(f.ang);
  for (let k = -len / 2; k <= len / 2; k += 1.1) colliders.push({ x: cx + sx * k, z: cz + sz * k, r: .55 });
  ivyBlobs.push({ x: cx, y: terrainH(cx, cz) + h, z: cz, s: rr(.4, .7) });
}

function makeBannerTex() {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#1b2a4a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b865'; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24);
    g.strokeStyle = 'rgba(217,184,101,.55)'; g.lineWidth = 2; g.strokeRect(24, 24, w - 48, h - 48);
    const cx = w / 2, cy = 190; g.fillStyle = '#d9b865'; g.strokeStyle = '#d9b865';
    g.beginPath(); g.arc(cx, cy, 78, 0, 7); g.lineWidth = 3; g.stroke();
    g.beginPath();
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2, r = i % 2 ? 24 : (i % 4 === 0 ? 74 : 46); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    g.closePath(); g.fill();
    g.fillStyle = '#e8d9aa'; g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.fillText('AURELIS', cx, 400);
  });
}

// banners at the start plaza
{
  const bannerTex = makeBannerTex();
  const clothMat = new THREE.MeshLambertMaterial({ map: bannerTex, side: THREE.DoubleSide });
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x2a2f38 });
  for (const [bx, bz, rot] of [[-5, 40.5, Math.PI / 2], [8.2, 38, -Math.PI / 2]]) {
    const y = terrainH(bx, bz), g = new THREE.Group(); g.position.set(bx, y, bz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 5, 6), poleMat); pole.position.y = 2.5;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.8, .08, .08), poleMat); bar.position.y = 4.6; bar.rotation.y = rot;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.2), clothMat); cloth.position.y = 2.95; cloth.rotation.y = rot;
    g.add(pole, bar, cloth); shadowAll(g); scene.add(g);
    colliders.push({ x: bx, z: bz, r: .3 });
  }
}

// gravestone
{
  const f = pathFrame(.3), off = 5.9;
  const gx = f.p.x + f.nx * off, gz = f.p.z + f.nz * off;
  const tex = canvasTex(256, 340, (g, w, h) => {
    g.fillStyle = '#8c8a80'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(40,60,30,${rr(.03, .14)})`; g.fillRect(rr(0, w), rr(0, h), rr(3, 14), rr(2, 7)); }
    g.strokeStyle = 'rgba(40,40,36,.7)'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
    g.strokeStyle = 'rgba(40,40,36,.75)'; g.beginPath(); g.arc(w / 2, 82, 38, 0, 7); g.stroke();
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? 9 : 30; g.lineTo(w / 2 + Math.cos(a) * r, 82 + Math.sin(a) * r); }
    g.closePath(); g.stroke();
    g.fillStyle = 'rgba(40,40,36,.9)'; g.font = 'bold 30px Georgia, serif'; g.textAlign = 'center';
    g.fillText('THE WINDS', w / 2, 192); g.fillText('REMEMBER', w / 2, 232); g.fillText('STILL', w / 2, 272);
  });
  const faceMat = new THREE.MeshLambertMaterial({ map: tex });
  const stone = new THREE.MeshLambertMaterial({ color: 0x8c8a80 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, .45), [stone, stone, stone, stone, faceMat, stone]);
  m.position.set(gx, terrainH(gx, gz) + 1.1, gz);
  m.rotation.y = Math.atan2(f.p.x - gx, f.p.z - gz); m.rotation.z = .04;
  shadowAll(m); scene.add(m);
  colliders.push({ x: gx, z: gz, r: 1 });
}

// ivy (one instanced mesh for every vine clump)
function buildIvy() {
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x4d8f2f, flatShading: true }), ivyBlobs.length);
  ivyBlobs.forEach((b, i) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(rr(0, 3), rr(0, 6), 0); dummy.scale.set(b.s, b.s * .7, b.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  m.castShadow = true; scene.add(m);
}

/* ---------- ancient observatory (the quest goal) ---------- */
const beacon = new THREE.Group();
{
  const g = new THREE.Group(); g.position.set(OBS.x, 0, OBS.z);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(8, 8.4, .24, 28), stoneMat);
  floor.position.y = 0; g.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.3, 2.7, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: .75 }));
  ring.position.y = .14; g.add(ring);
  shadowAll(g); scene.add(g);

  const broke = new Set([2, 5, 8]);
  for (let i = 0; i < 10; i++) {
    if (i === 2) continue;                       // gap where the road enters
    const a = i / 10 * Math.PI * 2;
    pillar(OBS.x + Math.cos(a) * 7, OBS.z + Math.sin(a) * 7, broke.has(i) ? rr(1.6, 3) : 5.2, broke.has(i), .12);
  }
  // dome ribs
  const rib = new THREE.MeshLambertMaterial({ color: 0xb9b3a2 });
  for (let k = 0; k < 4; k++) {
    const full = k % 2 === 0, arc = full ? Math.PI : Math.PI * .66;
    const t = new THREE.Mesh(new THREE.TorusGeometry(7, .14, 5, 28, arc), rib);
    t.position.set(OBS.x, 5.4, OBS.z); t.rotation.y = k * Math.PI / 4; t.castShadow = true; scene.add(t);
  }
  const beam = new THREE.Mesh(new THREE.TorusGeometry(7, .2, 6, 40).rotateX(Math.PI / 2), rib);
  beam.position.set(OBS.x, 5.4, OBS.z); beam.castShadow = true; scene.add(beam);

  // pedestal + floating crystal + light beam
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(.8, 1.05, 1.1, 8), stoneMat); ped.position.set(OBS.x, .65, OBS.z); shadowAll(ped); scene.add(ped);
  colliders.push({ x: OBS.x, z: OBS.z, r: 1.15 });
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.6, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: 0x8ff3ff }));
  crystal.position.y = 2.4; beacon.add(crystal);
  const bm = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 70, 12, 1, true), new THREE.MeshBasicMaterial({
    color: 0x7fe9ff, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  bm.position.y = 36; beacon.add(bm);
  const light = new THREE.PointLight(0x7fe9ff, 40, 22, 2); light.position.y = 2.4; beacon.add(light);
  beacon.position.set(OBS.x, 0, OBS.z); scene.add(beacon);
  beacon.userData.crystal = crystal;
}

/* ---------- far background: mountains, cliff city, waterfall, windmills ---------- */
let waterfallTex = null; const windmillBlades = [];
{
  const mtn = new THREE.MeshLambertMaterial({ color: 0x8fa9c4, flatShading: true });
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2 + rr(-.1, .1), d = rr(400, 470), h = rr(80, 150);
    const m = new THREE.Mesh(new THREE.ConeGeometry(rr(55, 100), h, 7), mtn);
    m.position.set(Math.cos(a) * d, h / 2 - 12, Math.sin(a) * d); m.rotation.y = rr(0, 6); scene.add(m);
  }

  const rock = new THREE.MeshLambertMaterial({ color: 0x8d8676, flatShading: true });
  const topGrass = new THREE.MeshLambertMaterial({ color: 0x78a84a });
  const cliff = new THREE.Mesh(new THREE.BoxGeometry(230, 62, 70), rock); cliff.position.set(30, 14, -235); scene.add(cliff);
  const top = new THREE.Mesh(new THREE.BoxGeometry(230, 2, 70), topGrass); top.position.set(30, 46, -235); scene.add(top);
  for (let i = 0; i < 9; i++) {
    const w = rr(18, 40), h = rr(20, 44), lx = rr(-70, 120);
    if (Math.abs(lx - 8) < w / 2 + 12) continue;           // keep the waterfall face clear
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(w, h, rr(10, 22)), rock);
    ledge.position.set(lx, h / 2 - 15, -199 + rr(-4, 4)); scene.add(ledge);
  }
  waterfallTex = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#cfe9f5'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${rr(.4, .95)})`; g.fillRect(rr(0, w), rr(0, h), rr(2, 6), rr(30, 120)); }
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(120,185,215,${rr(.2, .5)})`; g.fillRect(rr(0, w), rr(0, h), rr(2, 5), rr(30, 120)); }
  }, true);
  waterfallTex.repeat.set(1, 3);
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(18, 60), new THREE.MeshBasicMaterial({ map: waterfallTex, transparent: true, opacity: .92 }));
  fall.position.set(8, 16, -199.5); scene.add(fall);
  const foam = new THREE.Mesh(new THREE.CircleGeometry(15, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 }));
  foam.position.set(8, WATER_Y + .05, -194); scene.add(foam);

  // city on top of the cliff
  const wall = new THREE.MeshLambertMaterial({ color: 0xd8d0bb, flatShading: true });
  const roofA = new THREE.MeshLambertMaterial({ color: 0xa8664a, flatShading: true });
  const roofB = new THREE.MeshLambertMaterial({ color: 0x4e8f95, flatShading: true });
  for (let i = 0; i < 22; i++) {
    const x = rr(-60, 110), z = rr(-262, -214), h = rr(8, 30), r = rr(2.4, 4.2);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r * .85, r, h, 8), wall); t.position.set(x, 47 + h / 2, z); scene.add(t);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * 1.2, r * 1.8, 8), rand() < .6 ? roofA : roofB); cone.position.set(x, 47 + h + r * .9, z); scene.add(cone);
  }
  for (let i = 0; i < 14; i++) {
    const w = rr(8, 18), h = rr(5, 10), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, rr(8, 16)), wall);
    b.position.set(rr(-60, 110), 47 + h / 2, rr(-258, -212)); scene.add(b);
  }
  // windmills
  const bladeMat = new THREE.MeshLambertMaterial({ color: 0xe8dfc7 });
  for (const [wx, wz, sc] of [[66, -214, 1], [-38, -216, .75]]) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(3 * sc, 4.6 * sc, 17 * sc, 8), wall); body.position.set(wx, 47 + 8.5 * sc, wz); scene.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8 * sc, 5.5 * sc, 8), roofA); roof.position.set(wx, 47 + 19.7 * sc, wz); scene.add(roof);
    const hub = new THREE.Group(); hub.position.set(wx, 47 + 14 * sc, wz + 4.4 * sc);
    for (let k = 0; k < 4; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.6 * sc, 13 * sc, .25), bladeMat); blade.position.y = 6.5 * sc;
      const arm = new THREE.Group(); arm.rotation.z = k * Math.PI / 2; arm.add(blade); hub.add(arm);
    }
    scene.add(hub); windmillBlades.push(hub);
  }
  // ruined aqueduct in the lake
  const aq = new THREE.MeshLambertMaterial({ color: 0xbdb59f, flatShading: true });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(90, 2.2, 6), aq); slab.position.set(-75, 12, -150); scene.add(slab);
  for (let i = 0; i < 10; i++) {
    if (i === 6) continue;
    const p = new THREE.Mesh(new THREE.BoxGeometry(4, 14, 5), aq); p.position.set(-115 + i * 9.5, 4.5, -150); scene.add(p);
  }
}

buildIvy();

/* =====================================================================
   MISSIONS WORLD: Aether Shards + castle great hall
   ===================================================================== */
let inside = false;
const interiorColliders = [];
const IN = { x: 1000, z: 1000 };                 // the great hall lives far away from the outdoor map
const ALTAR = { x: IN.x, z: IN.z - 6 };
const DOOR = { x: IN.x, z: IN.z + 21 };
const SHARDS_NEEDED = 5;
let shardCount = 0;

let _glow = null;
function glowTex() {
  if (!_glow) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    _glow = new THREE.CanvasTexture(c); _glow.colorSpace = THREE.SRGBColorSpace;
  }
  return _glow;
}

// ----- Aether Shards (collect by walking into them) -----
const shards = [];
{
  const geo = new THREE.OctahedronGeometry(.32, 0).scale(1, 1.6, 1);
  const mat = new THREE.MeshBasicMaterial({ color: 0x8ff3ff });
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beamGeo = new THREE.CylinderGeometry(.18, .18, 7, 8, 1, true);
  const spots = [[.14, 7], [.36, -8], [.55, 7.5], [.77, -7.5], [.93, 8]];
  for (const [t, off] of spots) {
    const f = pathFrame(t), x = f.p.x + f.nx * off, z = f.p.z + f.nz * off;
    const g = new THREE.Group(); g.position.set(x, groundAt(x, z), z);
    const m = new THREE.Mesh(geo, mat); m.position.y = 1.3; g.add(m);
    const b = new THREE.Mesh(beamGeo, beamMat); b.position.y = 3.5; g.add(b);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x7fe9ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .8 }));
    gl.scale.set(2.2, 2.2, 1); gl.position.y = 1.3; g.add(gl);
    scene.add(g); shards.push({ x, z, group: g, mesh: m, taken: false });
  }
}

// ----- castle great hall -----
const hall = { crystal: null, orbit: [], beam: null, light: null, awakened: false };
function stoneBox(w, h, d, scale = 3) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / scale, uv.getY(i) * dims[f][1] / scale); }
  return g;
}
{
  const put = (o, x, y, z) => { o.position.set(IN.x + x, y, IN.z + z); scene.add(o); return o; };
  const solid = (w, h, d, x, y, z, mat = stoneMat) => put(new THREE.Mesh(stoneBox(w, h, d), mat), x, y, z);
  const gold = new THREE.MeshLambertMaterial({ color: 0xc9a24a });

  solid(26, .6, 48, 0, -.3, 0);                     // floor
  solid(26, 1, 48, 0, 15.5, 0);                     // ceiling
  solid(26, 15, 1, 0, 7.5, -22.5);                  // north wall
  solid(1, 15, 46, -12.5, 7.5, 0); solid(1, 15, 46, 12.5, 7.5, 0);
  solid(9.5, 15, 1, -8.25, 7.5, 22.5); solid(9.5, 15, 1, 8.25, 7.5, 22.5); solid(7, 5, 1, 0, 12.5, 22.5);   // south wall with a doorway

  const daylight = new THREE.Mesh(new THREE.PlaneGeometry(7, 10), new THREE.MeshBasicMaterial({ color: 0xdfeeff, side: THREE.DoubleSide, fog: false }));
  daylight.rotation.y = Math.PI; put(daylight, 0, 5, 23.4);
  put(new THREE.Mesh(new THREE.PlaneGeometry(5, 9), new THREE.MeshBasicMaterial({ color: 0xbfe3ff, fog: false })), 0, 8.5, -21.9);

  // carpet
  put(new THREE.Mesh(new THREE.PlaneGeometry(5, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7a1f2b })), 0, .02, 0);
  for (const sx of [-1, 1]) put(new THREE.Mesh(new THREE.PlaneGeometry(.22, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd9b865 })), sx * 2.4, .03, 0);

  // pillars + torches
  const shaftG = new THREE.CylinderGeometry(.8, .95, 15, 10);
  const torchBase = new THREE.MeshLambertMaterial({ color: 0x2b2118 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa640 });
  const sprMat = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffa24a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .9 });
  for (const sx of [-1, 1]) for (const z of [-16, -8, 0, 8, 16]) {
    put(new THREE.Mesh(shaftG, stoneMat), sx * 8.5, 7.5, z);
    put(new THREE.Mesh(new THREE.BoxGeometry(2.1, .6, 2.1), stoneMat), sx * 8.5, .3, z);
    interiorColliders.push({ x: IN.x + sx * 8.5, z: IN.z + z, r: .95 });
    put(new THREE.Mesh(new THREE.BoxGeometry(.25, .9, .25), torchBase), sx * 7.55, 4.1, z);
    put(new THREE.Mesh(new THREE.ConeGeometry(.22, .55, 6), flameMat), sx * 7.55, 4.85, z);
    const sp = new THREE.Sprite(sprMat); sp.scale.set(3.2, 3.2, 1); put(sp, sx * 7.55, 4.9, z);
  }
  // banners
  const cloth = new THREE.MeshLambertMaterial({ map: makeBannerTex(), side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const z of [-12, -4, 4, 12]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5), cloth); b.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2; put(b, sx * 11.9, 9, z);
  }
  // throne dais
  solid(16, .5, 7, 0, .25, -18.5); solid(11, .5, 5, 0, .75, -19.3); solid(6, .5, 3.2, 0, 1.25, -19.9);
  solid(2.2, 1.2, 1.8, 0, 2.1, -19.9, gold); solid(2.6, 5, .5, 0, 4.5, -20.9, gold);
  solid(.4, 1.6, 1.8, -1.3, 2.3, -19.9, gold); solid(.4, 1.6, 1.8, 1.3, 2.3, -19.9, gold);
  for (let x = -8; x <= 8; x += 2) interiorColliders.push({ x: IN.x + x, z: IN.z - 15, r: 1.3 });

  // Aether altar
  put(new THREE.Mesh(new THREE.CylinderGeometry(1, 1.3, 1.4, 8), stoneMat), 0, .7, -6);
  hall.crystal = put(new THREE.Mesh(new THREE.OctahedronGeometry(.75, 0).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0x5f93a3 })), 0, 3.1, -6);
  put(new THREE.Mesh(new THREE.RingGeometry(2.6, 3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fe3ff, transparent: true, opacity: .45 })), 0, .04, -6);
  interiorColliders.push({ x: ALTAR.x, z: ALTAR.z, r: 1.5 });
  hall.light = put(new THREE.PointLight(0x7fe9ff, 14, 26, 2), 0, 3.2, -6);
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(.22, 0).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0x8ff3ff }));
    m.visible = false; scene.add(m); hall.orbit.push(m);
  }
  hall.beam = put(new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 15, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: .28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })), 0, 7.5, -6);
  hall.beam.visible = false;
}

/* =====================================================================
   MINIMAP
   ===================================================================== */
const mini = (function () {
  const S = 320, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), mpp = S / WORLD;
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    const x = px / mpp - HALF, z = py / mpp - HALF;
    const dp = distToPath(x, z), h = terrainH(x, z, dp);
    let r, gg, b;
    if (h < WATER_Y) { r = 58; gg = 124; b = 165; }
    else if (h < -0.3) { r = 217; gg = 201; b = 143; }
    else if (h > 8) { r = 140; gg = 144; b = 138; }
    else { const t = clamp(h / 5, 0, 1); r = 96 + t * 50; gg = 158 + t * 20; b = 62 + t * 10; }
    if (dp < 2.4 && h > -0.3) { r = 214; gg = 198; b = 150; }
    if (Math.hypot(x - OBS.x, z - OBS.z) < 8) { r = 200; gg = 192; b = 170; }
    if (Math.abs(x - CASTLE.x) < 15 && Math.abs(z - CASTLE.z) < 15) { r = 150; gg = 142; b = 128; }
    const i = (py * S + px) * 4; img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return { canvas: c, mpp };
})();
const mctx = $('minimap').getContext('2d');

function drawMinimap() {
  const S = 280, c = S / 2, R = 132, ppm = R / 52, sc = ppm / mini.mpp;
  mctx.clearRect(0, 0, S, S);
  mctx.save();
  mctx.beginPath(); mctx.arc(c, c, R + 4, 0, 7); mctx.clip();
  mctx.fillStyle = inside ? '#14100c' : '#2b4a5a'; mctx.fillRect(0, 0, S, S);
  mctx.translate(c, c); mctx.rotate(camYaw);
  if (inside) {
    const k = R / 24, ox = player.pos.x, oz = player.pos.z;
    mctx.scale(k, k);
    mctx.fillStyle = '#4a4034'; mctx.fillRect(IN.x - 12 - ox, IN.z - 22 - oz, 24, 44);
    mctx.fillStyle = '#7a1f2b'; mctx.fillRect(IN.x - 2.5 - ox, IN.z - 20 - oz, 5, 40);
    mctx.fillStyle = '#9a9384';
    for (const cl of interiorColliders) { mctx.beginPath(); mctx.arc(cl.x - ox, cl.z - oz, .8, 0, 7); mctx.fill(); }
    mctx.fillStyle = '#7fe9ff'; mctx.beginPath(); mctx.arc(ALTAR.x - ox, ALTAR.z - oz, 1.3, 0, 7); mctx.fill();
    mctx.fillStyle = '#dfeeff'; mctx.fillRect(DOOR.x - 3.5 - ox, DOOR.z + .6 - oz, 7, 1.2);
  } else {
    mctx.scale(sc, sc);
    mctx.drawImage(mini.canvas, -(player.pos.x + HALF) * mini.mpp, -(player.pos.z + HALF) * mini.mpp);
    mctx.fillStyle = '#7fe9ff'; mctx.strokeStyle = '#06222a'; mctx.lineWidth = 1.5 / sc;
    for (const sh of shards) {
      if (sh.taken) continue;
      mctx.beginPath(); mctx.arc((sh.x - player.pos.x) * mini.mpp, (sh.z - player.pos.z) * mini.mpp, 4.5 / sc, 0, 7); mctx.fill(); mctx.stroke();
    }
  }
  mctx.restore();

  // mission marker
  const obj = getObjective();
  if (obj) {
    const kk = inside ? R / 24 : ppm;
    const dx = obj.x - player.pos.x, dz = obj.z - player.pos.z, cy = Math.cos(camYaw), sy = Math.sin(camYaw);
    let ox = (dx * cy - dz * sy) * kk, oy = (dx * sy + dz * cy) * kk;
    const ol = Math.hypot(ox, oy), lim = R - 12;
    if (ol > lim) { ox *= lim / ol; oy *= lim / ol; }
    mctx.save(); mctx.translate(c + ox, c + oy); mctx.rotate(Math.PI / 4);
    mctx.fillStyle = '#ffd34d'; mctx.strokeStyle = '#3b2a00'; mctx.lineWidth = 2;
    mctx.fillRect(-7, -7, 14, 14); mctx.strokeRect(-7, -7, 14, 14); mctx.restore();
  }

  // player arrow
  mctx.save(); mctx.translate(c, c); mctx.rotate(player.face - camYaw + Math.PI);
  mctx.beginPath(); mctx.moveTo(0, -12); mctx.lineTo(8, 9); mctx.lineTo(0, 4); mctx.lineTo(-8, 9); mctx.closePath();
  mctx.fillStyle = '#fff'; mctx.strokeStyle = '#2aa9c9'; mctx.lineWidth = 2.5; mctx.fill(); mctx.stroke(); mctx.restore();

  // north marker
  const nx = c + (R - 14) * Math.sin(camYaw), ny = c - (R - 14) * Math.cos(camYaw);
  mctx.beginPath(); mctx.arc(nx, ny, 11, 0, 7); mctx.fillStyle = 'rgba(10,16,26,.8)'; mctx.fill();
  mctx.fillStyle = '#e3c677'; mctx.font = 'bold 14px Georgia, serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText('N', nx, ny + 1);
}

/* =====================================================================
   PLAYER
   ===================================================================== */
const player = { pos: new THREE.Vector3(START.x, 0, START.z), vy: 0, onGround: true, face: Math.PI };
player.pos.y = groundAt(player.pos.x, player.pos.z);
const vel = new THREE.Vector2();
const playerGroup = new THREE.Group();
scene.add(playerGroup);

let mixer = null, walkAction = null, clipDur = 1, idleTime = 0;

function addFallbackPlayer() {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(.35, 1.0, 4, 8), new THREE.MeshLambertMaterial({ color: 0xdfe6ee }));
  m.position.y = .87; m.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .35), new THREE.MeshLambertMaterial({ color: 0x3a8f6a }));
  nose.position.set(0, 1.35, .3); nose.castShadow = true;
  playerGroup.add(m, nose);
}

const loadFill = document.querySelector('#loadBar i'), loadTxt = $('loadTxt');
let envTex = null;
function getEnv() {
  if (!envTex) envTex = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  return envTex;
}
let readyParts = 0;
function partReady() { if (++readyParts >= 2) modelReady(); }
function modelReady() { loadFill.style.width = '100%'; loadTxt.textContent = 'Ready'; $('go').style.display = 'inline-block'; }

new GLTFLoader().load(MODEL_URL,
  (gltf) => {
    try {
      const root = gltf.scene;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const s = PLAYER_HEIGHT / size.y;
      const env = getEnv();
      root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(mt => { if (mt && 'envMapIntensity' in mt) { mt.envMap = env; mt.envMapIntensity = .55; mt.needsUpdate = true; } });
      });
      const wrap = new THREE.Group(); wrap.add(root); wrap.scale.setScalar(s);
      wrap.position.set(-ctr.x * s, -box.min.y * s, -ctr.z * s);
      const pivot = new THREE.Group(); pivot.rotation.y = MODEL_YAW_OFFSET; pivot.add(wrap);
      playerGroup.add(pivot);

      if (gltf.animations && gltf.animations.length) {
        mixer = new THREE.AnimationMixer(root);
        const clip = gltf.animations[0]; clipDur = clip.duration || 1;
        walkAction = mixer.clipAction(clip); walkAction.play(); walkAction.timeScale = 0;
        // find the "feet together" moment of the walk cycle and use it as a standing pose
        const lf = root.getObjectByName('mixamorigLeftFoot'), rf = root.getObjectByName('mixamorigRightFoot');
        if (lf && rf) {
          const a = new THREE.Vector3(), b = new THREE.Vector3(); let bd = 1e9;
          for (let i = 0; i < 32; i++) {
            walkAction.time = clipDur * i / 32; mixer.update(0); root.updateMatrixWorld(true);
            lf.getWorldPosition(a); rf.getWorldPosition(b);
            const d = a.distanceTo(b); if (d < bd) { bd = d; idleTime = walkAction.time; }
          }
        }
        walkAction.time = idleTime; mixer.update(0);
      }
      toast('Character loaded. Only a walk animation exists so far; idle is a frozen pose.', 5000);
    } catch (e) {
      console.error(e); addFallbackPlayer(); toast('Model loaded but could not be set up. Using a placeholder.');
    }
    partReady();
  },
  (xhr) => {
    if (xhr.lengthComputable && xhr.total) { const p = xhr.loaded / xhr.total; loadFill.style.width = (p * 100 | 0) + '%'; loadTxt.textContent = 'Loading character… ' + (p * 100 | 0) + '%'; }
    else { loadTxt.textContent = 'Loading character… ' + (xhr.loaded / 1048576).toFixed(1) + ' MB'; }
  },
  (err) => {
    console.warn('Model load failed', err);
    addFallbackPlayer();
    toast('Character not found at ' + MODEL_URL + '. Upload your GLB to the models folder with that name. Using a placeholder for now.', 9000);
    partReady();
  }
);

/* ---------- castle landmark ---------- */
let castleLoaded = false;
new GLTFLoader().load(CASTLE_URL,
  (gltf) => {
    try {
      const root = gltf.scene; root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const s = CASTLE_WIDTH / Math.max(size.x, size.z);
      const env = getEnv();
      root.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(mt => { if (mt && 'envMapIntensity' in mt) { mt.envMap = env; mt.envMapIntensity = .5; mt.needsUpdate = true; } });
      });
      const wrap = new THREE.Group(); wrap.add(root); wrap.scale.setScalar(s);
      wrap.position.set(-ctr.x * s, -box.min.y * s, -ctr.z * s);
      const pivot = new THREE.Group(); pivot.rotation.y = CASTLE_YAW; pivot.add(wrap);
      const holder = new THREE.Group(); holder.position.set(CASTLE.x, terrainH(CASTLE.x, CASTLE.z) - .05, CASTLE.z); holder.add(pivot);
      scene.add(holder);
      // the castle is solid for now: ring of blockers around its footprint
      const hx = size.x * s / 2 * .82, hz = size.z * s / 2 * .82, c = Math.cos(CASTLE_YAW), sn = Math.sin(CASTLE_YAW);
      const addC = (lx, lz) => colliders.push({ x: CASTLE.x + lx * c + lz * sn, z: CASTLE.z - lx * sn + lz * c, r: 1.7 });
      for (let x = -hx; x <= hx; x += 2.4) { addC(x, -hz); addC(x, hz); }
      for (let z = -hz; z <= hz; z += 2.4) { addC(-hx, z); addC(hx, z); }
      castleLoaded = true;
    } catch (e) { console.error(e); toast('Castle loaded but could not be set up.'); }
    partReady();
  },
  (xhr) => { if (xhr.total) loadTxt.textContent = 'Loading castle… ' + ((xhr.loaded / xhr.total) * 100 | 0) + '%'; },
  (err) => { console.warn('Castle load failed', err); toast('Castle not found at ' + CASTLE_URL + '. Upload it to the models folder.', 8000); partReady(); }
);


/* =====================================================================
   INPUT
   ===================================================================== */
const stick = { x: 0, y: 0 };
const keys = {};
let sprintBtn = false, jumpReq = false;
let camYaw = 0, camPitch = .32, camDist = 6.2;
let started = false;

// ----- floating joystick -----
{
  const zone = $('stickZone'), base = $('stickBase'), knob = $('stickKnob');
  let id = null, ox = 0, oy = 0; const R = 56;
  const setKnob = (e) => {
    let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy);
    if (l > R) { dx *= R / l; dy *= R / l; }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    stick.x = dx / R; stick.y = -dy / R;
  };
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return; id = e.pointerId; zone.setPointerCapture(id);
    const r = zone.getBoundingClientRect(); ox = e.clientX; oy = e.clientY;
    base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px'; base.classList.add('active'); setKnob(e); e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) setKnob(e); });
  const end = (e) => {
    if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0;
    knob.style.transform = ''; base.style.left = ''; base.style.top = ''; base.classList.remove('active');
  };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
}

// ----- look (drag anywhere else) -----
{
  let id = null, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => { if (id !== null) return; id = e.pointerId; canvas.setPointerCapture(id); lx = e.clientX; ly = e.clientY; });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    camYaw -= (e.clientX - lx) * .0058; camPitch = clamp(camPitch + (e.clientY - ly) * .0042, -.15, 1.2);
    lx = e.clientX; ly = e.clientY;
  });
  const end = (e) => { if (e.pointerId === id) id = null; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => { camDist = clamp(camDist + e.deltaY * .004, 3, 10); }, { passive: true });
}

// ----- buttons -----
function holdBtn(el, onDown, onUp) {
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('down'); onDown(); });
  const up = () => { el.classList.remove('down'); if (onUp) onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}
holdBtn($('bJmp'), () => { jumpReq = true; });
holdBtn($('bRun'), () => { sprintBtn = true; }, () => { sprintBtn = false; });
for (const id of ['bAtk', 'bSkl', 'bDge']) $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); toast('Combat comes in the next step.', 1800); });

// ----- keyboard -----
window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') { jumpReq = true; e.preventDefault(); } });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('contextmenu', (e) => e.preventDefault());

// ----- start button -----
$('go').addEventListener('click', async () => {
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); } catch (e) { /* not supported, fine */ }
  started = true; camYaw = 0; camPitch = .32; camDist = 6.2;
  document.body.classList.add('playing');
});

/* =====================================================================
   UPDATE
   ===================================================================== */
function walkable(x, z) {
  if (inside) return Math.abs(x - IN.x) < 11.4 && Math.abs(z - IN.z) < 21.2;
  return Math.hypot(x, z) < 92 && groundAt(x, z) > -0.9;
}
function collide(p) {
  for (const c of (inside ? interiorColliders : colliders)) {
    const dx = p.x - c.x, dz = p.z - c.z, rad = c.r + .35, d2 = dx * dx + dz * dz;
    if (d2 < rad * rad && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rad - d) / d; p.x += dx * k; p.z += dz * k; }
  }
}

let moving = false;
function updatePlayer(dt) {
  const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const ky = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const ix = kx + stick.x, iy = ky + stick.y;
  const mag = Math.min(1, Math.hypot(ix, iy));
  const sprint = sprintBtn || keys.ShiftLeft || keys.ShiftRight;
  let tvx = 0, tvz = 0;
  if (started && !transitioning && mag > .08) {
    const s = Math.sin(camYaw), c = Math.cos(camYaw);
    let mx = -s * iy + c * ix, mz = -c * iy - s * ix; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    const sp = (sprint ? 8.2 : 4.6) * mag; tvx = mx * sp; tvz = mz * sp;
  }
  const k = 1 - Math.exp(-dt * (mag > .08 ? 12 : 9));
  vel.x += (tvx - vel.x) * k; vel.y += (tvz - vel.y) * k;

  const p = player.pos;
  let nx = p.x + vel.x * dt, nz = p.z + vel.y * dt;
  if (!walkable(nx, nz)) { if (walkable(nx, p.z)) nz = p.z; else if (walkable(p.x, nz)) nx = p.x; else { nx = p.x; nz = p.z; } }
  p.x = nx; p.z = nz; collide(p);

  if (jumpReq) { jumpReq = false; if (player.onGround && started) { player.vy = 6.6; player.onGround = false; } }
  const g = groundAt(p.x, p.z);
  if (player.onGround) { if (p.y - g > .6) player.onGround = false; else { p.y = g; player.vy = 0; } }
  if (!player.onGround) { player.vy -= 20 * dt; p.y += player.vy * dt; if (p.y <= g) { p.y = g; player.vy = 0; player.onGround = true; } }

  const speed = vel.length();
  moving = speed > .5;
  if (moving) player.face += angDiff(player.face, Math.atan2(vel.x, vel.y)) * Math.min(1, dt * 12);

  playerGroup.position.copy(p);
  playerGroup.rotation.y = player.face;

  if (mixer && walkAction) {
    if (moving) { walkAction.timeScale = clamp(speed / 1.9, .6, 3.2); }
    else {
      const t = ((walkAction.time % clipDur) + clipDur) % clipDur;
      const near = Math.min(Math.abs(angDiff(t / clipDur * 6.2832, idleTime / clipDur * 6.2832)), Math.abs(angDiff(t / clipDur * 6.2832, ((idleTime + clipDur / 2) % clipDur) / clipDur * 6.2832))) / 6.2832;
      walkAction.timeScale = near < .035 ? 0 : 1.3;
    }
    mixer.update(dt);
  }
}

const camFocus = new THREE.Vector3(player.pos.x, player.pos.y + 1.55, player.pos.z);
function updateCamera(dt) {
  const t = new THREE.Vector3(player.pos.x, player.pos.y + 1.55, player.pos.z);
  camFocus.lerp(t, 1 - Math.exp(-dt * 14));
  const dist = inside ? Math.min(camDist, 4.8) : camDist;
  const cp = Math.cos(camPitch), s = Math.sin(camYaw), c = Math.cos(camYaw);
  const shoulder = started ? .6 : 0;
  const rx = c * shoulder, rz = -s * shoulder;
  let cx = camFocus.x + s * cp * dist + rx, cz = camFocus.z + c * cp * dist + rz;
  let cy = camFocus.y + Math.sin(camPitch) * dist;
  if (inside) { cx = clamp(cx, IN.x - 11.6, IN.x + 11.6); cz = clamp(cz, IN.z - 21.4, IN.z + 21.4); cy = clamp(cy, .8, 13.5); }
  else cy = Math.max(cy, terrainH(cx, cz) + .7);
  camera.position.set(cx, cy, cz);
  camera.lookAt(camFocus.x + rx, camFocus.y + .15, camFocus.z + rz);
}

/* =====================================================================
   MISSIONS + INTERACTIONS
   ===================================================================== */
function nearestShard() {
  let best = null, bd = 1e9;
  for (const sh of shards) { if (sh.taken) continue; const d = Math.hypot(sh.x - player.pos.x, sh.z - player.pos.z); if (d < bd) { bd = d; best = sh; } }
  return best;
}
const MISSIONS = [
  { id: 'ruins', title: 'Explore Aurelis Ruins', sub: 'Head to the ancient observatory', target: () => OBS, done: (d) => d < 6 },
  { id: 'shards', title: 'Gather Aether Shards', sub: () => `Find the glowing crystals around the ruins (${shardCount}/${SHARDS_NEEDED})`, target: nearestShard, done: () => shardCount >= SHARDS_NEEDED },
  { id: 'castle', title: 'Reach Aetheria Castle', sub: 'Follow the old road east to the castle gate', target: () => CASTLE_GATE, done: (d) => !inside && d < 8 },
  { id: 'enter', title: 'Enter the castle', sub: 'Stand at the gate and press the button', target: () => CASTLE_GATE, done: () => inside },
  { id: 'altar', title: 'Awaken the Aether Crystal', sub: 'Place the shards on the altar in the great hall', target: () => ALTAR, done: () => hall.awakened }
];
const missionList = () => castleLoaded ? MISSIONS : MISSIONS.slice(0, 2);
let mIdx = 0, questTimer = 0, lastListKey = '';
function getObjective() { const l = missionList(); return mIdx < l.length ? l[mIdx].target() : null; }

function refreshQuestList() {
  const l = missionList(), key = mIdx + ':' + l.length; if (key === lastListKey) return; lastListKey = key;
  $('qList').innerHTML = l.map((m, i) => `<div class="${i < mIdx ? 'done' : i === mIdx ? 'cur' : ''}">${m.title}</div>`).join('');
}
function updateMissions(dt) {
  questTimer -= dt; if (questTimer > 0) return; questTimer = .15;
  const l = missionList();
  refreshQuestList();
  if (mIdx >= l.length) {
    $('qTitle').textContent = 'Chapter 1 complete';
    $('qSub').textContent = castleLoaded ? 'The Aether Crystal is awake. More realms are coming.' : 'All shards found. More realms are coming.';
    $('qDist').textContent = ''; return;
  }
  const m = l[mIdx], tg = m.target(), d = tg ? Math.hypot(player.pos.x - tg.x, player.pos.z - tg.z) : 0;
  if (m.done(d)) { toast('Mission complete: ' + m.title, 3200); mIdx++; questTimer = 0; return; }
  $('qTitle').textContent = m.title;
  $('qSub').textContent = typeof m.sub === 'function' ? m.sub() : m.sub;
  $('qDist').textContent = tg ? Math.round(d) + 'm' : '';
}
$('quest').addEventListener('click', () => $('qList').classList.toggle('open'));

// ----- interior switching -----
let transitioning = false;
function fadeTo(fn) {
  transitioning = true; const f = $('fade'); f.style.opacity = 1;
  setTimeout(() => { fn(); setTimeout(() => { f.style.opacity = 0; transitioning = false; }, 160); }, 480);
}
function setInterior(on) {
  inside = on;
  if (on) { hemi.color.set(0xffe6c0); hemi.groundColor.set(0x6a5744); hemi.intensity = 1.7; sun.intensity = 0; scene.fog.color.set(0x16110d); scene.fog.near = 20; scene.fog.far = 70; }
  else { hemi.color.set(0xdff0ff); hemi.groundColor.set(0x6d8a4a); hemi.intensity = 1.25; sun.intensity = 2.8; scene.fog.color.set(FOG_COLOR); scene.fog.near = 90; scene.fog.far = 560; }
}
function teleport(x, z, face, yaw) {
  player.pos.set(x, groundAt(x, z), z); player.vy = 0; player.onGround = true; vel.set(0, 0);
  player.face = face; camYaw = yaw; camPitch = .28; camFocus.set(x, player.pos.y + 1.55, z);
  playerGroup.position.copy(player.pos);
}
function enterCastle() { fadeTo(() => { setInterior(true); teleport(IN.x, IN.z + 19, Math.PI, 0); }); }
function leaveCastle() { fadeTo(() => { setInterior(false); teleport(CASTLE_GATE.x, CASTLE_GATE.z + 2.5, 0, Math.PI); }); }
function tryEnter() {
  if (mIdx < 3) toast('The castle gate is sealed. Finish your current mission first.', 3500);
  else enterCastle();
}
function useAltar() {
  if (hall.awakened) { toast('The crystal hums softly.', 2000); return; }
  if (shardCount < SHARDS_NEEDED) { toast(`The crystal is dim. It needs ${SHARDS_NEEDED} Aether Shards (${shardCount}/${SHARDS_NEEDED}).`, 3500); return; }
  hall.awakened = true;
  hall.crystal.material.color.set(0xfff2b0); hall.crystal.scale.setScalar(1.3);
  hall.beam.visible = true; hall.light.intensity = 60; hall.orbit.forEach(m => { m.visible = true; });
  toast('The Aether Crystal awakens!', 4500); questTimer = 0;
}
function currentAction() {
  if (transitioning || !started) return null;
  const px = player.pos.x, pz = player.pos.z;
  if (!inside) {
    if (castleLoaded && Math.hypot(px - CASTLE_GATE.x, pz - CASTLE_GATE.z) < 10) return { label: 'Enter castle', run: tryEnter };
  } else {
    if (Math.hypot(px - ALTAR.x, pz - ALTAR.z) < 4) return { label: hall.awakened ? 'Aether Crystal' : (shardCount >= SHARDS_NEEDED ? 'Place Aether Shards' : 'Examine crystal'), run: useAltar };
    if (Math.hypot(px - DOOR.x, pz - DOOR.z) < 4.5) return { label: 'Leave castle', run: leaveCastle };
  }
  return null;
}
let lastActionLabel = '';
$('bAct').addEventListener('pointerdown', (e) => { e.preventDefault(); const a = currentAction(); if (a) a.run(); });
window.addEventListener('keydown', (e) => { if (e.code === 'KeyE' || e.code === 'Enter') { const a = currentAction(); if (a) a.run(); } });

function updateWorld(dt) {
  const t = performance.now() / 1000;
  for (const sh of shards) {
    if (sh.taken) continue;
    sh.mesh.rotation.y += dt * 1.6; sh.mesh.position.y = 1.3 + Math.sin(t * 2 + sh.x) * .15;
    if (!inside && Math.hypot(player.pos.x - sh.x, player.pos.z - sh.z) < 1.7 && Math.abs(player.pos.y - sh.group.position.y) < 2.4) {
      sh.taken = true; scene.remove(sh.group); shardCount++; questTimer = 0;
      toast(`Aether Shard ${shardCount}/${SHARDS_NEEDED}`, 2200);
    }
  }
  if (hall.crystal) {
    hall.crystal.rotation.y += dt * 1.1; hall.crystal.position.y = 3.1 + Math.sin(t * 1.5) * .12;
    if (hall.awakened) hall.orbit.forEach((m, i) => {
      const a = t * .9 + i * Math.PI * 2 / 5; m.position.set(ALTAR.x + Math.cos(a) * 1.9, 3.1 + Math.sin(t * 2 + i) * .2, ALTAR.z + Math.sin(a) * 1.9); m.rotation.y = t * 2;
    });
  }
  const a = currentAction(), label = a ? a.label : '';
  if (label !== lastActionLabel) { lastActionLabel = label; const b = $('bAct'); b.textContent = label; b.classList.toggle('show', !!a); }
}

/* =====================================================================
   LOOP
   ===================================================================== */
let last = performance.now(), time = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;

  if (!started) { camYaw += dt * .07; }
  updatePlayer(dt);
  updateCamera(dt);

  sky.position.copy(camera.position);
  sun.position.copy(player.pos).addScaledVector(sunDir, 80);
  sun.target.position.copy(player.pos);

  beacon.userData.crystal.rotation.y += dt * 1.2;
  beacon.userData.crystal.position.y = 2.4 + Math.sin(time * 1.6) * .15;
  if (waterfallTex) waterfallTex.offset.y -= dt * .9;
  for (const w of windmillBlades) w.rotation.z += dt * .5;

  if (started) { updateMissions(dt); updateWorld(dt); drawMinimap(); }
  renderer.render(scene, camera);
}
requestAnimationFrame(tick);