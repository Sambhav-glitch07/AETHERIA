import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices, mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* =====================================================================
   AETHERIA: THE LOST REALMS  -  Step 1: Aurelis Ruins map
   ===================================================================== */

const MODEL_URL = 'models/aetheria.glb';   // put your character here
const MODEL_YAW_OFFSET = 0;                // set to Math.PI if the character walks backwards
const PLAYER_HEIGHT = 1.75;
const CASTLE_URL = 'models/castle.glb';    // the castle landmark
const CASTLE_WIDTH = 36;                   // metres (longest side)
const MOUNTAIN_URL = 'models/mountain.glb';  // distant snowy mountain ("Snowy Mountain - Terrain" by artfromheath, CC BY 4.0)
const CASTLE_YAW = 0;                      // turn the castle: 0, Math.PI/2, Math.PI ...
const ENEMY_URL = 'models/enemy.glb';      // your enemy model
const ENEMY_HEIGHT = 2.0;                  // metres tall (the Crystal Beast / Stag / Fox scale on top of this)
const ENEMY_YAW_OFFSET = 0;                // set to Math.PI if the enemy walks backwards
const NATURE_URL = 'models/nature_ultra.glb';   // Ultra only: textured grass + birch trees (Jack Bronswijk, CC BY 4.0)
const SFX_PUNCHES = ['sounds/universfield-punch-03-352040.mp3', 'sounds/punch-04.mp3'];   // played in order: 3, 4, 3, 4 ...  (rename the 2nd to match your Punch 4 file)
const BATTLE_MUSIC_URL = 'sounds/tatamusic-battle-warrior-fighting-drums-478210.mp3';   // plays while enemies are chasing / fighting you
const SFX_VOLUME = 0.9, BATTLE_VOLUME = 0.55;

const $ = (id) => document.getElementById(id);
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia('(pointer:coarse)').matches;
/* ---------- graphics presets (menu: gear button at the top, or press G) ----------
   'medium' = your original phone settings, 'high' = your original desktop settings. */
const GFX_PRESETS = {
  low:    { clouds: 5,  grassNear: 0,   grassNearR: 0,  terrainSeg: 100, hillTrees: 70,  hillRocks: 14,  shadowOn: false, shadow: 512,  aa: false, pr: 1,   kit: false, kitD: 0, grassD: .35, grassDist: 15, flowers: 120,  trees: 70,  rocks: 25,  motes: 0,   fly: 0,  wind: false, fog: 320, tex: 512 },
  medium: { clouds: 9,  grassNear: .6,  grassNearR: 11, terrainSeg: 140, hillTrees: 180, hillRocks: 36,  shadowOn: true,  shadow: 1024, aa: false, pr: 1.5, kit: false, kitD: 0, grassD: .8, grassDist: 22, flowers: 260,  trees: 110, rocks: 45,  motes: 60,  fly: 6,  wind: true,  fog: 450, tex: 1024 },
  high:   { clouds: 14, grassNear: 1.0, grassNearR: 14, terrainSeg: 190, hillTrees: 380, hillRocks: 80,  shadowOn: true,  shadow: 2048, aa: true,  pr: 2,   kit: false, kitD: 0, grassD: 1.4, grassDist: 32, flowers: 600,  trees: 170, rocks: 70,  motes: 140, fly: 12, wind: true,  fog: 560, tex: 2048 },
  ultra:  { clouds: 20, grassNear: 1.6, grassNearR: 17, terrainSeg: 240, hillTrees: 700, hillRocks: 150, shadowOn: true,  shadow: 4096, aa: true,  pr: 2.5, kit: true,  kitD: 2.4, grassD: 2.0, grassDist: 34, flowers: 1000, trees: 230, rocks: 100, motes: 260, fly: 20, wind: true,  fog: 700, tex: 4096 }
};
let gfxSaved = {};
try { gfxSaved = JSON.parse(localStorage.getItem('aetheria_gfx') || '{}') || {}; } catch (e) { gfxSaved = {}; }
let gfxName = GFX_PRESETS[gfxSaved.preset] ? gfxSaved.preset : (isMobile ? 'medium' : 'high');
const Q = Object.assign({}, GFX_PRESETS[gfxName]);
const startQ = Object.assign({}, Q);   // what the world was built with
for (const k of ['shadowOn', 'wind']) if (typeof gfxSaved[k] === 'boolean') Q[k] = gfxSaved[k];
if (typeof gfxSaved.fx === 'boolean' && !gfxSaved.fx) { Q.motes = 0; Q.fly = 0; }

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
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
const FOG_COLOR = 0xb4d6f5;
scene.fog = new THREE.Fog(FOG_COLOR, 60, Q.fog);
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
const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x2f6a4a, 1.0);   // less ambient fill = more form and contrast
scene.add(hemi);
const sunDir = new THREE.Vector3(0.55, 0.6, -0.55).normalize();
const sun = new THREE.DirectionalLight(0xffe8c2, 3.4);   // warm, stronger key light
sun.castShadow = Q.shadowOn;
sun.shadow.mapSize.set(Q.shadow, Q.shadow);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 170 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const BASE_LIGHT = { hc: hemi.color.getHex(), hg: hemi.groundColor.getHex(), hi: hemi.intensity, si: sun.intensity, fn: scene.fog.near, fc: FOG_COLOR };

/* ---------- sky ---------- */
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(1000, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sunDir: { value: sunDir }, night: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'varying vec3 vP; uniform vec3 sunDir; uniform float night;',
      'void main(){',
      '  vec3 d = normalize(vP); float h = d.y;',
      '  vec3 hor = vec3(.66,.90,.98); vec3 top = vec3(.01,.27,.68);',
      '  vec3 col = mix(hor, top, pow(clamp(h,0.,1.), .5));',
      '  if (h < 0.) col = mix(hor, vec3(.55,.72,.86), clamp(-h*3.,0.,1.));',
      '  float s = max(dot(d, normalize(sunDir)), 0.);',
      '  col += vec3(1.,.85,.6) * pow(s, 24.) * .35 + vec3(1.,.95,.8) * pow(s, 900.) * 2.;',
      '  if (night > .5) {',
      '    col = mix(vec3(.07,.12,.24), vec3(.005,.01,.05), pow(clamp(h,0.,1.), .5));',
      '    vec3 c = floor(d * 220.); float n = fract(sin(dot(c, vec3(12.99,78.23,37.72))) * 43758.55);',
      '    col += step(.997, n) * step(.03, h) * .9;',
      '    col += vec3(.75,.82,1.) * (smoothstep(.9993, .9996, s) + pow(s, 60.) * .15);',
      '  }',
      '  gl_FragColor = vec4(col, 1.);',
      '}'
    ].join('\n')
  })
);
sky.renderOrder = -1;
scene.add(sky);

