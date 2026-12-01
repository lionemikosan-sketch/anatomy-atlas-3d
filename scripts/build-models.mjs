// BodyParts3D OBJ → 部位別 GLB（部品ごとに1ノード、ノード名＝モデルID）
// - 座標: 元データ(mm, X=右→左, Y=前→後, Z=下→上) を全部品に同一の変換で Three.js 座標(m, Y上, +Z前) へ
//   X' = x/1000 - cx, Y' = z/1000 - zmin, Z' = -y/1000 - cz  （回転＋平行移動のみ。鏡像化なし）
// - 頂点の結合: 元OBJは三角形ごとに頂点が分かれている（筋で顕著）ため、同じ位置の頂点を結合して
//   閉じた立体にする。これをしないと簡略化で面が裂けて隙間ができ、陰影も角張る
// - 法線: 簡略化後に面積加重のなめらかな頂点法線を計算
// - 軽量化: meshoptimizer で簡略化（LODごとに比率を変える）→ 量子化 → EXT_meshopt_compression
// - 出力: public/models/<lod>/<chunk>.glb, public/models/manifest.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OBJ_DIR = path.join(ROOT, 'data/raw/isa_BP3D_4.0_obj_99');
const OUT = path.join(ROOT, 'public/models');
const catalogPath = path.join(ROOT, 'data/build/catalog.json');
if (!fs.existsSync(catalogPath)) {
  console.error('data/build/catalog.json がありません。先に npm run build-catalog を実行してください。');
  process.exit(1);
}
const { parts } = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

// LOD: ratio = 残す三角形の割合の目安（元データはすでに公式で99%削減済み）
// cap = 1部品あたりの三角形数の上限（肋間筋・外腹斜筋など極端に細かい部品だけが対象）
const LODS = [
  { name: 'high', muscle: 0.75, bone: 0.85, error: 0.0008, cap: 30000 },
  { name: 'low', muscle: 0.4, bone: 0.5, error: 0.003, cap: 12000 },
];

// 部品ごとに簡略化し、使われなくなった頂点を詰める
function simplifyPart(g, ratio, lod) {
  const n = g.idx.length / 3;
  const want = Math.min(Math.round(n * ratio), lod.cap);
  const err = n * ratio > lod.cap ? 0.02 : lod.error;
  const [ix] = MeshoptSimplifier.simplify(new Uint32Array(g.idx), new Float32Array(g.pos), 3, Math.max(want, 4) * 3, err);
  const map = new Map(), pos = [], idx = new Uint32Array(ix.length);
  for (let i = 0; i < ix.length; i++) {
    const v = ix[i];
    if (!map.has(v)) { map.set(v, pos.length / 3); pos.push(g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]); }
    idx[i] = map.get(v);
  }
  return { pos: new Float32Array(pos), idx };
}

// ---- 全体の変換（全部品共通） ----
let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (const p of parts) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p.bounds[0][i]); mx[i] = Math.max(mx[i], p.bounds[1][i]); }
const offset = { cx: (mn[0] + mx[0]) / 2000, cz: -(mn[1] + mx[1]) / 2000, zmin: mn[2] / 1000 };
const tf = (x, y, z) => [x / 1000 - offset.cx, z / 1000 - offset.zmin, -y / 1000 - offset.cz];

function parseObj(file) {
  const txt = fs.readFileSync(path.join(OBJ_DIR, `${file}.obj`), 'utf8');
  const remap = [], pos = [], idx = [];
  const key = new Map();
  for (const line of txt.split('\n')) {
    if (line.startsWith('v ')) {
      const a = line.split(/\s+/);
      // 0.001mm 単位で同じ位置の頂点を1つに結合
      const k = `${Math.round(+a[1] * 1000)},${Math.round(+a[2] * 1000)},${Math.round(+a[3] * 1000)}`;
      if (!key.has(k)) { key.set(k, pos.length / 3); pos.push(...tf(+a[1], +a[2], +a[3])); }
      remap.push(key.get(k));
    } else if (line.startsWith('f ')) {
      const fv = line.trim().split(/\s+/).slice(1).map((t) => remap[+t.split('/')[0] - 1]);
      for (let i = 1; i + 1 < fv.length; i++) {
        const a = fv[0], b = fv[i], c = fv[i + 1];
        if (a !== b && b !== c && a !== c) idx.push(a, b, c); // 結合で潰れた三角形は除く
      }
    }
  }
  return { pos, idx };
}

