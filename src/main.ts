import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import type { Catalog, Layer, Manifest, Part, Unit } from './types';
import { buildSearchIndex, search } from './search';

// three-mesh-bvh でタップ判定を高速化
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const isSmall = () => window.matchMedia('(max-width: 760px)').matches;

// ---------------- 色 ----------------
const COLORS: Record<Layer, number> = { bone: 0xe6d9bb, cartilage: 0xaec7d8, muscle: 0x9e342d, tendon: 0xe6e4da, eye: 0xf2efe8 };
const MAT_PARAMS: Record<Layer, THREE.MeshStandardMaterialParameters> = {
  bone: { roughness: 0.7, metalness: 0 },
  cartilage: { roughness: 0.45, metalness: 0 },
  muscle: { roughness: 0.55, metalness: 0 },
  tendon: { roughness: 0.38, metalness: 0 }, // 腱・靱帯は光沢のある白
  eye: { roughness: 0.3, metalness: 0 },
};
// 眼球の各部の色（角膜は透明にして虹彩が見えるようにする）
const EYE_LOOK: [RegExp, THREE.MeshStandardMaterialParameters][] = [
  [/cornea/i, { color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false }],
  [/iris/i, { color: 0x5b3b27, roughness: 0.5 }],
  [/lens/i, { color: 0xe8dcb5, roughness: 0.2 }],
  [/vitreous/i, { color: 0xd6e2e6, roughness: 0.2 }],
  [/choroid/i, { color: 0x4a2229, roughness: 0.6 }],
  [/retina/i, { color: 0xc6714f, roughness: 0.55 }],
  [/suspensory/i, { color: 0xe6e4da, roughness: 0.4 }],
  [/sclera/i, { color: 0xf2efe8, roughness: 0.32 }],
];
// 隣り合う筋の境目が分かるよう、部品ごとに明るさ・色味をわずかに変える（IDから決まるので毎回同じ）
const partMaterials = new Map<string, THREE.MeshStandardMaterial>();
function hash01(s: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}
function materialFor(id: string, layer: Layer) {
  let m = partMaterials.get(id);
  if (!m && layer === 'eye') {
    const en = parts.get(id)?.en ?? '';
    const look = EYE_LOOK.find(([re]) => re.test(en))?.[1] ?? {};
    m = new THREE.MeshStandardMaterial({ color: COLORS.eye, ...MAT_PARAMS.eye, ...look });
    partMaterials.set(id, m);
  }
  if (!m) {
    const c = new THREE.Color(COLORS[layer]);
    if (layer === 'muscle') c.offsetHSL((hash01(id, 1) - 0.5) * 0.025, (hash01(id, 2) - 0.5) * 0.12, (hash01(id, 3) - 0.5) * 0.09);
    else if (layer === 'bone') c.offsetHSL(0, 0, (hash01(id, 3) - 0.5) * 0.04);
    m = new THREE.MeshStandardMaterial({ color: c, ...MAT_PARAMS[layer] });
    partMaterials.set(id, m);
  }
  return m;
}
const selectedMaterial = new THREE.MeshStandardMaterial({ color: 0xff8c1a, emissive: 0x7a3300, emissiveIntensity: 0.35, roughness: 0.5 });

// ---------------- three.js ----------------
const canvas = $<HTMLCanvasElement>('viewport');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
const coarseDevice = window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarseDevice ? 1.75 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f5f7);
// 室内の柔らかい環境光（面の向きによる明暗がなめらかに出て、立体感が増す）
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.38;
const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8f8478, 0.55));
// カメラに追従するライト: 左上からの主光源＋後方からの輪郭光
const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
keyLight.position.set(-0.5, 0.9, 0.35);
camera.add(keyLight, keyLight.target);
keyLight.target.position.set(0, 0, -1);
const rimLight = new THREE.DirectionalLight(0xfff4ea, 0.8);
rimLight.position.set(0.6, 0.4, -1.2);
camera.add(rimLight, rimLight.target);
rimLight.target.position.set(0, 0, -1);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.screenSpacePanning = true;
controls.zoomToCursor = true;
controls.minDistance = 0.04;
controls.maxDistance = 8;
controls.rotateSpeed = 0.8;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

const root = new THREE.Group();
scene.add(root);

