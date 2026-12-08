/* JustEdit 3D objects: the WebGL renderer (an ES module; le-3d.js loads it on first use). One shared renderer on a
   canvas that is never in the page; a model is drawn on request only, into a transparent bitmap of the asked size.
   three.js (MIT) from assets/vendor/three/. docs/3D.md. */
import * as THREE from '../vendor/three/three.module.min.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { RoomEnvironment } from '../vendor/three/RoomEnvironment.js';

const D = Math.PI / 180;
let R = null;   /* { renderer, scene, camera, lights, ground, blob, envTex, max } */
const templates = new Map();
const loader = new GLTFLoader();

/* Light presets: environment strength, key / fill / rim / sky, key direction, shadow softness and strength, exposure. */
const LIGHTS = {
  studio: { env: 0.95, key: 2.3, fill: 0.55, rim: 1.1, hemi: 0.35, dir: [-2.2, 4.2, 3.2], soft: 7, shadow: 0.26, blob: 0.34, exp: 1.0 },
  soft: { env: 1.35, key: 1.0, fill: 0.7, rim: 0.45, hemi: 0.7, dir: [-1.2, 5, 2.4], soft: 14, shadow: 0.17, blob: 0.3, exp: 1.04 },
  dramatic: { env: 0.32, key: 3.6, fill: 0.08, rim: 2.6, hemi: 0.08, dir: [-4.2, 2.6, 1.6], soft: 4, shadow: 0.42, blob: 0.4, exp: 1.02 },
  flat: { env: 1.7, key: 0.25, fill: 0.25, rim: 0, hemi: 1.25, dir: [0, 5, 1.5], soft: 16, shadow: 0.08, blob: 0.22, exp: 0.98 }
};

function supported() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.45, 'rgba(0,0,0,.55)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function init() {
  if (R) return R;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.setClearColor(0x000000, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const scene = new THREE.Scene();
  scene.environment = envTex;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const key = new THREE.DirectionalLight(0xffffff, 2);
  /* The shadow comes from a light straight above (it adds no light of its own), so it pools under the object. */
  const sun = new THREE.DirectionalLight(0xffffff, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 0.5, far: 14 });
  sun.shadow.bias = -0.0004;
  sun.shadow.blurSamples = 16;
  const fill = new THREE.DirectionalLight(0xfff4ea, 0.5); fill.position.set(3.5, 1.2, 2.5);
  const rim = new THREE.DirectionalLight(0xeaf2ff, 1); rim.position.set(1.5, 2.5, -4);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d2cc, 0.4);
  scene.add(key, key.target, sun, sun.target, fill, rim, hemi);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.25, transparent: true, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  blob.rotation.x = -Math.PI / 2; blob.renderOrder = -1;
  scene.add(ground, blob);
  const gl = renderer.getContext();
  const max = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); R = null; templates.forEach((t) => { t.mats = new Map(); }); }, false);
  R = { renderer, scene, camera, key, sun, fill, rim, hemi, ground, blob, envTex, max };
  return R;
}

/* A model: loaded once, kept as one instance whose materials are set per render. */
function load(url) {
  if (templates.has(url)) return templates.get(url).job;
  const t = { job: null, root: null, meshes: [], mats: new Map() };
  t.job = loader.loadAsync(url).then((gltf) => {
    const root = gltf.scene;
    root.traverse((o) => {
      if (!o.isMesh) return;
      const m0 = o.material;
      o.userData.role = (m0 && m0.name) || 'main';
      o.userData.base = m0 && m0.color ? '#' + m0.color.getHexString(THREE.SRGBColorSpace) : '#cccccc';
      o.castShadow = true; o.receiveShadow = false;
      t.meshes.push(o);
    });
    t.root = new THREE.Group(); t.root.add(root);
    return t;
  });
  t.job.catch(() => templates.delete(url));
  templates.set(url, t);
  return t.job;
}

function hex(c, fb) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fb; }
function lighten(c, k) { const col = new THREE.Color(c); col.lerp(new THREE.Color('#ffffff'), k); return col; }

/* Finishes: glossy (clear coat), matte, clay (soft sheen), glass (transmission). Metal and glass roles keep their own. */
function material(role, color, finish) {
  const p = { color: new THREE.Color(color), side: THREE.DoubleSide };
  const fixed = role !== 'main' && role !== 'accent';
  if (role === 'gold' || role === 'silver') return new THREE.MeshPhysicalMaterial(Object.assign(p, { metalness: 1, roughness: finish === 'matte' || finish === 'clay' ? 0.48 : 0.24, clearcoat: finish === 'glossy' ? 0.6 : 0, clearcoatRoughness: 0.15 }));
  if (role === 'glass' || (finish === 'glass' && !fixed)) {
    return new THREE.MeshPhysicalMaterial(Object.assign(p, { color: lighten(color, role === 'glass' ? 0.1 : 0.35), metalness: 0, roughness: 0.06, transmission: 1, thickness: 0.9, ior: 1.45,
      attenuationColor: new THREE.Color(color), attenuationDistance: 1.4, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1, envMapIntensity: 1.25, transparent: false }));
  }
  if (role === 'ink') return new THREE.MeshPhysicalMaterial(Object.assign(p, { roughness: finish === 'clay' ? 0.75 : finish === 'matte' ? 0.5 : 0.22, clearcoat: finish === 'glossy' || finish === 'glass' ? 1 : 0, clearcoatRoughness: 0.1 }));
  const f = finish === 'glass' ? 'glossy' : finish;
  if (f === 'matte') return new THREE.MeshPhysicalMaterial(Object.assign(p, { roughness: 0.62, metalness: 0, sheen: 0.15, sheenRoughness: 0.7, sheenColor: new THREE.Color('#ffffff') }));
  if (f === 'clay') return new THREE.MeshPhysicalMaterial(Object.assign(p, { color: lighten(color, 0.06), roughness: 0.92, metalness: 0, sheen: 0.55, sheenRoughness: 0.85, sheenColor: lighten(color, 0.6) }));
  return new THREE.MeshPhysicalMaterial(Object.assign(p, { roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.07, specularIntensity: 0.6 }));
}

