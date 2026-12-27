import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { ASSET_VIEWS } from './assets';
import { facadeFrag, facadeVert, groundFrag, groundVert, postFrag, postVert, skyFrag, skyVert, tokenFrag, tokenVert } from './shaders';
import { getScene } from './store';

const MAX_GLASS = 12;
const TOKENS = 1000;
const PITCH = 14;
const HIDDEN = -1;
const FULL = 1000;
const SITES = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(98, 0, -42), new THREE.Vector3(196, 0, 14)];
const SITE_HEIGHT = [48, 28, 11];

type Shot = { site: number; y: number; dist: number; az: number; el: number; x: number; my: number };
// x: сдвиг здания от центра экрана (доля ширины), my: то же по вертикали на телефоне.
const SHOTS: Shot[] = [
  { site: 0, y: 21, dist: 86, az: 0.75, el: 0.2, x: 0.23, my: -0.27 },
  { site: 0, y: 21, dist: 84, az: -0.45, el: 0.24, x: 0.2, my: 0.24 },
  { site: 1, y: 10, dist: 48, az: 0.55, el: 0.26, x: -0.2, my: 0.24 },
  { site: 2, y: 4, dist: 33, az: 0.3, el: 0.24, x: 0.2, my: 0.24 },
];

function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
  return new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0).rotateY(ry).translate(x, y, z);
}

type Facade = { base: string; accent: string; cell?: [number, number]; lit?: number; win?: number; glow?: number; lamp?: number };
type GlassEl = { el: HTMLElement; x: number; y: number; s: number; vx: number; vy: number; vs: number; hover: number };

export type EngineOptions = { host: HTMLElement; root: HTMLElement; scroller: HTMLElement };