// stylised cumulus clouds: clusters of shaded billboard puffs (bright sunlit tops, cool blue-grey bases)
const cloudGroup = new THREE.Group(); scene.add(cloudGroup);
{
  const puffTex = [0, 1, 2].map(() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    for (let i = 0; i < 36; i++) {                                   // fluffy body: many overlapping soft discs
      const a = rr(0, 6.28), d = rr(0, 78) * Math.sqrt(rr(0, 1)), r = rr(30, 62), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * .78;
      const gr = g.createRadialGradient(x, y, r * .25, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,.96)'); gr.addColorStop(.7, 'rgba(255,255,255,.78)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalCompositeOperation = 'source-atop';                      // shading only where the cloud is
    const sh = g.createLinearGradient(0, 40, 0, 230);
    sh.addColorStop(0, 'rgba(255,250,235,0)'); sh.addColorStop(.5, 'rgba(185,203,232,.28)'); sh.addColorStop(1, 'rgba(100,122,168,.72)');
    g.fillStyle = sh; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  });
  const nCl = Q.clouds || 8, per = nCl > 12 ? 10 : 7;
  for (let k = 0; k < nCl; k++) {
    const far = rr(0, 1) < .62, ang = rr(0, 6.283), dist = far ? rr(650, 1100) : rr(330, 620), base = far ? rr(130, 320) : rr(190, 300);
    const w = far ? rr(500, 900) : rr(300, 500), hgt = w * rr(.28, .4), cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist;
    for (let i = 0; i < per; i++) {
      const u = rr(-1, 1), edge = 1 - Math.abs(u) * .55, yy = rr(0, 1), shade = .86 + .18 * yy, sz = w * rr(.3, .5) * (.6 + .5 * edge);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex[i % 3], color: new THREE.Color(shade * .94 + .03, shade * .97 + .03, shade + .04), transparent: true, opacity: rr(.9, 1), depthWrite: false, fog: false, rotation: rr(-.25, .25) }));
      sp.position.set(cx + u * w * .5 + rr(-.1, .1) * w, base + yy * hgt * edge, cz + rr(-.25, .25) * w);
      sp.scale.set(sz, sz * .72, 1); cloudGroup.add(sp);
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
  g.fillStyle = '#4a4740'; g.fillRect(0, 0, w, h);              // dark mortar
  const rows = 6, rh = h / rows;
  for (let r = 0; r < rows; r++) {
    let x = -(r % 2) * 30;
    while (x < w) {
      const bw = rr(48, 80), sh = rr(150, 205) | 0, gr = g.createLinearGradient(0, r * rh, 0, (r + 1) * rh);
      gr.addColorStop(0, `rgb(${sh + 14},${sh + 10},${sh - 6})`); gr.addColorStop(1, `rgb(${sh - 28},${sh - 30},${sh - 42})`);
      g.fillStyle = gr; g.fillRect(x + 2, r * rh + 2, bw - 4, rh - 4);
      for (let k = 0; k < 26; k++) {                              // grain
        const v = rr(-30, 30); g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 170})`;
        g.fillRect(x + rr(2, bw - 5), r * rh + rr(2, rh - 5), rr(1, 4), rr(1, 3));
      }
      if (rand() < .3) {                                          // hairline crack
        g.strokeStyle = 'rgba(30,28,24,.5)'; g.lineWidth = 1; g.beginPath();
        let cx = x + rr(6, bw - 6), cy = r * rh + 3; g.moveTo(cx, cy);
        for (let k = 0; k < 4; k++) { cx += rr(-5, 5); cy += rh / 4.5; g.lineTo(cx, cy); }
        g.stroke();
      }
      x += bw;
    }
  }
  for (let i = 0; i < 140; i++) {                                 // moss creeping up from the bottom of each course
    g.fillStyle = `rgba(${(60 + rr(0, 30)) | 0},${(95 + rr(0, 40)) | 0},${(40 + rr(0, 20)) | 0},${rr(.12, .36)})`;
    const r = (rand() * rows) | 0; g.fillRect(rr(0, w), (r + 1) * rh - rr(2, 12), rr(5, 22), rr(3, 12));
  }
}, true);
cobbleTex.repeat.set(1, 1);
stoneTex.repeat.set(1, 1);

const stoneMat = new THREE.MeshLambertMaterial({ map: stoneTex });

/* =====================================================================
   PROCEDURAL NATURE KIT  (organic trees, boulders, foliage: no boxy shapes)
   ===================================================================== */
const _h3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), L = (a, b, t) => a + (b - a) * t;
  return L(L(L(_h3(ix, iy, iz), _h3(ix + 1, iy, iz), u), L(_h3(ix, iy + 1, iz), _h3(ix + 1, iy + 1, iz), u), v),
           L(L(_h3(ix, iy, iz + 1), _h3(ix + 1, iy, iz + 1), u), L(_h3(ix, iy + 1, iz + 1), _h3(ix + 1, iy + 1, iz + 1), u), v), w);
}
function fbm3(x, y, z, o = 3) { let a = .5, f = 1, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f, z * f); t += a; a *= .5; f *= 2.03; } return s / t; }
// texture coordinates from world position (no stretching on curved or irregular surfaces)
function triplanarUV(geo, scale = 3) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) { uv[i * 2] = x / scale; uv[i * 2 + 1] = z / scale; }
    else if (ax >= az) { uv[i * 2] = z / scale; uv[i * 2 + 1] = y / scale; }
    else { uv[i * 2] = x / scale; uv[i * 2 + 1] = y / scale; }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function scaleUV(geo, s) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s, uv.getY(i) * s); return geo; }
// smooth, lumpy boulder (merged vertices => smooth shading) with moss on the upward-facing parts
function makeRock(seed, detail = 3, rough = .34) {
  let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const k = .78 + rough * fbm3(x * 1.5 + seed, y * 1.5 + seed * .7, z * 1.5 + seed * 1.3) + .08 * fbm3(x * 4 + seed, y * 4, z * 4 - seed, 2);
    if (y < -.25) y = -.25 + (y + .25) * .3;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), moss = new THREE.Color(0x3d5d3a);
  for (let i = 0; i < p.count; i++) {
    const v = .46 + .2 * fbm3(p.getX(i) * 3 + seed, p.getY(i) * 3, p.getZ(i) * 3, 2);
    c.setRGB(v * .97, v, v * 1.04); c.lerp(moss, smooth(.5, .9, n.getY(i)) * .75);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  triplanarUV(g, 2.5);
  return g;
}

const TreeKit = (function () {
  const V3 = THREE.Vector3;
  const barkTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#4a3c31'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const v = (28 + rr(0, 40)) | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 12},${rr(.25, .6)})`; g.fillRect(rr(0, w), rr(-20, h), rr(2, 7), rr(40, 200)); }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,240,220,${rr(.03, .09)})`; g.fillRect(rr(0, w), rr(0, h), rr(1, 3), rr(20, 90)); }
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,95,70,${rr(.08, .25)})`; g.fillRect(rr(0, w), rr(0, h), rr(3, 12), rr(6, 30)); }
  }, true);
  function leafCluster(g, w, h, hueA, hueB, count, len) {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      const a = rr(0, 6.283), dd = Math.sqrt(rr(0, 1)) * w * .42, x = w / 2 + Math.cos(a) * dd, y = h / 2 + Math.sin(a) * dd;
      const L = rr(len * .7, len * 1.2), Wd = L * rr(.38, .5), hue = rr(hueA, hueB), sat = rr(30, 52), li = rr(15, 32) + (1 - dd / (w * .42)) * 6;
      g.save(); g.translate(x, y); g.rotate(rr(0, 6.283));
      const gr = g.createLinearGradient(0, -Wd, 0, Wd); gr.addColorStop(0, `hsl(${hue},${sat}%,${li + 8}%)`); gr.addColorStop(1, `hsl(${hue + 6},${sat}%,${li - 6}%)`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, L, Wd, 0, 0, 6.283); g.fill();
      g.strokeStyle = `hsla(${hue - 10},${sat}%,${li + 14}%,.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke();
      g.restore();
    }
  }
  const leafTex = canvasTex(256, 256, (g, w, h) => leafCluster(g, w, h, 128, 160, 72, 17));
  const needleTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#3a2d22'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 252); g.quadraticCurveTo(132, 130, 128, 8); g.stroke();
    for (let i = 0; i < 430; i++) {
      const t = rr(0, 1), y = 250 - t * 240, side = rand() < .5 ? -1 : 1, len = rr(18, 46) * (1 - t * .35), ang = rr(.35, 1.05);
      g.strokeStyle = `hsl(${rr(150, 172)},${rr(28, 45)}%,${rr(13, 30)}%)`; g.lineWidth = rr(1.6, 2.8);
      g.beginPath(); g.moveTo(128, y); g.lineTo(128 + side * Math.sin(ang) * len, y - Math.cos(ang) * len * .7); g.stroke();
    }
  });
  function noFlip(mat) {   // keep the same soft light on both faces of a foliage card
    mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal\s*\*=\s*faceDirection;/, '')); };
  }
  const barkMat = new THREE.MeshLambertMaterial({ map: barkTex, side: THREE.DoubleSide });
  const leafMat = new THREE.MeshLambertMaterial({ map: leafTex, alphaTest: .45, side: THREE.DoubleSide, vertexColors: true, emissive: new THREE.Color(0x04100b) }); noFlip(leafMat);
  const needleMat = new THREE.MeshLambertMaterial({ map: needleTex, alphaTest: .4, side: THREE.DoubleSide, vertexColors: true, emissive: new THREE.Color(0x030d0a) }); noFlip(needleMat);

  const GB = () => ({ P: [], N: [], U: [], C: [], I: [] });
  function card(B, c, rx, ry, w, h, nrm, shade, tint) {
    const hw = w / 2, hh = h / 2, base = B.P.length / 3;
    for (const [sx, sy, u, v] of [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]]) {
      B.P.push(c.x + rx.x * sx + ry.x * sy, c.y + rx.y * sx + ry.y * sy, c.z + rx.z * sx + ry.z * sy);
      B.N.push(nrm.x, nrm.y, nrm.z); B.U.push(u, v); B.C.push(shade * tint[0], shade * tint[1], shade * tint[2]);
    }
    B.I.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function tube(B, pts, r0, r1, seg, flare = 0) {
    const curve = new THREE.CatmullRomCurve3(pts), n = Math.max(6, pts.length * 4), fr = curve.computeFrenetFrames(n, false), base = B.P.length / 3;
    let len = 0, prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = curve.getPoint(t); if (prev) len += p.distanceTo(prev); prev = p;
      const r = (r0 + (r1 - r0) * Math.pow(t, .85)) * (1 + flare * Math.exp(-t * 16)), N = fr.normals[i], Bn = fr.binormals[i];
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * 6.2832, cx = Math.cos(a), sx = Math.sin(a), nx = N.x * cx + Bn.x * sx, ny = N.y * cx + Bn.y * sx, nz = N.z * cx + Bn.z * sx;
        B.P.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); B.N.push(nx, ny, nz); B.U.push(j / seg * 1.5, len * .5);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; B.I.push(a, b, c, b, d, c); }
  }
  const toGeo = (B, color) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.U, 2));
    if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(B.C, 3));
    g.setIndex(B.I); return g;
  };

  function makeBroadleaf(seed) {
    const rn = mulberry32(seed), R = (a, b) => a + (b - a) * rn(), Bk = GB(), Lf = GB();
    const H = R(4.8, 6.2), lx = R(-.5, .5), lz = R(-.5, .5);
    const tp = [new V3(0, 0, 0), new V3(lx * .25, H * .3, lz * .25), new V3(lx * .7, H * .62, lz * .7), new V3(lx, H * .92, lz)];
    tube(Bk, tp, R(.3, .38), .06, 9, 1.1);
    const trunk = new THREE.CatmullRomCurve3(tp), crown = new V3(lx * .9, H * .78, lz * .9), cr = new V3(R(2.5, 3.2), R(1.7, 2.2), R(2.5, 3.2));
    const clump = (pos, size, n) => {
      for (let k = 0; k < n; k++) {
        const rx = new V3(rn() - .5, (rn() - .5) * .6, rn() - .5).normalize(), tmp = new V3(rn() - .5, rn() - .5, rn() - .5), ry = new V3().crossVectors(rx, tmp).normalize();
        const nrm = pos.clone().sub(crown); nrm.y += .3; nrm.normalize();
        const hf = clamp((pos.y - H * .35) / (H * .75), 0, 1), shade = (.55 + .5 * hf) * R(.92, 1.06);
        card(Lf, pos, rx, ry, size * R(.85, 1.15), size * R(.85, 1.15), nrm, shade, [R(.92, 1), 1, R(.9, 1)]);
      }
    };
    for (let k = 0; k < 8; k++) {
      const t = .36 + .55 * k / 8 + R(-.03, .03), s0 = trunk.getPoint(t), yaw = k * 2.399 + R(-.4, .4), pitch = R(.45, .95) * (1 - .4 * t), L = R(1.7, 2.9) * (1.15 - .45 * t);
      const dir = new V3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
      const p1 = s0.clone().addScaledVector(dir, L * .5).add(new V3(0, L * .08, 0)), p2 = s0.clone().addScaledVector(dir, L).add(new V3(0, L * .18, 0));
      tube(Bk, [s0.clone(), p1, p2], R(.07, .11) * (1 - t * .4), .012, 5);
      clump(p2, R(2, 2.8), 5); clump(p1, 1.8, 3);
    }
    clump(new V3(lx, H * .98, lz), 2.6, 6);
    for (let k = 0; k < 18; k++) clump(new V3(crown.x + (rn() * 2 - 1) * cr.x, crown.y + (rn() * 2 - 1) * cr.y, crown.z + (rn() * 2 - 1) * cr.z), R(1.8, 2.6), 3);
    return { bark: toGeo(Bk), leaf: toGeo(Lf, true), height: H + cr.y };
  }
  function makePine(seed, tiers, per) {
    const rn = mulberry32(seed), R = (a, b) => a + (b - a) * rn(), Bk = GB(), Lf = GB(), H = R(8, 11);
    tube(Bk, [new V3(0, 0, 0), new V3(R(-.12, .12), H * .5, R(-.12, .12)), new V3(0, H, 0)], R(.28, .34), .03, 8, .9);
    for (let i = 0; i < tiers; i++) {
      const t = (i + .5) / tiers, y = H * (.2 + .78 * t), L = Math.pow(1 - t, .85) * 3.5 + .55, shade = .6 + .45 * t;
      for (let j = 0; j < per; j++) {
        const yaw = j * 6.2832 / per + i * .9 + R(-.3, .3), a = R(.45, .75), d = new V3(Math.sin(yaw), 0, Math.cos(yaw)), side = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
        const axis = d.clone().multiplyScalar(Math.cos(a)).add(new V3(0, -Math.sin(a), 0));   // branch direction: outward and drooping
        const c = new V3(0, y, 0).addScaledVector(axis, L * .55), nrm = new V3(d.x * .8, .6, d.z * .8).normalize();
        card(Lf, c, side, axis, L * .62, L * 1.1, nrm, shade * R(.92, 1.06), [R(.94, 1), 1, R(.94, 1)]);
      }
    }
    for (const yaw of [0, 1.5708]) card(Lf, new V3(0, H * .96, 0), new V3(Math.cos(yaw), 0, -Math.sin(yaw)), new V3(0, 1, 0), 1.1, H * .2, new V3(0, 1, 0), 1.05, [1, 1, 1]);
    return { bark: toGeo(Bk), leaf: toGeo(Lf, true), height: H };
  }
  return {
    oak: [makeBroadleaf(11), makeBroadleaf(23), makeBroadleaf(37)],
    pine: [makePine(5, 9, 6), makePine(9, 9, 6)],
    farPine: [makePine(13, 6, 5), makePine(17, 6, 5)],
    barkMat, leafMat, needleMat, leafTex
  };
})();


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

function mountainField(x, z) {   // low-frequency ridges for the far mountain ranges
  const a = Math.sin(x * .011 + 1.7) * Math.sin(z * .013 - .4) * .5 + .5, b = Math.sin(x * .027 + z * .019) * .5 + .5;
  const c = Math.sin(x * .061 - z * .047 + 2) * .5 + .5, d = Math.sin(x * .13 + z * .11 + 4) * .5 + .5;
  return Math.pow(a * .5 + b * .3 + c * .15 + d * .05, 1.3);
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
  h += smooth(115, 430, r) * mountainField(x, z) * 100 * (1 - north * .55);   // mountain ranges beyond the valley
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  h -= 7 * Math.exp(-(dl * dl) / (2 * LAKE.s * LAKE.s));   // lake
  const mc = smooth(24, 40, Math.hypot(x - CASTLE.x, z - CASTLE.z));
  h = h * mc + .05 * (1 - mc);                              // flat ground under the castle
  return h;
}
let castleRamp = null;   // set when the castle model loads: lets you walk up the ramp to the door
function groundAt(x, z) {
  if (inside) return 0;
  let h = terrainH(x, z);
  if (Math.hypot(x - OBS.x, z - OBS.z) < 8) h = Math.max(h, 0.12);
  if (castleRamp) { const r = castleRamp(x, z); if (r > h) h = r; }
  return h;
}
function pathFrame(t) {
  const p = pathCurve.getPointAt(t), tg = pathCurve.getTangentAt(t);
  tg.y = 0; tg.normalize();
  return { p, tg, nx: -tg.z, nz: tg.x, ang: Math.atan2(tg.x, tg.z) };  // +n = right-hand side
}

/* ---------- terrain mesh ---------- */
let terrainRef = null;   // kept so props can bake soft contact shadows into the ground colour
const aoPts = [];        // {x, z, r, k}: things that should darken the ground around them
const detailTex = canvasTex(256, 256, (g, w, h) => {   // fine grain multiplied over the ground so it isn't one flat colour
  g.fillStyle = '#ececec'; g.fillRect(0, 0, w, h);
  const wrapDraw = (fn) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) fn(ox, oy); };
  for (let i = 0; i < 70; i++) { const x = rr(0, w), y = rr(0, h), r = rr(10, 30); g.fillStyle = `rgba(${rr(0, 1) > .5 ? '255,255,255' : '120,140,110'},${rr(.05, .13)})`; wrapDraw((ox, oy) => { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); }); }
  for (let i = 0; i < 1100; i++) { const v = (196 + rr(0, 59)) | 0, sz = rr(1.5, 6); g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(rr(0, w), rr(0, h), sz, sz * rr(.5, 1.6)); }
}, true);
detailTex.repeat.set(WORLD / 5, WORLD / 5);

const TC = {
  meadowA: new THREE.Color(0x1f7a24), meadowB: new THREE.Color(0x49a832), dry: new THREE.Color(0x78ac34), forest: new THREE.Color(0x125226),
  dirt: new THREE.Color(0x6f6548), sand: new THREE.Color(0xd9c98f), rock: new THREE.Color(0x85867f), rockWarm: new THREE.Color(0x8f8068),
  snow: new THREE.Color(0xf2f6fa), haze: new THREE.Color(FOG_COLOR)
};
function terrainColor(x, z, h, slope, dp, out) {
  const n1 = Math.sin(x * .5) * Math.sin(z * .43) * .5 + .5, n2 = Math.sin(x * .13 + 1.3) * Math.sin(z * .17 + .4) * .5 + .5, n3 = Math.sin(x * .031) * Math.sin(z * .037 + 2) * .5 + .5;
  const r = Math.hypot(x, z);
  out.copy(TC.meadowA).lerp(TC.meadowB, clamp(n1 * .35 + n2 * .5 + h * .02, 0, 1));
  out.lerp(TC.dry, smooth(.62, .9, n3) * .55);                          // sun-bleached dry patches
  out.lerp(TC.forest, smooth(4, 13, h) * smooth(60, 100, r) * (.55 + .3 * n2));   // valley walls: darker forest floor
  if (h < -0.2) out.lerp(TC.sand, smooth(-0.2, -1.4, h));
  if (dp < 7) out.lerp(TC.dirt, smooth(7, 3.5, dp) * .35);
  out.lerp(n2 > .5 ? TC.rock : TC.rockWarm, Math.max(smooth(.28, .55, slope), smooth(16, 44, h)) * .95);   // steep or high = bare rock
  if (h > 62) out.lerp(TC.snow, smooth(62, 90, h) * (.6 + .4 * n1));
  const hz = smooth(150, 800, r) * .55; if (hz > 0) out.lerp(TC.haze, hz);   // aerial perspective on far mountains
  return out;
}
{
  const SEG = Q.terrainSeg || 120, cell = WORLD / SEG;
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, N = pos.count, dps = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = pos.getX(i), z = pos.getZ(i), dp = distToPath(x, z);
    dps[i] = dp; pos.setY(i, terrainH(x, z, dp));
  }
  geo.computeVertexNormals();
  const nor = geo.attributes.normal, colors = new Float32Array(N * 3), tmp = new THREE.Color(), grid = new Int32Array((SEG + 1) * (SEG + 1)).fill(-1);
  for (let i = 0; i < N; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    terrainColor(x, z, pos.getY(i), 1 - nor.getY(i), dps[i], tmp);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    const col = Math.round((x + HALF) / cell), row = Math.round((z + HALF) / cell);
    if (col >= 0 && col <= SEG && row >= 0 && row <= SEG) grid[row * (SEG + 1) + col] = i;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const terrain = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: detailTex }));
  terrain.receiveShadow = true;
  scene.add(terrain);
  terrainRef = { geo, grid, SEG, cell };
}
// soft contact shadows ("ambient occlusion") painted into the ground colour around props
function bakeTerrainAO(list) {
  if (!terrainRef) return;
  const { geo, grid, SEG, cell } = terrainRef, pos = geo.attributes.position, col = geo.attributes.color, arr = col.array;
  for (const a of list) {
    const c0 = Math.floor((a.x - a.r + HALF) / cell), c1 = Math.ceil((a.x + a.r + HALF) / cell), r0 = Math.floor((a.z - a.r + HALF) / cell), r1 = Math.ceil((a.z + a.r + HALF) / cell);
    for (let row = Math.max(0, r0); row <= Math.min(SEG, r1); row++) for (let cc = Math.max(0, c0); cc <= Math.min(SEG, c1); cc++) {
      const v = grid[row * (SEG + 1) + cc]; if (v < 0) continue;
      const d = Math.hypot(pos.getX(v) - a.x, pos.getZ(v) - a.z); if (d >= a.r) continue;
      const f = a.k * (1 - smooth(0, a.r, d)), m = 1 - f;
      arr[v * 3] *= m; arr[v * 3 + 1] *= m; arr[v * 3 + 2] *= m * .96;
    }
  }
  col.needsUpdate = true;
}
// soft dark blob under big objects (castle, observatory)
const _shadowTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.55, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
function contactShadow(x, y, z, rx, rz, opacity, yaw) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: _shadowTex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.position.set(x, y, z); m.scale.set(rx, 1, rz); m.rotation.y = yaw || 0; m.renderOrder = 1; scene.add(m); return m;
}

/* ---------- far lands: mountain ranges beyond the valley (so the world doesn't just end) ---------- */
try {
  const SIZE = 2400, SEGS = 120, geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, N = pos.count;
  for (let i = 0; i < N; i++) {
    const x = pos.getX(i), z = pos.getZ(i), m = Math.max(Math.abs(x), Math.abs(z));
    pos.setY(i, terrainH(x, z, 99) - .7 * (1 - smooth(100, 126, m)));   // sits just under the detailed terrain where they overlap
  }
  geo.computeVertexNormals();
  const nor = geo.attributes.normal, colors = new Float32Array(N * 3), tmp = new THREE.Color();
  for (let i = 0; i < N; i++) { terrainColor(pos.getX(i), pos.getZ(i), pos.getY(i), 1 - nor.getY(i), 99, tmp); colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const idx = geo.index.array, keep = [];
  for (let t = 0; t < idx.length; t += 3) {   // cut a hole where the detailed terrain is
    let inside = true;
    for (let k = 0; k < 3; k++) { const v = idx[t + k]; if (Math.max(Math.abs(pos.getX(v)), Math.abs(pos.getZ(v))) > 100.5) { inside = false; break; } }
    if (!inside) keep.push(idx[t], idx[t + 1], idx[t + 2]);
  }
  geo.setIndex(keep);
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
} catch (e) { console.warn('far lands skipped', e); }

/* ---------- forested valley walls + rock outcrops ---------- */
try {
  const hd = new THREE.Object3D();   // (own helper: the shared `dummy` is declared further down the file)
  const merge = (parts) => {
    const P = [], Nn = [], C = [], I = []; let off = 0;
    for (const [g, col] of parts) {
      const p = g.attributes.position, n = g.attributes.normal, ix = g.index;
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); Nn.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(col.r, col.g, col.b); }
      for (let i = 0; i < ix.count; i++) I.push(ix.getX(i) + off);
      off += p.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); return g;
  };
  const slopeAt = (x, z, h) => Math.hypot(terrainH(x + 2, z) - h, terrainH(x, z + 2) - h) / 2;
  // pines (organic trunk + needle cards)
  const nT = Q.hillTrees || 0, kits = TreeKit.farPine, bk = kits.map(() => []), tc0 = new THREE.Color();
  for (let tries = 0, placed = 0; placed < nT && tries < nT * 40; tries++) {
    const x = rr(-175, 175), z = rr(-175, 175), r = Math.hypot(x, z);
    if (r < 74 || r > 170) continue;
    const h = terrainH(x, z); if (h < 2.5 || h > 40 || slopeAt(x, z, h) > .95) continue;
    const sc = rr(.9, 1.5) * (r > 120 ? 1.3 : 1);
    hd.position.set(x, h - .15, z); hd.rotation.set(0, rr(0, 6.28), 0); hd.scale.set(sc * rr(.85, 1.1), sc * rr(.9, 1.2), sc * rr(.85, 1.1)); hd.updateMatrix();
    bk[placed % kits.length].push(hd.matrix.clone()); placed++;
  }
  kits.forEach((V, k) => {
    const ms = bk[k]; if (!ms.length) return;
    const bark = new THREE.InstancedMesh(V.bark, TreeKit.barkMat, ms.length), leaf = new THREE.InstancedMesh(V.leaf, TreeKit.needleMat, ms.length);
    ms.forEach((m, i) => { bark.setMatrixAt(i, m); leaf.setMatrixAt(i, m); const t = rr(.8, 1.1); leaf.setColorAt(i, tc0.setRGB(t, t, t)); });
    for (const m of [bark, leaf]) { m.frustumCulled = false; scene.add(m); }
  });
  // rock outcrops (smooth, mossy boulders)
  const rockVars = [makeRock(3, 3, .4), makeRock(8, 3, .45), makeRock(15, 3, .4)], nR = Q.hillRocks || 0, rb = rockVars.map(() => []), rc = new THREE.Color();
  for (let tries = 0, placed = 0; placed < nR && tries < nR * 60; tries++) {
    const x = rr(-150, 150), z = rr(-150, 150), r = Math.hypot(x, z);
    if (r < 72 || r > 140) continue;
    const h = terrainH(x, z), sl = slopeAt(x, z, h); if (h < 1 || h > 40 || (sl < .25 && rand() > .15)) continue;
    const sx = rr(2.5, 6.5), sy = sx * rr(.55, .9);
    hd.position.set(x, h + sy * .1, z); hd.rotation.set(rr(-.3, .3), rr(0, 6.28), rr(-.3, .3)); hd.scale.set(sx, sy, sx * rr(.7, 1.2)); hd.updateMatrix();
    rb[placed % 3].push({ m: hd.matrix.clone(), c: rr(.8, 1.15) }); placed++;
  }
  rockVars.forEach((G, k) => {
    const arr = rb[k]; if (!arr.length) return;
    const im = new THREE.InstancedMesh(G, new THREE.MeshLambertMaterial({ vertexColors: true }), arr.length);
    arr.forEach((o, i) => { im.setMatrixAt(i, o.m); im.setColorAt(i, rc.setRGB(o.c, o.c, o.c)); });
    im.frustumCulled = false; scene.add(im);
  });
} catch (e) { console.warn('hill nature skipped', e); }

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

/* ---------- trees (organic trunks + leaf-card crowns; 3 broadleaf + 2 pine shapes) ---------- */
let treeSet = null;   // kept so the Ultra nature pack can swap nearby trees for birches
{
  const pts = scatter(Q.trees, { minP: 7, maxR: 92, maxH: 7 });
  const variants = [...TreeKit.oak, ...TreeKit.pine], members = variants.map(() => []), treeScales = [], mats = [], slots = new Array(pts.length), meshes = [], tcol = new THREE.Color();
  pts.forEach((p, i) => {
    const s = rr(.8, 1.4), v = rand() < .62 ? Math.floor(rand() * 3) : 3 + Math.floor(rand() * 2);
    treeScales.push(s); members[v].push(i);
    dummy.position.set(p.x, p.y - .1, p.z); dummy.rotation.set(0, rr(0, 6.28), 0); dummy.scale.setScalar(s * (v < 3 ? .9 : .85)); dummy.updateMatrix();
    mats[i] = dummy.matrix.clone();
    colliders.push({ x: p.x, z: p.z, r: (v < 3 ? .38 : .3) * s }); aoPts.push({ x: p.x, z: p.z, r: 3.4 * s, k: .38 });
  });
  variants.forEach((V, v) => {
    const mem = members[v]; if (!mem.length) return;
    const bark = new THREE.InstancedMesh(V.bark, TreeKit.barkMat, mem.length), leaf = new THREE.InstancedMesh(V.leaf, v >= 3 ? TreeKit.needleMat : TreeKit.leafMat, mem.length);
    mem.forEach((i, slot) => {
      bark.setMatrixAt(slot, mats[i]); leaf.setMatrixAt(slot, mats[i]);
      const t = rr(.88, 1.1); leaf.setColorAt(slot, tcol.setRGB(t * rr(.96, 1.02), t, t * rr(.94, 1)));
      slots[i] = [{ mesh: bark, slot }, { mesh: leaf, slot }];
    });
    for (const m of [bark, leaf]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); meshes.push(m); }
  });
  treeSet = { pts, scales: treeScales, meshes, slots, mats };
}

/* ---------- realistic grass: curved tapered blades grown in tufts ----------
   Tufts are built in 16 m cells around the player (denser than the old spikes), fade out at the edge of the view,
   sway in a travelling wind and shade from dark roots to bright tips. Quality: Q.grassD (density) + Q.grassDist (range). */
function buildTuftData(blades) {
  const pos = [], col = [], nor = [], idx = [];
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ROOT = [.03, .27, .07], MID = [.14, .57, .12], TIP = [.40, .80, .18], TIP2 = [.66, .86, .24];   // dark root -> saturated emerald -> glowing lime (some yellow tips)
  const lin = (c) => c.map(v => Math.pow(v, 2.2));
  const ROWS = [0, .34, .68];
  for (let b = 0; b < blades; b++) {
    const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * .3;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const yaw = Math.random() * 6.2832, rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);   // right / forward
    const h = .28 + Math.pow(Math.random(), 1.4) * .68, w = .022 + Math.random() * .026, bend = .12 + Math.pow(Math.random(), 2) * .65;
    const shade = .85 + Math.random() * .3, tipCol = Math.random() < .18 ? TIP2 : TIP;
    // soft, upward-leaning normal so grass takes the same light as the ground instead of looking like flat paper
    let nx = fx * .35, ny = .9, nz = fz * .35; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
    const base = pos.length / 3;
    const put = (t, wd) => {
      const y = h * t * (1 - bend * t * .28), f = bend * h * t * t, cx = ox + fx * f, cz = oz + fz * f;
      const c = lin((t < .45 ? lerp(ROOT, MID, t / .45) : lerp(MID, tipCol, (t - .45) / .55)).map(v => Math.min(1, v * shade)));
      for (const sgn of wd ? [-1, 1] : [0]) { pos.push(cx + rx * wd * sgn, y, cz + rz * wd * sgn); col.push(c[0], c[1], c[2]); nor.push(nx, ny, nz); }
    };
    ROWS.forEach(t => put(t, w * (1 - t * .78)));
    put(1, 0);
    for (let i = 0; i < ROWS.length - 1; i++) { const p = base + i * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    const last = base + (ROWS.length - 1) * 2; idx.push(last, last + 1, last + 2);
  }
  return { pos, col, nor, idx };
}

const GrassField = (function () {
  const CELL = 16, cells = new Map(), tmpC = new THREE.Color(), d = new THREE.Object3D();
  const td = buildTuftData(isMobile ? 9 : 13), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(td.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(td.col, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(td.nor, 3));
  geo.setIndex(td.idx);
  const U = { uWind: { value: 0 }, uPlayer: { value: new THREE.Vector3(START.x, 0, START.z) }, uFar: { value: Q.grassDist }, uGlow: { value: 1 } };
  // wind + distance fade, shared by every grass material (hRef = height at which a blade is fully "loose")
  function patch(mat, hRef, noFlip) {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = U.uWind; sh.uniforms.uPlayer = U.uPlayer; sh.uniforms.uFar = U.uFar; sh.uniforms.uGlow = U.uGlow; sh.fragmentShader = 'uniform float uGlow;\n' + sh.fragmentShader;
      sh.vertexShader = 'uniform float uWind;\nuniform vec3 uPlayer;\nuniform float uFar;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 gIp = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
         float gSc = max(length(vec3(instanceMatrix[0][0], instanceMatrix[0][1], instanceMatrix[0][2])), 0.0001);
         float gCs = instanceMatrix[0][0] / gSc;
         float gSn = -instanceMatrix[0][2] / gSc;
         float gH = clamp(transformed.y / ${hRef.toFixed(2)}, 0.0, 1.0);
         float gBend = gH * gH;
         float gGust = 0.5 + 0.5 * sin(dot(gIp.xz, vec2(0.05, 0.032)) + uWind * 0.85);
         vec2 gW = vec2(0.30 + 0.75 * gGust + 0.28 * sin(uWind * 1.9 + gIp.x * 0.37 + gIp.z * 0.21),
                        0.22 * gGust + 0.18 * cos(uWind * 1.45 + gIp.z * 0.31 + gIp.x * 0.17)) * gBend * 0.55;
         transformed.x += (gCs * gW.x - gSn * gW.y) / gSc;
         transformed.z += (gSn * gW.x + gCs * gW.y) / gSc;
         float gD = distance(gIp.xz, uPlayer.xz);
         transformed *= 1.0 - smoothstep(uFar - 9.0, uFar, gD);`);
      if (noFlip) {
        // procedural tufts keep the same soft light on both faces of a blade (three.js would flip the normal on the back side)
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal\s*\*=\s*faceDirection;/, ''));
        // sun-lit glow in the blade tips (backlit grass look)
        sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += vColor * smoothstep(0.12, 0.45, vColor.g) * 0.28 * uGlow;\n#include <opaque_fragment>');
      }
    };
  }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(0x0b1205) });
  patch(mat, 1.0, true);
  const procedural = [{ geo, mat, w: 1, scale: 1 }];
  let variants = procedural;

  function accept(x, z) {
    if (Math.hypot(x, z) > 90) return null;
    const dp = distToPath(x, z); if (dp < 2.6) return null;
    const h = terrainH(x, z, dp); if (h < -0.2 || h > 7) return null;
    if (Math.hypot(x - OBS.x, z - OBS.z) < 8 || Math.hypot(x - START.x, z - START.z) < 7.5 || Math.hypot(x - CASTLE.x, z - CASTLE.z) < 21) return null;
    return h;
  }
  function buildCell(ix, iz) {
    const key = ix + ',' + iz, x0 = ix * CELL, z0 = iz * CELL, kit = variants !== procedural;
    const want = Math.round((kit ? Q.kitD : Q.grassD) * CELL * CELL), wantNear = Math.round(want * (Q.grassNear || 0));
    const gen = (n) => {
      const pts = [];
      for (let t = 0; t < n * 3 && pts.length < n; t++) {
        const x = x0 + Math.random() * CELL, z = z0 + Math.random() * CELL;
        const patchy = .55 + .45 * Math.sin(x * .21 + z * .13) * Math.cos(z * .17 - x * .09);   // natural thicker / thinner patches
        if (Math.random() > patchy) continue;
        const h = accept(x, z); if (h === null) continue;
        pts.push([x, h, z]);
      }
      return pts;
    };
    const mainPts = gen(want), nearPts = wantNear ? gen(wantNear) : [];
    if (!mainPts.length && !nearPts.length) { cells.set(key, null); return; }
    const totalW = variants.reduce((a, v) => a + v.w, 0), meshes = [];
    const emit = (pts, isNear) => {
      const groups = variants.map(() => []);
      pts.forEach(pt => { let r = Math.random() * totalW, k = 0; while (k < variants.length - 1 && r > variants[k].w) { r -= variants[k].w; k++; } groups[k].push(pt); });
      groups.forEach((g, k) => {
        if (!g.length) return;
        const v = variants[k], mesh = new THREE.InstancedMesh(v.geo, v.mat, g.length);
        g.forEach(([x, h, z], i) => {
          const s = (.85 + Math.random() * .35) * (v.scale || 1);
          d.position.set(x, h - .02, z); d.rotation.set(0, Math.random() * 6.2832, 0); d.scale.set(s, s * (.85 + Math.random() * .4), s); d.updateMatrix();
          mesh.setMatrixAt(i, d.matrix);
          const dry = clamp(.5 + .5 * Math.sin(x * .045 + 1.3) * Math.cos(z * .05 - .7) + (Math.random() - .5) * .35, 0, 1), br = .92 + Math.random() * .3;
          mesh.setColorAt(i, tmpC.setRGB(br * (1 + .1 * dry), br * (1 - .02 * dry), br * (1 - .12 * dry)));
        });
        mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;   // we cull cells ourselves (below)
        mesh.userData.near = isNear;
        scene.add(mesh); meshes.push(mesh);
      });
    };
    emit(mainPts, false); emit(nearPts, true);   // 2nd layer = extra-thick grass only drawn close to the player
    cells.set(key, { meshes, cx: x0 + CELL / 2, cz: z0 + CELL / 2 });
  }
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere();
  function ensure(px, pz, maxBuild) {
    const R = Q.grassDist + CELL, i0 = Math.floor((px - R) / CELL), i1 = Math.floor((px + R) / CELL), j0 = Math.floor((pz - R) / CELL), j1 = Math.floor((pz + R) / CELL), need = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (cells.has(i + ',' + j)) continue;
      const dx = (i + .5) * CELL - px, dz = (j + .5) * CELL - pz, dd = Math.hypot(dx, dz);
      if (dd < R) need.push([dd, i, j]);
    }
    need.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k < Math.min(maxBuild, need.length); k++) buildCell(need[k][1], need[k][2]);
  }
  const setVis = (c, v, nearOk) => { for (const m of c.meshes) m.visible = v && (nearOk || !m.userData.near); };
  function reset() { cells.forEach(c => { if (c) for (const m of c.meshes) { scene.remove(m); m.dispose(); } }); cells.clear(); ensure(player.pos.x, player.pos.z, 400); }
  ensure(START.x, START.z, 400);   // grass around the starting area is ready before the first frame
  return {
    patch, reset, base: procedural[0], glow: U.uGlow,
    setVariants(list) { variants = list && list.length ? list : procedural; reset(); },
    update(dt) {
      if (Q.wind) U.uWind.value += dt;
      U.uFar.value = Q.grassDist;
      const px = player.pos.x, pz = player.pos.z;
      U.uPlayer.value.set(px, 0, pz);
      if (inside) { cells.forEach(c => { if (c) setVis(c, false, false); }); return; }
      ensure(px, pz, 1);
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
      const lim = Q.grassDist + CELL, nl = (Q.grassNearR || 0) + CELL * .8;
      cells.forEach(c => {
        if (!c) return;
        const dx = c.cx - px, dz = c.cz - pz, d2 = dx * dx + dz * dz;
        if (d2 > lim * lim) { setVis(c, false, false); return; }
        sph.center.set(c.cx, player.pos.y, c.cz); sph.radius = CELL * .8 + 3;
        setVis(c, frustum.intersectsSphere(sph), d2 < nl * nl);
      });
    }
  };
})();

/* =====================================================================
   ULTRA NATURE PACK  (textured grass clumps + birch trees, loaded only on Ultra)
   models/nature_ultra.glb  -  "Birch Tree Nature Scene" by Jack Bronswijk, CC BY 4.0
   Grass clumps replace the procedural tufts. Birches replace only the trees near / in front of you
   (about 33k triangles each); far trees stay as the cheap originals.
   ===================================================================== */
