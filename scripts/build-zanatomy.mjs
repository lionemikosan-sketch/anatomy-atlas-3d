// Z-Anatomy（CC BY-SA 4.0）から、BodyParts3D に無い体幹の表層筋などを取り込む。
//
// 取り込む構造: 僧帽筋（下行部・横行部・上行部）、広背筋、腹直筋（腱画を含む）、白線、内腹斜筋、腹横筋、錐体筋
// 位置合わせ:
//   1) 両方に存在する体幹の筋（約130組）の外形から、Z-Anatomy(cm) → アプリ座標(m) のアフィン変換を最小二乗で求める
//   2) 共通の筋の表面どうしの最近点の差から、なめらかな補正量の場を作り（ガウス重み付き平均）、2回かけて局所的なずれを詰める
//   取り込む筋の頂点には 1) と 2) の同じ変換をかける（形そのものは変えない）
// 出力: data/build/zanatomy.json（build-catalog と build-models が読む）
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { MeshBVH } from 'three-mesh-bvh';
import { ROOT, computeOffset, makeTf, boundsToApp, parseObj, mergeGeoms, weldByPosition } from './lib-geom.mjs';

const FBX = path.join(ROOT, 'data/raw/zanatomy/MuscularSystem100.fbx');
const CATALOG = path.join(ROOT, 'data/build/catalog.json');
const OUT = path.join(ROOT, 'data/build/zanatomy.json');
for (const [f, how] of [[FBX, 'npm run fetch-zanatomy'], [CATALOG, 'npm run build-catalog']]) {
  if (!fs.existsSync(f)) { console.error(`見つかりません: ${path.relative(ROOT, f)}（先に ${how}）`); process.exit(1); }
}

// ---- 取り込む構造（Z-Anatomy のオブジェクト名 → 表示名） ----
// 僧帽筋の3部は、Z-Anatomy の名前と公式対応表の和名が解剖学用語(TA)と食い違うため、位置（上・中・下）で名前を付ける
const SIDES = { r: { side: 'R', en: 'right' }, l: { side: 'L', en: 'left' } };
const TARGETS = [
  { za: 'Latissimus_dorsi_muscle', ja: '広背筋', en: 'latissimus dorsi', layer: 'muscle' },
  { za: 'Rectus_abdominis_muscle', ja: '腹直筋', en: 'rectus abdominis', layer: 'muscle', tendonJa: '腱画・腱' },
  { za: 'Internal_abdominal_oblique_muscle', ja: '内腹斜筋', en: 'internal oblique', layer: 'muscle' },
  { za: 'Transversus_abdominis_muscle', ja: '腹横筋', en: 'transversus abdominis', layer: 'muscle' },
  { za: 'Pyramidalis_muscle', ja: '錐体筋', en: 'pyramidalis', layer: 'muscle' },
  { za: 'Ascending_part_of_trapezius_muscle', trapezius: true },
  { za: 'Transverse_part_of_trapezius_muscle', trapezius: true },
  { za: 'Descending_part_of_trapezius_muscle', trapezius: true },
];
const SINGLE = [{ za: 'Linea_alba', ja: '白線', en: 'Linea alba', layer: 'tendon', official: 'FMA11336' }];
// BodyParts3D の部品のうち、Z-Anatomy 版で置き換えるもの（重なって二重に表示されるのを防ぐ）
const REPLACES = { 'transverse part of right trapezius': 'R', 'transverse part of left trapezius': 'L' };

// ---- BodyParts3D 側 ----
const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
const bpParts = catalog.parts.filter((p) => p.source !== 'zanatomy');
const offset = computeOffset(bpParts);
const tf = makeTf(offset);
const bpByEn = new Map(bpParts.map((p) => [p.en.toLowerCase(), p]));