// ---------------- 陰影強調（アンビエントオクルージョン） ----------------
// 筋と筋の境目や奥まった所を暗くして、重なり・厚みを分かりやすくする
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, 1, 1);
gtao.updateGtaoMaterial({ radius: 0.035, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 16 });
gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
gtao.blendIntensity = 1.0;
composer.addPass(gtao);
composer.addPass(new OutputPass());
const params0 = new URLSearchParams(location.search);
let aoOn = params0.get('ao') ? params0.get('ao') === '1' : !coarseDevice;
let needsRender = true;
const requestRender = () => (needsRender = true);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  if (!w || !h) return; // 非表示タブなどで0になる場合は無視
  renderer.setSize(w, h, false);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  requestRender();
  if (!Number.isFinite(camera.position.x + camera.position.y + camera.position.z)) resetView(false);
}
window.addEventListener('resize', resize);
resize();

// ---------------- データ ----------------
let catalog: Catalog;
const parts = new Map<string, Part>();
const units = new Map<string, Unit>();
// 部品ID → 形状（BodyParts3D は1つ、Z-Anatomy の筋は「筋の部分」と「腱の部分」の2つ）
const meshes = new Map<string, THREE.Mesh[]>();
const allMeshes = () => [...meshes.values()].flat();
const sideJa = (u: { side: string }) => (u.side === 'R' ? '右' : u.side === 'L' ? '左' : '');
const LAYER_JA: Record<Layer, string> = { bone: '骨', cartilage: '軟骨', muscle: '筋', tendon: '腱・靱帯', eye: '眼球' };

// ---------------- 状態 ----------------
interface Snapshot { removed: string[]; layers: { skeleton: boolean; muscle: boolean; tendon: boolean; eye: boolean } }
const state = {
  removed: [] as string[], // 外したユニットID（外した順）
  layers: { skeleton: true, muscle: true, tendon: true, eye: true },
  selected: null as string | null,
  isolate: null as null | { unitId: string; camPos: THREE.Vector3; target: THREE.Vector3; selected: string | null },
};
const undoStack: Snapshot[] = [];
const snapshot = (): Snapshot => ({ removed: [...state.removed], layers: { ...state.layers } });
function pushUndo() {
  undoStack.push(snapshot());
  if (undoStack.length > 100) undoStack.shift();
}
function hiddenParts(): Set<string> {
  const s = new Set<string>();
  for (const uid of state.removed) for (const m of units.get(uid)?.members ?? []) s.add(m);
  return s;
}
const layerOn = (l: Layer) => (l === 'muscle' ? state.layers.muscle : l === 'tendon' ? state.layers.tendon : l === 'eye' ? state.layers.eye : state.layers.skeleton);

function applyVisibility() {
  const hidden = hiddenParts();
  const iso = state.isolate ? new Set(units.get(state.isolate.unitId)!.members) : null;
  const sel = state.selected ? new Set(units.get(state.selected)!.members) : null;
  for (const [id, list] of meshes) {
    const p = parts.get(id)!;
    const visible = iso ? iso.has(id) : layerOn(p.layer) && !hidden.has(id);
    for (const mesh of list) {
      mesh.visible = visible;
      // 筋の中の腱の部分（腹直筋の腱画など）は腱の色で表示
      const tendonPiece = mesh.userData.tissue === 'tendon' && p.layer !== 'tendon';
      mesh.material = sel?.has(id) ? selectedMaterial : tendonPiece ? materialFor(`${id}#tendon`, 'tendon') : materialFor(id, p.layer);
    }
  }
  requestRender();
  renderUI();
}