export function createEngine({ host, root, scroller }: EngineOptions): () => void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lite = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  // Встроенная графика: меньше сглаживания и разрешение сцены ниже, текст остаётся чётким.
  const gl = renderer.getContext();
  const gpuInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : '';
  const light = lite || /intel|swiftshader|basic render/i.test(gpu);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(renderer.domElement);

  const target = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    samples: light ? 2 : 4,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900);
  const shared = { uDay: { value: getScene().day ? 1 : 0 }, uTime: { value: 0 } };
  const reveal = SITES.map((_, i) => ({ value: reduced || i > 0 ? (reduced ? FULL : HIDDEN) : HIDDEN }));
  const disposables: { dispose: () => void }[] = [target];
  const keep = <T extends { dispose: () => void }>(item: T) => {
    disposables.push(item);
    return item;
  };

  const facade = (f: Facade, revealUniform: { value: number } = { value: FULL }) =>
    keep(new THREE.ShaderMaterial({
      vertexShader: facadeVert,
      fragmentShader: facadeFrag,
      uniforms: {
        ...shared,
        uReveal: revealUniform,
        uBase: { value: new THREE.Color(f.base) },
        uAccent: { value: new THREE.Color(f.accent) },
        uCell: { value: new THREE.Vector2(...(f.cell ?? [1, 1])) },
        uLit: { value: f.lit ?? 0 },
        uWin: { value: f.win ?? 1 },
        uGlow: { value: f.glow ?? 0 },
        uLamp: { value: f.lamp ?? 1.5 },
      },
    }));

  // Небо и земля
  const sky = new THREE.Mesh(
    keep(new THREE.SphereGeometry(1, 48, 32)),
    keep(new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: shared, side: THREE.BackSide, depthWrite: false })),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 10; // последним: закрытые зданиями пиксели не считаются
  scene.add(sky);
  const ground = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2)),
    keep(new THREE.ShaderMaterial({ vertexShader: groundVert, fragmentShader: groundFrag, uniforms: shared })),
  );
  ground.position.x = 98;
  scene.add(ground);

  // Город: рядом с объектами застройка низкая, чтобы не закрывать их при вращении.
  const rnd = random(7);
  const blocks: [number, number, number, number, number][] = [];
  const trees: [number, number, number][] = [];
  for (let i = -11; i <= 25; i++) {
    for (let j = -14; j <= 13; j++) {
      const x = i * PITCH;
      const z = j * PITCH;
      const near = Math.min(...SITES.map((s) => Math.hypot(s.x - x, s.z - z)));
      if (near < 1) continue;
      if (near < 21) {
        for (let t = 0; t < 5; t++) trees.push([x + (rnd() - 0.5) * 9, z + (rnd() - 0.5) * 9, 0.7 + rnd() * 0.8]);
        continue;
      }
      if (lite && near > 120 && rnd() < 0.4) continue;
      const max = near < 45 ? 4 : near < 85 ? 9 : 30;
      const split = rnd() < 0.55;
      const lots = split ? [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]] : [[0, 0]];
      for (const [ox, oz] of lots) {
        const size = split ? 3.4 + rnd() * 1.2 : 6 + rnd() * 3.5;
        blocks.push([x + ox, z + oz, size, max * (0.3 + 0.7 * rnd() ** 2) + 1.5, size * (0.8 + rnd() * 0.25)]);
      }
    }
  }
  const matrix = new THREE.Matrix4();
  const city = new THREE.InstancedMesh(keep(box(1, 1, 1)), facade({ base: '#8f9bb8', accent: '#69b8ff', cell: [0.7, 0.95], lit: 0.24, lamp: 0.6 }), blocks.length);
  blocks.forEach(([x, z, w, h, d], i) => city.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, 0, z)));
  city.frustumCulled = false;
  const grove = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 1).translate(0, 1.3, 0)), facade({ base: '#4d8a52', accent: '#000000', win: 0 }), trees.length);
  trees.forEach(([x, z, s], i) => grove.setMatrixAt(i, matrix.makeScale(s, s * 1.25, s).setPosition(x, 0, z)));
  grove.frustumCulled = false;
  scene.add(city, grove);
  keep(city);
  keep(grove);

  // Три объекта недвижимости
  const part = (site: number, geometries: THREE.BufferGeometry[], look: Facade) => {
    const geometry = keep(mergeGeometries(geometries));
    geometries.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geometry, facade(look, reveal[site]));
    mesh.position.copy(SITES[site]);
    scene.add(mesh);
    return geometry;
  };

  const [cyan, violet, amber] = ASSET_VIEWS.map((a) => a.accent);
  const floors = Array.from({ length: 12 }, (_, i) => i);
  // Алматы: закрученная стеклянная башня. Каждый ярус повёрнут, поэтому окна идут по локальным осям.
  const tower = floors.map((i) => {
    const size = 8.6 - i * 0.24;
    const ry = i * 0.085;
    const mesh = new THREE.Mesh(keep(box(size, 2.7, size)), facade({ base: '#5d7396', accent: cyan, cell: [0.62, 0.9], lit: 0.55 }, reveal[0]));
    mesh.position.set(0, 2.6 + i * 2.9, 0);
    mesh.rotation.y = ry;
    scene.add(mesh);
    return box(size, 2.7, size, 0, 2.6 + i * 2.9, 0, ry);
  });
  part(0, floors.map((i) => box(8.75 - i * 0.24, 0.2, 8.75 - i * 0.24, 0, 5.3 + i * 2.9, 0, i * 0.085)), { base: '#1b2a44', accent: cyan, win: 0, glow: 0.95 });
  part(0, [box(12, 2.4, 12)], { base: '#6d7f9c', accent: cyan, cell: [1.5, 2.4], lit: 0.8 });
  part(0, [new THREE.CylinderGeometry(0.05, 0.28, 9, 8).translate(0, 42, 0)], { base: '#cfe6ff', accent: cyan, win: 0, glow: 0.8 });

  // Астана: два жилых корпуса с балконами и башня с золотым шаром
  const slabA = [box(6, 22, 9, -4.5), box(6, 16, 9, 4.5)];
  part(1, slabA.map((g) => g.clone()), { base: '#c9c2dc', accent: violet, cell: [1.12, 1.55], lit: 0.52 });
  const balconies: THREE.BufferGeometry[] = [];
  for (let f = 1; f < 14; f++) {
    for (const [x, h] of [[-4.5, 22], [4.5, 16]]) {
      if (f * 1.55 > h - 1) continue;
      for (const side of [-1, 1]) balconies.push(box(4.6, 0.55, 1, x, f * 1.55, side * 4.9));
    }
  }
  part(1, balconies, { base: '#e6e0f2', accent: violet, win: 0, glow: 0.05 });
  part(1, [box(6.3, 0.35, 9.3, -4.5, 22), box(6.3, 0.35, 9.3, 4.5, 16), box(3.2, 1.6, 3, 0, 11)], { base: '#3a2d5c', accent: violet, win: 0, glow: 0.5 });
  part(1, [new THREE.CylinderGeometry(0.35, 0.9, 13, 12).translate(6, 6.5, -11)], { base: '#e8ecf5', accent: violet, win: 0, glow: 0.04 });
  part(1, [new THREE.SphereGeometry(1.9, 24, 16).translate(6, 14, -11)], { base: '#ffcc55', accent: '#ffb02e', win: 0, glow: 0.55 });

  // Шымкент: магазин с витриной, козырьком и вывеской
  const shop = box(14, 4.6, 9);
  part(2, [shop.clone()], { base: '#d8c3a8', accent: amber, cell: [2, 3.6], lit: 0.93, lamp: 1 });
  part(2, [box(14.5, 0.5, 9.5, 0, 4.6), box(8, 2.6, 0.4, 0, 5.1, 4.2)], { base: '#4a3120', accent: amber, win: 0, glow: 0.03 });
  const stripes = Array.from({ length: 14 }, (_, i) => box(1, 0.16, 2, 0, 0, 0).rotateX(0.32).translate(-6.5 + i, 3.35, 5.4));
  part(2, stripes.filter((_, i) => i % 2 === 0), { base: '#ff9d3c', accent: amber, win: 0, glow: 0.35 });
  part(2, stripes.filter((_, i) => i % 2 === 1).map((g) => g.clone()), { base: '#fff4e2', accent: '#ffffff', win: 0, glow: 0.12 });
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 256;
  const pen = signCanvas.getContext('2d');
  if (pen) {
    pen.font = '800 150px system-ui, sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = '#ffd9a0';
    pen.fillText('МАГАЗИН', 512, 136, 960);
  }
  const sign = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(7.6, 1.9)),
    keep(new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(signCanvas)), transparent: true, color: new THREE.Color(2, 1.5, 1) })),
  );
  sign.position.copy(SITES[2]).add(new THREE.Vector3(0, 6.4, 4.45));
  scene.add(sign);

  // 1000 токенов: точка на поверхности каждого из трёх зданий, снизу вверх
  const surfaces = [[...tower, box(12, 2.4, 12)], slabA, [shop, box(8, 2.6, 0.4, 0, 5.1, 4.2)]];
  const cloud = keep(new THREE.BufferGeometry());
  surfaces.forEach((list, site) => {
    const merged = mergeGeometries(list);
    list.forEach((g) => g.dispose());
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(merged)).build();
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const points = Array.from({ length: TOKENS }, () => {
      do sampler.sample(p, n); while (n.y < -0.5);
      return p.clone().addScaledVector(n, 0.3).add(SITES[site]);
    }).sort((a, b) => a.y - b.y);
    cloud.setAttribute(['position', 'p1', 'p2'][site], new THREE.Float32BufferAttribute(points.flatMap((v) => v.toArray()), 3));
    merged.dispose();
  });
  cloud.setAttribute('aRnd', new THREE.Float32BufferAttribute(Array.from({ length: TOKENS * 3 }, rnd), 3));
  cloud.setAttribute('aIdx', new THREE.Float32BufferAttribute(Array.from({ length: TOKENS }, (_, i) => i), 1));
  const tokenUniforms = {
    ...shared,
    uStage: { value: 0 },
    uAssemble: { value: reduced ? 1 : 0 },
    uBurst: { value: 0 },
    uPx: { value: 1 },
    uSold: { value: new THREE.Vector3(...ASSET_VIEWS.map((a) => a.sold)) },
    uShare: { value: new THREE.Vector3() },
    uCenter: { value: SITES.map((s, i) => s.clone().setY(SITE_HEIGHT[i] * 0.4)) },
    uColor: { value: ASSET_VIEWS.map((a) => new THREE.Color(a.accent)) },
  };
  const tokens = new THREE.Points(cloud, keep(new THREE.ShaderMaterial({
    vertexShader: tokenVert, fragmentShader: tokenFrag, uniforms: tokenUniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
  tokens.frustumCulled = false;
  scene.add(tokens);

  // Финальный проход: свечение, цветокоррекция и стекло
  const post = {
    tScene: { value: target.texture },
    uRes: { value: new THREE.Vector2(1, 1) },
    uRatio: { value: 1 },
    ...shared,
    uRect: { value: Array.from({ length: MAX_GLASS }, () => new THREE.Vector4()) },
    uMeta: { value: Array.from({ length: MAX_GLASS }, () => new THREE.Vector4()) },
    uCount: { value: 0 },
    uRefr: { value: 0 }, uThick: { value: 0 }, uBlur: { value: 0 }, uDisp: { value: 0 }, uSpec: { value: 0 }, uTint: { value: 0 },
    uClip: { value: 0 },
    uLight: { value: new THREE.Vector2() },
    uTintCol: { value: new THREE.Color() },
  };
  const postScene = new THREE.Scene();
  const quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({
    vertexShader: postVert, fragmentShader: postFrag, uniforms: post, depthTest: false, depthWrite: false,
    defines: { MAX_GLASS, TAPS: light ? 6 : 14 },
  })));
  quad.frustumCulled = false;
  postScene.add(quad);
  const postCamera = new THREE.Camera();

  // Размеры и качество
  let width = 1;
  let height = 1;
  let quality = 1;
  const resize = () => {
    width = Math.max(host.clientWidth, 1);
    height = Math.max(host.clientHeight, 1);
    const ratio = Math.min(window.devicePixelRatio, lite ? 1.5 : light ? 1 : 1.75) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    target.setSize(Math.round(width * ratio), Math.round(height * ratio));
    post.uRes.value.set(width, height);
    post.uRatio.value = ratio;
    tokenUniforms.uPx.value = (height * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  // Ввод
  const pointer = { x: -9999, y: -9999, down: false, overControl: false };
  let drag: { x: number; y: number; moved: number } | null = null;
  const orbit = { az: 0, el: 0, tAz: 0, tEl: 0 };
  let burst = 0;
  const interactive = 'a,button,input,select,label,[data-panel]';
  const onDown = (e: PointerEvent) => {
    const el = e.target as Element;
    pointer.down = true;
    pointer.overControl = Boolean(el.closest('input,[data-panel]'));
    if (e.isPrimary && e.button === 0 && !el.closest(interactive) && !el.closest('.glass')) drag = { x: e.clientX, y: e.clientY, moved: 0 };
  };
  const onMove = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    orbit.tAz -= dx * 0.007;
    orbit.tEl = THREE.MathUtils.clamp(orbit.tEl + dy * 0.004, -0.2, 0.85);
    if (drag.moved > 6) window.getSelection()?.removeAllRanges();
  };
  const onUp = () => {
    if (drag && drag.moved < 6 && !reduced) burst = 1;
    drag = null;
    pointer.down = false;
  };
  const onCancel = () => {
    drag = null;
    pointer.down = false;
    pointer.x = pointer.y = -9999;
  };
  root.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  document.documentElement.addEventListener('pointerleave', onCancel);

  const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-stage]'));
  const nav = root.querySelector<HTMLElement>('nav');
  const glassEls: GlassEl[] = Array.from(root.querySelectorAll<HTMLElement>('.glass')).map((el) => ({ el, x: 0, y: 0, s: 0, vx: 0, vy: 0, vs: 0, hover: 0 }));

  const readStage = () => {
    const mid = scroller.scrollTop + scroller.clientHeight / 2;
    const centers = sections.map((s) => s.offsetTop + s.offsetHeight / 2);
    if (mid <= centers[0]) return 0;
    for (let i = 1; i < centers.length; i++) {
      if (mid < centers[i]) return i - 1 + (mid - centers[i - 1]) / (centers[i] - centers[i - 1]);
    }
    return centers.length - 1;
  };

  const updateGlass = (dt: number, scrollSpeed: number) => {
    const { glass, day } = getScene();
    const clip = nav?.getBoundingClientRect().bottom ?? 0;
    post.uClip.value = clip;
    let count = 0;
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    for (const g of glassEls) {
      const before = g.el.getBoundingClientRect();
      if (before.bottom < -80 || before.top > height + 80 || before.width === 0) continue;
      const cx = before.left + before.width / 2;
      const cy = before.top + before.height / 2;
      const inside = pointer.x > before.left && pointer.x < before.right && pointer.y > before.top && pointer.y < before.bottom;
      const press = inside && pointer.down && !pointer.overControl;
      const amount = reduced ? 0 : glass.elasticity;
      const tx = inside ? THREE.MathUtils.clamp((pointer.x - cx) * 0.06, -9, 9) * amount : 0;
      const ty = (inside ? THREE.MathUtils.clamp((pointer.y - cy) * 0.06, -9, 9) : 0) * amount;
      const ts = ((press ? -0.05 : inside ? 0.012 : 0) + THREE.MathUtils.clamp(scrollSpeed * 0.00002, -0.03, 0.03)) * amount;
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        g.vx += ((tx - g.x) * 190 - g.vx * 13) * h;
        g.vy += ((ty - g.y) * 190 - g.vy * 13) * h;
        g.vs += ((ts - g.s) * 190 - g.vs * 11) * h;
        g.x += g.vx * h;
        g.y += g.vy * h;
        g.s += g.vs * h;
      }
      g.hover += ((inside ? 1 : 0) - g.hover) * Math.min(1, dt * 8);
      const still = Math.abs(g.x) + Math.abs(g.y) + Math.abs(g.s) * 100 < 0.02;
      g.el.style.transform = still ? '' : `translate(${g.x.toFixed(2)}px,${g.y.toFixed(2)}px) scale(${(1 + g.s).toFixed(4)},${(1 - g.s * 0.8).toFixed(4)})`;
      const r = g.el.getBoundingClientRect();
      if (count === MAX_GLASS) break;
      const min = Math.min(r.width, r.height) / 2;
      const radius = g.el.dataset.shape === 'pill' ? min : Math.min(glass.radius, min);
      post.uRect.value[count].set(r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2);
      post.uMeta.value[count].set(radius, 1, g.el.closest('nav') ? 0 : 1, g.hover);
      count++;
    }
    post.uCount.value = count;
    post.uRefr.value = glass.refraction;
    post.uThick.value = glass.thickness;
    post.uBlur.value = glass.blur;
    post.uDisp.value = glass.dispersion;
    post.uSpec.value = glass.specular;
    post.uTint.value = glass.tint;
    const angle = (glass.lightAngle * Math.PI) / 180;
    post.uLight.value.set(Math.cos(angle), -Math.sin(angle));
    const hex = glass.tintColor || (day ? '#ffffff' : '#0a1226');
    post.uTintCol.value.setRGB(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255, THREE.LinearSRGBColorSpace);
  };

  let stage = readStage();
  let zoom = getScene().zoom;
  let last = performance.now();
  let lastScroll = scroller.scrollTop;
  let slow = 0;
  let frames = 0;
  let raf = 0;
  const look = new THREE.Vector3();
  const damp = (from: number, to: number, speed: number, dt: number) => (reduced ? to : from + (to - from) * (1 - Math.exp(-speed * dt)));

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    const dt = Math.min(Math.max(raw, 0.001), 0.05);
    last = now;
    const state = getScene();
    if (!reduced) shared.uTime.value += dt;
    const time = shared.uTime.value;
    shared.uDay.value = damp(shared.uDay.value, state.day ? 1 : 0, 2.2, dt);

    const goal = readStage();
    if (Math.abs(goal - stage) > 0.25) orbit.tAz = orbit.tEl = 0;
    stage = damp(stage, goal, 5, dt);
    zoom = damp(zoom, state.zoom, 6, dt);
    orbit.az = damp(orbit.az, orbit.tAz, 8, dt);
    orbit.el = damp(orbit.el, orbit.tEl, 8, dt);

    // Камера
    const i = Math.min(Math.floor(stage), SHOTS.length - 2);
    const a = SHOTS[i];
    const b = SHOTS[i + 1];
    const k = THREE.MathUtils.smoothstep(stage - i, 0.12, 0.88);
    const mix = (key: 'y' | 'dist' | 'az' | 'el' | 'x' | 'my') => THREE.MathUtils.lerp(a[key], b[key], k);
    const travel = a.site === b.site ? 0 : Math.sin(Math.PI * k);
    const narrow = width < 768;
    look.lerpVectors(SITES[a.site], SITES[b.site], k);
    look.y = mix('y');
    const sway = reduced ? 0 : Math.sin(time * 0.13) * 0.13 + (pointer.x > -999 ? (pointer.x / width - 0.5) * 0.08 : 0);
    const az = mix('az') + orbit.az + sway;
    const el = THREE.MathUtils.clamp(mix('el') + orbit.el + travel * 0.22, 0.06, 1.35);
    const dist = (mix('dist') * (narrow ? 1.25 : 1) + travel * 26) / zoom;
    camera.position.set(look.x + Math.sin(az) * Math.cos(el) * dist, look.y + Math.sin(el) * dist, look.z + Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(look);
    camera.aspect = width / height;
    const shiftX = narrow ? 0 : -mix('x') * width;
    const shiftY = narrow ? mix('my') * height : 0;
    camera.setViewOffset(width, height, shiftX, shiftY, width, height);

    // Здания вырастают, когда камера к ним подлетает
    reveal.forEach((uniform, site) => {
      const seen = site === 0 || stage > site + 0.35;
      if (!seen || uniform.value >= FULL) return;
      uniform.value += dt * SITE_HEIGHT[site] * 0.42;
      if (uniform.value > SITE_HEIGHT[site] + 1) uniform.value = FULL;
    });
    sign.visible = reveal[2].value >= FULL;

    tokenUniforms.uAssemble.value = Math.min(1, tokenUniforms.uAssemble.value + dt / 2.8);
    tokenUniforms.uStage.value = THREE.MathUtils.clamp(stage - 1, 0, 2);
    burst = Math.max(0, burst - dt / 2.4);
    const u = 1 - burst;
    tokenUniforms.uBurst.value = burst > 0 ? Math.sin(Math.PI * Math.pow(u, 0.45)) : 0;
    const share = tokenUniforms.uShare.value;
    ASSET_VIEWS.forEach((asset, index) => share.setComponent(index, damp(share.getComponent(index), state.shares[asset.id], 10, dt)));

    const scroll = scroller.scrollTop;
    updateGlass(dt, (scroll - lastScroll) / dt);
    lastScroll = scroll;

    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCamera);
    root.dataset.gl = 'ready';

    // Если кадры стабильно медленные, снижаем разрешение сцены (текст остаётся чётким).
    if (raw < 0.25) {
      frames++;
      if (raw > 0.026) slow++;
      if (frames >= 45) {
        if (slow > 25 && quality > 0.5) {
          quality = Math.max(0.5, quality * 0.8);
          resize();
        }
        frames = slow = 0;
      }
    }
  };
  // Ждём компиляцию шейдеров: до этого момента стекло рисует CSS.
  let stopped = false;
  Promise.all([renderer.compileAsync(scene, camera), renderer.compileAsync(postScene, postCamera)])
    .catch((error) => console.warn('Предкомпиляция шейдеров не удалась', error))
    .then(() => {
      if (stopped) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    });

  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    observer.disconnect();
    root.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    document.documentElement.removeEventListener('pointerleave', onCancel);
    glassEls.forEach(({ el }) => { el.style.transform = ''; });
    delete root.dataset.gl;
    disposables.forEach((item) => item.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