// ---- Z-Anatomy FBX ----
console.log('FBX を読み込み中 ...');
const buf = fs.readFileSync(FBX);
const fbx = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
fbx.updateMatrixWorld(true);
const zaMeshes = new Map();
fbx.traverse((o) => {
  if (!o.isMesh || zaMeshes.has(o.name)) return;
  const g = o.geometry;
  const P = g.attributes.position, v = new THREE.Vector3();
  const pos = new Float64Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i * 3); }
  const index = g.index ? Array.from(g.index.array) : Array.from({ length: P.count }, (_, i) => i);
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  const groups = g.groups.length ? g.groups : [{ start: 0, count: index.length, materialIndex: 0 }];
  const tris = []; // [a, b, c, materialName]
  for (const gr of groups) {
    const mname = mats[gr.materialIndex]?.name ?? '';
    for (let i = gr.start; i < gr.start + gr.count; i += 3) tris.push([index[i], index[i + 1], index[i + 2], mname]);
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pos[i + k]); max[k] = Math.max(max[k], pos[i + k]); }
  zaMeshes.set(o.name, { name: o.name, pos, tris, min, max });
});
console.log(`Z-Anatomy meshes: ${zaMeshes.size}`);

// ---- 共通の筋の対応づけ（名前で照合） ----
const targetNames = new Set([...TARGETS.flatMap((t) => [`${t.za}r`, `${t.za}l`]), ...SINGLE.map((s) => s.za)]);
const pairs = [];
for (const m of zaMeshes.values()) {
  if (targetNames.has(m.name)) continue;
  const mm = m.name.match(/^(.+?)([lr])$/);
  if (!mm) continue;
  const base = mm[1].replace(/_/g, ' ').toLowerCase().trim();
  const side = mm[2] === 'r' ? 'right' : 'left';
  const cands = [`${side} ${base}`, `${side} ${base.replace(/ muscle$/, '')}`];
  if (base.includes(' of ')) { const [a, b] = base.split(/ of (.+)/); cands.push(`${a} of ${side} ${b}`, `${a} of ${side} ${b.replace(/ muscle$/, '')}`); }
  const bp = cands.map((c) => bpByEn.get(c)).find(Boolean);
  if (!bp || bp.layer !== 'muscle') continue;
  const c = m.min.map((v, k) => (v + m.max[k]) / 2);
  if (c[1] < 80 || c[1] > 165 || Math.abs(c[0]) > 25) continue; // 体幹・肩甲帯の筋だけを目印に使う
  pairs.push({ za: m, bp });
}
console.log(`位置合わせの目印にする共通の筋: ${pairs.length} 組`);

// ---- 1) アフィン変換（外形の min / max / 中心を対応点として最小二乗） ----
function solve(A, b) { // 小さな連立一次方程式（ガウスの消去法）
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
const X = [], Y = [];
for (const { za, bp } of pairs) {
  const [bmin, bmax] = boundsToApp(bp.bounds, offset);
  const zc = za.min.map((v, k) => (v + za.max[k]) / 2), bc = bmin.map((v, k) => (v + bmax[k]) / 2);
  for (const [a, b] of [[za.min, bmin], [za.max, bmax], [zc, bc]]) { X.push([...a, 1]); Y.push(b); }
}
const affine = [0, 1, 2].map((k) => {
  const XtX = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => X.reduce((s, r) => s + r[i] * r[j], 0)));
  const Xty = [0, 1, 2, 3].map((i) => X.reduce((s, r, n) => s + r[i] * Y[n][k], 0));
  return solve(XtX, Xty);
});
const applyAffine = (x, y, z) => affine.map((a) => a[0] * x + a[1] * y + a[2] * z + a[3]);