// ---------------- カメラ ----------------
const anim = { active: false, t0: 0, dur: 450, fromPos: new THREE.Vector3(), fromTgt: new THREE.Vector3(), toPos: new THREE.Vector3(), toTgt: new THREE.Vector3() };
function animateTo(pos: THREE.Vector3, tgt: THREE.Vector3, dur = 450) {
  anim.active = true;
  anim.t0 = performance.now();
  anim.dur = dur;
  anim.fromPos.copy(camera.position);
  anim.fromTgt.copy(controls.target);
  anim.toPos.copy(pos);
  anim.toTgt.copy(tgt);
}
function fitDistance(size: THREE.Vector3) {
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  // 下部パネル分の余白を考慮
  const usable = isSmall() ? 0.72 : 0.86;
  const dv = size.y / 2 / Math.tan(vFov / 2) / usable;
  const dh = Math.max(size.x, size.z) / 2 / Math.tan(hFov / 2) / 0.9;
  return Math.max(dv, dh) + size.z / 2;
}
let bodyBox = new THREE.Box3(new THREE.Vector3(-0.33, 0, -0.13), new THREE.Vector3(0.33, 1.71, 0.13));
function homeView(): { pos: THREE.Vector3; tgt: THREE.Vector3 } {
  const c = bodyBox.getCenter(new THREE.Vector3());
  const s = bodyBox.getSize(new THREE.Vector3());
  const d = fitDistance(s);
  // 下部パネルぶん少し下げて全身が隠れないようにする
  const tgt = c.clone().add(new THREE.Vector3(0, isSmall() ? -s.y * 0.08 : -s.y * 0.02, 0));
  return { pos: tgt.clone().add(new THREE.Vector3(0, 0, d)), tgt };
}
function resetView(animate = true) {
  const { pos, tgt } = homeView();
  if (animate) animateTo(pos, tgt);
  else { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); }
}
function unitBox(unit: Unit): THREE.Box3 | null {
  const box = new THREE.Box3();
  let any = false;
  for (const id of unit.members) {
    for (const m of meshes.get(id) ?? []) { box.expandByObject(m); any = true; }
  }
  return any ? box : null;
}
function focusUnit(unit: Unit, closer = 1) {
  const box = unitBox(unit);
  if (!box) { pendingFocus = unit.id; toast('この部位はまだ読み込み中です。読み込み後にズームします'); return; }
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.03);
  const dir = camera.position.clone().sub(controls.target).normalize();
  // 縦長画面では水平画角の方が狭いので、狭い方の画角で収める
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
  const d = (r / Math.sin(Math.min(vFov, hFov) / 2)) * (isSmall() ? 1.25 : 1.1) * closer;
  animateTo(c.clone().add(dir.multiplyScalar(d)), c);
}
function setViewDir(dir: 'front' | 'back' | 'right' | 'left') {
  const d = camera.position.distanceTo(controls.target);
  // 患者の右 = −X、前 = +Z
  const v = { front: [0, 0, 1], back: [0, 0, -1], right: [-1, 0, 0], left: [1, 0, 0] }[dir];
  animateTo(controls.target.clone().add(new THREE.Vector3(...v).multiplyScalar(d)), controls.target.clone());
}
let pendingFocus: string | null = null;

// ---------------- 読み込み ----------------
const params = new URLSearchParams(location.search);
const coarse = window.matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
const lod = params.get('lod') === 'low' || params.get('lod') === 'high' ? params.get('lod')! : coarse ? 'low' : 'high';

const splashShownAt = performance.now();
function hideSplash() {
  // 一瞬で消えてちらつかないよう、最低 0.6 秒は表示
  const wait = Math.max(0, 600 - (performance.now() - splashShownAt));
  setTimeout(() => $('splash').classList.add('hide'), wait);
}
async function loadAll() {
  const [cat, man] = await Promise.all([
    fetch('data/catalog.json').then((r) => { if (!r.ok) throw new Error('catalog'); return r.json() as Promise<Catalog>; }),
    fetch('models/manifest.json').then((r) => { if (!r.ok) throw new Error('manifest'); return r.json() as Promise<Manifest>; }),
  ]);
  catalog = cat;
  for (const p of cat.parts) parts.set(p.id, p);
  for (const g of cat.groups) {
    units.set(g.id, {
      id: g.id, kind: 'group', ja: g.ja ?? g.en, en: g.en, side: g.side, layer: g.layer, members: g.members,
      supplemented: g.source !== 'zanatomy' && (g.nameSource === 'supplement' || g.nameSource === 'missing'), group: g,
      zanatomy: g.source === 'zanatomy',
    });
  }
  for (const p of cat.parts) {
    units.set(p.id, {
      id: p.id, kind: 'part', ja: p.ja ?? p.en, en: p.en, side: p.side, layer: p.layer, members: [p.id],
      supplemented: p.source !== 'zanatomy' && p.nameSource !== 'official', part: p,
      zanatomy: p.source === 'zanatomy',
    });
  }
  buildSearchIndex([...units.values()]);
  renderUnmapped();

  const files = man.lods[lod];
  const order = man.chunks.filter((c) => files[c]);
  const total = order.reduce((a, c) => a + files[c].bytes, 0);
  let done = 0;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const loadingEl = $('loading');
  const fill = $('loading-fill');
  const text = $('loading-text');
  let loadedChunks = 0;
  // 骨格を先に、筋は部位ごとに順次（2本並列）
  const queue = [...order];
  const worker = async () => {
    while (queue.length) {
      const chunk = queue.shift()!;
      const gltf = await loader.loadAsync(files[chunk].file);
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // 形状が複数ある部品は、ノード（親）に部品IDが付いている
        const id = (mesh.userData.partId ?? mesh.parent?.userData.partId ?? mesh.name) as string;
        if (!parts.has(id)) return;
        mesh.userData.partId = id;
        mesh.userData.tissue = mesh.geometry.userData.tissue;
        mesh.geometry.computeBoundsTree();
        if (!meshes.has(id)) meshes.set(id, []);
        meshes.get(id)!.push(mesh);
      });
      root.add(gltf.scene);
      done += files[chunk].bytes;
      loadedChunks++;
      fill.style.width = `${Math.round((done / total) * 100)}%`;
      $('splash-fill').style.width = `${Math.max(8, Math.round((done / total) * 100))}%`;
      if (loadedChunks === 1) hideSplash(); // 最初の部位（骨格）が出たら起動画面を閉じる
      text.textContent = loadedChunks < order.length ? `モデルを読み込み中… ${loadedChunks}/${order.length}` : '';
      if (loadedChunks === 1) loadingEl.classList.add('bg');
      // 外した部品・選択状態を新しく読み込んだ部品にも反映（勝手に再表示しない）
      applyVisibility();
      if (pendingFocus && units.get(pendingFocus)!.members.every((m) => meshes.has(m))) {
        const u = units.get(pendingFocus)!;
        pendingFocus = null;
        focusUnit(u);
      }
    }
  };
  await Promise.all([worker(), worker()]);
  loadingEl.classList.add('done');
  // 全身の外形を実データから再計算（視点リセットに使用）
  bodyBox = new THREE.Box3().setFromObject(root);
}