function mergeGeoms(list) {
  const pos = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3;
    for (const x of g.pos) pos.push(x);
    for (const i of g.idx) idx.push(i + base);
  }
  return { pos, idx };
}

// 面積加重のなめらかな頂点法線
function smoothNormals(document) {
  for (const mesh of document.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION').getArray();
      const I = prim.getIndices().getArray();
      const N = new Float32Array(P.length);
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; // 長さ＝面積×2
        for (const k of [a, b, c]) { N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; }
      }
      for (let k = 0; k < N.length; k += 3) {
        const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1;
        N[k] /= l; N[k + 1] /= l; N[k + 2] /= l;
      }
      const buffer = document.getRoot().listBuffers()[0];
      prim.setAttribute('NORMAL', document.createAccessor().setType('VEC3').setArray(N).setBuffer(buffer));
    }
  }
}

// ---- OBJ を一度だけ読む ----
console.log(`parse ${parts.length} parts ...`);
const geoms = new Map();
let triTotal = 0;
for (const p of parts) {
  const g = mergeGeoms(p.files.map(parseObj));
  geoms.set(p.id, g);
  triTotal += g.idx.length / 3;
}
console.log(`source triangles: ${triTotal}`);

// 腱・靱帯は骨格のファイルに同梱（表示の切り替えはアプリ側で層ごとに行う）
const chunkOf = (p) => `${p.layer === 'muscle' ? 'muscle' : 'skeleton'}-${p.region}`;
const chunks = [...new Set(parts.map(chunkOf))].sort();

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const manifest = { offsetMeters: offset, coordinate: 'X: 患者の左が+ / Y: 上 / Z: 前(腹側)が+ , 単位m', lods: {}, chunks: [] };
for (const lod of LODS) {
  fs.mkdirSync(path.join(OUT, lod.name), { recursive: true });
  manifest.lods[lod.name] = {};
  for (const chunk of chunks) {
    const doc = new Document();
    const buffer = doc.createBuffer();
    const scene = doc.createScene(chunk);
    const members = parts.filter((p) => chunkOf(p) === chunk);
    for (const p of members) {
      const g = simplifyPart(geoms.get(p.id), p.layer === 'muscle' ? lod.muscle : lod.bone, lod);
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.pos).setBuffer(buffer))
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(g.idx).setBuffer(buffer));
      const mesh = doc.createMesh(p.id).addPrimitive(prim);
      const node = doc.createNode(p.id).setMesh(mesh).setExtras({ partId: p.id, layer: p.layer });
      scene.addChild(node);
    }
    // 部品ごとにメッシュが独立しているので、簡略化しても部品単位の選択は保たれる
    smoothNormals(doc);
    await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    let tris = 0;
    for (const m of doc.getRoot().listMeshes()) for (const pr of m.listPrimitives()) tris += pr.getIndices().getCount() / 3;
    const nodeCount = doc.getRoot().listNodes().length;
    if (nodeCount !== members.length) throw new Error(`${chunk}: node count mismatch ${nodeCount} != ${members.length}`);
    const file = path.join(OUT, lod.name, `${chunk}.glb`);
    await io.write(file, doc);
    const size = fs.statSync(file).size;
    manifest.lods[lod.name][chunk] = { file: `models/${lod.name}/${chunk}.glb`, bytes: size, triangles: tris, parts: members.length };
    console.log(`${lod.name}/${chunk}: parts=${members.length} tris=${tris} ${(size / 1e6).toFixed(2)}MB`);
  }
}
// 読み込み順: 骨格 → 筋（体幹・上肢・下肢・頭頸部）
const order = ['skeleton-trunk', 'skeleton-arm', 'skeleton-lower', 'skeleton-head', 'muscle-trunk', 'muscle-arm', 'muscle-lower', 'muscle-head'];
manifest.chunks = [...order.filter((c) => chunks.includes(c)), ...chunks.filter((c) => !order.includes(c))];
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log('done');