const Nature = (function () {
  const KIT_SCALE = 2.0, BIRCH_SCALE = 1.8, NEAR = 54, FAR = 64, CAP = 22;
  const GRASS_WEIGHTS = [236, 231, 225, 135, 19, 18, 16, 15];   // how common each clump shape was in the original scene
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), dd = new THREE.Object3D(), tc = new THREE.Color();
  let gltf = null, loading = false, failed = false, active = false, kit = null, birch = [], origM = [], isBirch = null, timer = 0;

  function prepare(g) {
    const get = (n) => { const o = g.scene.getObjectByName(n); return o && o.isMesh ? o : null; };
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    // --- grass clumps ---
    const g0 = get('grass0');
    if (g0 && g0.material.map) {
      g0.material.map.anisotropy = aniso;
      const gm = new THREE.MeshLambertMaterial({ map: g0.material.map, alphaTest: .5, side: THREE.DoubleSide, emissive: new THREE.Color(0x0c1a07), alphaToCoverage: true });
      GrassField.patch(gm, .30, false);
      kit = [];
      GRASS_WEIGHTS.forEach((w, i) => { const m = get('grass' + i); if (m) kit.push({ geo: m.geometry, mat: gm, w, scale: KIT_SCALE }); });
      const kw = kit.reduce((a, v) => a + v.w, 0);
      kit.push({ ...GrassField.base, w: kw * 2.2, scale: 1 });   // tall lush grass stays the main look; textured clumps add ground-level detail
    }
    // --- birch trees: variant 1 and 2, each a bark mesh + a leaf mesh ---
    const env = getEnv();
    for (const name of ['birch1', 'birch2']) {
      const bark = get(name + '_bark'), leaf = get(name + '_leaf');
      if (!bark || !leaf) continue;
      if (bark.material.map) bark.material.map.anisotropy = aniso;
      if (leaf.material.map) leaf.material.map.anisotropy = aniso;
      const bm = new THREE.MeshStandardMaterial({ map: bark.material.map, normalMap: bark.material.normalMap, roughness: .85, metalness: 0, envMap: env, envMapIntensity: .6 });
      const lm = new THREE.MeshStandardMaterial({ map: leaf.material.map, alphaTest: .5, side: THREE.DoubleSide, roughness: .8, metalness: 0, envMap: env, envMapIntensity: .7, alphaToCoverage: true });
      const mk = (geo, mat) => { const im = new THREE.InstancedMesh(geo, mat, CAP); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.visible = false; scene.add(im); return im; };
      birch.push({ bark: mk(bark.geometry, bm), leaf: mk(leaf.geometry, lm) });
    }
  }

  function setBirchVisible(v) { for (const b of birch) { b.bark.visible = v; b.leaf.visible = v; } }
  function restoreTree(i) { for (const q of treeSet.slots[i]) { q.mesh.setMatrixAt(q.slot, treeSet.mats[i]); q.mesh.instanceMatrix.needsUpdate = true; } }
  function hideTree(i) { for (const q of treeSet.slots[i]) { q.mesh.setMatrixAt(q.slot, ZERO); q.mesh.instanceMatrix.needsUpdate = true; } }

  function pickBirches() {
    const ts = treeSet, N = ts.pts.length, px = player.pos.x, pz = player.pos.z;
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir); const dl = Math.hypot(dir.x, dir.z) || 1, fx = dir.x / dl, fz = dir.z / dl;
    const cand = [];
    for (let i = 0; i < N; i++) {
      const p = ts.pts[i], dx = p.x - px, dz = p.z - pz, d2 = dx * dx + dz * dz, lim = isBirch[i] ? FAR : NEAR;
      if (d2 > lim * lim) continue;
      const dist = Math.sqrt(d2);
      if (dist > 14 && (dx * fx + dz * fz) < -.3 * dist) continue;   // behind us: keep the cheap tree
      cand.push([dist, i]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const now = new Uint8Array(N), counts = new Array(birch.length).fill(0);
    for (const [, i] of cand) {
      const v = i % birch.length, slot = counts[v];
      if (slot >= CAP) continue;
      counts[v]++; now[i] = 1;
      const p = ts.pts[i], s = ts.scales[i] * BIRCH_SCALE;
      dd.position.set(p.x, p.y - .08, p.z); dd.rotation.set(0, (i * 2.399) % 6.2832, 0); dd.scale.setScalar(s); dd.updateMatrix();
      const b = birch[v];
      b.bark.setMatrixAt(slot, dd.matrix); b.leaf.setMatrixAt(slot, dd.matrix);
      const t = .88 + ((i * 37) % 17) / 17 * .3; b.leaf.setColorAt(slot, tc.setRGB(t, t * (1 + ((i * 13) % 7) / 40), t * .92));
    }
    birch.forEach((b, v) => {
      b.bark.count = b.leaf.count = counts[v];
      b.bark.instanceMatrix.needsUpdate = b.leaf.instanceMatrix.needsUpdate = true;
      if (b.leaf.instanceColor) b.leaf.instanceColor.needsUpdate = true;
    });
    for (let i = 0; i < N; i++) { if (now[i] && !isBirch[i]) hideTree(i); else if (!now[i] && isBirch[i]) restoreTree(i); }
    isBirch = now;
  }

  function activate() {
    if (active || !gltf || !treeSet) return false;
    active = true;
    isBirch = new Uint8Array(treeSet.pts.length);
    setBirchVisible(true); timer = 99;
    if (kit && kit.length) { GrassField.setVariants(kit); return true; }
    return false;
  }
  function deactivate() {
    if (!active) return false;
    active = false;
    if (isBirch) for (let i = 0; i < isBirch.length; i++) if (isBirch[i]) restoreTree(i);
    isBirch = null; birch.forEach(b => { b.bark.count = b.leaf.count = 0; }); setBirchVisible(false);
    GrassField.setVariants(null); return true;
  }
  function load() {
    loading = true;
    if (started) toast('Loading Ultra nature pack (textured grass + birch trees)…', 3000);
    new GLTFLoader().load(NATURE_URL, (g) => {
      try { prepare(g); gltf = g; } catch (e) { failed = true; console.warn('Nature pack failed', e); }
      loading = false;
      if (Q.kit && !failed) { const did = activate(); if (started) toast('Ultra nature pack ready.', 2500); return did; }
    }, undefined, (err) => { failed = true; loading = false; console.warn('Nature pack not found at ' + NATURE_URL + ' - using the standard grass and trees.', err); });
  }
  return {
    // call after the quality preset changes; returns true if it already rebuilt the grass
    sync() {
      const want = !!Q.kit && !!treeSet && !failed;
      if (want && !gltf) { if (!loading) load(); return false; }
      return want ? activate() : deactivate();
    },
    update(dt) {
      if (!active) return;
      if (inside) { setBirchVisible(false); return; }
      setBirchVisible(true);
      timer += dt; if (timer < .3) return; timer = 0;
      pickBirches();
    }
  };
})();
setTimeout(() => Nature.sync(), 0);   // after the whole script has initialised; only does anything when the saved quality is Ultra

/* ---------- flowers, rocks ---------- */
{
  const c = new THREE.Color();   // (grass itself now lives in GrassField above)

  const fp = scatter(Q.flowers, { minP: 3, maxP: 34, maxR: 90, minH: -0.1, maxH: 6, obsR: 8 });
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.005, .008, 1, 4).translate(0, .5, 0), new THREE.MeshLambertMaterial({ color: 0x3f7a2a }), fp.length);
  const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.05, 8, 4).scale(1, .2, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), fp.length);
  const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(.022, 6, 4), new THREE.MeshLambertMaterial({ color: 0xffffff }), fp.length);
  const palette = [[0xffffff, 0xf2c230], [0xffffff, 0xf2c230], [0xffffff, 0xf2c230], [0xf7e26b, 0xc98a1c], [0xf5a3c7, 0xf2d24a], [0xb9a2f0, 0xf6e27a]];
  fp.forEach((p, i) => {
    const hgt = rr(.42, .72), sc = rr(.85, 1.35), tilt = rr(-.2, .2), ry = rr(0, 6.28);
    dummy.position.set(p.x, p.y - .02, p.z); dummy.rotation.set(0, ry, tilt); dummy.scale.set(1, hgt, 1); dummy.updateMatrix(); stems.setMatrixAt(i, dummy.matrix);
    const tx = p.x - Math.sin(tilt) * hgt * Math.cos(ry), ty = p.y - .02 + Math.cos(tilt) * hgt, tz = p.z + Math.sin(tilt) * hgt * Math.sin(ry);
    dummy.position.set(tx, ty, tz); dummy.scale.setScalar(sc); dummy.updateMatrix(); heads.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, ty + .012 * sc, tz); dummy.updateMatrix(); eyes.setMatrixAt(i, dummy.matrix);
    const pal = palette[(rand() * palette.length) | 0];
    heads.setColorAt(i, c.set(pal[0])); eyes.setColorAt(i, c.set(pal[1]));
  });
  scene.add(stems, heads, eyes);

  const rp = scatter(Q.rocks, { minP: 4, maxR: 90, maxH: 8 });
  const rockVars = [makeRock(31, 3, .36), makeRock(47, 3, .4), makeRock(59, 3, .34)], rmem = rockVars.map(() => []);
  rp.forEach((p, i) => {
    const sx = rr(.6, 1.6), sy = rr(.5, 1.1), sz = rr(.6, 1.6);
    dummy.position.set(p.x, p.y + sy * .25, p.z); dummy.rotation.set(rr(-.15, .15), rr(0, 6.3), rr(-.15, .15)); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    rmem[i % 3].push({ m: dummy.matrix.clone(), c: rr(.85, 1.15) });
    colliders.push({ x: p.x, z: p.z, r: .75 * Math.max(sx, sz) }); aoPts.push({ x: p.x, z: p.z, r: 1.7 * Math.max(sx, sz) + .8, k: .42 });
  });
  rockVars.forEach((G, k) => {
    const arr = rmem[k]; if (!arr.length) return;
    const im = new THREE.InstancedMesh(G, new THREE.MeshLambertMaterial({ vertexColors: true }), arr.length);
    arr.forEach((o, i) => { im.setMatrixAt(i, o.m); im.setColorAt(i, c.setRGB(o.c, o.c, o.c)); });
    im.castShadow = true; im.receiveShadow = true; scene.add(im);
  });
}

/* ---------- ruins ---------- */
const PG = {
  base: new THREE.CylinderGeometry(.72, .82, .45, 22),
  shaft: new THREE.CylinderGeometry(.42, .5, 1, 22).translate(0, .5, 0),
  cap: new THREE.CylinderGeometry(.8, .6, .4, 22),
  box: makeRock(21, 2, .45)
};
function ruinWallGeo(len, h) {   // crumbling, rounded wall (no hard box edges)
  const g = new THREE.BoxGeometry(.8, h, len, 4, 6, 14), p = g.attributes.position, sd = rr(0, 50);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = fbm3(x * 2 + sd, y * 2, z * 1.2 + sd, 2) - .5, ex = Math.abs(z) / (len / 2), ey = (y + h / 2) / h;
    x *= 1 - .22 * Math.pow(ex, 6); x += n * .16; z += n * .12; y += n * .1;
    y -= smooth(.55, 1, ey) * Math.max(0, fbm3(z * .5 + sd, 7, 1, 2) - .42) * 2.4 * h * .55;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return triplanarUV(g, 2.2);
}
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
  colliders.push({ x, z, r: .6 }); aoPts.push({ x, z, r: 2.3, k: .4 });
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
  const m = new THREE.Mesh(ruinWallGeo(len, h), stoneMat);
  m.position.set(cx, terrainH(cx, cz) + h / 2 - .1, cz); m.rotation.y = f.ang;
  shadowAll(m); scene.add(m);
  const sx = Math.sin(f.ang), sz = Math.cos(f.ang);
  for (let k = -len / 2; k <= len / 2; k += 1.1) colliders.push({ x: cx + sx * k, z: cz + sz * k, r: .55 });
  ivyBlobs.push({ x: cx, y: terrainH(cx, cz) + h, z: cz, s: rr(.4, .7) });
  aoPts.push({ x: cx, z: cz, r: len / 2 + 1.4, k: .34 });
}
try { bakeTerrainAO(aoPts); contactShadow(OBS.x, .16, OBS.z, 10.5, 10.5, .38); } catch (e) { console.warn('ground shading skipped', e); }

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
function buildIvy() {   // clumps of crossed leaf cards instead of lumpy blobs
  const P = [], N = [], U = [], I = [];
  for (const a of [0, 1.0472, 2.0944]) {
    const c = Math.cos(a), sn = Math.sin(a), b = P.length / 3;
    for (const [sx, sy, u, v] of [[-.5, -.5, 0, 0], [.5, -.5, 1, 0], [.5, .5, 1, 1], [-.5, .5, 0, 1]]) { P.push(sx * c, sy, sx * sn); N.push(-sn, 0, c); U.push(u, v); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: TreeKit.leafTex, alphaTest: .45, side: THREE.DoubleSide, color: 0xa8d890 }), ivyBlobs.length);
  ivyBlobs.forEach((b, i) => { dummy.position.set(b.x, b.y, b.z); dummy.rotation.set(rr(-.4, .4), rr(0, 6), rr(-.3, .3)); dummy.scale.setScalar(b.s * 2.6); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  scene.add(m);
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

/* ---------- far background: lake cliff, hill town, waterfall, windmills, aqueduct (all rounded / organic) ---------- */
let waterfallTex = null;
try {
  const cliffH = (x, z) => {
    const n = fbm3(x * .045, 0, z * .045, 3), n2 = fbm3(x * .12 + 9, 3, z * .12, 2);
    const edge = -200 + (n - .5) * 14, face = smooth(edge - 9, edge + 3, z);
    let h = 46 + (n2 - .5) * 3.2;
    h = h * (1 - face) - 6 * face;
    h += (n2 - .5) * 56 * face * (1 - face);
    const side = clamp(smooth(110, 155, x) + smooth(-50, -95, x), 0, 1);
    return h * (1 - side) - 6 * side;
  };
  const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
  const uvLathe = (g, uRep, vPerM) => { const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uRep, p.getY(i) * vPerM); return g; };

  // cliff island (displaced mesh: sheer face, grassy top)
  {
    const cg = new THREE.PlaneGeometry(250, 110, 125, 55).rotateX(-Math.PI / 2), cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) { const x = 30 + cp.getX(i), z = -245 + cp.getZ(i); cp.setXYZ(i, x, cliffH(x, z), z); }
    cg.computeVertexNormals();
    const cn = cg.attributes.normal, cc = new Float32Array(cp.count * 3), tc = new THREE.Color(), tg = new THREE.Color();
    const grassA = new THREE.Color(0x0f6a26), grassB = new THREE.Color(0x2a8a46), rockA = new THREE.Color(0x8c8575), rockB = new THREE.Color(0x6a6458), wet = new THREE.Color(0x4a5560);
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i), ny = cn.getY(i), n = fbm3(x * .08, y * .05, z * .08, 2);
      tc.copy(rockA).lerp(rockB, clamp(Math.sin(y * .42 + n * 5) * .5 + .5, 0, 1));
      if (y < 3) tc.lerp(wet, smooth(3, -1, y));
      tc.lerp(tg.copy(grassA).lerp(grassB, n), smooth(.62, .85, ny) * smooth(34, 42, y));
      cc[i * 3] = tc.r; cc[i * 3 + 1] = tc.g; cc[i * 3 + 2] = tc.b;
    }
    cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    // cliff hidden so the mountain can be seen
  }

  // waterfall: a ribbon that follows the cliff face
  waterfallTex = canvasTex(64, 256, (g, w, h) => {
    g.fillStyle = '#cfe9f5'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${rr(.4, .95)})`; g.fillRect(rr(0, w), rr(0, h), rr(2, 6), rr(30, 120)); }
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(120,185,215,${rr(.2, .5)})`; g.fillRect(rr(0, w), rr(0, h), rr(2, 5), rr(30, 120)); }
  }, true);
  waterfallTex.repeat.set(1, 3);
  {
    const P = [], UV = [], I = []; let acc = 0, prev = null, k = 0, zEnd = -190;
    for (let z = -214; z <= -183; z += .6) {
      const y = Math.min(46, cliffH(8, z)); if (y < -1.4) continue;
      const w = 7 + (46 - y) * .06;
      if (prev) acc += Math.hypot(y - prev.y, z - prev.z);
      P.push(8 - w, y + .35, z + .2, 8 + w, y + .35, z + .2); UV.push(0, acc / 20, 1, acc / 20);
      if (k > 0) { const a = 2 * (k - 1); I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      prev = { y, z }; zEnd = z; k++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
    // waterfall hidden with the cliff
    const foam = new THREE.Mesh(new THREE.CircleGeometry(14, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 }));
    foam.position.set(8, WATER_Y + .05, zEnd + 3);
  }

  // hill town: round towers with spires and onion domes, round houses with domed roofs (merged into one mesh)
  {
    const parts = [], wallC = [0xe2dac6, 0xd8cfb8, 0xcfc5ad], roofC = [0xb4684a, 0x3f8f96, 0xc27a52, 0x4a7fa8];
    const add = (g, hex) => { const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(hex); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g); };
    const tower = (x, z, r, h, kind) => {
      const y0 = cliffH(x, z); if (y0 < 42) return;
      add(new THREE.CylinderGeometry(r * .86, r, h, 20).translate(x, y0 + h / 2, z), wallC[(rand() * 3) | 0]);
      add(new THREE.TorusGeometry(r * .98, r * .08, 8, 24).rotateX(Math.PI / 2).translate(x, y0 + h * .9, z), 0xcdbf9f);
      const top = y0 + h, rc = roofC[(rand() * roofC.length) | 0];
      const roof = kind === 0 ? lathe([[r * 1.25, 0], [r, r * .35], [r * .55, r * 1.7], [r * .2, r * 2.6], [0, r * 3.1]]) : lathe([[r * .95, 0], [r * 1.2, r * .55], [r * 1.15, r], [r * .75, r * 1.6], [r * .3, r * 2.2], [0, r * 2.8]]);
      add(roof.translate(x, top, z), rc);
      if (kind === 1) add(new THREE.SphereGeometry(r * .12, 8, 6).translate(x, top + r * 2.8, z), 0xe3b84a);
    };
    // central keep
    const ky = cliffH(30, -236);
    add(new THREE.CylinderGeometry(8, 9, 16, 28).translate(30, ky + 8, -236), 0xd8cfb8);
    add(new THREE.CylinderGeometry(5.6, 6.6, 14, 24).translate(30, ky + 23, -236), 0xe2dac6);
    add(new THREE.CylinderGeometry(3.6, 4.4, 11, 20).translate(30, ky + 35.5, -236), 0xd8cfb8);
    add(lathe([[5.2, 0], [4.2, 1], [2.4, 6], [1, 11], [0, 14]], 20).translate(30, ky + 41, -236), 0x3f8f96);
    for (let i = 0; i < 22; i++) {
      const x = rr(-60, 110), z = rr(-262, -214);
      if (Math.hypot(x - 30, z + 236) < 14 || Math.hypot(x - 66, z + 214) < 9 || Math.hypot(x + 38, z + 216) < 9) continue;
      tower(x, z, rr(2.2, 4), rr(8, 24), rand() < .55 ? 0 : 1);
    }
    for (let i = 0; i < 16; i++) {
      const x = rr(-60, 110), z = rr(-258, -212), r = rr(3.5, 6.5), y0 = cliffH(x, z);
      if (y0 < 42 || Math.hypot(x - 30, z + 236) < 14 || Math.hypot(x - 66, z + 214) < 9 || Math.hypot(x + 38, z + 216) < 9) continue;
      const hh = rr(3, 6);
      add(new THREE.CylinderGeometry(r, r * 1.04, hh, 18).translate(x, y0 + hh / 2, z), wallC[(rand() * 3) | 0]);
      add(new THREE.SphereGeometry(r * 1.08, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .6, 1).translate(x, y0 + hh, z), roofC[(rand() * roofC.length) | 0]);
    }
    const merged = mergeGeometries(parts, false);
    // hill town hidden with the cliff (merged is not added to the scene)
  }

  // windmills removed; use up the same random numbers so the rest of the world stays where it was
  for (let i = 0; i < 2260; i++) rand();

  // ruined aqueduct: real arches cut into an extruded wall
  {
    const seg = (len, n, x0) => {
      const H = 14, sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(len, 0); sh.lineTo(len, H); sh.lineTo(0, H); sh.closePath();
      const pw = len / n, aw = pw * .62;
      for (let i = 0; i < n; i++) {
        const cx = (i + .5) * pw, ph = new THREE.Path(); ph.moveTo(cx - aw / 2, 0); ph.lineTo(cx - aw / 2, 5.5); ph.absarc(cx, 5.5, aw / 2, Math.PI, 0, true); ph.lineTo(cx + aw / 2, 0); ph.closePath(); sh.holes.push(ph);
      }
      const g = scaleUV(new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: false, curveSegments: 16 }), .25);
      g.translate(-len / 2, 0, -2.5);
      const m = new THREE.Mesh(g, stoneMat); m.position.set(x0, -2, -150); scene.add(m);
    };
    seg(38, 4, -96); seg(30, 3, -42);
  }
} catch (e) { console.warn('far scenery skipped', e); }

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