// ---------------- 操作 ----------------
function select(unitId: string | null, opts: { focus?: boolean } = {}) {
  state.selected = unitId;
  if (unitId) {
    const u = units.get(unitId)!;
    if (!state.isolate && !layerOn(u.layer)) {
      if (u.layer === 'muscle') state.layers.muscle = true;
      else if (u.layer === 'tendon') state.layers.tendon = true;
      else if (u.layer === 'eye') state.layers.eye = true;
      else state.layers.skeleton = true;
      toast(`${u.layer === 'muscle' ? '筋肉' : u.layer === 'tendon' ? '腱・靱帯' : u.layer === 'eye' ? '眼球' : '骨格'}の表示をオンにしました`);
    }
    if (opts.focus) focusUnit(u);
  }
  applyVisibility();
}
function removeUnit(unitId: string) {
  if (state.removed.includes(unitId)) return;
  pushUndo();
  state.removed.push(unitId);
  if (state.selected === unitId) state.selected = null;
  applyVisibility();
  const u = units.get(unitId)!;
  toast(`${sideJa(u)}${u.ja} を外しました`);
}
function restoreUnit(unitId: string) {
  if (!state.removed.includes(unitId)) return;
  pushUndo();
  state.removed = state.removed.filter((x) => x !== unitId);
  applyVisibility();
}
function undo() {
  const s = undoStack.pop();
  if (!s) return;
  state.removed = s.removed;
  state.layers = s.layers;
  applyVisibility();
  toast('直前の操作を取り消しました');
}
function resetAll() {
  if (state.isolate) exitIsolate(false);
  if (state.removed.length || Object.values(state.layers).some((v) => !v)) pushUndo();
  state.removed = [];
  state.layers = { skeleton: true, muscle: true, tendon: true, eye: true };
  state.selected = null;
  applyVisibility();
  resetView();
  toast('すべて元に戻しました（取り消し可）');
}
function enterIsolate(unitId: string) {
  if (state.isolate) return;
  const u = units.get(unitId)!;
  if (!u.members.some((m) => meshes.has(m))) { toast('読み込み中です'); return; }
  state.isolate = { unitId, camPos: camera.position.clone(), target: controls.target.clone(), selected: state.selected };
  state.selected = null;
  applyVisibility();
  focusUnit(u, 0.9);
}
function exitIsolate(restoreCamera = true) {
  const iso = state.isolate;
  if (!iso) return;
  state.isolate = null;
  state.selected = iso.selected;
  applyVisibility();
  if (restoreCamera) animateTo(iso.camPos, iso.target);
}