function apply(t, o) {
  const finish = o.finish || 'glossy';
  t.meshes.forEach((me) => {
    const role = me.userData.role;
    const color = role === 'main' ? hex(o.main, me.userData.base) : role === 'accent' ? hex(o.accent, me.userData.base) : me.userData.base;
    const k = role + '|' + color + '|' + finish;
    let mat = t.mats.get(k);
    if (!mat) { mat = material(role, color, finish); t.mats.set(k, mat); if (t.mats.size > 160) { t.mats.forEach((x) => x.dispose()); t.mats.clear(); t.mats.set(k, mat); } }
    me.material = mat;
  });
}

const box = new THREE.Box3(), size = new THREE.Vector3();
/* Draws template t with view o ({ rx, ry, rz, fov, zoom, light, finish, main, accent, shadow }) into a w×h canvas. */
function render(t, o, w, h) {
  const r = init();
  w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
  const k = Math.min(1, r.max / Math.max(w, h));
  const W = Math.max(16, Math.round(w * k)), H = Math.max(16, Math.round(h * k));
  const L = LIGHTS[o.light] || LIGHTS.studio;
  apply(t, o);
  const root = t.root;
  root.rotation.set((+o.rx || 0) * D, (+o.ry || 0) * D, (+o.rz || 0) * D, 'XYZ');
  r.scene.add(root);
  root.updateMatrixWorld(true);
  box.setFromObject(root, true);
  box.getSize(size);
  const shadow = o.shadow !== false;
  const floor = box.min.y - 0.012;
  r.ground.visible = r.blob.visible = shadow;
  r.ground.position.y = floor; r.blob.position.y = floor + 0.002;
  r.blob.scale.set(Math.max(0.4, size.x * 1.15), Math.max(0.4, size.z * 1.15), 1);
  r.blob.material.opacity = L.blob;
  r.ground.material.opacity = L.shadow;
  r.scene.environmentIntensity = L.env;
  r.key.intensity = L.key; r.fill.intensity = L.fill; r.rim.intensity = L.rim; r.hemi.intensity = L.hemi;
  r.key.position.set(L.dir[0], L.dir[1], L.dir[2]); r.key.target.position.set(0, floor, 0);
  r.sun.position.set(L.dir[0] * 0.15, 6, 1.2 + L.dir[2] * 0.1); r.sun.target.position.set(0, floor, 0);
  r.sun.castShadow = shadow; r.sun.shadow.radius = L.soft;
  r.renderer.toneMappingExposure = L.exp;
  /* Framing: the model's sphere (radius 1) fits whatever the view, so turning it never changes its size. */
  const fov = Math.max(8, Math.min(80, +o.fov || 30)), aspect = W / H;
  const v = fov * D, hv = 2 * Math.atan(Math.tan(v / 2) * aspect), half = Math.min(v, hv) / 2;
  const zoom = Math.max(0.5, Math.min(2.5, +o.zoom || 1));
  const dist = (shadow ? 1.1 : 1.04) / Math.sin(half) / zoom;
  const cam = r.camera;
  cam.fov = fov; cam.aspect = aspect; cam.near = Math.max(0.05, dist - 4); cam.far = dist + 6;
  cam.position.set(0, shadow ? -0.04 : 0, dist); cam.lookAt(0, shadow ? -0.04 : 0, 0); cam.updateProjectionMatrix();
  r.renderer.setSize(W, H, false);
  r.renderer.clear();
  r.renderer.render(r.scene, cam);
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  out.getContext('2d').drawImage(r.renderer.domElement, 0, 0);
  r.scene.remove(root);
  return out;
}

const api = {
  version: THREE.REVISION,
  supported,
  LIGHTS: Object.keys(LIGHTS),
  load,
  /* url of a .glb, view, size → a canvas (transparent) */
  draw(url, o, w, h) { return load(url).then((t) => render(t, o || {}, w, h)); },
  maxSize() { try { return init().max; } catch (e) { return 2048; } }
};
window.LE = window.LE || {};
window.LE.three3dGL = api;
window.dispatchEvent(new Event('le-3d-gl'));
export default api;