// ---- 2) 局所補正の場 ----
const bvhOf = new Map();
function bpBVH(bp) {
  if (!bvhOf.has(bp.id)) {
    const g = mergeGeoms(bp.files.map((f) => parseObj(f, tf)));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setIndex(g.idx);
    bvhOf.set(bp.id, new MeshBVH(geo));
  }
  return bvhOf.get(bp.id);
}
const SIGMA = 0.03, VOXEL = 0.015, MAXD = 0.03;
const fields = []; // [{centers:[[x,y,z,dx,dy,dz]...]}]
function fieldAt(f, x, y, z) {
  let sw = Math.exp(-2), dx = 0, dy = 0, dz = 0; // 目印から遠い所では補正が0に近づく
  for (const c of f) {
    const r2 = (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2;
    if (r2 > 9 * SIGMA * SIGMA) continue;
    const w = Math.exp(-r2 / (2 * SIGMA * SIGMA));
    sw += w; dx += w * c[3]; dy += w * c[4]; dz += w * c[5];
  }
  return [dx / sw, dy / sw, dz / sw];
}
function warp(x, y, z) {
  let p = applyAffine(x, y, z);
  for (const f of fields) { const d = fieldAt(f, ...p); p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]; }
  return p;
}
const target = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
function measure() { // 目印の筋について、Z-Anatomy の頂点から BodyParts3D の表面までの距離
  const samples = [];
  for (const { za, bp } of pairs) {
    const bvh = bpBVH(bp);
    const n = za.pos.length / 3, step = Math.max(1, Math.floor(n / 500));
    for (let i = 0; i < n; i += step) {
      const p = warp(za.pos[i * 3], za.pos[i * 3 + 1], za.pos[i * 3 + 2]);
      bvh.closestPointToPoint(new THREE.Vector3(...p), target);
      samples.push([...p, target.point.x - p[0], target.point.y - p[1], target.point.z - p[2], target.distance]);
    }
  }
  return samples;
}
const stat = (s) => { const d = s.map((x) => x[6]).sort((a, b) => a - b); return { median_mm: +(d[d.length >> 1] * 1000).toFixed(1), p90_mm: +(d[Math.floor(d.length * 0.9)] * 1000).toFixed(1) }; };
const stats = [];
for (let round = 0; round < 3; round++) {
  const s = measure();
  stats.push(stat(s));
  console.log(`位置合わせ ${round === 0 ? '(アフィンのみ)' : `(局所補正 ${round} 回後)`}: 表面距離 中央値 ${stats.at(-1).median_mm}mm / 90% ${stats.at(-1).p90_mm}mm`);
  if (round === 2) break;
  const vox = new Map();
  for (const x of s) {
    if (x[6] > MAXD) continue; // 形が大きく違う所は使わない
    const k = x.slice(0, 3).map((v) => Math.floor(v / VOXEL)).join(',');
    const a = vox.get(k) ?? [0, 0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i++) a[i] += x[i];
    a[6]++; vox.set(k, a);
  }
  fields.push([...vox.values()].map((a) => a.slice(0, 6).map((v) => v / a[6])));
}