// ---------------- タップ選択（ドラッグ中は選択しない） ----------------
const raycaster = new THREE.Raycaster();
const pointers = new Map<number, { x: number; y: number }>();
let gesture = { startX: 0, startY: 0, t: 0, multi: false, moved: false };
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) gesture = { startX: e.clientX, startY: e.clientY, t: performance.now(), multi: false, moved: false };
  else gesture.multi = true;
  closeSearch();
  if (isSmall()) setDrawer(false);
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  if (Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) > 7) gesture.moved = true;
});
const endPointer = (e: PointerEvent) => {
  const had = pointers.delete(e.pointerId);
  if (!had || pointers.size > 0) return;
  const isTap = !gesture.multi && !gesture.moved && performance.now() - gesture.t < 600 && e.type === 'pointerup' && e.button === 0;
  if (isTap) handleTap(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('dblclick', () => { if (state.selected) focusUnit(units.get(state.selected)!); });

function pick(x: number, y: number): string | null {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const visible = allMeshes().filter((m) => m.visible);
  const hit = raycaster.intersectObjects(visible, false)[0];
  return hit ? (hit.object.userData.partId as string) : null;
}
function handleTap(x: number, y: number) {
  const id = pick(x, y);
  if (!id) { if (!state.isolate) select(null); return; }
  if (state.isolate) return;
  const p = parts.get(id)!;
  // 部・頭に分かれた筋は筋全体を選択。すでに筋全体を選択中なら、その部位だけを選択
  let uid = p.group ?? id;
  if (p.group && state.selected === p.group) uid = id;
  select(uid);
}

// ---------------- UI ----------------
const infoBody = $('info-body'), infoEmpty = $('info-empty');
function sideLabel(u: Unit) {
  if (u.side === 'R') return '右';
  if (u.side === 'L') return '左';
  return '';
}
function renderInfo() {
  const uid = state.isolate ? state.isolate.unitId : state.selected;
  if (!uid) { infoBody.hidden = true; infoEmpty.hidden = false; return; }
  const u = units.get(uid)!;
  infoBody.hidden = false; infoEmpty.hidden = true;
  const sideEl = $('info-side');
  const sl = sideLabel(u);
  const note = u.part?.sideNote;
  sideEl.textContent = sl || (note === 'bilateral' ? '両側' : note ? '片側' : '正中');
  sideEl.className = `side${sl ? '' : ' none'}`;
  sideEl.title = sl ? `${sl}側` : note === 'bilateral' ? '公式名に左右の区別なし（左右両側をまとめて1部品）' : note ? '公式名に左右の区別なし（メッシュは片側のみ収録）' : '公式名に左右の区別なし';
  const nameEl = $('info-name');
  nameEl.textContent = `${sl ? sl + ' ' : ''}${u.ja}`;
  if (u.supplemented) nameEl.insertAdjacentHTML('beforeend', '<span class="badge supp" title="公式対応表に日本語名が無いため定訳で補完">名称補完</span>');
  if (u.zanatomy) nameEl.insertAdjacentHTML('beforeend', '<span class="badge za" title="BodyParts3D に無いため Z-Anatomy（CC BY-SA 4.0）から追加した構造">Z-Anatomy</span>');
  if (state.removed.includes(u.id)) nameEl.insertAdjacentHTML('beforeend', '<span class="badge removed">外し中</span>');
  const alt = u.part?.jaAlt.length ? ` ／ 別名: ${u.part.jaAlt.join('、')}` : '';
  const layerJa = LAYER_JA[u.layer];
  const tendonNote = u.part?.tendonJa ? ` ・ 白い部分は${u.part.tendonJa}` : u.zanatomy && u.layer === 'muscle' && u.part?.tissues?.includes('tendon') ? ' ・ 白い部分は腱' : '';
  const idText = u.kind === 'group' ? `構成 ${u.members.length}部位` : u.zanatomy ? '出典 Z-Anatomy' : `ID ${u.id}`;
  $('info-sub').textContent = `${u.en} ・ ${layerJa} ・ ${idText}${alt}${tendonNote}`;
  // グループの構成部位
  const mem = $('info-members');
  mem.innerHTML = '';
  const g = u.kind === 'group' ? u : u.part?.group ? units.get(u.part.group)! : null;
  if (g && !state.isolate) {
    const lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = '部位:';
    mem.append(lbl);
    const all = document.createElement('button');
    all.className = `chip${u.id === g.id ? ' on' : ''}`;
    all.textContent = '全体';
    all.onclick = () => select(g.id);
    mem.append(all);
    for (const m of g.members) {
      const pu = units.get(m)!;
      const b = document.createElement('button');
      b.className = `chip${u.id === m ? ' on' : ''}`;
      b.textContent = pu.ja.replace(`${g.ja}の`, '');
      b.onclick = () => select(m);
      mem.append(b);
    }
  }
  const removed = state.removed.includes(u.id);
  const btnRemove = $<HTMLButtonElement>('btn-remove');
  btnRemove.textContent = removed ? '戻す' : '外す';
  btnRemove.disabled = !!state.isolate;
  $<HTMLButtonElement>('btn-isolate').textContent = state.isolate ? '全身に戻る' : '単独で見る';
  $<HTMLButtonElement>('btn-isolate').disabled = !state.isolate && removed;
}
function renderRemoved() {
  const list = $('removed-list');
  $('removed-count').textContent = String(state.removed.length);
  list.innerHTML = '';
  if (!state.removed.length) { list.innerHTML = '<li class="empty">まだありません</li>'; return; }
  for (const uid of [...state.removed].reverse()) {
    const u = units.get(uid)!;
    const li = document.createElement('li');
    const nm = document.createElement('span');
    nm.className = 'nm';
    nm.textContent = `${sideJa(u) ? sideJa(u) + ' ' : ''}${u.ja}`;
    nm.title = '選択して位置を表示';
    nm.onclick = () => select(uid, { focus: true });
    const b = document.createElement('button');
    b.className = 'btn sm';
    b.textContent = '戻す';
    b.onclick = () => restoreUnit(uid);
    li.append(nm, b);
    list.append(li);
  }
}
function renderUI() {
  renderInfo();
  renderRemoved();
  $<HTMLInputElement>('layer-skeleton').checked = state.layers.skeleton;
  $<HTMLInputElement>('layer-muscle').checked = state.layers.muscle;
  $<HTMLInputElement>('layer-tendon').checked = state.layers.tendon;
  $<HTMLInputElement>('layer-eye').checked = state.layers.eye;
  $<HTMLButtonElement>('btn-undo').disabled = undoStack.length === 0 || !!state.isolate;
  const banner = $('isolate-banner');
  banner.hidden = !state.isolate;
  if (state.isolate) {
    const u = units.get(state.isolate.unitId)!;
    $('isolate-name').textContent = `${sideJa(u) ? sideJa(u) + ' ' : ''}${u.ja}`;
  }
  for (const id of ['layer-skeleton', 'layer-muscle', 'layer-tendon', 'layer-eye']) $<HTMLInputElement>(id).disabled = !!state.isolate;
}

let toastTimer = 0;
function toast(msg: string) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 2200);
}