// ----- castle great hall: vaulted nave, stained glass, chandeliers, arched doors -----
const hall = { crystal: null, orbit: [], beam: null, light: null, awakened: false };
const script = { active: false, tx: 0, tz: 0, speed: 3.2, done: null };   // scripted walking (door cutscenes)
const cine = { lock: false, phase: '', t: 0, guard: 0 };
const doors = { open: 0, target: 0, L: null, R: null };                    // the great doors inside the hall
const exDoor = { ready: false, open: 0, target: 0, L: null, R: null, stepX: 0, stepZ: 0, doorX: 0, doorZ: 0, inZ: 0 };   // the real castle door (split out of the model)
function animDoor(d, dt) {
  if (!d.L) return;
  d.open += clamp(d.target - d.open, -dt / 1.3, dt / 1.3);
  const e = d.open * d.open * (3 - 2 * d.open) * 1.75;
  d.L.rotation.y = -e; d.R.rotation.y = e;
}
{
  const put = (o, x, y, z) => { o.position.set(IN.x + x, y, IN.z + z); scene.add(o); return o; };
  const lam = (o) => new THREE.MeshLambertMaterial(o);
  const basicFog = (o) => new THREE.MeshBasicMaterial(Object.assign({ fog: false }, o));

  // ----- textures -----
  const marble = canvasTex(256, 256, (g, w, h) => {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const light = (r + c) % 2; g.fillStyle = light ? '#d8cfbb' : '#4a5563'; g.fillRect(c * 64, r * 64, 64, 64);
      for (let k = 0; k < 7; k++) {
        g.strokeStyle = light ? `rgba(120,105,85,${rr(.06, .18)})` : `rgba(210,220,235,${rr(.05, .14)})`; g.lineWidth = rr(.6, 1.6);
        const x = c * 64 + rr(0, 64), y = r * 64 + rr(0, 64); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rr(-30, 30), y + rr(-20, 20), x + rr(-30, 30), y + rr(-30, 30), x + rr(-30, 30), y + rr(-30, 30)); g.stroke();
      }
    }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
  }, true);
  marble.repeat.set(4, 7.33);
  const carpetTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#6e1a27'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b865'; g.lineWidth = 6; g.strokeRect(5, -3, w - 10, h + 6); g.lineWidth = 2; g.strokeRect(16, -3, w - 32, h + 6);
    g.fillStyle = 'rgba(217,184,101,.85)';
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(w / 2, y + 4); g.lineTo(w / 2 + 14, y + 16); g.lineTo(w / 2, y + 28); g.lineTo(w / 2 - 14, y + 16); g.closePath(); g.fill(); }
  }, true);
  carpetTex.repeat.set(1, 10);
  const ceilTex = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#10183a'); gr.addColorStop(1, '#1d2a5a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 170; i++) { g.fillStyle = `rgba(255,${(210 + rr(0, 40)) | 0},${(120 + rr(0, 60)) | 0},${rr(.5, 1)})`; g.beginPath(); g.arc(rr(0, w), rr(0, h), rr(.8, 2.6), 0, 6.283); g.fill(); }
  }, true);
  ceilTex.repeat.set(1, 2);
  const doorTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = `rgba(0,0,0,${rr(.12, .3)})`; g.fillRect(x, 0, 3, h);
      for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(${rand() > .5 ? '255,220,170' : '20,10,0'},${rr(.04, .12)})`; g.fillRect(x + rr(2, 28), rr(0, h), rr(1, 3), rr(20, 90)); }
    }
    for (const y of [90, 260, 430]) { g.fillStyle = '#2a2d35'; g.fillRect(0, y, w, 26); g.fillStyle = '#7e8795'; for (let x = 12; x < w; x += 36) { g.beginPath(); g.arc(x, y + 13, 4, 0, 6.283); g.fill(); } }
  });
  const colTex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#cfc6b1'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(80,70,55,.18)'; g.fillRect(x, 0, 3, h); }
    g.fillStyle = 'rgba(60,50,40,.35)'; g.fillRect(0, h - 4, w, 4);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(70,110,80,${rr(.05, .16)})`; g.fillRect(rr(0, w), rr(0, h), rr(3, 12), rr(5, 30)); }
  }, true);
  const stained = (w, h, rose) => canvasTex(w, h, (g) => {
    const hues = [8, 40, 210, 280, 130, 350], cell = rose ? 28 : 26;
    g.fillStyle = '#10131c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) { g.fillStyle = `hsl(${hues[(rand() * hues.length) | 0]},${rr(60, 85)}%,${rr(36, 58)}%)`; g.fillRect(x + 2, y + 2, cell - 4, cell - 4); }
    g.strokeStyle = 'rgba(10,12,18,.9)'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += cell) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += cell) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    if (rose) { g.lineWidth = 4; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(k * .785) * w, h / 2 + Math.sin(k * .785) * h); g.stroke(); } for (const r of [.18, .34, .5]) { g.beginPath(); g.arc(w / 2, h / 2, r * w, 0, 6.283); g.stroke(); } }
  });
  const runeTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(140,240,255,.95)'; g.lineWidth = 3;
    for (const r of [118, 96, 62]) { g.beginPath(); g.arc(128, 128, r, 0, 6.283); g.stroke(); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, c = Math.cos(a), s = Math.sin(a); g.beginPath(); g.moveTo(128 + c * 100, 128 + s * 100); g.lineTo(128 + c * 112, 128 + s * 112); g.stroke(); if (i % 2) { g.beginPath(); g.moveTo(128 + c * 70, 128 + s * 70); g.lineTo(128 + c * 90, 128 + s * 90 + rr(-4, 4)); g.stroke(); } }
    g.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 - 1.5708; g.lineTo(128 + Math.cos(a) * 58, 128 + Math.sin(a) * 58); } g.closePath(); g.stroke();
  });
  const skyTex = canvasTex(64, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3f8fe0'); gr.addColorStop(.7, '#bfe0f5'); gr.addColorStop(1, '#e8f3f8'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });

  const colMat = lam({ map: colTex }), floorMat = lam({ map: marble }), carpetMat = lam({ map: carpetTex }), goldMat = lam({ color: 0xc9a24a, emissive: 0x3a2a08 });
  const ceilMat = new THREE.MeshLambertMaterial({ map: ceilTex, side: THREE.BackSide, emissive: 0xffffff, emissiveMap: ceilTex, emissiveIntensity: .35 });
  const doorMat = lam({ map: doorTex, side: THREE.DoubleSide }), woodMat = lam({ color: 0x5a4030 });

  // ----- shapes -----
  const dShape = (hw, hs) => { const s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, hs); s.absarc(0, hs, hw, 0, Math.PI, false); s.closePath(); return s; };
  const archPath = (cx, y0, w, hs) => { const p = new THREE.Path(); p.moveTo(cx - w / 2, y0); p.lineTo(cx + w / 2, y0); p.lineTo(cx + w / 2, y0 + hs); p.absarc(cx, y0 + hs, w / 2, 0, Math.PI, false); p.closePath(); return p; };
  const ext = (shape, depth) => scaleUV(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 }), .22);
  const archGlass = (w, hs) => {
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, hs); s.absarc(0, hs, w / 2, 0, Math.PI, false); s.closePath();
    const g = new THREE.ShapeGeometry(s, 16), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, p.getY(i) / (hs + w / 2));
    return g;
  };
  const mesh = (g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(IN.x + x, y, IN.z + z); scene.add(o); return o; };

  // floor, carpet, rune circle
  mesh(new THREE.PlaneGeometry(24, 44).rotateX(-Math.PI / 2), floorMat, 0, 0, 0);
  mesh(new THREE.PlaneGeometry(5, 40).rotateX(-Math.PI / 2), carpetMat, 0, .02, 0);
  mesh(new THREE.PlaneGeometry(7.4, 7.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex, transparent: true, opacity: .7, depthWrite: false, blending: THREE.AdditiveBlending }), 0, .04, -6);

  // side walls with tall arched windows
  const glassTex = [stained(128, 256, false), stained(128, 256, false), stained(128, 256, false)];
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: .07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const up = new THREE.Vector3(0, 1, 0);
  for (const sx of [-1, 1]) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(46, 0); sh.lineTo(46, 9); sh.lineTo(0, 9); sh.closePath();
    for (const zc of [-12, -4, 4, 12]) sh.holes.push(archPath(23 + zc, 2.2, 3.4, 3.8));
    mesh(ext(sh, 1).rotateY(Math.PI / 2).translate(sx < 0 ? -13 : 12, 0, 23), stoneMat, 0, 0, 0);
    [-12, -4, 4, 12].forEach((zc, k) => {
      const gl = mesh(archGlass(3.4, 3.8), basicFog({ map: glassTex[k % 3] }), sx * 12.5, 2.2, zc); gl.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
      const a = new THREE.Vector3(IN.x + sx * 12.2, 5.2, IN.z + zc), b = new THREE.Vector3(IN.x + sx * 3.7, 0, IN.z + zc + 3), d = a.clone().sub(b), L = d.length();
      const bm = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, L, 12, 1, true), beamMat); bm.position.copy(a).add(b).multiplyScalar(.5); bm.quaternion.setFromUnitVectors(up, d.normalize()); scene.add(bm);
    });
  }
  // north wall with rose window, south wall with the great doorway
  { const sh = dShape(12.5, 9), c = new THREE.Path(); c.absarc(0, 14, 3, 0, Math.PI * 2, false); sh.holes.push(c); mesh(ext(sh, 1), stoneMat, 0, 0, -23); }
  mesh(new THREE.CircleGeometry(3, 40), basicFog({ map: stained(256, 256, true) }), 0, 14, -22.5);
  { const sh = dShape(12.5, 9); sh.holes.push(archPath(0, 0, 7, 7.5)); mesh(ext(sh, 1), stoneMat, 0, 0, 22); }
  mesh(new THREE.TorusGeometry(3.75, .28, 10, 40, Math.PI), stoneMat, 0, 7.5, 22.2);
  for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(.28, .28, 7.5, 14), stoneMat, sx * 3.75, 3.75, 22.2);

  // barrel vault with ribs
  mesh(new THREE.CylinderGeometry(12, 12, 44, 48, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), ceilMat, 0, 9, 0);
  for (let z = -19.25; z < 20; z += 5.5) mesh(new THREE.TorusGeometry(12, .28, 10, 48, Math.PI), stoneMat, 0, 9, z);

  // fluted columns, tie beams
  const columnGeo = (h) => {
    const pts = [], P = (r, y) => pts.push(new THREE.Vector2(r, y));
    P(0, 0); P(.78, 0); P(.8, .08); P(.76, .16); P(.7, .2); P(.58, .26); P(.52, .34); P(.5, .42);
    const n = 14, y0 = .5, y1 = h - .75;
    for (let i = 0; i <= n; i++) { const t = i / n; P(.44 + .06 * (1 - Math.pow(2 * t - .8, 2)) - .05 * t, y0 + (y1 - y0) * t); }
    P(.44, h - .7); P(.5, h - .6); P(.6, h - .47); P(.7, h - .34); P(.76, h - .22); P(.76, h - .1); P(0, h);
    const g = new THREE.LatheGeometry(pts, 28), uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, p.getY(i) * .5);
    return g;
  };
  const colG = columnGeo(9), colZ = [-16, -8, 0, 8, 16];
  for (const sx of [-1, 1]) for (const z of colZ) { mesh(colG, colMat, sx * 8.5, 0, z); interiorColliders.push({ x: IN.x + sx * 8.5, z: IN.z + z, r: .95 }); }
  const beamX = new THREE.CylinderGeometry(.34, .34, 17, 12).rotateZ(Math.PI / 2);
  for (const z of colZ) mesh(beamX, woodMat, 0, 9.5, z);
  for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(.3, .3, 44, 12).rotateX(Math.PI / 2), woodMat, sx * 8.5, 9.5, 0);

  // chandeliers
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffb040 }), ironM = lam({ color: 0x23201c }), waxM = lam({ color: 0xece3cf });
  const glowM = new THREE.SpriteMaterial({ map: glowTex(), color: 0xffa24a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .85 });
  for (const z of [-8, 0, 8]) {
    const g = new THREE.Group(); g.position.set(IN.x, 6.6, IN.z + z);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(1.4, .07, 8, 36).rotateX(Math.PI / 2), ironM), new THREE.Mesh(new THREE.TorusGeometry(.8, .05, 8, 28).rotateX(Math.PI / 2), ironM));
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.2832, x = Math.cos(a) * 1.4, zz = Math.sin(a) * 1.4;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .34, 10), waxM); c.position.set(x, .2, zz);
      const f = new THREE.Mesh(new THREE.ConeGeometry(.06, .18, 8), flameM); f.position.set(x, .46, zz);
      const sp = new THREE.Sprite(glowM); sp.scale.set(.9, .9, 1); sp.position.set(x, .5, zz); g.add(c, f, sp);
    }
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2.9, 6), ironM); ch.position.y = 1.45; g.add(ch);
    scene.add(g);
  }
  // banners between the windows
  const cloth = lam({ map: makeBannerTex(), side: THREE.DoubleSide });
  for (const sx of [-1, 1]) for (const z of colZ) { const b = mesh(new THREE.PlaneGeometry(2.2, 4.6), cloth, sx * 11.9, 5.6, z); b.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2; }

  // throne dais (round steps) and gothic throne
  mesh(new THREE.CylinderGeometry(9.4, 9.6, .5, 48), stoneMat, 0, .25, -19); mesh(new THREE.CylinderGeometry(7.2, 7.4, .5, 40), stoneMat, 0, .75, -19); mesh(new THREE.CylinderGeometry(5, 5.2, .5, 36), stoneMat, 0, 1.25, -19);
  for (let x = -8; x <= 8; x += 2) interiorColliders.push({ x: IN.x + x, z: IN.z - 19 + Math.sqrt(Math.max(0, 9.4 * 9.4 - x * x)) + .5, r: 1.3 });
  {
    const sh = new THREE.Shape(); sh.moveTo(-1.5, 0); sh.lineTo(1.5, 0); sh.lineTo(1.5, 3.2); sh.quadraticCurveTo(1.5, 4.6, 0, 5.6); sh.quadraticCurveTo(-1.5, 4.6, -1.5, 3.2); sh.closePath();
    mesh(new THREE.ExtrudeGeometry(sh, { depth: .35, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 3, curveSegments: 16 }), goldMat, 0, 1.5, -21.3);
    const inner = new THREE.Shape(); inner.moveTo(-1.0, .4); inner.lineTo(1.0, .4); inner.lineTo(1.0, 3.1); inner.quadraticCurveTo(1.0, 4.2, 0, 4.9); inner.quadraticCurveTo(-1.0, 4.2, -1.0, 3.1); inner.closePath();
    mesh(new THREE.ShapeGeometry(inner, 12), lam({ color: 0x6e1a27 }), 0, 1.5, -20.9);
    mesh(new THREE.CylinderGeometry(1.1, 1.2, .8, 28), goldMat, 0, 1.9, -19.8); mesh(new THREE.CylinderGeometry(.95, .95, .2, 28), lam({ color: 0x6e1a27 }), 0, 2.4, -19.8);
    for (const sx of [-1, 1]) { mesh(new THREE.CylinderGeometry(.16, .16, 1.9, 12).rotateX(Math.PI / 2), goldMat, sx * 1.3, 2.8, -19.9); mesh(new THREE.SphereGeometry(.26, 16, 12), goldMat, sx * 1.3, 2.8, -18.9); }
  }

  // Aether altar
  {
    const pts = [[0, 0], [1.5, 0], [1.5, .2], [1.15, .45], [1.0, .9], [1.1, 1.1], [1.25, 1.2], [0, 1.2]].map(p => new THREE.Vector2(p[0], p[1]));
    mesh(new THREE.LatheGeometry(pts, 32), stoneMat, 0, 0, -6);
    hall.crystal = mesh(new THREE.IcosahedronGeometry(.75, 1).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0x5f93a3 }), 0, 3.1, -6);
    interiorColliders.push({ x: ALTAR.x, z: ALTAR.z, r: 1.5 });
    hall.light = new THREE.PointLight(0x7fe9ff, 14, 26, 2); hall.light.position.set(IN.x, 3.2, IN.z - 6); scene.add(hall.light);
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 0).scale(1, 1.6, 1), new THREE.MeshBasicMaterial({ color: 0x8ff3ff })); m.visible = false; scene.add(m); hall.orbit.push(m); }
    hall.beam = mesh(new THREE.CylinderGeometry(.6, .6, 21, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: .28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 0, 10.5, -6);
    hall.beam.visible = false;
  }

  // porch + the world outside the doors
  mesh(new THREE.PlaneGeometry(9, 8).rotateX(-Math.PI / 2), stoneMat, 0, .01, 26.5);
  for (const sx of [-1, 1]) { const c = mesh(colG, colMat, sx * 4.6, 0, 28); c.scale.set(.8, .5, .8); }
  mesh(new THREE.PlaneGeometry(240, 120), basicFog({ map: skyTex }), 0, 40, 75).rotation.y = Math.PI;
  mesh(new THREE.PlaneGeometry(240, 80).rotateX(-Math.PI / 2), basicFog({ color: 0x1f7a34 }), 0, -.05, 62);

  // the great doors (arched leaves, hinged at the jambs, swing outwards)
  const leafGeo = (side) => {
    const s = new THREE.Shape();
    if (side < 0) { s.moveTo(-3.5, 0); s.lineTo(0, 0); s.lineTo(0, 11); s.absarc(0, 7.5, 3.5, Math.PI / 2, Math.PI, false); }
    else { s.moveTo(3.5, 0); s.lineTo(0, 0); s.lineTo(0, 11); s.absarc(0, 7.5, 3.5, Math.PI / 2, 0, true); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 20 });
    g.translate(-side * 3.5, 0, -.15);   // hinge at the outer edge
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(p.getX(i)) / 3.5, p.getY(i) / 11);
    return g;
  };
  for (const side of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.set(IN.x + side * 3.5, 0, IN.z + 22.5);
    pv.add(new THREE.Mesh(leafGeo(side), doorMat));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(.25, .04, 8, 20), ironM); ring.position.set(-side * 3.1, 4.4, -.22); pv.add(ring);
    scene.add(pv); if (side < 0) doors.L = pv; else doors.R = pv;
  }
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
    else { const t = clamp(h / 5, 0, 1); r = 24 + t * 20; gg = 108 + t * 24; b = 46 + t * 14; }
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
    mctx.fillStyle = '#ff5a4a';
    for (const e of enemies) {
      if (e.dead) continue;
      mctx.beginPath(); mctx.arc((e.x - player.pos.x) * mini.mpp, (e.z - player.pos.z) * mini.mpp, 3.8 / sc, 0, 7); mctx.fill();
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
const playerPivot = new THREE.Group();   // attack / dodge poses rotate this
playerGroup.add(playerPivot);

let mixer = null, walkAction = null, clipDur = 1, idleTime = 0;

function addFallbackPlayer() {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(.35, 1.0, 4, 8), new THREE.MeshLambertMaterial({ color: 0xdfe6ee }));
  m.position.y = .87; m.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(.2, .2, .35), new THREE.MeshLambertMaterial({ color: 0x3a8f6a }));
  nose.position.set(0, 1.35, .3); nose.castShadow = true;
  playerPivot.add(m, nose);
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
      playerPivot.rotation.y = MODEL_YAW_OFFSET; playerPivot.add(wrap);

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


// splits the wooden door out of the castle model so it can swing open, adds the ramp surface and real colliders
function setupCastleDoor(root, holder, s) {
  let mesh = null; root.traverse(o => { if (o.isMesh && !mesh) mesh = o; });
  if (!mesh || !mesh.geometry.index) return false;
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, idx = g.index.array;
  const cx = .0372, hw = .0554, top = -.236, ys = top - hw, hz = .065;
  const keep = [], dl = [], dr = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3, z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3;
    const inArch = Math.abs(x - cx) < hw && y > -.368 && (y < ys || (x - cx) * (x - cx) + (y - ys) * (y - ys) < hw * hw);
    if (inArch && z > .055 && z < .082) (x < cx ? dl : dr).push(a, b, c); else keep.push(a, b, c);
  }
  if (dl.length < 150 || dr.length < 150) return false;     // not the model this was measured on
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1));
  const leaf = (list, hx) => {
    const n = list.length, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const v = list[i];
      pos[i * 3] = P.getX(v) - hx; pos[i * 3 + 1] = P.getY(v); pos[i * 3 + 2] = P.getZ(v) - hz;
      nor[i * 3] = N.getX(v); nor[i * 3 + 1] = N.getY(v); nor[i * 3 + 2] = N.getZ(v); uv[i * 2] = UV.getX(v); uv[i * 2 + 1] = UV.getY(v);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); lg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); lg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(lg, mesh.material); m.castShadow = true; m.receiveShadow = true;
    const pv = new THREE.Group(); pv.position.set(hx, 0, hz); pv.add(m); mesh.parent.add(pv); return pv;
  };
  exDoor.L = leaf(dl, cx - hw); exDoor.R = leaf(dr, cx + hw);
  // dark vestibule behind the opening, so you never see through the castle
  const sh = new THREE.Shape(); sh.moveTo(cx - hw, -.368); sh.lineTo(cx + hw, -.368); sh.lineTo(cx + hw, ys); sh.absarc(cx, ys, hw, 0, Math.PI, false); sh.closePath();
  const portal = new THREE.Mesh(new THREE.ShapeGeometry(sh, 12), new THREE.MeshBasicMaterial({ color: 0x241a12 })); portal.position.z = .05; mesh.parent.add(portal);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffb060, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 }));
  glow.scale.set(.16, .16, 1); glow.position.set(cx, -.31, .056); mesh.parent.add(glow);

  holder.updateMatrixWorld(true);
  const W = (xm, ym, zm) => mesh.localToWorld(new THREE.Vector3(xm, ym, zm));
  const A = W(.028, -.433, .47), B = W(.028, -.374, .12), C = W(.028, -.365, .07), D = W(cx, -.365, .065);
  const hwR = .097 * s - .3;
  castleRamp = (x, z) => {
    if (Math.abs(x - A.x) > hwR || z > A.z || z < C.z) return -1e9;
    return z >= B.z ? A.y + (B.y - A.y) * ((A.z - z) / (A.z - B.z)) : B.y + (C.y - B.y) * ((B.z - z) / (B.z - C.z));
  };
  exDoor.doorX = D.x; exDoor.doorZ = D.z; exDoor.stepX = D.x; exDoor.stepZ = W(cx, -.365, .118).z; exDoor.inZ = W(cx, -.365, .045).z;
  // colliders: ramp parapets, the body of the castle (open at the ramp) and a stop just inside the door
  const circ = (x, z, r) => colliders.push({ x, z, r });
  const Lx = A.x - (.097 * s + .4), Rx = A.x + (.097 * s + .4);
  for (let z = B.z; z <= A.z; z += 1.2) { circ(Lx, z, .6); circ(Rx, z, .6); }
  const zF = W(0, 0, .095).z, zB = W(0, 0, -.47).z, hx = .47 * s;
  for (let x = CASTLE.x - hx; x <= CASTLE.x + hx; x += 2.4) if (Math.abs(x - A.x) > 4.6) circ(x, zF, 1.7);
  for (let z = zB; z <= zF; z += 2.4) { circ(CASTLE.x - hx, z, 1.7); circ(CASTLE.x + hx, z, 1.7); }
  for (let x = CASTLE.x - hx; x <= CASTLE.x + hx; x += 2.4) circ(x, zB, 1.7);
  circ(D.x - 1.3, exDoor.inZ, 1.6); circ(D.x + 1.3, exDoor.inZ, 1.6);
  CASTLE_GATE.x = D.x; CASTLE_GATE.z = exDoor.stepZ;
  exDoor.ready = true;
  return true;
}

/* ---------- distant mountain (behind the castle and hill town) ---------- */
const mountainMats = [];
let night = false;
const MOUNTAIN = { x: 30, z: -480, width: 460, height: 170, y: -20 };   // tweak these to move or resize it
new GLTFLoader().load(MOUNTAIN_URL,
  (gltf) => {
    const root = gltf.scene; root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    const sx = MOUNTAIN.width / Math.max(size.x, size.z), sy = MOUNTAIN.height / size.y;
    root.traverse(o => {
      if (!o.isMesh) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(mt => {
        mt.fog = false;                                   // the game fog would hide it at this distance
        if (mt.emissive) { mt.emissive.set(FOG_COLOR); mt.emissiveMap = null; mt.emissiveIntensity = night ? .02 : .28; mountainMats.push(mt); }   // light blue haze
        mt.needsUpdate = true;
      });
    });
    const wrap = new THREE.Group(); wrap.add(root); wrap.scale.set(sx, sy, sx);
    wrap.position.set(MOUNTAIN.x - ctr.x * sx, MOUNTAIN.y - box.min.y * sy, MOUNTAIN.z - ctr.z * sx);
    scene.add(wrap);
  },
  undefined,
  (err) => { console.warn('Mountain load failed', err); toast('Mountain not found at ' + MOUNTAIN_URL + '. Upload it to the models folder.', 8000); }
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
      try { contactShadow(CASTLE.x, terrainH(CASTLE.x, CASTLE.z) + .07, CASTLE.z, size.x * s * .66, size.z * s * .66, .5, CASTLE_YAW); } catch (e) { /* cosmetic */ }
      let doorOk = false;
      if (CASTLE_YAW === 0) { try { doorOk = setupCastleDoor(root, holder, s); } catch (e) { console.warn('castle door skipped', e); } }
      if (!doorOk) {   // fallback: solid castle with a ring of blockers around its footprint
        const hx = size.x * s / 2 * .82, hz = size.z * s / 2 * .82, c = Math.cos(CASTLE_YAW), sn = Math.sin(CASTLE_YAW);
        const addC = (lx, lz) => colliders.push({ x: CASTLE.x + lx * c + lz * sn, z: CASTLE.z - lx * sn + lz * c, r: 1.7 });
        for (let x = -hx; x <= hx; x += 2.4) { addC(x, -hz); addC(x, hz); }
        for (let z = -hz; z <= hz; z += 2.4) { addC(-hx, z); addC(hx, z); }
      }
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
let sprintBtn = false, jumpReq = false, stamina = 100;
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
for (const [id, fn] of [['bAtk', () => { atkReq = .3; }], ['bSkl', () => { skillReq = .3; }], ['bDge', () => { dodgeReq = .3; }]]) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.classList.add('down'); fn(); });
  const up = () => el.classList.remove('down');
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
}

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
  if (inside) { const dx = x - IN.x, dz = z - IN.z; if (dz < 22.2) return Math.abs(dx) < 11.4 && dz > -21.2; return doors.open > .6 && Math.abs(dx) < 3 && dz < 29; }
  return Math.hypot(x, z) < 92 && groundAt(x, z) > -0.9;
}
function collide(p) {
  for (const c of (inside ? interiorColliders : colliders)) {
    const dx = p.x - c.x, dz = p.z - c.z, rad = c.r + .35, d2 = dx * dx + dz * dz;
    if (d2 < rad * rad && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rad - d) / d; p.x += dx * k; p.z += dz * k; }
  }
}

let moving = false;
let moveDirX = 0, moveDirZ = 1, moveMag = 0;
function updatePlayer(dt) {
  const kx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  const ky = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const ix = kx + stick.x, iy = ky + stick.y;
  const mag = Math.min(1, Math.hypot(ix, iy));
  const sprint = (sprintBtn || keys.ShiftLeft || keys.ShiftRight) && stamina > 1;
  let tvx = 0, tvz = 0; moveMag = 0;
  if (started && !transitioning && !cine.lock && mag > .08) {
    const s = Math.sin(camYaw), c = Math.cos(camYaw);
    let mx = -s * iy + c * ix, mz = -c * iy - s * ix; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    const sp = (sprint ? 8.2 : 4.6) * mag * combat.ctrl; tvx = mx * sp; tvz = mz * sp; moveDirX = mx; moveDirZ = mz; moveMag = mag;
  }
  if (script.active) {
    const dx = script.tx - player.pos.x, dz = script.tz - player.pos.z, d = Math.hypot(dx, dz);
    if (d < .35) { script.active = false; const cb = script.done; script.done = null; if (cb) cb(); }
    else { tvx = dx / d * script.speed; tvz = dz / d * script.speed; }
  }
  const k = 1 - Math.exp(-dt * (mag > .08 ? 12 : 9));
  vel.x += (tvx - vel.x) * k; vel.y += (tvz - vel.y) * k;

  const p = player.pos;
  let nx = p.x + (vel.x + combat.lx) * dt, nz = p.z + (vel.y + combat.lz) * dt;
  if (!script.active && !walkable(nx, nz)) { if (walkable(nx, p.z)) nz = p.z; else if (walkable(p.x, nz)) nx = p.x; else { nx = p.x; nz = p.z; } }
  p.x = nx; p.z = nz; if (!script.active) collide(p);

  if (jumpReq) { jumpReq = false; if (player.onGround && started) { player.vy = 6.6; player.onGround = false; } }
  const g = groundAt(p.x, p.z);
  if (player.onGround) { if (p.y - g > .6) player.onGround = false; else { p.y = g; player.vy = 0; } }
  if (!player.onGround) { player.vy -= 20 * dt; p.y += player.vy * dt; if (p.y <= g) { p.y = g; player.vy = 0; player.onGround = true; } }

  const speed = vel.length();
  moving = speed > .5;
  if (moving && combat.faceLock <= 0) player.face += angDiff(player.face, Math.atan2(vel.x, vel.y)) * Math.min(1, dt * 12);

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
  if (inside) { const porch = player.pos.z > IN.z + 21.5, bx = porch ? 6 : 11.6; cx = clamp(cx, IN.x - bx, IN.x + bx); cz = clamp(cz, IN.z - 21.4, IN.z + (porch ? 33 : 21.4)); cy = clamp(cy, .8, porch ? 9 : 19); }
  else cy = Math.max(cy, terrainH(cx, cz) + .7);
  const sh = combat.shake;
  camera.position.set(cx + (Math.random() - .5) * sh, cy + (Math.random() - .5) * sh, cz + (Math.random() - .5) * sh);
  camera.lookAt(camFocus.x + rx, camFocus.y + .15, camFocus.z + rz);
}

/* =====================================================================
   LEVEL 2: THE NUMBER TRIALS  (maths quiz, opens at the awakened crystal)
   Level 1 = Class 1-3, Level 2 = Class 4-6, Level 3 = Class 7-9
   ===================================================================== */