// ---- 3) 層の前後関係の補正 ----
// 2つのデータで筋の層の作り方がわずかに違うため、位置合わせ後も重なりの強い所で面が交差して表に出ることがある。
// ・腹壁の深層（内腹斜筋・腹横筋・腹直筋・錐体筋）が BodyParts3D の外腹斜筋・大胸筋より表に出た所 → 内側へ
// ・背部の表層（僧帽筋・広背筋）が BodyParts3D の深層の筋に埋もれた所 → 外側へ
// 動かすのは交差している頂点だけ（最大 MAX_FIX）。移動量を隣の頂点となじませて段差を作らない
const MAX_FIX = 0.025, MARGIN = 0.0015;
// 直す重なりの深さの上限。これより深い所は付着部（骨に筋が付く所）か、2つのデータの作りの違いなので動かさない
const MAX_DEPTH = { over: 0.008, under: 0.012 };
const MAX_TOTAL = 0.012; // 1頂点あたりの移動量の上限
function collisionBVH(bps) {
  const pos = [], idx = [];
  for (const bp of bps) {
    const g = mergeGeoms(bp.files.map((f) => parseObj(f, tf)));
    const base = pos.length / 3;
    for (const x of g.pos) pos.push(x);
    for (const i of g.idx) idx.push(i + base);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return { bvh: new MeshBVH(geo), geo };
}
const isEn = (re) => bpParts.filter((p) => p.layer === 'muscle' && re.test(p.en));
// 腹壁の深層より表にあるべき BodyParts3D の筋
const ABDOMEN_COVER = collisionBVH(isEn(/^(right|left) external oblique$|part of (right|left) pectoralis major$/i));
// 背部の表層より深くにあるべき BodyParts3D の筋（腕の筋・三角筋・大胸筋は付着部で前後が入れ替わるので除外）
// 肋骨・肩甲骨・椎骨も含める（鎖骨・上腕骨は付着部なので除く）
const BACK_DEEP = collisionBVH(bpParts.filter((p) => (p.layer === 'muscle' || p.layer === 'bone' || p.layer === 'cartilage') && p.files.length &&
  !/deltoid|pectoralis|biceps|triceps|brachialis|coracobrachialis|platysma|sternocleidomastoid|trapezius|clavicle|humerus/i.test(p.en) &&
  (() => { const [mn, mx] = boundsToApp(p.bounds, offset); return mx[1] > 0.9 && mn[1] < 1.6 && Math.min(Math.abs(mn[0]), Math.abs(mx[0])) < 0.2 && mn[2] < 0.0; })()));
const DEEP_ZA = /^(Internal_abdominal_oblique|Transversus_abdominis|Rectus_abdominis|Pyramidalis)/;
const SUPERFICIAL_ZA = /^(Latissimus_dorsi|(Ascending|Transverse|Descending)_part_of_trapezius)/;
const fixLog = [];
// 補正を広げる半径（膜状の筋の表裏が同じだけ動き、厚みが保たれる）。腹壁は広い板状なので広めにして凹みを作らない
const SIGMA_FIX = { over: 0.008, under: 0.02 };
function fixLayers(name, pts, tris) {
  const mode = DEEP_ZA.test(name) ? 'under' : SUPERFICIAL_ZA.test(name) ? 'over' : null;
  if (!mode) return;
  const { bvh, geo } = mode === 'under' ? ABDOMEN_COVER : BACK_DEEP;
  const P = geo.attributes.position, I = geo.index.array, N = geo.attributes.normal;
  const n = pts.length / 3;
  const orig = pts.slice();
  const hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const faceNormal = (A, B, C, out) => out.subVectors(C, B).cross(B.clone().sub(A)).normalize().negate();
  const radialOf = (x, z) => new THREE.Vector3(x, 0, z).normalize();
  const depthMax = MAX_DEPTH[mode];
  // 補正が必要な所を「位置と移動ベクトル」の標本として集める
  const collect = () => {
    const samples = [];
    const v = new THREE.Vector3(), nq = new THREE.Vector3();
    // (a) 取り込んだ筋の頂点が相手の面の反対側にある
    for (let i = 0; i < n; i++) {
      v.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
      if (mode === 'over' && Math.abs(v.x) > 0.17) continue; // 上腕への付着部は除く
      bvh.closestPointToPoint(v, hit);
      if (hit.distance > MAX_FIX) continue;
      const f = hit.faceIndex * 3;
      va.fromBufferAttribute(P, I[f]); vb.fromBufferAttribute(P, I[f + 1]); vc.fromBufferAttribute(P, I[f + 2]);
      faceNormal(va, vb, vc, nq);
      if (nq.dot(radialOf(v.x, v.z)) < 0.2) continue; // 相手の体表側の面だけ
      const sd = v.clone().sub(hit.point).dot(nq); // +: 相手の面より外
      if (mode === 'under' && sd > -MARGIN && sd < depthMax) samples.push([v.x, v.y, v.z, ...nq.clone().multiplyScalar(-(sd + MARGIN)).toArray()]);
      if (mode === 'over' && sd < MARGIN && sd > -depthMax) samples.push([v.x, v.y, v.z, ...nq.clone().multiplyScalar(MARGIN - sd).toArray()]);
    }
    // (b) 相手の頂点（肋骨の先端など）が取り込んだ筋の頂点の間を突き抜けている
    const zg = new THREE.BufferGeometry();
    zg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    zg.setIndex(tris.flatMap(([a, b, c]) => [a, b, c]));
    const zb = new MeshBVH(zg), ZI = zg.index.array;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pts[i * 3 + k]); mx[k] = Math.max(mx[k], pts[i * 3 + k]); }
    const q = new THREE.Vector3(), qn = new THREE.Vector3(), np = new THREE.Vector3();
    for (let j = 0; j < P.count; j++) {
      q.fromBufferAttribute(P, j);
      if (q.x < mn[0] - MAX_FIX || q.x > mx[0] + MAX_FIX || q.y < mn[1] - MAX_FIX || q.y > mx[1] + MAX_FIX || q.z < mn[2] - MAX_FIX || q.z > mx[2] + MAX_FIX) continue;
      if (mode === 'over' && Math.abs(q.x) > 0.17) continue;
      qn.fromBufferAttribute(N, j);
      if (qn.dot(radialOf(q.x, q.z)) < 0.2) continue; // 相手の体表側の頂点だけ
      zb.closestPointToPoint(q, hit);
      if (hit.distance > MAX_FIX) continue;
      const f = hit.faceIndex * 3;
      va.fromArray(pts, ZI[f] * 3); vb.fromArray(pts, ZI[f + 1] * 3); vc.fromArray(pts, ZI[f + 2] * 3);
      faceNormal(va, vb, vc, np);
      if (np.dot(radialOf(hit.point.x, hit.point.z)) < 0.2) continue; // 取り込んだ筋の体表側の面だけ
      const sd = q.clone().sub(hit.point).dot(np); // +: 相手の頂点が取り込んだ筋より外
      const p = hit.point;
      if (mode === 'over' && sd > -MARGIN && sd < depthMax) samples.push([p.x, p.y, p.z, ...np.clone().multiplyScalar(sd + MARGIN).toArray()]);
      if (mode === 'under' && sd < MARGIN && sd > -depthMax) samples.push([p.x, p.y, p.z, ...np.clone().multiplyScalar(-(MARGIN - sd)).toArray()]);
    }
    return samples;
  };
  // 標本から、なめらかな移動量の場を作って全頂点に適用（空間ハッシュで近傍だけ見る）
  const applyField = (samples) => {
    const sigma = SIGMA_FIX[mode], cell = sigma * 3, grid = new Map();
    const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (const smp of samples) { const k = key(smp[0], smp[1], smp[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(smp); }
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      let sw = 0, dx = 0, dy = 0, dz = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        for (const smp of grid.get(`${cx + a},${cy + b},${cz + c}`) ?? []) {
          const r2 = (x - smp[0]) ** 2 + (y - smp[1]) ** 2 + (z - smp[2]) ** 2;
          const w = Math.exp(-r2 / (2 * sigma * sigma));
          sw += w; dx += w * smp[3]; dy += w * smp[4]; dz += w * smp[5];
        }
      }
      if (!sw) continue;
      const k = 1 / Math.max(1, sw);
      pts[i * 3] += dx * k; pts[i * 3 + 1] += dy * k; pts[i * 3 + 2] += dz * k;
    }
    let maxMove = 0;
    for (let i = 0; i < n; i++) { // 元の位置からの移動量を MAX_TOTAL 以内に
      const ddx = pts[i * 3] - orig[i * 3], ddy = pts[i * 3 + 1] - orig[i * 3 + 1], ddz = pts[i * 3 + 2] - orig[i * 3 + 2];
      const l = Math.hypot(ddx, ddy, ddz);
      if (l > MAX_TOTAL) { const k = MAX_TOTAL / l; pts[i * 3] = orig[i * 3] + ddx * k; pts[i * 3 + 1] = orig[i * 3 + 1] + ddy * k; pts[i * 3 + 2] = orig[i * 3 + 2] + ddz * k; }
      maxMove = Math.max(maxMove, Math.min(l, MAX_TOTAL));
    }
    return maxMove;
  };
  let first = 0, last = 0, maxMove = 0;
  for (let it = 0; it < 5; it++) {
    const samples = collect();
    if (it === 0) first = samples.length;
    last = samples.length;
    if (!samples.length) break;
    maxMove = applyField(samples);
  }
  last = collect().length;
  fixLog.push({ name, mode, vertices: n, conflicts: first, remaining: last, maxMove_mm: +(maxMove * 1000).toFixed(1) });
  console.log(`  層の補正 ${name}: 交差・突き抜け ${first} → ${last}（最大移動 ${(maxMove * 1000).toFixed(1)}mm）`);
}