function setDrawer(open: boolean) {
  $('drawer').classList.toggle('open', open);
  $('btn-menu').setAttribute('aria-expanded', String(open));
}

$('btn-menu').onclick = () => setDrawer(!$('drawer').classList.contains('open'));
$('btn-undo').onclick = undo;
for (const id of ['btn-reset-view', 'btn-reset-view-sm']) $(id).onclick = () => { if (state.isolate) exitIsolate(false); resetView(); };
for (const id of ['btn-reset-all', 'btn-reset-all-sm']) $(id).onclick = resetAll;
$('btn-deselect').onclick = () => (state.isolate ? exitIsolate() : select(null));
$('btn-remove').onclick = () => {
  const uid = state.selected;
  if (!uid) return;
  if (state.removed.includes(uid)) restoreUnit(uid); else removeUnit(uid);
};
$('btn-isolate').onclick = () => (state.isolate ? exitIsolate() : state.selected && enterIsolate(state.selected));
$('btn-exit-isolate').onclick = () => exitIsolate();
$('btn-focus').onclick = () => { const uid = state.isolate?.unitId ?? state.selected; if (uid) focusUnit(units.get(uid)!); };
$<HTMLInputElement>('layer-skeleton').onchange = (e) => { pushUndo(); state.layers.skeleton = (e.target as HTMLInputElement).checked; applyVisibility(); };
$<HTMLInputElement>('layer-muscle').onchange = (e) => { pushUndo(); state.layers.muscle = (e.target as HTMLInputElement).checked; applyVisibility(); };
$<HTMLInputElement>('layer-tendon').onchange = (e) => { pushUndo(); state.layers.tendon = (e.target as HTMLInputElement).checked; applyVisibility(); };
$<HTMLInputElement>('layer-eye').onchange = (e) => { pushUndo(); state.layers.eye = (e.target as HTMLInputElement).checked; applyVisibility(); };
const aoBox = $<HTMLInputElement>('opt-ao');
aoBox.checked = aoOn;
aoBox.onchange = () => { aoOn = aoBox.checked; requestRender(); };
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => (b.onclick = () => setViewDir(b.dataset.view as 'front')));
$('btn-credits').onclick = () => $<HTMLDialogElement>('dlg-credits').showModal();
$('btn-unmapped').onclick = () => $<HTMLDialogElement>('dlg-unmapped').showModal();
const lodBtn = $('btn-lod');
lodBtn.textContent = lod === 'low' ? '画質: 軽量（標準に切り替え）' : '画質: 標準（軽量に切り替え）';
lodBtn.onclick = () => { params.set('lod', lod === 'low' ? 'high' : 'low'); location.search = params.toString(); };
window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); }
  else if (e.key === 'Escape') { if (state.isolate) exitIsolate(); else select(null); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected && !state.isolate) removeUnit(state.selected);
});