const MathTrial = (function () {
  const Q_COUNT = 10, PASS_MARK = 7;
  const LEVELS = {
    1: { name: 'Level 1', cls: 'Class 1 – 3', blurb: 'Adding, taking away, tables, patterns' },
    2: { name: 'Level 2', cls: 'Class 4 – 6', blurb: 'Fractions, decimals, area, BODMAS, percent' },
    3: { name: 'Level 3', cls: 'Class 7 – 9', blurb: 'Algebra, integers, powers, ratio, geometry' }
  };
  // Math.random on purpose: the game's own rand() is seeded and would repeat the same questions
  const ri = (a, b) => Math.floor(a + (b - a + 1) * Math.random());
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const S = (n) => (n < 0 ? '−' + Math.abs(n) : String(n));
  const NAMES = ['Mira', 'Arin', 'Kavi', 'Zara', 'Dev', 'Isha', 'Rohan', 'Tara'];

  // numeric question: wrong options are near-misses of the answer
  function N(q, ans, o) {
    o = o || {};
    const dec = o.dec || 0, unit = dec ? Math.pow(10, -dec) : 1;
    const fmt = o.fmt || (dec ? (v) => v.toFixed(dec) : S);
    const steps = o.steps || [1, -1, 2, -2, 10, -10, 5, -5, 3, -3];
    const pool = [];
    for (const st of steps) {
      const v = +(ans + st * unit).toFixed(dec);
      if (v !== ans && (ans < 0 || o.neg || v >= 0)) pool.push(fmt(v));
    }
    return { q, a: fmt(ans), pool };
  }
  // question with hand-made wrong answers (common mistakes)
  const C = (q, a, wrongs) => ({ q, a: String(a), pool: wrongs.map(String) });

  function build(item) {
    const seen = new Set([item.a]), opts = [];
    for (const p of shuffle(item.pool)) if (!seen.has(p)) { seen.add(p); opts.push(p); if (opts.length === 3) break; }
    let k = 1;
    while (opts.length < 3) { const f = item.a + ' ' + '.'.repeat(k++); if (!seen.has(f)) { seen.add(f); opts.push(f); } }
    item.choices = shuffle([item.a, ...opts]);
    return item;
  }

  /* ---------- Level 1: classes 1-3 ---------- */
  const G1 = [
    () => { const big = Math.random() < .5, a = big ? ri(11, 60) : ri(1, 10), b = big ? ri(2, 9) : ri(1, 10); return N(`${a} + ${b} = ?`, a + b); },
    () => { const a = ri(8, 40), b = ri(1, Math.min(a - 1, 20)); return N(`${a} − ${b} = ?`, a - b); },
    () => { const a = pick([2, 3, 4, 5, 10]), b = ri(1, 10); return N(`${a} × ${b} = ?`, a * b, { steps: [a, -a, 1, -1, 2, -2, 10] }); },
    () => { const a = ri(2, 15), b = ri(2, 15); return N(`${a} + ? = ${a + b}`, b); },
    () => { const st = pick([2, 3, 4, 5, 10]), s0 = ri(1, 10), t = [0, 1, 2, 3].map(i => s0 + i * st); return N(`What comes next?   ${t.join(', ')}, ?`, s0 + 4 * st, { steps: [1, -1, st, -st, 2] }); },
    () => { const a = ri(5, 30), b = ri(2, 20); return N(`${pick(NAMES)} has ${a} Aether shards and finds ${b} more. How many shards now?`, a + b); },
    () => { const a = ri(6, 20), b = ri(1, a - 1); return N(`A fox has ${a} berries and eats ${b}. How many berries are left?`, a - b); },
    () => { const k = ri(2, 20); return Math.random() < .5 ? N(`Half of ${2 * k} = ?`, k) : N(`Double ${k} = ?`, 2 * k); },
    () => { const nums = shuffle([...new Set(Array.from({ length: 8 }, () => ri(10, 99)))]).slice(0, 4), mx = Math.max(...nums); return { q: 'Which is the BIGGEST number?', a: String(mx), pool: nums.filter(n => n !== mx).map(String) }; },
    () => { const ev = 2 * ri(2, 40), odds = shuffle([...new Set(Array.from({ length: 8 }, () => 2 * ri(1, 40) + 1))]).slice(0, 3); return { q: 'Which number is EVEN?', a: String(ev), pool: odds.map(String) }; },
    () => { const n = ri(11, 99); return N(`How many tens are in ${n}?`, Math.floor(n / 10)); }
  ];

  /* ---------- Level 2: classes 4-6 ---------- */
  const G2 = [
    () => { const a = ri(12, 99), b = ri(2, 9); return N(`${a} × ${b} = ?`, a * b, { steps: [10, -10, 1, -1, 100, -100, 2] }); },
    () => { const b = ri(2, 12), c = ri(5, 30); return N(`${b * c} ÷ ${b} = ?`, c); },
    () => { const a = ri(120, 899), b = ri(100, 999 - a + 100); return Math.random() < .5 ? N(`${a} + ${b} = ?`, a + b, { steps: [10, -10, 100, -100, 1, -1] }) : N(`${a + b} − ${b} = ?`, a, { steps: [10, -10, 100, -100, 1, -1] }); },
    () => { const d = ri(4, 12), n1 = ri(1, d - 3), n2 = ri(1, d - 1 - n1), s = n1 + n2; return C(`${n1}/${d} + ${n2}/${d} = ?`, `${s}/${d}`, [`${s}/${2 * d}`, `${s + 1}/${d}`, `${Math.max(1, s - 1)}/${d}`, `${n1 * n2}/${d}`]); },
    () => { const n = ri(1, 4), d = ri(n + 1, 9), k = ri(2, 5); return N(`${n}/${d} = ?/${d * k}`, n * k, { steps: [1, -1, k, -k, 2] }); },
    () => { const x = ri(11, 99), y = ri(11, 99); return N(`${(x / 10).toFixed(1)} + ${(y / 10).toFixed(1)} = ?`, (x + y) / 10, { dec: 1 }); },
    () => { const l = ri(5, 15), w = ri(3, l - 1); return C(`A rectangle is ${l} m long and ${w} m wide. What is its AREA (m²)?`, l * w, [2 * (l + w), l + w, l * w + l, l * w - w]); },
    () => { const l = ri(5, 15), w = ri(3, l - 1); return C(`A rectangle is ${l} m long and ${w} m wide. What is its PERIMETER (m)?`, 2 * (l + w), [l * w, l + w, 2 * l + w, 2 * l * w]); },
    () => { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9); return Math.random() < .5 ? C(`${a} + ${b} × ${c} = ?`, a + b * c, [(a + b) * c, a * b + c, a + b + c, a * b * c]) : C(`(${a} + ${b}) × ${c} = ?`, (a + b) * c, [a + b * c, a * b + c, a + b + c, a * b * c]); },
    () => { const p = pick([10, 20, 25, 50]), n = pick([40, 60, 80, 100, 120, 160, 200, 240]); return N(`${p}% of ${n} = ?`, n * p / 100, { steps: [p, -p, 5, -5, 10, -10, 20] }); },
    () => { const [a, b, l] = pick([[4, 6, 12], [6, 8, 24], [3, 5, 15], [6, 9, 18], [4, 10, 20], [8, 12, 24], [5, 10, 10], [3, 7, 21]]); return N(`What is the LCM of ${a} and ${b}?`, l, { steps: [a, b, -a, 2, -2, a * b] }); },
    () => { const [a, b, h] = pick([[12, 18, 6], [16, 24, 8], [15, 25, 5], [20, 30, 10], [18, 27, 9], [14, 21, 7]]); return N(`What is the HCF of ${a} and ${b}?`, h, { steps: [1, 2, -1, -2, 3] }); },
    () => { const k = ri(2, 9), t = pick([['m', 'cm', 100], ['km', 'm', 1000], ['kg', 'g', 1000]]); return N(`${k} ${t[0]} = ? ${t[1]}`, k * t[2], { steps: [10, -10 / 10, 100, 1000, -100].map(x => x * k), fmt: S }); },
    () => { const a = ri(2, 9), b = ri(a + 1, 15); return N(`${a} − ${b} = ?`, a - b, { steps: [1, -1, 2, -2, 2 * a, b + a] }); },
    () => { const a = ri(6, 15), b = ri(3, 9); return N(`A box holds ${a} shards. How many shards are in ${b} boxes?`, a * b, { steps: [a, -a, b, -b, 10, -10] }); },
    () => { const a = ri(10, 40), b = ri(10, 40); let c = ri(10, 40); c += (3 - (a + b + c) % 3) % 3; return N(`What is the average (mean) of ${a}, ${b} and ${c}?`, (a + b + c) / 3, { steps: [1, -1, 2, -2, 3] }); }
  ];

  /* ---------- Level 3: classes 7-9 ---------- */
  const G3 = [
    () => { const a = ri(2, 9), x = ri(1, 12), b = ri(1, 15); return N(`Solve for x:   ${a}x + ${b} = ${a * x + b}`, x, { steps: [1, -1, 2, -2, 3] }); },
    () => { const a = ri(2, 9), x = ri(2, 12), b = ri(1, Math.min(10, a * x - 1)); return N(`Solve for x:   ${a}x − ${b} = ${a * x - b}`, x, { steps: [1, -1, 2, -2, 3] }); },
    () => { const a = ri(2, 6), k = ri(2, 9), b = ri(1, 9); return N(`Solve for x:   x ÷ ${a} + ${b} = ${k + b}`, a * k, { steps: [a, -a, 1, -1, k] }); },
    () => { const a = ri(2, 12), b = ri(2, 12); return Math.random() < .5 ? N(`(−${a}) × ${b} = ?`, -a * b, { steps: [2 * a * b, a, -a, 1, -1, 10] }) : N(`(−${a}) × (−${b}) = ?`, a * b, { neg: true, steps: [-2 * a * b, -2 * a * b + 0, 1, -1, 10, -10] }); },
    () => { const a = ri(2, 12), b = ri(2, 9); return N(`(−${a * b}) ÷ ${b} = ?`, -a, { steps: [2 * a, a, 1, -1, 2] }); },
    () => { const a = ri(11, 25); return C(`${a}² = ?`, a * a, [a * 2, a * a + a, a * a - a, a * a + 10]); },
    () => { const a = ri(6, 25); return N(`√${a * a} = ?`, a, { steps: [1, -1, 2, -2, 10] }); },
    () => { const a = ri(2, 9); return C(`${a}³ = ?`, a * a * a, [a * a, a * 3, a * a * a + a, 3 * a * a]); },
    () => { const m = ri(2, 6), n = ri(2, 6); return C(`2^${m} × 2^${n} = 2^?`, m + n, [m * n, m + n + 1, m + n - 1, Math.abs(m - n) + 1]); },
    () => { const price = 100 * ri(2, 10), d = pick([10, 20, 25, 30]); return C(`A bag costs ₹${price}. After a ${d}% discount, what is the price?`, price * (100 - d) / 100, [price * d / 100, price - d, price + price * d / 100, price * (100 - d) / 100 + 10]); },
    () => { const cp = 100 * ri(2, 10), p = pick([10, 20, 25, 50]), sp = cp * (100 + p) / 100; return N(`Bought for ₹${cp}, sold for ₹${sp}. Profit % = ?`, p, { steps: [5, -5, 10, -10, 15] }); },
    () => { const P = 1000 * ri(1, 5), r = ri(2, 10), t = ri(2, 5), si = P * r * t / 100; return C(`Simple interest on ₹${P} at ${r}% per year for ${t} years?`, si, [si + P, P * r / 100, si * 2, si + 100]); },
    () => { const a = ri(1, 5), b = ri(a + 1, 7), k = ri(2, 12); return C(`Share ${k * (a + b)} shards in the ratio ${a} : ${b}. How many in the LARGER share?`, b * k, [a * k, (a + b) * k / 2, b * k + k, b * k - k]); },
    () => { const a = ri(2, 9); let b = ri(2, 9); while (b === a) b = ri(2, 9); return C(`Simplify:   ${a}x + ${b}x`, `${a + b}x`, [`${a * b}x`, `${a + b}x²`, `${Math.abs(a - b)}x`, `${a + b}`]); },
    () => { const a = ri(2, 9); let b = ri(2, 9); while (b === a) b = ri(2, 9); return C(`Simplify:   ${a}x × ${b}x`, `${a * b}x²`, [`${a + b}x²`, `${a * b}x`, `${a + b}x`, `${a * b}x⁴`]); },
    () => { const a = ri(2, 9); let b = ri(2, 9); while (b === a) b = ri(2, 9); return C(`Expand:   (x + ${a})(x + ${b})`, `x² + ${a + b}x + ${a * b}`, [`x² + ${a * b}x + ${a + b}`, `x² + ${a + b}x + ${a + b}`, `x² + ${a * b}`, `x² + ${a + b}x`]); },
    () => { const [a, b, c] = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10], [9, 12, 15]]); return N(`A right triangle has sides ${a} cm and ${b} cm. How long is the hypotenuse (cm)?`, c, { steps: [1, -1, 2, -2, a, b] }); },
    () => { const a = ri(30, 80); let b = ri(30, 80); while (a + b > 150) b = ri(30, 80); return N(`Two angles of a triangle are ${a}° and ${b}°. The third angle is ?°`, 180 - a - b, { steps: [10, -10, 20, -20, 5] }); },
    () => { const r = pick([7, 14, 21]); return Math.random() < .5 ? C(`Area of a circle of radius ${r} cm? (π = 22/7)`, 22 * r * r / 7, [44 * r / 7, 22 * r * r / 7 / 2, 22 * r / 7, 22 * r * r / 7 * 2]) : C(`Circumference of a circle of radius ${r} cm? (π = 22/7)`, 44 * r / 7, [22 * r * r / 7, 22 * r / 7, 88 * r / 7, 44 * r / 7 + r]); },
    () => { const l = ri(2, 9), w = ri(2, 9), h = ri(2, 9); return C(`Volume of a cuboid ${l} × ${w} × ${h}?`, l * w * h, [l + w + h, 2 * (l * w + w * h + h * l), l * w * h + l, l * w + h]); },
    () => { const x = ri(2, 6), a = ri(2, 5), b = ri(1, 20); return N(`If x = ${x}, find the value of ${a}x² − ${b}`, a * x * x - b, { steps: [a, -a, 2, -2, 10, -10, x] }); },
    () => { const d = ri(2, 6), t1 = d + ri(1, 6), seq = [0, 1, 2, 3].map(i => t1 + i * d), c = t1 - d; return C(`Find the nth term:   ${seq.join(', ')}, ...`, `${d}n + ${c}`, [`${c}n + ${d}`, `${d}n + ${t1}`, `${d + 1}n + ${c}`, `${d}n − ${c}`]); }
  ];
  const GENS = { 1: G1, 2: G2, 3: G3 };

  function makeSet(level) {
    const out = [], used = new Set(); let guard = 0;
    while (out.length < Q_COUNT && guard++ < 200) {
      const g = pick(GENS[level]); let it; try { it = g(); } catch (e) { continue; }
      if (used.has(it.q)) continue; used.add(it.q); out.push(build(it));
    }
    return out;
  }

  /* ---------- UI ---------- */
  const css = document.createElement('style');
  css.textContent = `
  #mtBack{position:fixed;inset:0;z-index:10000;background:rgba(4,8,16,.88);display:none;align-items:center;justify-content:center;touch-action:manipulation;-webkit-user-select:none;user-select:none}
  #mtBack.open{display:flex}
  #mtBox{position:relative;width:min(640px,96vw);max-height:96vh;overflow:auto;background:linear-gradient(#142236,#0d1622);border:2px solid #e3c677;border-radius:16px;padding:18px 20px 16px;color:#f4ecd6;font-family:Georgia,serif;box-shadow:0 0 40px rgba(120,220,255,.25)}
  #mtX{position:absolute;top:8px;right:10px;width:34px;height:34px;border-radius:50%;border:1.5px solid #5d6b80;background:#1b2738;color:#f4ecd6;font-size:16px;cursor:pointer}
  #mtBox h2{margin:0 36px 4px 0;font-size:clamp(18px,4.2vw,24px);letter-spacing:.08em;color:#e3c677}
  #mtBox p{margin:4px 0 10px;color:#c4d2e2;font-size:clamp(13px,3.2vw,15px);line-height:1.4}
  .mtCards{display:grid;gap:9px;margin:10px 0}
  .mtCard{display:block;width:100%;text-align:left;padding:11px 14px;border-radius:12px;border:1.5px solid #5d6b80;background:#1b2738;color:#f4ecd6;font-family:inherit;cursor:pointer}
  .mtCard b{display:block;font-size:clamp(16px,4vw,19px);color:#ffe9a8}
  .mtCard span{font-size:clamp(12px,3vw,14px);color:#b7c6d8}
  .mtCard.last{border-color:#e3c677;background:#2e2a17}
  .mtTop{display:flex;justify-content:space-between;font-size:clamp(12px,3vw,14px);color:#9fc3d8;margin-right:36px}
  .mtBar{height:8px;border-radius:5px;background:#0a111b;border:1px solid #33465c;margin:7px 0 12px;overflow:hidden}
  .mtBar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4cc9ff,#fff2b0);transition:width .35s}
  .mtQ{font-size:clamp(20px,5.2vw,30px);line-height:1.3;margin:6px 0 14px;min-height:2.4em;color:#fff}
  .mtOpts{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .mtOpt{padding:clamp(10px,2.6vw,16px) 8px;border-radius:12px;border:2px solid #5d6b80;background:#1b2738;color:#f4ecd6;font:600 clamp(17px,4.4vw,24px) Georgia,serif;cursor:pointer;min-height:56px}
  .mtOpt.good{border-color:#59d27a;background:#1d4a2c}
  .mtOpt.bad{border-color:#e05a5a;background:#4a1d1d}
  .mtOpt[disabled]{cursor:default}
  .mtFb{min-height:1.5em;margin-top:10px;font-size:clamp(14px,3.6vw,17px)}
  .mtBig{font-size:clamp(34px,10vw,56px);text-align:center;margin:6px 0}
  .mtRow{display:flex;gap:9px;margin-top:12px;flex-wrap:wrap}
  .mtRow button{flex:1;min-width:120px;padding:11px 8px;border-radius:11px;border:1.5px solid #e3c677;background:#3a3016;color:#ffe9a8;font:600 15px Georgia,serif;cursor:pointer}
  .mtRow button.alt{border-color:#5d6b80;background:#1b2738;color:#f4ecd6}`;
  document.head.appendChild(css);
  const back = document.createElement('div'); back.id = 'mtBack';
  back.innerHTML = '<div id="mtBox"><button id="mtX" aria-label="Close">✕</button><div id="mtScreen"></div></div>';
  document.body.appendChild(back);
  const scr = back.querySelector('#mtScreen');

  let isOpen = false, passed = false, level = 1, qs = [], idx = 0, score = 0, locked = false, timer = 0;
  try { level = clamp(parseInt(localStorage.getItem('aetheria_math_level'), 10) || 1, 1, 3); } catch (e) { /* ignore */ }
  const lastLevel = level;

  function showMenu(intro) {
    clearTimeout(timer);
    scr.innerHTML = `<h2>THE NUMBER TRIALS</h2>
      <p>${intro ? 'The Aether Crystal is awake – and it has questions for you!' : 'The crystal hums, waiting for your answers.'}
      Choose your level. Answer <b>${Q_COUNT}</b> questions and get <b>${PASS_MARK}</b> right to pass. Passing restores your HP and MP.</p>
      <div class="mtCards">${[1, 2, 3].map(l => `<button class="mtCard${l === lastLevel ? ' last' : ''}" data-lv="${l}"><b>${LEVELS[l].name} · ${LEVELS[l].cls}${l === lastLevel ? '  ★ last played' : ''}</b><span>${LEVELS[l].blurb}</span></button>`).join('')}</div>`;
  }
  function startTrial(l) {
    level = l; try { localStorage.setItem('aetheria_math_level', String(l)); } catch (e) { /* ignore */ }
    qs = makeSet(l); idx = 0; score = 0; showQuestion();
  }
  function showQuestion() {
    locked = false; const it = qs[idx];
    scr.innerHTML = `<div class="mtTop"><span>${LEVELS[level].name} · ${LEVELS[level].cls}</span><span>Question ${idx + 1} / ${qs.length} &nbsp;·&nbsp; ✔ ${score}</span></div>
      <div class="mtBar"><i style="width:${(idx / qs.length) * 100}%"></i></div>
      <div class="mtQ">${it.q}</div>
      <div class="mtOpts">${it.choices.map((c, i) => `<button class="mtOpt" data-i="${i}">${c}</button>`).join('')}</div>
      <div class="mtFb"></div>`;
  }
  function answer(i) {
    if (locked) return; locked = true;
    const it = qs[idx], btns = [...scr.querySelectorAll('.mtOpt')], ok = it.choices[i] === it.a;
    btns.forEach((b, k) => { b.disabled = true; if (it.choices[k] === it.a) b.classList.add('good'); else if (k === i) b.classList.add('bad'); });
    if (ok) score++;
    scr.querySelector('.mtFb').innerHTML = ok ? '<span style="color:#7be59a">✔ Correct! The crystal glows brighter.</span>' : `<span style="color:#ff8f8f">✘ Not quite. The answer is <b>${it.a}</b>.</span>`;
    scr.querySelector('.mtBar i').style.width = ((idx + 1) / qs.length) * 100 + '%';
    try { if (ok && hall.light) hall.light.intensity = 60 + 5 * score; } catch (e) { /* ignore */ }
    timer = setTimeout(() => { idx++; if (idx >= qs.length) showResult(); else showQuestion(); }, ok ? 1100 : 2100);
  }
  function showResult() {
    const pass = score >= PASS_MARK, stars = score >= 9 ? 3 : score >= 8 ? 2 : score >= PASS_MARK ? 1 : 0;
    if (pass) {
      passed = true; combat.hp = combat.maxHp; combat.mp = combat.maxMp; questTimer = 0;
      toast('Level 2 complete! The crystal restores your strength.', 4500);
    }
    scr.innerHTML = `<h2>${pass ? 'TRIAL PASSED!' : 'TRIAL NOT PASSED'}</h2>
      <div class="mtBig">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <p style="text-align:center;font-size:clamp(18px,5vw,26px);color:#fff">You scored ${score} / ${qs.length}</p>
      <p style="text-align:center">${pass ? (score === qs.length ? 'Perfect! The crystal blazes with light.' : 'The crystal shines brighter. Well done, hero!') : `You need ${PASS_MARK} to pass. The crystal flickers... try again!`}</p>
      <div class="mtRow"><button data-act="again">Play again</button><button class="alt" data-act="menu">Change level</button><button class="alt" data-act="close">Close</button></div>`;
  }
  function open(intro) { isOpen = true; back.classList.add('open'); showMenu(intro); }
  function close() { isOpen = false; clearTimeout(timer); back.classList.remove('open'); }

  back.addEventListener('pointerdown', (e) => e.stopPropagation());
  back.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  back.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'mtX') close();
    else if (t.dataset.lv) startTrial(+t.dataset.lv);
    else if (t.dataset.i !== undefined) answer(+t.dataset.i);
    else if (t.dataset.act === 'again') startTrial(level);
    else if (t.dataset.act === 'menu') showMenu(false);
    else if (t.dataset.act === 'close') close();
  });
  // while the quiz is open, keys go to the quiz only (1-4 answer, Esc closes) - never to the game
  window.addEventListener('keydown', (e) => {
    if (!isOpen) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.code === 'Escape') { close(); return; }
    const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (m && scr.querySelector('.mtOpt')) answer(+m[1] - 1);
  }, true);

  return { open, close, setPassed(v) { passed = !!v; }, get passed() { return passed; }, get isOpen() { return isOpen; } };
})();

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
  { id: 'hunt', title: 'Clear the Ruins', sub: () => `Defeat the monsters near the road (${Math.min(5, combat.kills)}/5)`, target: () => nearestEnemy(1e9), done: () => combat.kills >= 5 },
  { id: 'castle', title: 'Reach Aetheria Castle', sub: 'Follow the old road east to the castle gate', target: () => CASTLE_GATE, done: (d) => !inside && d < 8 },
  { id: 'enter', title: 'Enter the castle', sub: 'Stand at the gate and press the button', target: () => CASTLE_GATE, done: () => inside },
  { id: 'altar', title: 'Awaken the Aether Crystal', sub: 'Place the shards on the altar in the great hall', target: () => ALTAR, done: () => hall.awakened },
  { id: 'trial', title: 'Level 2: The Number Trials', sub: 'Answer the awakened crystal\'s questions (7 of 10 to pass)', target: () => ALTAR, done: () => MathTrial.passed }
];
const missionList = () => castleLoaded ? MISSIONS : MISSIONS.slice(0, 3);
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
    $('qTitle').textContent = castleLoaded ? 'Level 2 complete' : 'Chapter 1 complete';
    $('qSub').textContent = castleLoaded ? 'The crystal is pleased with your wisdom. More realms are coming.' : 'All shards found. More realms are coming.';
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
  if (on) { hemi.color.set(0xffe6c0); hemi.groundColor.set(0x6a5744); hemi.intensity = 1.5; sun.intensity = 1.0; scene.fog.color.set(0x16110d); scene.fog.near = 20; scene.fog.far = 70; }
  else { hemi.color.setHex(BASE_LIGHT.hc); hemi.groundColor.setHex(BASE_LIGHT.hg); hemi.intensity = BASE_LIGHT.hi; sun.intensity = BASE_LIGHT.si; scene.fog.color.setHex(BASE_LIGHT.fc); scene.fog.near = BASE_LIGHT.fn; scene.fog.far = Q.fog; }
}
function teleport(x, z, face, yaw) {
  player.pos.set(x, groundAt(x, z), z); player.vy = 0; player.onGround = true; vel.set(0, 0);
  player.face = face; camYaw = yaw; camPitch = .28; camFocus.set(x, player.pos.y + 1.55, z);
  playerGroup.position.copy(player.pos);
}
function startInterior() {   // runs while the screen is black: the player appears on the porch outside the great doors
  setInterior(true); teleport(IN.x, IN.z + 27.5, Math.PI, 0); doors.open = doors.target = 0;
  cine.phase = 'inWait'; cine.t = 0;
}
function enterCastle() {
  if (cine.lock) return;
  cine.lock = true; cine.t = 0; cine.guard = 0;
  if (exDoor.ready && castleRamp) {          // walk up to the real door, it opens, you walk in
    cine.phase = 'exWalk';
    script.active = true; script.tx = exDoor.stepX; script.tz = exDoor.stepZ; script.speed = 3.4;
    script.done = () => { cine.phase = 'exOpen'; cine.t = 0; exDoor.target = 1; };
  } else { cine.phase = 'exWait'; fadeTo(() => startInterior()); }
}
function leaveCastle() { if (cine.lock) return; cine.lock = true; cine.phase = 'outOpen'; cine.t = 0; cine.guard = 0; doors.target = 1; }
function finishLeave() {
  setInterior(false); cine.lock = false; cine.phase = ''; script.active = false; script.done = null; doors.open = doors.target = 0;
  if (exDoor.ready) { exDoor.open = exDoor.target = 1; teleport(exDoor.stepX, exDoor.stepZ + 2.4, 0, Math.PI); }
  else teleport(CASTLE_GATE.x, CASTLE_GATE.z + 2.5, 0, Math.PI);
}
function updateCine(dt) {
  if (!cine.lock) return;
  cine.t += dt; cine.guard += dt;
  switch (cine.phase) {
    case 'exOpen':
      if (exDoor.open > .8) { cine.phase = 'exWalk2'; script.active = true; script.tx = exDoor.doorX; script.tz = exDoor.inZ; script.speed = 2.8; script.done = () => { cine.phase = 'exFade'; }; }
      break;
    case 'exFade': cine.phase = 'exWait'; fadeTo(() => startInterior()); break;
    case 'inWait': if (cine.t > .7) { doors.target = 1; cine.phase = 'inOpen'; } break;
    case 'inOpen':
      if (doors.open > .85) { cine.phase = 'inWalk'; script.active = true; script.tx = IN.x; script.tz = IN.z + 17.5; script.speed = 3.4; script.done = () => { cine.phase = 'inClose'; cine.t = 0; }; }
      break;
    case 'inClose': doors.target = 0; if (cine.t > .4) { cine.lock = false; cine.phase = ''; } break;
    case 'outOpen':
      if (doors.open > .85) { cine.phase = 'outWalk'; script.active = true; script.tx = IN.x; script.tz = IN.z + 26; script.speed = 3.2; script.done = () => { cine.phase = 'outFade'; }; }
      break;
    case 'outFade': cine.phase = 'outWait'; fadeTo(() => finishLeave()); break;
  }
  if (cine.guard > 16) { script.active = false; script.done = null; cine.lock = false; cine.phase = ''; }   // safety net
}
function tryEnter() {
  if (mIdx < MISSIONS.findIndex(m => m.id === 'enter')) toast('The castle gate is sealed. Finish your current mission first.', 3500);
  else enterCastle();
}
function useAltar() {
  if (hall.awakened) { MathTrial.open(false); return; }
  if (shardCount < SHARDS_NEEDED) { toast(`The crystal is dim. It needs ${SHARDS_NEEDED} Aether Shards (${shardCount}/${SHARDS_NEEDED}).`, 3500); return; }
  hall.awakened = true;
  hall.crystal.material.color.set(0xfff2b0); hall.crystal.scale.setScalar(1.3);
  hall.beam.visible = true; hall.light.intensity = 60; hall.orbit.forEach(m => { m.visible = true; });
  toast('The Aether Crystal awakens!', 4500); questTimer = 0;
  setTimeout(() => MathTrial.open(true), 3000);   // Level 2 begins
}
function currentAction() {
  if (transitioning || cine.lock || !started) return null;
  const px = player.pos.x, pz = player.pos.z;
  if (!inside) {
    if (castleLoaded && Math.hypot(px - CASTLE_GATE.x, pz - CASTLE_GATE.z) < (exDoor.ready ? 6 : 10)) return { label: 'Enter castle', run: tryEnter };
  } else {
    if (Math.hypot(px - ALTAR.x, pz - ALTAR.z) < 4) return { label: hall.awakened ? (MathTrial.passed ? 'Replay Number Trial' : 'Begin Number Trial') : (shardCount >= SHARDS_NEEDED ? 'Place Aether Shards' : 'Examine crystal'), run: useAltar };
    if (Math.hypot(px - DOOR.x, pz - DOOR.z) < 4.5) return { label: 'Leave castle', run: leaveCastle };
  }
  return null;
}
let lastActionLabel = '';
$('bAct').addEventListener('pointerdown', (e) => { e.preventDefault(); const a = currentAction(); if (a) a.run(); });
window.addEventListener('keydown', (e) => { if (e.code === 'KeyE' || e.code === 'Enter') { const a = currentAction(); if (a) a.run(); } });