// ---- 取り込む筋 ----
function buildPieces(m) {
  // 位置合わせしてから頂点を結合し（隣接関係を作るため）、層の補正をかけてから筋・腱の部分に分ける
  const raw = [];
  for (let i = 0; i < m.pos.length; i += 3) raw.push(...warp(m.pos[i], m.pos[i + 1], m.pos[i + 2]));
  const key = new Map(), pts = [], remap = new Uint32Array(raw.length / 3);
  for (let i = 0; i < raw.length / 3; i++) {
    const k = `${Math.round(raw[i * 3] * 1e6)},${Math.round(raw[i * 3 + 1] * 1e6)},${Math.round(raw[i * 3 + 2] * 1e6)}`;
    if (!key.has(k)) { key.set(k, pts.length / 3); pts.push(raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]); }
    remap[i] = key.get(k);
  }
  const tris = m.tris.map(([a, b, c, mat]) => [remap[a], remap[b], remap[c], mat]).filter(([a, b, c]) => a !== b && b !== c && a !== c);
  fixLayers(m.name, pts, tris);
  const byTissue = new Map();
  for (const [a, b, c, mat] of tris) {
    const tissue = /tendon|ligament/i.test(mat) ? 'tendon' : 'muscle';
    if (!byTissue.has(tissue)) byTissue.set(tissue, []);
    byTissue.get(tissue).push(a, b, c);
  }
  return [...byTissue.entries()].map(([tissue, idx]) => {
    const w = weldByPosition(pts, idx);
    return { tissue, pos: w.pos.map((v) => Math.round(v * 1e6) / 1e6), idx: w.idx };
  });
}
const boundsOf = (pieces) => {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of pieces) for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.pos[i + k]); mx[k] = Math.max(mx[k], p.pos[i + k]); }
  return [mn, mx];
};
const parts = [], groups = [];
for (const [s, sd] of Object.entries(SIDES)) {
  const trap = [];
  for (const t of TARGETS) {
    const m = zaMeshes.get(`${t.za}${s}`);
    if (!m) { console.warn(`見つかりません: ${t.za}${s}`); continue; }
    const pieces = buildPieces(m);
    const part = {
      id: `ZA-${t.za}${s}`, zaName: m.name, source: 'zanatomy', side: sd.side, layer: t.layer ?? 'muscle', region: 'trunk',
      en: t.en ? `${sd.en[0].toUpperCase()}${sd.en.slice(1)} ${t.en}` : null, ja: t.ja ?? null, jaAlt: [], kana: [],
      nameSource: 'supplement', nameRule: 'Z-Anatomy（定訳で表示）', tendonJa: t.tendonJa,
      pieces, appBounds: boundsOf(pieces),
    };
    if (t.trapezius) trap.push(part);
    parts.push(part);
  }
  // 僧帽筋: 高さで上部・中部・下部を決め、TA の名称（下行部・横行部・上行部）を付ける
  trap.sort((a, b) => (b.appBounds[0][1] + b.appBounds[1][1]) - (a.appBounds[0][1] + a.appBounds[1][1]));
  const names = [['下行部', '上部線維', 'descending'], ['横行部', '中部線維', 'transverse'], ['上行部', '下部線維', 'ascending']];
  trap.forEach((p, i) => {
    p.ja = `僧帽筋の${names[i][0]}`;
    p.jaAlt = [`僧帽筋の${names[i][1]}`];
    p.en = `${names[i][2][0].toUpperCase()}${names[i][2].slice(1)} part of ${sd.en} trapezius`;
    p.nameRule = `Z-Anatomy（高さで上・中・下部を判定し解剖学用語で表示。Z-Anatomy名: ${p.zaName}）`;
    p.group = `G-${sd.side}-trapezius`;
  });
  groups.push({ id: `G-${sd.side}-trapezius`, en: `${sd.en[0].toUpperCase()}${sd.en.slice(1)} trapezius`, ja: '僧帽筋', kana: ['そうぼうきん'], nameSource: 'supplement', side: sd.side, layer: 'muscle', members: trap.map((p) => p.id), source: 'zanatomy' });
}
for (const t of SINGLE) {
  const m = zaMeshes.get(t.za);
  const pieces = buildPieces(m).map((p) => ({ ...p, tissue: 'tendon' }));
  parts.push({
    id: `ZA-${t.za}`, zaName: m.name, source: 'zanatomy', side: 'N', layer: t.layer, region: 'trunk', en: t.en, ja: t.ja, jaAlt: [], kana: ['はくせん'],
    nameSource: 'official', nameRule: `公式対応表の和名（${t.official}）`, pieces, appBounds: boundsOf(pieces),
  });
}

fs.writeFileSync(OUT, JSON.stringify({
  source: 'Z-Anatomy MuscularSystem100.fbx (https://github.com/LluisV/Z-Anatomy, CC BY-SA 4.0)',
  fit: { landmarkPairs: pairs.length, affine, stats, sigma_m: SIGMA, layerFix: fixLog },
  replaces: Object.keys(REPLACES),
  parts, groups,
}));
const tri = parts.reduce((s, p) => s + p.pieces.reduce((a, q) => a + q.idx.length / 3, 0), 0);
console.log(`取り込み: ${parts.length} 部品（${tri} 三角形） → data/build/zanatomy.json`);
for (const p of parts) console.log(`  ${p.id}: ${p.side} ${p.ja} [${p.pieces.map((q) => `${q.tissue}:${q.idx.length / 3}`).join(', ')}]`);