// ---------------- 検索 ----------------
const input = $<HTMLInputElement>('search-input');
if (isSmall()) input.placeholder = '骨・筋肉を検索';
const results = $<HTMLUListElement>('search-results');
let activeIdx = 0;
let current: Unit[] = [];
function closeSearch() { results.hidden = true; }
function renderResults() {
  const q = input.value.trim();
  if (!q) { closeSearch(); return; }
  current = search(q, 40);
  results.innerHTML = '';
  if (!current.length) {
    results.innerHTML = '<li class="none">該当なし（未収録の可能性があります。メニューの「未収録・名称補完の一覧」参照）</li>';
  }
  current.forEach((u, i) => {
    const li = document.createElement('li');
    li.setAttribute('aria-selected', String(i === activeIdx));
    const side = sideJa(u);
    const parent = u.part?.group ? units.get(u.part.group)! : null;
    li.innerHTML = '';
    const s = document.createElement('span');
    s.className = 'side' + (side ? '' : ' none');
    s.style.cssText = 'min-width:28px;padding:2px 6px;font-size:13px';
    s.textContent = side || '—';
    const n = document.createElement('span');
    n.textContent = u.ja;
    n.style.cssText = 'flex:1;min-width:0';
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = LAYER_JA[u.layer];
    const sub = document.createElement('span');
    sub.className = 'sub';
    const bits = [parent ? `${parent.ja}の一部` : '', state.removed.includes(u.id) ? '外し中' : '', isSmall() ? '' : u.en].filter(Boolean);
    sub.textContent = bits.join(' ・ ');
    li.append(s, n, tag, sub);
    li.onpointerdown = (e) => e.preventDefault();
    li.onclick = () => chooseResult(u);
    results.append(li);
  });
  results.hidden = false;
}
function chooseResult(u: Unit) {
  input.value = '';
  input.blur();
  closeSearch();
  if (state.isolate) exitIsolate(false);
  select(u.id, { focus: true });
}
input.addEventListener('input', () => { activeIdx = 0; renderResults(); });
input.addEventListener('focus', () => { if (isSmall()) setDrawer(false); renderResults(); });
input.addEventListener('blur', () => setTimeout(closeSearch, 150));
input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { activeIdx = Math.min(activeIdx + 1, current.length - 1); renderResults(); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { activeIdx = Math.max(activeIdx - 1, 0); renderResults(); e.preventDefault(); }
  else if (e.key === 'Enter' && current[activeIdx]) chooseResult(current[activeIdx]);
  else if (e.key === 'Escape') { input.value = ''; closeSearch(); input.blur(); }
});