function updateWorld(dt) {
  updateCine(dt); animDoor(doors, dt); animDoor(exDoor, dt);
  if (exDoor.ready && exDoor.target === 1 && !inside && !cine.lock && Math.hypot(player.pos.x - exDoor.stepX, player.pos.z - exDoor.stepZ) > 9) exDoor.target = 0;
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
   COMBAT
   ===================================================================== */
const ENEMY_TYPES = {
  crystal: { name: 'Crystal Beast', hp: 60, dmg: 9, speed: 3.4, aggro: 13, scale: 1.0, color: '#4cc9ff', body: 0x3f4d63, dark: 0x2a3445, glow: 0x4cc9ff },
  stag:    { name: 'Moss Stag',     hp: 95, dmg: 12, speed: 3.0, aggro: 13, scale: 1.3, color: '#7dff6a', body: 0x6f7f46, dark: 0x4a5530, glow: 0x7dff6a },
  fox:     { name: 'Ember Fox',     hp: 45, dmg: 8, speed: 4.8, aggro: 15, scale: .85, color: '#ffa43a', body: 0xd7692a, dark: 0x8a3d1c, glow: 0xffa43a }
};
const combat = {
  hp: 100, maxHp: 100, mp: 100, maxMp: 100, kills: 0, dead: false,
  comboStep: -1, comboTimer: 0, atkT: -1, atkDur: .4, atkHit: false,
  skillT: -1, skillHit: false, skillCd: 0, dodgeT: -1, dodgeCd: 0,
  invuln: 0, lx: 0, lz: 0, ctrl: 1, faceLock: 0, shake: 0, sinceHurt: 99
};
let atkReq = 0, skillReq = 0, dodgeReq = 0, mpWarn = 0;

/* ----- level & XP: you start at Lv.1 and grow by defeating monsters ----- */
const prog = { level: 1, xp: 0 };
const xpNeed = (l) => Math.round(40 * Math.pow(l, 1.45));
const lvlMul = () => 1 + (prog.level - 1) * .09;   // damage bonus per level
let xpFill = null;
(function () { const st = document.createElement('style'); st.textContent = '.ebar .elv{font:700 10px Georgia,serif;color:#fff;text-shadow:0 1px 2px #000,0 0 4px #000;margin-left:2px}'; document.head.appendChild(st); })();
function refreshLevelUI() {
  const lv = $('lv');
  if (lv) lv.textContent = 'Lv.' + prog.level + '  ·  XP ' + prog.xp + '/' + xpNeed(prog.level);
  if (!xpFill) {
    const mp = $('mpFill'), bar = mp && mp.parentNode;
    if (bar && bar.parentNode) {
      const b = document.createElement('div'); b.className = 'bar xpbar'; b.style.cssText = 'height:5px;margin-top:3px';
      const i = document.createElement('i'); i.style.cssText = 'width:0;background:linear-gradient(#ffe38a,#e0a92f)'; b.appendChild(i);
      bar.parentNode.insertBefore(b, bar.nextSibling); xpFill = i;
    }
  }
  if (xpFill) xpFill.style.width = clamp(prog.xp / xpNeed(prog.level) * 100, 0, 100) + '%';
}
function applyLevelStats(heal) {
  const L = prog.level; combat.maxHp = 100 + (L - 1) * 14; combat.maxMp = 100 + (L - 1) * 8;
  if (heal) { combat.hp = combat.maxHp; combat.mp = combat.maxMp; } else { combat.hp = Math.min(combat.hp, combat.maxHp); combat.mp = Math.min(combat.mp, combat.maxMp); }
  refreshLevelUI();
}
function gainXP(e) {
  const amount = Math.round(({ crystal: 24, stag: 36, fox: 18 }[e.kind] || 20) * (1 + .3 * ((e.lvl || 1) - 1)));
  prog.xp += amount; floatText('+' + amount + ' XP', '#ffd86b', player.pos.x, player.pos.y + 2.4, player.pos.z);
  let up = false;
  while (prog.xp >= xpNeed(prog.level)) { prog.xp -= xpNeed(prog.level); prog.level++; up = true; }
  if (up) { applyLevelStats(true); toast('LEVEL UP!  You are now Lv.' + prog.level, 3500); ringFx(7, 0xffd86b); ringFx(5, 0xffffff, .12); combat.shake = .2; }
  else refreshLevelUI();
}
applyLevelStats(false);
const enemies = [];
const fxList = [];
const floats = [];
const _sv = new THREE.Vector3();
function toScreen(x, y, z) { _sv.set(x, y, z).project(camera); return { x: (_sv.x * .5 + .5) * window.innerWidth, y: (-_sv.y * .5 + .5) * window.innerHeight, vis: _sv.z > -1 && _sv.z < 1 }; }

// ----- placeholder monsters built from simple shapes (swap for GLB models later) -----
function makeCreature(kind) {
  const T = ENEMY_TYPES[kind];
  const g = new THREE.Group(), model = new THREE.Group(); g.add(model);
  const bodyMat = new THREE.MeshLambertMaterial({ color: T.body, flatShading: true });
  const darkMat = new THREE.MeshLambertMaterial({ color: T.dark, flatShading: true });
  const glowMat = new THREE.MeshBasicMaterial({ color: T.glow });
  const put = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = model) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); parent.add(o); return o; };
  const slim = kind === 'fox' ? .75 : 1;
  put(new THREE.IcosahedronGeometry(.6, 0).scale(.95 * slim, .8, 1.5), bodyMat, 0, .95, 0).castShadow = true;
  const head = new THREE.Group(); head.position.set(0, 1.12, .92); model.add(head);
  put(new THREE.BoxGeometry(.5 * slim, .45, .6), bodyMat, 0, 0, .1, 0, 0, 0, head);
  put(new THREE.BoxGeometry(.28, .2, .32), darkMat, 0, -.1, .48, 0, 0, 0, head);
  for (const sx of [-1, 1]) put(new THREE.BoxGeometry(.09, .09, .06), glowMat, sx * .16, .08, .42, 0, 0, 0, head);
  const legs = [];
  for (const [x, z] of [[-.3, .55], [.3, .55], [-.3, -.55], [.3, -.55]]) {
    const lg = new THREE.Group(); lg.position.set(x * slim, .75, z); model.add(lg);
    put(new THREE.BoxGeometry(.17, .75, .17), darkMat, 0, -.37, 0, 0, 0, 0, lg); legs.push(lg);
  }
  if (kind === 'crystal') {
    const cg = new THREE.OctahedronGeometry(.2, 0).scale(1, 2.6, 1);
    [[0, 1.55, .3, .2], [-.3, 1.45, -.1, -.4], [.3, 1.5, -.2, .35], [0, 1.5, -.6, -.15], [.15, 1.4, .7, .3]].forEach(([x, y, z, r]) => put(cg, glowMat, x, y, z, .2, 0, r));
    put(new THREE.OctahedronGeometry(.18, 0).scale(1, 1.8, 1), glowMat, 0, .42, .1, 0, 0, 0, head);
    put(new THREE.ConeGeometry(.12, .7, 5), darkMat, 0, .95, -1.05, -1.2, 0, 0);
  } else if (kind === 'stag') {
    const moss = new THREE.MeshLambertMaterial({ color: 0x5fae3a, flatShading: true });
    put(new THREE.IcosahedronGeometry(.5, 0).scale(1, .45, 1.3), moss, 0, 1.45, -.1);
    const antler = new THREE.CylinderGeometry(.035, .06, .9, 5), twig = new THREE.CylinderGeometry(.025, .04, .5, 4);
    const wood = new THREE.MeshLambertMaterial({ color: 0xb59c6a, flatShading: true });
    for (const sx of [-1, 1]) {
      put(antler, wood, sx * .22, .55, -.05, 0, 0, -sx * .45, head);
      put(twig, wood, sx * .45, .85, -.05, 0, 0, -sx * .9, head);
      put(twig, wood, sx * .3, .95, .1, .5, 0, -sx * .3, head);
    }
    put(new THREE.OctahedronGeometry(.14, 0).scale(1, 1.8, 1), glowMat, 0, .38, .25, 0, 0, 0, head);
  } else {
    const flame = new THREE.MeshBasicMaterial({ color: 0xffd23a });
    for (const [z, h] of [[.4, .5], [0, .6], [-.4, .5]]) put(new THREE.ConeGeometry(.12, h, 5), glowMat, 0, 1.3 + h / 2, z);
    put(new THREE.ConeGeometry(.28, 1.2, 6), bodyMat, 0, 1.0, -1.05, -1.1, 0, 0);
    put(new THREE.ConeGeometry(.2, .6, 5), flame, 0, 1.45, -1.6, -1.1, 0, 0);
    for (const sx of [-1, 1]) put(new THREE.ConeGeometry(.11, .4, 4), bodyMat, sx * .17, .38, -.05, 0, 0, 0, head);
  }
  g.scale.setScalar(T.scale);
  return { group: g, model, legs, head, flash: [bodyMat, darkMat], height: 1.9 * T.scale };
}
function tint(e, hex, amt) { for (const m of e.flash) { m.emissive.setHex(hex); m.emissiveIntensity = amt; } }

function spawnEnemy(kind, x, z, lvl = 1) {
  const T = ENEMY_TYPES[kind], m = makeCreature(kind);
  const e = Object.assign(m, { kind, T, lvl, hp: Math.round(T.hp * (1 + .22 * (lvl - 1))), maxHp: Math.round(T.hp * (1 + .22 * (lvl - 1))), homeX: x, homeZ: z, x, z, state: 'idle', st: 0, cd: 1, heading: rr(0, 6.28),
    wanderX: x, wanderZ: z, wanderT: rr(1, 4), phase: rr(0, 6), dead: false, deadT: 0, respawn: 0, hitFlash: 0, kbx: 0, kbz: 0, moving: 0 });
  m.group.position.set(x, groundAt(x, z), z); scene.add(m.group);
  const el = document.createElement('div'); el.className = 'ebar';
  el.innerHTML = '<span class="ico"></span><div class="track"><i></i></div><b class="elv">Lv.' + lvl + '</b>';
  el.querySelector('.ico').style.background = T.color; $('ebars').appendChild(el);
  e.el = el; e.fill = el.querySelector('i');
  enemies.push(e); return e;
}
const CAMPS = [{ t: .25, off: 9, lvl: 1, kinds: ['crystal', 'fox'] }, { t: .52, off: -9, lvl: 2, kinds: ['stag', 'crystal'] }, { t: .8, off: 8, lvl: 3, kinds: ['fox', 'stag'] }];
for (const camp of CAMPS) {
  const f = pathFrame(camp.t), cx = f.p.x + f.nx * camp.off, cz = f.p.z + f.nz * camp.off;
  camp.kinds.forEach((k, i) => spawnEnemy(k, cx + (i ? 3 : -3), cz + (i ? 1.5 : -1.5), camp.lvl));
}

// ----- use enemy.glb for every enemy (placeholder shapes stay if the file is missing) -----
let skelClone = (o) => o.clone(true);   // upgraded to SkeletonUtils.clone below if available
function applyEnemyGlb(e, gltf, fit) {
  while (e.model.children.length) e.model.remove(e.model.children[0]);   // drop placeholder shapes
  const root = skelClone(gltf.scene), flash = [];
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const own = (m) => {
      const c = m.clone(); if (c.emissive) flash.push(c);
      if ('envMapIntensity' in c) { c.envMap = getEnv(); c.envMapIntensity = 1.1; }   // metal needs an environment, otherwise it renders black
      if ('metalness' in c) { c.metalness = Math.min(c.metalness, .35); c.roughness = Math.max(c.roughness, .55); }
      if (c.color) c.color.multiplyScalar(1.45);
      if (c.emissive) {
        const rim = e.boss ? 'vec3(1.0,.62,.15)' : 'vec3(1.0,.22,.16)';
        c.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb += ' + rim + ' * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * .7;'); };
        c.customProgramCacheKey = () => 'rim' + rim;
      }
      c.needsUpdate = true; return c;
    };   // own copy so hit-flash is per enemy
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
  const wrap = new THREE.Group(); wrap.add(root); wrap.scale.setScalar(fit.s);
  wrap.position.set(-fit.ctr.x * fit.s, -fit.minY * fit.s, -fit.ctr.z * fit.s);
  const yaw = new THREE.Group(); yaw.rotation.y = ENEMY_YAW_OFFSET; yaw.add(wrap);
  e.model.add(yaw);
  e.legs = []; e.flash = flash; e.height = ENEMY_HEIGHT * e.T.scale;
  if (gltf.animations && gltf.animations.length) {
    const find = (re) => gltf.animations.find(c => re.test(c.name));
    const clips = { idle: find(/idle|stand|breath/i), walk: find(/walk|run|move/i), attack: find(/attack|hit|strike|bite|slash/i) };
    if (!clips.idle && !clips.walk) clips.walk = gltf.animations[0];
    if (!clips.idle) clips.idle = clips.walk;
    e.mixer = new THREE.AnimationMixer(root); e.acts = {};
    for (const k in clips) if (clips[k]) e.acts[k] = e.mixer.clipAction(clips[k]);
    e.curAct = null;
  }
}
// shrink big enemy textures so phones don't run out of graphics memory
function shrinkTextures(root, maxSize) {
  const done = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (!m) return;
      for (const k in m) {
        const t = m[k];
        if (!t || !t.isTexture || done.has(t) || !t.image) continue;
        done.add(t);
        const im = t.image, w = im.width || 0, h = im.height || 0;
        if (Math.max(w, h) <= maxSize) continue;
        try {
          const sc = maxSize / Math.max(w, h), c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * sc)); c.height = Math.max(1, Math.round(h * sc));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          if (im.close) im.close();
          t.image = c; t.needsUpdate = true;
        } catch (er) { console.warn('texture shrink failed', er); }
      }
    });
  });
}
function loadEnemyGlb() { new GLTFLoader().load(ENEMY_URL,
  (gltf) => {
    try {
      const root = gltf.scene; shrinkTextures(root, Q.tex); root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
      const fit = { s: ENEMY_HEIGHT / size.y, ctr, minY: box.min.y };
      for (const e of enemies) { try { if (!e.boss) applyEnemyGlb(e, gltf, fit); } catch (er) { console.warn('enemy swap failed', er); } }
    } catch (err) { console.error(err); }
  },
  undefined,
  (err) => console.warn('Enemy model not found at ' + ENEMY_URL + ', using placeholder monsters.', err)
); }
try { import('three/addons/utils/SkeletonUtils.js').then(m => { skelClone = (o) => m.clone(o); }).catch(() => {}).finally(loadEnemyGlb); }
catch (err) { loadEnemyGlb(); }
// plays the right enemy animation (idle / walk / attack) if enemy.glb has any
function updateEnemyAnims(dt) {
  for (const e of enemies) {
    if (!e.mixer) continue;
    const want = (e.state === 'windup' || e.state === 'recover') && e.acts.attack ? 'attack' : (e.moving > .6 && e.acts.walk ? 'walk' : 'idle');
    const next = e.acts[want] || e.acts.idle;
    if (next && e.curAct !== next) { next.reset().fadeIn(.18).play(); if (e.curAct) e.curAct.fadeOut(.18); e.curAct = next; }
    if (e.dead) continue;
    e.mixer.update(dt);
  }
}

function nearestEnemy(range) {
  let best = null, bd = range;
  for (const e of enemies) { if (e.dead) continue; const d = Math.hypot(e.x - player.pos.x, e.z - player.pos.z); if (d < bd) { bd = d; best = e; } }
  return best;
}

// ----- effects -----
const slashGeo = new THREE.TorusGeometry(1.7, .09, 4, 28, Math.PI * .85).rotateZ(-Math.PI * .425).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
function addMat(color, op = .9) { return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); }
function slashFx(step, extraYaw = 0) {
  const mat = addMat(step === 2 ? 0xbfffe8 : 0x7dffd0), m = new THREE.Mesh(slashGeo, mat);
  m.position.set(player.pos.x, player.pos.y + 1.1, player.pos.z);
  const dir = step % 2 ? -1 : 1, base = player.face + extraYaw;
  scene.add(m);
  fxList.push({ mesh: m, life: .28, t: 0, update: (k) => { m.rotation.y = base + dir * (.9 - 1.8 * k); m.scale.setScalar(.9 + .35 * k); mat.opacity = .9 * (1 - k); } });
}
function ringFx(radius, color, delay = 0) {
  const mat = addMat(color, .8), m = new THREE.Mesh(new THREE.RingGeometry(.85, 1.1, 48).rotateX(-Math.PI / 2), mat);
  m.position.set(player.pos.x, player.pos.y + .2, player.pos.z); m.visible = false; scene.add(m);
  fxList.push({ mesh: m, life: .5, t: -delay, update: (k) => { m.visible = true; m.scale.setScalar(.5 + (radius - .5) * k); mat.opacity = .8 * (1 - k); } });
}
function sparkFx(x, y, z, color = 0xffffff) {
  const mat = new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), sp = new THREE.Sprite(mat);
  sp.position.set(x, y, z); scene.add(sp);
  fxList.push({ mesh: sp, life: .25, t: 0, update: (k) => { sp.scale.setScalar(.4 + k * 1.4); mat.opacity = 1 - k; } });
}
function updateFx(dt) {
  for (let i = fxList.length - 1; i >= 0; i--) {
    const f = fxList[i]; f.t += dt;
    if (f.t < 0) continue;
    const k = f.t / f.life;
    if (k >= 1) { scene.remove(f.mesh); if (f.mesh.material) f.mesh.material.dispose(); fxList.splice(i, 1); } else f.update(k);
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt; f.y += dt * 1.3;
    if (f.t > .9) { f.el.remove(); floats.splice(i, 1); continue; }
    const sc = toScreen(f.x, f.y, f.z);
    f.el.style.display = sc.vis ? 'block' : 'none';
    f.el.style.transform = `translate(${sc.x}px,${sc.y}px) translate(-50%,-50%)`; f.el.style.opacity = 1 - f.t / .9;
  }
}
function floatText(txt, color, x, y, z) {
  const el = document.createElement('div'); el.className = 'dmg'; el.textContent = txt; el.style.color = color; $('dmgs').appendChild(el);
  floats.push({ el, x: x + (Math.random() - .5) * .5, y, z, t: 0 });
}

// ----- damage -----
function damageEnemy(e, dmg, fx, fz, kb) {
  if (e.dead) return;
  e.hp -= dmg; e.hitFlash = .14;
  const dx = e.x - fx, dz = e.z - fz, l = Math.hypot(dx, dz) || 1;
  e.kbx += dx / l * kb; e.kbz += dz / l * kb;
  if (e.state === 'idle' || e.state === 'return') e.state = 'chase';
  if (e.state !== 'windup' || dmg >= 25) { e.state = 'hurt'; e.st = .22; }
  floatText(dmg, '#ffffff', e.x, groundAt(e.x, e.z) + e.height, e.z);
  sparkFx(e.x, groundAt(e.x, e.z) + e.height * .55, e.z, 0xfff1c0);
  combat.shake = Math.max(combat.shake, .12);
  if (e.hp <= 0) {
    e.dead = true; e.deadT = 0; e.respawn = 25; combat.kills++; combat.mp = Math.min(combat.maxMp, combat.mp + 12); questTimer = 0; gainXP(e);
    e.el.style.display = 'none';
  }
}
function hurtPlayer(dmg, fx, fz) {
  if (combat.invuln > 0 || combat.dead || inside) return;
  combat.hp -= dmg; combat.invuln = .5; combat.sinceHurt = 0;
  const dx = player.pos.x - fx, dz = player.pos.z - fz, l = Math.hypot(dx, dz) || 1;
  combat.lx += dx / l * 7; combat.lz += dz / l * 7; combat.shake = Math.max(combat.shake, .28);
  const h = $('hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on');
  floatText('-' + dmg, '#ff6b5a', player.pos.x, player.pos.y + 2, player.pos.z);
  if (combat.hp <= 0) playerDie();
}
function playerDie() {
  combat.dead = true; combat.atkT = combat.skillT = combat.dodgeT = -1; toast('You were defeated.', 2600);
  fadeTo(() => {
    combat.hp = combat.maxHp; combat.mp = combat.maxMp; combat.dead = false; combat.invuln = 1.2; combat.lx = combat.lz = 0;
    const atCastle = mIdx > MISSIONS.findIndex(m => m.id === 'castle');
    if (atCastle) teleport(CASTLE_GATE.x, CASTLE_GATE.z + 2.5, 0, Math.PI); else teleport(START.x, START.z - 3, Math.PI, 0);
    for (const e of enemies) if (!e.dead && e.state !== 'idle') e.state = 'return';
  });
}

// ----- player actions -----
function startAttack() {
  playPunch();
  const c = combat;
  c.comboStep = c.comboTimer > 0 ? (c.comboStep + 1) % 3 : 0; c.comboTimer = .95;
  c.atkDur = [.36, .36, .55][c.comboStep]; c.atkT = 0; c.atkHit = false; c.faceLock = .3;
  const tgt = nearestEnemy(6.5);
  if (tgt) player.face = Math.atan2(tgt.x - player.pos.x, tgt.z - player.pos.z);
  const imp = [5, 5, 8][c.comboStep];
  c.lx += Math.sin(player.face) * imp; c.lz += Math.cos(player.face) * imp;
}
function doAttackHit() {
  const c = combat, step = c.comboStep, range = step === 2 ? 3.6 : 3.0, half = step === 2 ? 3.2 : 1.25, base = [12, 14, 22][step] * lvlMul();
  slashFx(step); if (step === 2) slashFx(step, Math.PI);
  let hit = false;
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = e.x - player.pos.x, dz = e.z - player.pos.z, d = Math.hypot(dx, dz);
    if (d > range + e.T.scale * .5) continue;
    if (Math.abs(angDiff(player.face, Math.atan2(dx, dz))) > half) continue;
    hit = true; damageEnemy(e, Math.round(base * (.9 + Math.random() * .2)), player.pos.x, player.pos.z, step === 2 ? 7 : 4);
  }
  if (hit) c.shake = Math.max(c.shake, .1);
}
function startSkill() {
  const c = combat; c.mp -= 30; c.skillCd = 6; c.skillT = 0; c.skillHit = false; c.faceLock = .7;
  const tgt = nearestEnemy(8); if (tgt) player.face = Math.atan2(tgt.x - player.pos.x, tgt.z - player.pos.z);
}
function doSkillHit() {
  ringFx(8, 0x7fe9ff); ringFx(6, 0xbfffe8, .12); combat.shake = .3;
  for (const e of enemies) {
    if (e.dead || Math.hypot(e.x - player.pos.x, e.z - player.pos.z) > 7.5) continue;
    damageEnemy(e, Math.round(38 * lvlMul() * (.9 + Math.random() * .2)), player.pos.x, player.pos.z, 9);
  }
}
function startDodge() {
  const c = combat, dx = moveMag > .1 ? moveDirX : Math.sin(player.face), dz = moveMag > .1 ? moveDirZ : Math.cos(player.face);
  c.dodgeT = 0; c.dodgeCd = 1.1; c.invuln = .45; c.lx = dx * 15; c.lz = dz * 15; player.face = Math.atan2(dx, dz); c.faceLock = .4;
}

function updateCombat(dt) {
  const c = combat;
  atkReq = Math.max(0, atkReq - dt); skillReq = Math.max(0, skillReq - dt); dodgeReq = Math.max(0, dodgeReq - dt); mpWarn -= dt;
  c.comboTimer -= dt; c.invuln -= dt; c.skillCd -= dt; c.dodgeCd -= dt; c.faceLock -= dt; c.sinceHurt += dt;
  c.shake *= Math.exp(-dt * 9);
  const busy = c.dead || transitioning;
  c.mp = Math.min(c.maxMp, c.mp + 5 * dt);
  if (c.sinceHurt > 6 && !c.dead) c.hp = Math.min(c.maxHp, c.hp + 2 * dt);
  const decay = Math.exp(-dt * (c.dodgeT >= 0 ? 4 : 9)); c.lx *= decay; c.lz *= decay;

  if (!busy && dodgeReq > 0 && c.dodgeCd <= 0 && c.dodgeT < 0 && c.skillT < 0) { dodgeReq = 0; startDodge(); }
  if (c.dodgeT >= 0) { c.dodgeT += dt; if (c.dodgeT >= .4) c.dodgeT = -1; }

  if (!busy && skillReq > 0 && c.skillT < 0 && c.dodgeT < 0 && c.skillCd <= 0) {
    if (c.mp >= 30) { skillReq = 0; startSkill(); }
    else { skillReq = 0; if (mpWarn <= 0) { mpWarn = 1.5; toast('Not enough MP for the skill.', 1400); } }
  }
  if (c.skillT >= 0) { c.skillT += dt; if (!c.skillHit && c.skillT >= .28) { c.skillHit = true; doSkillHit(); } if (c.skillT >= .7) c.skillT = -1; }

  if (!busy && atkReq > 0 && c.dodgeT < 0 && c.skillT < 0 && (c.atkT < 0 || c.atkT > c.atkDur * .6)) { atkReq = 0; startAttack(); }
  if (c.atkT >= 0) { c.atkT += dt; if (!c.atkHit && c.atkT >= c.atkDur * .4) { c.atkHit = true; doAttackHit(); } if (c.atkT >= c.atkDur) c.atkT = -1; }

  c.ctrl = c.dead ? 0 : c.dodgeT >= 0 ? 0 : (c.atkT >= 0 || c.skillT >= 0) ? .35 : 1;

  // body pose (there is only a walk animation, so attacks are shown with lean / spin)
  let lean = 0, twist = 0;
  if (c.dodgeT >= 0) lean = .85 * Math.sin(Math.PI * c.dodgeT / .4);
  else if (c.skillT >= 0) lean = -.35 * Math.sin(Math.PI * Math.min(1, c.skillT / .7 * 1.4));
  else if (c.atkT >= 0) {
    const p = clamp(c.atkT / c.atkDur, 0, 1); lean = .38 * Math.sin(Math.PI * p);
    twist = c.comboStep === 2 ? p * Math.PI * 2 : (c.comboStep % 2 ? 1 : -1) * .7 * Math.sin(Math.PI * p);
  }
  if (c.dead) lean = 1.2;
  playerPivot.rotation.set(lean, MODEL_YAW_OFFSET + twist, 0);
}

// ----- enemies -----
const _tmp = { x: 0, z: 0 };
function updateEnemies(dt) {
  const px = player.pos.x, pz = player.pos.z, t = performance.now() / 1000;
  for (const e of enemies) {
    if (e.dead) {
      e.deadT += dt; const k = clamp(e.deadT / .8, 0, 1);
      e.model.rotation.z = k * 1.4; e.group.scale.setScalar(e.T.scale * (1 - k * .95)); if (k >= 1) e.group.visible = false;
      e.respawn -= dt;
      if (e.respawn <= 0) {
        e.dead = false; e.hp = e.maxHp; e.x = e.homeX; e.z = e.homeZ; e.state = 'idle'; e.cd = 1; e.kbx = e.kbz = 0;
        e.group.visible = true; e.group.scale.setScalar(e.T.scale); e.model.rotation.set(0, 0, 0); e.el.style.display = 'flex'; tint(e, 0, 0);
      }
      e.group.position.set(e.x, groundAt(e.x, e.z), e.z);
      continue;
    }
    const dP = (inside || combat.dead) ? 1e9 : Math.hypot(px - e.x, pz - e.z), dH = Math.hypot(e.homeX - e.x, e.homeZ - e.z);
    const ox = e.x, oz = e.z;
    e.cd -= dt; e.hitFlash = Math.max(0, e.hitFlash - dt);
    if (Math.abs(e.kbx) + Math.abs(e.kbz) > .05) { e.x += e.kbx * dt; e.z += e.kbz * dt; const d = Math.exp(-dt * 7); e.kbx *= d; e.kbz *= d; }
    let tx = null, tz = null, spd = 0;
    switch (e.state) {
      case 'idle':
        if (dP < e.T.aggro) { e.state = 'chase'; break; }
        e.wanderT -= dt;
        if (e.wanderT <= 0) { const a = rr(0, 6.28), r = rr(1, 5); e.wanderX = e.homeX + Math.cos(a) * r; e.wanderZ = e.homeZ + Math.sin(a) * r; e.wanderT = rr(2.5, 6); }
        if (Math.hypot(e.wanderX - e.x, e.wanderZ - e.z) > .6) { tx = e.wanderX; tz = e.wanderZ; spd = e.T.speed * .35; }
        break;
      case 'chase':
        if (dP > e.T.aggro * 2 || dH > 34) { e.state = 'return'; break; }
        if (dP < 2.4 && e.cd <= 0) { e.state = 'windup'; e.st = .55; break; }
        if (dP > 1.8) { tx = px; tz = pz; spd = e.T.speed; }
        break;
      case 'windup':
        e.st -= dt; e.heading += angDiff(e.heading, Math.atan2(px - e.x, pz - e.z)) * Math.min(1, dt * 10);
        if (e.st <= 0) {
          if (dP < 3.1) hurtPlayer(Math.round(e.T.dmg * (1 + .14 * ((e.lvl || 1) - 1))), e.x, e.z);
          const l = dP || 1; e.kbx += (px - e.x) / l * 6; e.kbz += (pz - e.z) / l * 6;
          e.state = 'recover'; e.st = .55; e.cd = 1.3;
        }
        break;
      case 'recover': e.st -= dt; if (e.st <= 0) e.state = dP < e.T.aggro * 2 ? 'chase' : 'return'; break;
      case 'hurt': e.st -= dt; if (e.st <= 0) e.state = 'chase'; break;
      case 'return':
        if (dH < 1.2) { e.state = 'idle'; break; }
        tx = e.homeX; tz = e.homeZ; spd = e.T.speed * 1.2; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .2 * dt);
        if (dP < e.T.aggro * .6 && dH < 20) e.state = 'chase';
        break;
    }
    if (tx !== null) {
      const dx = tx - e.x, dz = tz - e.z, l = Math.hypot(dx, dz) || 1;
      e.x += dx / l * spd * dt; e.z += dz / l * spd * dt;
      e.heading += angDiff(e.heading, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
    }
    e.moving = Math.hypot(e.x - ox, e.z - oz) / Math.max(dt, 1e-4);
    // keep out of walls / trees / water, and out of the player's body
    _tmp.x = e.x; _tmp.z = e.z; collide(_tmp); e.x = _tmp.x; e.z = _tmp.z;
    if (groundAt(e.x, e.z) < -.6) { e.x = ox; e.z = oz; }
    if (!combat.dead && !inside) {
      const sx = e.x - px, sz = e.z - pz, sd = Math.hypot(sx, sz);
      if (sd < 1.0 && sd > 1e-4) { e.x = px + sx / sd * 1.0; e.z = pz + sz / sd * 1.0; }
    }
    e.group.position.set(e.x, groundAt(e.x, e.z), e.z); e.group.rotation.y = e.heading;

    // procedural animation
    e.phase += dt * (e.moving * 2.2 + 1.2);
    const swing = Math.min(1, e.moving * .35) * .8;
    e.legs.forEach((lg, i) => { lg.rotation.x = Math.sin(e.phase + (i === 1 || i === 2 ? Math.PI : 0)) * swing; });
    e.model.position.y = Math.abs(Math.sin(e.phase)) * .06 * Math.min(1, e.moving * .3);
    let rx = 0;
    if (e.state === 'windup') rx = -.4 * clamp(1 - e.st / .55, 0, 1);
    else if (e.state === 'recover') rx = .3 * clamp(e.st / .55, 0, 1);
    else if (e.state === 'hurt') rx = -.2;
    e.model.rotation.x = rx;
    if (e.state === 'windup') tint(e, 0xff2200, .55 + .45 * Math.sin(t * 30));
    else if (e.hitFlash > 0) tint(e, 0xffffff, .9 * e.hitFlash / .14);
    else tint(e, 0x000000, 0);
  }
}

// ----- HUD for combat -----
let lastHp = -1, lastMp = -1, lastMaxHp = 0, lastMaxMp = 0;
function updateCombatUI() {
  const c = combat;
  const hp = Math.round(c.hp / c.maxHp * 100), mp = Math.round(c.mp / c.maxMp * 100);
  if (hp !== lastHp || lastMaxHp !== c.maxHp) { lastHp = hp; lastMaxHp = c.maxHp; $('hpFill').style.width = hp + '%'; $('hpFill').classList.toggle('low', hp < 30); const t = $('hpTxt'); if (t) t.textContent = Math.ceil(c.hp) + ' / ' + c.maxHp; }
  if (mp !== lastMp || lastMaxMp !== c.maxMp) { lastMp = mp; lastMaxMp = c.maxMp; $('mpFill').style.width = mp + '%'; const t = $('mpTxt'); if (t) t.textContent = Math.ceil(c.mp) + ' / ' + c.maxMp; }
  $('bSkl').style.setProperty('--cd', clamp(c.skillCd / 6, 0, 1));
  $('bDge').style.setProperty('--cd', clamp(c.dodgeCd / 1.1, 0, 1));
  for (const e of enemies) {
    if (e.dead || inside) { e.el.style.display = 'none'; continue; }
    const sc = toScreen(e.x, groundAt(e.x, e.z) + e.height + .35, e.z);
    const dist = Math.hypot(e.x - camera.position.x, e.z - camera.position.z);
    if (!sc.vis || dist > 45) { e.el.style.display = 'none'; continue; }
    e.el.style.display = 'flex';
    e.el.style.transform = `translate(${sc.x}px,${sc.y}px) translate(-50%,-50%)`;
    e.fill.style.width = Math.max(0, e.hp / e.maxHp * 100) + '%';
  }
}

// keyboard: J attack, K skill, L dodge
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'KeyJ') atkReq = .3; else if (e.code === 'KeyK') skillReq = .3; else if (e.code === 'KeyL') dodgeReq = .3;
  else if (e.code === 'KeyM') { paused ? closeMap() : openMap(); } else if (e.code === 'Escape' && paused) closeMap();
});

/* =====================================================================
   FULL-SCREEN MAP  (tap the minimap)
   ===================================================================== */
let paused = false;
const bigmap = $('bigmap'), bctx = bigmap.getContext('2d');
function sizeBigMap() {
  const css = Math.floor(Math.min(window.innerWidth * .92, window.innerHeight * .8)), dpr = Math.min(window.devicePixelRatio || 1, 2);
  bigmap.style.width = bigmap.style.height = css + 'px'; bigmap.width = bigmap.height = Math.round(css * dpr);
}
function openMap() {
  if (!started || transitioning) return;
  paused = true; stick.x = stick.y = 0; sprintBtn = false; for (const k in keys) keys[k] = false;
  sizeBigMap(); $('mapOverlay').classList.add('open'); drawBigMap();
}
function closeMap() { paused = false; $('mapOverlay').classList.remove('open'); }
$('mapWrap').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); openMap(); });
$('mapOverlay').addEventListener('pointerdown', (e) => { e.preventDefault(); closeMap(); });
window.addEventListener('resize', () => { if (paused) sizeBigMap(); });

function drawBigMap() {
  const S = bigmap.width, g = bctx;
  g.clearRect(0, 0, S, S); g.imageSmoothingEnabled = true;
  const font = Math.round(S * .03);
  const label = (txt, x, y) => {
    g.font = `bold ${font}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = font * .28; g.strokeStyle = 'rgba(10,16,26,.9)'; g.strokeText(txt, x, y); g.fillStyle = '#f4ecd6'; g.fillText(txt, x, y);
  };
  const diamond = (x, y, r, fill) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = fill; g.strokeStyle = '#3b2a00'; g.lineWidth = r * .25; g.fillRect(-r, -r, r * 2, r * 2); g.strokeRect(-r, -r, r * 2, r * 2); g.restore(); };
  const arrow = (x, y, r, rot) => {
    g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(0, r * .45); g.lineTo(-r, r); g.closePath();
    g.fillStyle = '#fff'; g.strokeStyle = '#2aa9c9'; g.lineWidth = r * .3; g.fill(); g.stroke(); g.restore();
  };
  const obj = getObjective();
  if (!inside) {
    const k = S / WORLD, X = (x) => (x + HALF) * k, Z = (z) => (z + HALF) * k;
    g.drawImage(mini.canvas, 0, 0, S, S);
    label('Start', X(START.x), Z(START.z) + font * 1.4);
    label('Observatory', X(OBS.x), Z(OBS.z) - font * 1.4);
    label('Aetheria Castle', X(CASTLE.x), Z(CASTLE.z) - 17 * k - font * .6);
    label('Lake', X(LAKE.x), Z(LAKE.z));
    g.fillStyle = '#7fe9ff'; g.strokeStyle = '#06222a'; g.lineWidth = S * .003;
    for (const sh of shards) { if (sh.taken) continue; g.beginPath(); g.arc(X(sh.x), Z(sh.z), S * .01, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = '#ff5a4a';
    for (const e of enemies) { if (e.dead) continue; g.beginPath(); g.arc(X(e.x), Z(e.z), S * .009, 0, 7); g.fill(); g.stroke(); }
    if (obj) diamond(X(obj.x), Z(obj.z), S * .014, '#ffd34d');
    arrow(X(player.pos.x), Z(player.pos.z), S * .017, player.face + Math.PI);
    g.fillStyle = 'rgba(10,16,26,.8)'; g.beginPath(); g.arc(S * .06, S * .06, font * .8, 0, 7); g.fill();
    g.fillStyle = '#e3c677'; g.font = `bold ${font}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', S * .06, S * .06 + 1);
  } else {
    g.fillStyle = '#14100c'; g.fillRect(0, 0, S, S);
    const k = S * .8 / 44, ox = S / 2 - IN.x * k, oz = S / 2 - IN.z * k, X = (x) => x * k + ox, Z = (z) => z * k + oz;
    g.fillStyle = '#4a4034'; g.fillRect(X(IN.x - 12), Z(IN.z - 22), 24 * k, 44 * k);
    g.fillStyle = '#7a1f2b'; g.fillRect(X(IN.x - 2.5), Z(IN.z - 20), 5 * k, 40 * k);
    g.fillStyle = '#9a9384'; for (const cl of interiorColliders) { g.beginPath(); g.arc(X(cl.x), Z(cl.z), k * .8, 0, 7); g.fill(); }
    g.fillStyle = '#7fe9ff'; g.beginPath(); g.arc(X(ALTAR.x), Z(ALTAR.z), k * 1.3, 0, 7); g.fill();
    g.fillStyle = '#dfeeff'; g.fillRect(X(DOOR.x - 3.5), Z(DOOR.z + .6), 7 * k, 1.2 * k);
    label('Aether Altar', X(ALTAR.x), Z(ALTAR.z) - k * 2.6); label('Gate', X(DOOR.x), Z(DOOR.z) - k * 2.2); label('Throne', X(IN.x), Z(IN.z - 20) + k * 3);
    if (obj) diamond(X(obj.x), Z(obj.z), S * .014, '#ffd34d');
    arrow(X(player.pos.x), Z(player.pos.z), S * .017, player.face + Math.PI);
  }
}

/* =====================================================================
   ATMOSPHERE  (grass wind, floating aether motes, butterflies)
   ===================================================================== */
const windU = { value: 0 };

// floating aether motes that drift around the player
const MOTE_N = 260, MOTE_R = 30;   // max; the active number comes from the graphics setting
const moteData = [];
const motePos = new Float32Array(MOTE_N * 3), moteGeo = new THREE.BufferGeometry();
for (let i = 0; i < MOTE_N; i++) moteData.push({ x: START.x + rr(-MOTE_R, MOTE_R), z: START.z + rr(-MOTE_R, MOTE_R), h: rr(.4, 5), sp: rr(.2, .6), ph: rr(0, 6.28), vx: rr(-.25, .25), vz: rr(-.25, .25) });
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ map: glowTex(), color: 0xbff4ff, size: .5, transparent: true, opacity: .8, depthWrite: false, blending: THREE.AdditiveBlending }));
motes.frustumCulled = false; scene.add(motes);

// butterflies
const BUTTERFLIES = [];
{
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); g.fillStyle = '#fff';
  for (const sx of [-1, 1]) {
    g.beginPath(); g.ellipse(32 + sx * 13, 24, 13, 18, sx * .5, 0, 7); g.fill();
    g.beginPath(); g.ellipse(32 + sx * 10, 44, 9, 12, -sx * .4, 0, 7); g.fill();
  }
  g.fillStyle = '#333'; g.fillRect(30, 14, 4, 38);
  const bt = new THREE.CanvasTexture(c); bt.colorSpace = THREE.SRGBColorSpace;
  const cols = [0xffb347, 0xff7ac8, 0x7fd8ff, 0xfff27a, 0xc79bff];
  const n = 20;   // max; the active number comes from the graphics setting
  for (let i = 0; i < n; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, color: cols[i % cols.length], transparent: true, depthWrite: false }));
    scene.add(sp);
    BUTTERFLIES.push({ sp, x: START.x + rr(-20, 20), z: START.z + rr(-20, 20), a: rr(0, 6.28), t: rr(0, 6), fl: rr(0, 6), h: rr(.6, 1.8), s: rr(.32, .46) });
  }
}

let fxT = 0;
function updateAtmosphere(dt) {
  fxT += dt; if (Q.wind) windU.value += dt;
  cloudGroup.rotation.y += dt * .0025;   // clouds drift slowly
  motes.visible = !inside && Q.motes > 0;
  BUTTERFLIES.forEach((b, i) => { b.sp.visible = !inside && i < Q.fly; });
  if (inside) return;
  const px = player.pos.x, pz = player.pos.z, t = fxT;
  moteGeo.setDrawRange(0, Q.motes);
  for (let i = 0; i < Q.motes; i++) {
    const m = moteData[i];
    m.x += m.vx * dt; m.z += m.vz * dt;
    let d = m.x - px; if (d > MOTE_R) m.x -= MOTE_R * 2; else if (d < -MOTE_R) m.x += MOTE_R * 2;
    d = m.z - pz; if (d > MOTE_R) m.z -= MOTE_R * 2; else if (d < -MOTE_R) m.z += MOTE_R * 2;
    motePos[i * 3] = m.x; motePos[i * 3 + 1] = Math.max(0, groundAt(m.x, m.z)) + m.h + Math.sin(t * m.sp * 2 + m.ph) * .35; motePos[i * 3 + 2] = m.z;
  }
  moteGeo.attributes.position.needsUpdate = true;
  for (let bi = 0; bi < Q.fly; bi++) {
    const b = BUTTERFLIES[bi];
    b.t -= dt; if (b.t <= 0) { b.a += rr(-1.4, 1.4); b.t = rr(.8, 2.5); }
    b.x += Math.sin(b.a) * 1.1 * dt; b.z += Math.cos(b.a) * 1.1 * dt;
    let d = b.x - px; if (d > 24) b.x -= 48; else if (d < -24) b.x += 48;
    d = b.z - pz; if (d > 24) b.z -= 48; else if (d < -24) b.z += 48;
    b.fl += dt * 14;
    b.sp.position.set(b.x, Math.max(0, groundAt(b.x, b.z)) + b.h + Math.sin(b.fl * .25) * .2, b.z);
    b.sp.scale.set(b.s * (.25 + .75 * Math.abs(Math.sin(b.fl))), b.s, 1);
  }
}

/* =====================================================================
   AUDIO  (punch sounds + battle music)
   ===================================================================== */
let actx = null, punchBufs = [null, null], punchIdx = 0;
function getAudioCtx() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    actx = new AC();
    SFX_PUNCHES.forEach((url, i) => {
      fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no)))
        .then(buf => { punchBufs[i] = buf; })
        .catch(err => console.warn('Punch sound not loaded: ' + url, err));
    });
  }
  return actx;
}
// phones only allow sound after a tap, so wake the audio up on the first touch / key
function unlockAudio() {
  const c = getAudioCtx(); if (c && c.state === 'suspended') c.resume();
  if (!battleAudio) { battleAudio = new Audio(BATTLE_MUSIC_URL); battleAudio.loop = true; battleAudio.preload = 'auto'; battleAudio.volume = 0; }
}
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlockAudio, { capture: true });

function playPunch() {
  const c = getAudioCtx(); if (!c) return;
  if (c.state === 'suspended') c.resume();
  const i = punchIdx++ % 2;                       // 0 = Punch 3, 1 = Punch 4, 0, 1 ...
  let buf = punchBufs[i], rate = 1;
  if (!buf) { buf = punchBufs[0]; rate = .9; }    // Punch 4 file missing -> reuse Punch 3, slightly deeper
  if (!buf) return;
  const src = c.createBufferSource(), g = c.createGain();
  src.buffer = buf; src.playbackRate.value = rate; g.gain.value = SFX_VOLUME;
  src.connect(g); g.connect(c.destination); src.start();
}

let battleAudio = null, battleVol = 0, battleHold = 0;
function updateAudio(dt) {
  if (!battleAudio) return;
  // "in battle" = a monster is running at us, winding up or recovering from a hit
  const engaged = !inside && !combat.dead && enemies.some(e => !e.dead && (e.state === 'chase' || e.state === 'windup' || e.state === 'recover' || e.state === 'hurt'));
  if (engaged) battleHold = 3;                    // keep the music going 3 s after the last threat ends
  else battleHold -= dt;
  const want = battleHold > 0 ? BATTLE_VOLUME : 0;
  battleVol += clamp(want - battleVol, -dt * .7, dt * 1.6);   // quick fade in, slower fade out
  if (battleVol > .01) {
    battleAudio.volume = clamp(battleVol, 0, 1);
    if (battleAudio.paused) battleAudio.play().catch(() => {});
  } else if (!battleAudio.paused) { battleAudio.pause(); battleVol = 0; }
}

/* =====================================================================
   GRAPHICS SETTINGS MENU
   ===================================================================== */