// ---------------- 未収録一覧 ----------------
function esc(s: string) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!); }
function renderUnmapped() {
  const r = catalog.report;
  const nB = catalog.parts.filter((p) => p.layer === 'bone').length;
  const nC = catalog.parts.filter((p) => p.layer === 'cartilage').length;
  const nM = catalog.parts.filter((p) => p.layer === 'muscle').length;
  const nT = catalog.parts.filter((p) => p.layer === 'tendon').length;
  const html: string[] = [];
  html.push(`<p>収録: 骨 ${nB}・軟骨 ${nC}・筋 ${nM}・腱/靱帯 ${nT}（計 ${catalog.parts.length} 部品）。公式データで対応が確認できないものは推測で補っていません。</p>`);
  html.push('<h3>触察で扱う主な構造のうち、公式OBJ（IS-A版）に無いもの</h3><ul>');
  for (const k of r.keyMissing) html.push(`<li>${esc(k.ja)}（${esc(k.en)}）</li>`);
  for (const k of r.partial) html.push(`<li>${esc(k.ja)}: ${esc(k.note)}</li>`);
  html.push('</ul>');
  if (r.zanatomy) {
    const st = r.zanatomy.fit.stats;
    html.push(`<h3>Z-Anatomy（CC BY-SA 4.0）から追加した構造</h3><p>BodyParts3D に無いため追加しました。画面では「Z-Anatomy」と表示します。両方にある体幹の筋 ${r.zanatomy.fit.landmarkPairs} 組を目印に位置を合わせ、共通の筋の表面のずれは中央値 ${st[st.length - 1].median_mm}mm（90% が ${st[st.length - 1].p90_mm}mm 以内）です。</p><ul>`);
    const seenZa = new Set<string>();
    for (const p of r.zanatomy.parts) { if (!seenZa.has(p.ja)) { seenZa.add(p.ja); html.push(`<li>${esc(p.ja)}</li>`); } }
    html.push('</ul><p>僧帽筋の3部は、Z-Anatomy の名前と公式対応表の和名がいずれも解剖学用語（下行部＝上部線維、上行部＝下部線維）と食い違うため、各部の高さで判定して表示しています。</p>');
    if (r.replaced.length) html.push(`<p>Z-Anatomy 版に置き換えた BodyParts3D の部品: ${r.replaced.map((x) => esc(x.ja ?? x.en)).join('、')}</p>`);
  }
  html.push(`<h3>収録している腱・靱帯（${r.tendons.length}）</h3><p>公式OBJに独立した部品として収録されているものだけです。多くの筋の腱は筋の形状に含まれています。</p><ul>`);
  const seen = new Set<string>();
  for (const t of r.tendons) { const k = t.ja ?? t.en; if (!seen.has(k)) { seen.add(k); html.push(`<li>${esc(k)}</li>`); } }
  html.push('</ul>');
  if (r.oneSided.length) {
    html.push('<h3>公式名に左右が無く、メッシュが片側のみのもの</h3><ul>');
    for (const p of r.oneSided) html.push(`<li>${esc(p.ja ?? p.en)}（${esc(p.en)}）: ${p.note === 'left-only-mesh' ? '左側' : '右側'}のみ</li>`);
    html.push('</ul>');
  }
  html.push(`<details><summary>名称補完 ${r.supplemented.length}件（公式対応表に日本語名が無く、定訳で表示名を補ったもの）</summary><table><tr><th>モデルID</th><th>英語名（公式）</th><th>表示名</th><th>規則</th></tr>`);
  for (const s of r.supplemented) html.push(`<tr><td>${s.id}</td><td>${esc(s.en)}</td><td>${esc(s.ja)}</td><td>${esc(s.rule)}</td></tr>`);
  html.push('</table></details>');
  html.push(`<details><summary>日本語名が確認できず英語名で表示 ${r.missingJa.length}件</summary><ul>`);
  for (const s of r.missingJa) html.push(`<li>${s.id} ${esc(s.en)}</li>`);
  html.push('</ul></details>');
  html.push(`<details><summary>重複のため除外したOBJ ${r.dedup.length}件</summary><ul>`);
  for (const d of r.dedup) html.push(`<li>${esc(d.en)}（${d.cid}）: ${d.removed} を除外し ${d.kept} を使用</li>`);
  html.push('</ul></details>');
  $('unmapped-body').innerHTML = html.join('');
}

// ---------------- ループ ----------------
function tick(now: number) {
  if (anim.active) {
    const t = Math.min((now - anim.t0) / anim.dur, 1);
    const k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    camera.position.lerpVectors(anim.fromPos, anim.toPos, k);
    controls.target.lerpVectors(anim.fromTgt, anim.toTgt, k);
    if (t >= 1) anim.active = false;
  }
  // 変化があったときだけ描画（スマホの電池・発熱対策）
  if (controls.update() || anim.active) needsRender = true;
  if (needsRender) {
    needsRender = false;
    if (aoOn) composer.render();
    else renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);
}
controls.addEventListener('start', () => (anim.active = false));
controls.addEventListener('change', requestRender);

if (!isSmall()) setDrawer(true);
resetView(false);
if (!Number.isFinite(camera.position.z)) camera.position.set(0, 0.85, 4);
requestAnimationFrame(tick);
renderUI();
loadAll().catch((err) => {
  console.error(err);
  hideSplash();
  $('loading-text').textContent = 'モデルを読み込めませんでした。README の「データの準備」を実行してください（public/models/ と public/data/catalog.json が必要）。';
  $('loading').classList.remove('bg');
});

// デバッグ・動作確認用（ブラウザのコンソールから参照）
Object.assign(window as unknown as Record<string, unknown>, {
  atlas: { state, units, meshes, parts, camera, controls, renderer, scene, composer, select, removeUnit, restoreUnit, enterIsolate, exitIsolate, undo, resetView, resetAll, focusUnit: (id: string) => focusUnit(units.get(id)!), pick },
});