function applyGfxLive() {
  gov.pr = Q.pr; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pr)); resize();
  scene.fog.far = Q.fog;
  sun.castShadow = Q.shadowOn;
  if (sun.shadow.mapSize.x !== Q.shadow) {
    sun.shadow.mapSize.set(Q.shadow, Q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}
(function buildGfxMenu() {
  const css = document.createElement('style');
  css.textContent = `
  #gfxBtn{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:9998;width:40px;height:40px;border-radius:50%;border:2px solid #e3c677;background:rgba(10,16,26,.75);color:#f4ecd6;font:22px/36px Georgia,serif;text-align:center;cursor:pointer;touch-action:none;user-select:none}
  #gfxBack{position:fixed;inset:0;z-index:9999;background:rgba(5,8,14,.72);display:none;align-items:center;justify-content:center;touch-action:none}
  #gfxBack.open{display:flex}
  #gfxBox{width:min(420px,92vw);max-height:90vh;overflow:auto;background:#101a28;border:2px solid #e3c677;border-radius:14px;padding:16px 18px;color:#f4ecd6;font-family:Georgia,serif}
  #gfxBox h2{margin:0 0 10px;font-size:20px;letter-spacing:.08em;color:#e3c677}
  #gfxBox .row{display:flex;gap:8px;margin:8px 0}
  #gfxBox button{flex:1;padding:10px 4px;border-radius:9px;border:1.5px solid #5d6b80;background:#1b2738;color:#f4ecd6;font:600 14px Georgia,serif;cursor:pointer}
  #gfxBox button.on{border-color:#e3c677;background:#3a3016;color:#ffe9a8}
  #gfxBox label{display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:15px}
  #gfxBox input[type=checkbox]{width:22px;height:22px;accent-color:#e3c677}
  #gfxBox small{display:block;margin-top:10px;color:#9fb0c4;font-size:12px;line-height:1.4}
  #gfxBox .info{font-size:12.5px;color:#cbd6e3;margin:6px 0 2px}`;
  document.head.appendChild(css);

  const btn = document.createElement('div'); btn.id = 'gfxBtn'; btn.textContent = '⚙'; btn.title = 'Graphics'; document.body.appendChild(btn);
  const back = document.createElement('div'); back.id = 'gfxBack';
  back.innerHTML = `<div id="gfxBox">
    <h2>GRAPHICS</h2>
    <div class="row" id="gfxPresets">
      <button data-p="low">Low</button><button data-p="medium">Medium</button><button data-p="high">High</button><button data-p="ultra">Ultra</button>
    </div>
    <div class="info" id="gfxInfo"></div>
    <label>Shadows <input type="checkbox" id="gfxShadow"></label>
    <label>Grass wind <input type="checkbox" id="gfxWind"></label>
    <label>Aether motes &amp; butterflies <input type="checkbox" id="gfxFx"></label>
    <div class="row"><button id="gfxClose">Close</button><button id="gfxRestart" style="display:none">Restart to apply density</button></div>
    <small>Shadows, resolution, view distance, wind and particles change instantly. Grass changes instantly. Tree, flower, rock, hill-forest, terrain-detail and anti-aliasing quality are built when the game starts, so they apply after a restart (progress resets).</small>
  </div>`;
  document.body.appendChild(back);

  const stop = (e) => { e.stopPropagation(); };
  for (const el of [btn, back]) { el.addEventListener('pointerdown', stop); el.addEventListener('touchstart', stop, { passive: true }); }
  const info = $('gfxInfo'), shadowCb = $('gfxShadow'), windCb = $('gfxWind'), fxCb = $('gfxFx'), restart = $('gfxRestart');
  const desc = { low: 'Fastest. No shadows, short view distance, no particles.', medium: 'Balanced (good for most phones).', high: 'Full detail with soft shadows.', ultra: 'Maximum: sharp shadows, photoreal birch trees and textured grass (6 MB download), most particles. Needs a strong device.' };
  let needsRestart = false;
  const save = () => { try { localStorage.setItem('aetheria_gfx', JSON.stringify({ preset: gfxName, shadowOn: Q.shadowOn, wind: Q.wind, fx: Q.motes > 0 || Q.fly > 0 })); } catch (e) {} };
  const sync = () => {
    back.querySelectorAll('#gfxPresets button').forEach(b => b.classList.toggle('on', b.dataset.p === gfxName));
    info.textContent = desc[gfxName]; shadowCb.checked = Q.shadowOn; windCb.checked = Q.wind; fxCb.checked = Q.motes > 0 || Q.fly > 0;
    restart.style.display = needsRestart ? '' : 'none';
  };
  back.querySelectorAll('#gfxPresets button').forEach(b => b.addEventListener('click', () => {
    const p = b.dataset.p;
    needsRestart = ['flowers', 'trees', 'rocks', 'aa', 'terrainSeg', 'hillTrees', 'hillRocks', 'clouds'].some(k => GFX_PRESETS[p][k] !== startQ[k]);
    gfxName = p; Object.assign(Q, GFX_PRESETS[p]); applyGfxLive(); if (!Nature.sync()) GrassField.reset(); save(); sync();
  }));
  shadowCb.addEventListener('change', () => { Q.shadowOn = shadowCb.checked; applyGfxLive(); save(); });
  windCb.addEventListener('change', () => { Q.wind = windCb.checked; save(); });
  fxCb.addEventListener('change', () => { const P = GFX_PRESETS[gfxName]; if (fxCb.checked) { Q.motes = P.motes || 60; Q.fly = P.fly || 6; } else { Q.motes = 0; Q.fly = 0; } save(); });
  restart.addEventListener('click', () => location.reload());
  const open = () => { sync(); back.classList.add('open'); }, close = () => back.classList.remove('open');
  btn.addEventListener('click', () => (back.classList.contains('open') ? close() : open()));
  $('gfxClose').addEventListener('click', close);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyG' && !e.repeat) (back.classList.contains('open') ? close() : open()); });
})();

/* ---------- day / night button (or press N) ---------- */
(function () {
  const day = Object.assign({}, BASE_LIGHT, { sc: sun.color.getHex(), ex: renderer.toneMappingExposure });
  const dark = { hc: 0x6f86c8, hg: 0x172338, hi: .75, si: .9, fn: day.fn, fc: 0x121e3c, sc: 0x9db8ff, ex: 1.0 };
  const b = document.createElement('button');
  b.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:calc(50% + 34px);width:44px;height:44px;border-radius:50%;border:2px solid #e6c77a;background:rgba(20,30,50,.75);font-size:20px;z-index:20;cursor:pointer';
  function apply() {
    const L = night ? dark : day;
    for (const k of ['hc', 'hg', 'hi', 'si', 'fc']) BASE_LIGHT[k] = L[k];
    sun.color.setHex(L.sc); renderer.toneMappingExposure = L.ex;
    if (!inside) { hemi.color.setHex(L.hc); hemi.groundColor.setHex(L.hg); hemi.intensity = L.hi; sun.intensity = L.si; scene.fog.color.setHex(L.fc); }
    sky.material.uniforms.night.value = night ? 1 : 0;
    GrassField.glow.value = night ? .05 : 1;
    cloudGroup.children.forEach(c => { const u = c.userData; u.day = u.day || c.material.color.clone(); c.material.color.copy(u.day); if (night) c.material.color.multiply(new THREE.Color(0x2a3658)); });
    scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m && m.envMap && 'envMapIntensity' in m) { if (m.userData.env === undefined) m.userData.env = m.envMapIntensity; m.envMapIntensity = m.userData.env * (night ? .2 : 1); } });
    mountainMats.forEach(m => { m.emissive.setHex(L.fc); m.emissiveIntensity = night ? .02 : .28; });
    b.textContent = night ? '☀️' : '🌙'; b.title = night ? 'Switch to day' : 'Switch to night';
  }
  const flip = () => { night = !night; apply(); try { localStorage.setItem('aetheria_night', night ? '1' : '0'); } catch (e) { /* ignore */ } };
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('click', () => { flip(); b.blur(); });
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyN' && !e.repeat) flip(); });
  document.body.appendChild(b);
  try { night = localStorage.getItem('aetheria_night') === '1'; } catch (e) { /* ignore */ }
  apply();
})();

/* =====================================================================
   PROGRESS SAVE  (stored in this browser; autosaves every few seconds)
   ===================================================================== */
const SAVE_KEY = 'aetheria_save_v1';
let saveDisabled = false, loadedFromSave = false;
function collectSave() {
  return {
    v: 1, t: Date.now(),
    shards: shards.map((sh, i) => sh.taken ? i : -1).filter(i => i >= 0),
    mIdx, kills: combat.kills, hp: Math.round(combat.hp), mp: Math.round(combat.mp), level: prog.level, xp: prog.xp,
    awakened: !!hall.awakened, trial: !!MathTrial.passed,
    x: +(inside ? CASTLE_GATE.x : player.pos.x).toFixed(2), z: +(inside ? CASTLE_GATE.z + 2.5 : player.pos.z).toFixed(2), face: +player.face.toFixed(2)
  };
}
function saveGame() {
  if (saveDisabled || !started || combat.dead) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(collectSave())); } catch (e) { /* storage full or blocked: ignore */ }
}
function loadGame() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { d = null; }
  if (!d || d.v !== 1) return;
  try {
    // shards already collected
    for (const i of (Array.isArray(d.shards) ? d.shards : [])) {
      const sh = shards[i]; if (sh && !sh.taken) { sh.taken = true; scene.remove(sh.group); shardCount++; }
    }
    prog.level = clamp(d.level | 0 || 1, 1, 99); prog.xp = Math.max(0, d.xp | 0); applyLevelStats(false);
    // missions / fights
    mIdx = clamp(d.mIdx | 0, 0, MISSIONS.length); questTimer = 0;
    combat.kills = Math.max(0, d.kills | 0);
    combat.hp = clamp(+d.hp || combat.maxHp, 10, combat.maxHp); combat.mp = clamp(+d.mp || combat.maxMp, 0, combat.maxMp);
    // awakened crystal + maths level
    if (d.awakened) {
      hall.awakened = true;
      hall.crystal.material.color.set(0xfff2b0); hall.crystal.scale.setScalar(1.3);
      hall.beam.visible = true; hall.light.intensity = 60; hall.orbit.forEach(m => { m.visible = true; });
    }
    MathTrial.setPassed(d.trial);
    // position (always outside; if you saved in the castle you wake at its gate)
    const x = +d.x, z = +d.z;
    if (isFinite(x) && isFinite(z) && Math.hypot(x, z) < 90) teleport(x, z, isFinite(+d.face) ? +d.face : Math.PI, 0);
    loadedFromSave = true;
  } catch (e) { console.warn('Could not restore save', e); }
}
loadGame();
setInterval(saveGame, 3000);
window.addEventListener('pagehide', saveGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
$('go').addEventListener('click', () => { if (loadedFromSave) setTimeout(() => toast('Welcome back! Your progress was restored.', 3500), 700); });

// "New game" button inside the graphics menu
(function () {
  const box = document.getElementById('gfxBox'); if (!box) return;
  const row = document.createElement('div'); row.className = 'row';
  const b = document.createElement('button'); b.textContent = 'Start new game (erase progress)'; b.style.borderColor = '#a85a5a';
  let armed = 0;
  b.addEventListener('click', () => {
    if (!armed) { armed = 1; b.textContent = 'Tap again to ERASE everything'; b.style.background = '#4a1d1d'; setTimeout(() => { armed = 0; b.textContent = 'Start new game (erase progress)'; b.style.background = ''; }, 4000); return; }
    saveDisabled = true; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ } location.reload();
  });
  row.appendChild(b); box.insertBefore(row, box.querySelector('small'));
})();

/* =====================================================================
   LOOP
   ===================================================================== */
let last = performance.now(), time = 0, frameN = 0;
// keeps the game smooth: lowers the render resolution (and as a last resort the shadows) when the frame rate drops, raises it again when there is spare power
const gov = { acc: 0, n: 0, pr: Q.pr, cool: 4, minPr: .8 };
function perfGovernor(dt) {
  gov.acc += dt; gov.n++; gov.cool -= dt;
  if (gov.acc < 2) return;
  const fps = gov.n / gov.acc; gov.acc = 0; gov.n = 0;
  if (gov.cool > 0 || paused || !started || inside) return;
  const setPr = (v) => { gov.pr = v; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, v)); resize(); gov.cool = 3; };
  if (fps < 38 && gov.pr > gov.minPr + .01) setPr(Math.max(gov.minPr, gov.pr - .2));
  else if (fps < 26 && Q.shadowOn) { Q.shadowOn = false; sun.castShadow = false; gov.cool = 4; toast('Shadows switched off to keep the game smooth.', 3000); }
  else if (fps > 57 && gov.pr < Q.pr - .01) setPr(Math.min(Q.pr, gov.pr + .1));
}
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
  perfGovernor(dt);

  if (paused) { drawBigMap(); return; }
  if (!started) { camYaw += dt * .07; }
  if (started) updateCombat(dt);
  updatePlayer(dt);
  updateCamera(dt);
  if (started) { updateEnemies(dt); try { updateEnemyAnims(dt); } catch (er) { /* never block rendering */ } try { updateAtmosphere(dt); } catch (er) { /* never block rendering */ } try { updateAudio(dt); } catch (er) { /* never block rendering */ } try { GrassField.update(dt); } catch (er) { /* never block rendering */ } try { Nature.update(dt); } catch (er) { /* never block rendering */ } updateFx(dt); updateCombatUI(dt); }

  sky.position.copy(camera.position);
  sun.position.copy(player.pos).addScaledVector(sunDir, 80);
  sun.target.position.copy(player.pos);

  beacon.userData.crystal.rotation.y += dt * 1.2;
  beacon.userData.crystal.position.y = 2.4 + Math.sin(time * 1.6) * .15;
  if (waterfallTex) waterfallTex.offset.y -= dt * .9;

  if (started) { updateMissions(dt); updateWorld(dt); if ((frameN++ & 1) === 0) drawMinimap(); }
  renderer.render(scene, camera);
}
requestAnimationFrame(tick);

/* ---------- stop double-tap / pinch from zooming the page ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = ':where(*){touch-action:manipulation} html,body{overscroll-behavior:none} canvas#game{touch-action:none}';
  document.head.prepend(st);
  let vp = document.querySelector('meta[name=viewport]');
  if (!vp) { vp = document.createElement('meta'); vp.name = 'viewport'; document.head.appendChild(vp); }
  vp.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  for (const type of ['dblclick', 'gesturestart']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
})();

/* ---------- bosses, items, upgrades, stamina ---------- */
(function () {
  const KEY = 'aetheria_rpg';
  let R = { coins: 0, ore: 0, potion: 1, weapon: 0, health: 0, stam: 0, boss: 0 };
  try { if (localStorage.getItem(SAVE_KEY)) Object.assign(R, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(R)); } catch (e) { /* ignore */ } };
  const maxStam = () => 100 + R.stam * 25;

  const baseStats = applyLevelStats;
  applyLevelStats = (heal) => { baseStats(false); combat.maxHp += R.health * 30; if (heal) { combat.hp = combat.maxHp; combat.mp = combat.maxMp; } };
  applyLevelStats(false);

  const baseDamage = damageEnemy;
  damageEnemy = (e, dmg, fx, fz, kb) => {
    const was = e.dead;
    baseDamage(e, Math.round(dmg * (1 + .2 * R.weapon)), fx, fz, e.boss ? kb * .25 : kb);
    if (was || !e.dead) return;
    if (e.boss) {
      e.respawn = 1e9; R.boss = Math.max(R.boss, e.boss); R.coins += 150 * e.boss; R.ore += 5; R.potion += 2;
      toast('BOSS HARA DIYA!  +' + 150 * e.boss + ' coins, +5 ore, +2 potion', 4500);
    } else {
      R.coins += 10 + Math.floor(Math.random() * 11); R.ore += 1; if (Math.random() < .35) R.potion++;
    }
    save(); draw();
  };

  const baseDodge = startDodge;
  startDodge = () => { if (stamina < 25) { toast('Stamina kam hai', 1200); return; } stamina -= 25; baseDodge(); };

  // bosses appear one by one as you level up
  const BOSSES = [
    { name: 'Stone Guardian', file: 'normal.glb', kind: 'stag', lvl: 1, t: .4, size: 1.8, hp: 3 },
    { name: 'Shadow Fox King', file: 'enemy.glb', kind: 'fox', lvl: 6, t: .66, size: 2.2, hp: 9 },
    { name: 'Crystal Titan', file: 'hardcore.glb', kind: 'crystal', lvl: 10, t: .93, size: 2.8, hp: 14 }
  ];
  let spawned = 0;
  function checkBoss() {
    const i = R.boss, B = BOSSES[i];
    if (!B || spawned > i || prog.level < B.lvl || inside || combat.dead) return;
    const f = pathFrame(B.t), e = spawnEnemy(B.kind, f.p.x, f.p.z, B.lvl);
    e.boss = i + 1; e.T = Object.assign({}, e.T, { scale: e.T.scale * B.size, dmg: Math.round(e.T.dmg * 1.5) });
    e.hp = e.maxHp = Math.round(e.maxHp * B.hp); e.height *= B.size; e.group.scale.setScalar(e.T.scale);
    e.el.querySelector('.elv').textContent = 'BOSS ' + B.name;
    addAura(e, 0xffa628, 1.5);
    new GLTFLoader().load('models/' + B.file, (gltf) => {
      try {
        shrinkTextures(gltf.scene, 1024); gltf.scene.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(gltf.scene);
        applyEnemyGlb(e, gltf, { s: ENEMY_HEIGHT / bb.getSize(new THREE.Vector3()).y, ctr: bb.getCenter(new THREE.Vector3()), minY: bb.min.y });
      } catch (er) { console.warn('boss model failed', er); }
    }, undefined, () => toast('models/' + B.file + ' nahi mila', 5000));
    spawned = i + 1; toast('BOSS aaya: ' + B.name + '!  Raaste par dhoondo.', 4500);
  }

  const auraGeo = new THREE.RingGeometry(.55, .85, 32).rotateX(-Math.PI / 2);
  function addAura(e, color, r) {
    const ring = new THREE.Mesh(auraGeo, addMat(color, .55)); ring.position.y = .08; ring.scale.setScalar(r / e.T.scale);
    e.group.add(ring);
  }
  for (const e of enemies) addAura(e, 0xff4a35, 1);

  // ore crystals to collect along the path
  const geo = new THREE.OctahedronGeometry(.3), mat = new THREE.MeshBasicMaterial({ color: 0x66f0ff });
  const items = [];
  for (let i = 0; i < 12; i++) {
    const f = pathFrame(.08 + i * .074), side = i % 2 ? 3.5 : -3.5;
    const m = new THREE.Mesh(geo, mat); m.position.set(f.p.x + f.nx * side, 0, f.p.z + f.nz * side);
    m.position.y = groundAt(m.position.x, m.position.z) + .9; scene.add(m); items.push({ m, wait: 0 });
  }

  const box = document.createElement('div');
  const css = document.createElement('style');
  css.textContent = `.xpbar::before,.xpbar::after{content:none!important}
  .rpg{position:fixed;left:12px;top:calc(env(safe-area-inset-top,0px) + 100px);z-index:20;width:200px;padding:8px;border-radius:14px;color:#fff3cf;font:bold 12px Georgia,serif;background:linear-gradient(160deg,rgba(38,54,92,.92),rgba(14,22,44,.88));border:1.5px solid #c9a55c;box-shadow:0 4px 14px rgba(0,0,0,.4)}
  .rpg .st{height:9px;border-radius:6px;background:#0b1020;overflow:hidden;border:1px solid #7d6a3c}.rpg .st i{display:block;height:100%;background:linear-gradient(#ffd96a,#f08a1c)}
  .rpg .chips{display:flex;gap:4px;margin:7px 0}.rpg .chips span{flex:1;text-align:center;padding:4px 0;border-radius:8px;background:rgba(255,255,255,.1)}
  .rpg button,.shop button{border:1px solid #e6c77a;border-radius:9px;color:#fff3cf;font:bold 12px Georgia,serif;background:linear-gradient(#3b5c9c,#1d2f57)}
  .rpg button{width:48%;padding:7px 0}.rpg button+button{margin-left:4%}`;
  document.head.appendChild(css);
  box.className = 'rpg';
  box.innerHTML = '<div class="st"><i></i></div><div class="chips"></div><button>🧪 Potion</button><button>⚒️ Upgrade</button>';
  const shop = document.createElement('div');
  shop.style.cssText = 'display:none;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;background:#14203a;border:2px solid #e6c77a;border-radius:12px;padding:12px;color:#fff;font:bold 14px sans-serif;width:270px;max-height:90vh;overflow:auto;text-align:center';
  document.body.append(box, shop);
  shop.className = 'shop';
  const bar = box.querySelector('.st i'), info = box.children[1], [bPot, bShop] = box.querySelectorAll('button');
  const UP = [['weapon', 'Weapon (+20% damage)'], ['health', 'Health (+30 HP)'], ['stam', 'Stamina (+25)']];
  const cost = (k) => ({ coins: 50 * (R[k] + 1), ore: 2 * (R[k] + 1) });
  function draw() {
    info.innerHTML = '<span>🪙 ' + R.coins + '</span><span>💎 ' + R.ore + '</span><span>🧪 ' + R.potion + '</span>';
    shop.innerHTML = '<div>Upgrades</div>' + UP.map(([k, n]) => '<button data-k="' + k + '" style="display:block;width:100%;margin-top:8px;padding:8px">' + n + ' Lv.' + R[k] + '<br>' + (R[k] >= 5 ? 'MAX' : cost(k).coins + ' coins + ' + cost(k).ore + ' ore') + '</button>').join('') + '<button style="margin-top:10px;padding:6px 18px">Close</button>';
  }
  shop.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const k = b.dataset.k; if (!k) { shop.style.display = 'none'; return; }
    const c = cost(k);
    if (R[k] >= 5) return;
    if (R.coins < c.coins || R.ore < c.ore) { toast('Coins ya ore kam hai', 1500); return; }
    R.coins -= c.coins; R.ore -= c.ore; R[k]++; applyLevelStats(k === 'health'); save(); draw();
  });
  bShop.addEventListener('click', () => { shop.style.display = 'block'; bShop.blur(); });
  bPot.addEventListener('click', () => {
    bPot.blur();
    if (R.potion < 1 || combat.dead || combat.hp >= combat.maxHp) return;
    R.potion--; combat.hp = Math.min(combat.maxHp, combat.hp + combat.maxHp * .5); save(); draw();
  });
  for (const el of [box, shop]) el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  draw();

  setInterval(() => {
    if (!started || document.hidden) return;
    const running = (sprintBtn || keys.ShiftLeft || keys.ShiftRight) && moveMag > .1;
    stamina = clamp(stamina + (running ? -2 : 1.8), 0, maxStam());
    bar.style.width = stamina / maxStam() * 100 + '%';
    for (const it of items) {
      if (it.wait > 0) { it.wait -= .1; if (it.wait <= 0) it.m.visible = true; continue; }
      it.m.rotation.y += .15;
      if (!inside && Math.hypot(it.m.position.x - player.pos.x, it.m.position.z - player.pos.z) < 1.4) {
        it.m.visible = false; it.wait = 60; R.ore++; save(); draw(); toast('+1 ore', 900);
      }
    }
    checkBoss();
  }, 100);
})();


/* ---------- new player card (HP / MP / XP) ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = `
  #card{gap:11px;padding:8px 14px 9px 9px;border-radius:18px;border:1.5px solid #c9a55c;background:linear-gradient(150deg,rgba(40,58,98,.92),rgba(11,18,36,.88));box-shadow:0 6px 20px rgba(0,0,0,.45),inset 0 0 0 3px rgba(0,0,0,.25),inset 0 0 0 4px rgba(227,198,119,.28)}
  #card .avWrap{width:58px;height:auto;display:flex;flex-direction:column;align-items:center;gap:4px}
  #card #avatar{width:52px;height:52px}
  #card #lv{position:static;min-width:58px;padding:3px 2px;font-size:8px;line-height:1.25;letter-spacing:0}
  #card #pname{font-size:14px}
  #card .bar{width:176px;height:17px;margin-top:5px;border-radius:9px}
  #card .bar.mp{height:14px}
  #card .bar::before{content:'❤';font-size:10px;letter-spacing:0}
  #card .bar.mp::before{content:'✦'}
  #card .bar::after{background:linear-gradient(rgba(255,255,255,.28),rgba(255,255,255,0) 52%)}
  #card .bar .num{font-size:10px}
  #card .bar.mp .num{font-size:9px}
  #card .bar i{background:linear-gradient(#ff8f8a,#e23b45 50%,#a3182c)}
  #card .bar i.low{background:linear-gradient(#ffc09a,#ff5a1e 50%,#b82a00)}
  #card .bar.mp i{background:linear-gradient(#9fe0ff,#2f93e8 50%,#1c5fb0)}
  #card .bar.xpbar{height:6px!important;margin-top:6px!important;border-width:1px}
  #card .bar.xpbar::before,#card .bar.xpbar::after{content:none}
  #card .bar.xpbar i{background:linear-gradient(#ffe38a,#e0a92f)}
  body .rpg{display:none;top:calc(env(safe-area-inset-top,0px) + 122px)}
  body.playing .rpg{display:block}`;
  document.head.appendChild(st);
})();