// BodyParts3D OBJ → 部位別 GLB（部品ごとに1ノード、ノード名＝モデルID）
// - 座標: 元データ(mm, X=右→左, Y=前→後, Z=下→上) を全部品に同一の変換で Three.js 座標(m, Y上, +Z前) へ
//   X' = x/1000 - cx, Y' = z/1000 - zmin, Z' = -y/1000 - cz  （回転＋平行移動のみ。鏡像化なし）
// - 軽量化: meshoptimizer で簡略化（LODごとに比率を変える）→ 量子化 → EXT_meshopt_compression
// - 出力: public/models/<lod>/<chunk>.glb, public/models/manifest.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, simplify, meshopt, dedup, prune } from '@gltf-transform/functions';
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
const LODS = [
  { name: 'high', muscle: 0.5, bone: 0.7, error: 0.002 },
  { name: 'low', muscle: 0.2, bone: 0.35, error: 0.006 },
];

// ---- 全体の変換（全部品共通） ----
let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (const p of parts) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p.bounds[0][i]); mx[i] = Math.max(mx[i], p.bounds[1][i]); }
const offset = { cx: (mn[0] + mx[0]) / 2000, cz: -(mn[1] + mx[1]) / 2000, zmin: mn[2] / 1000 };
const tf = (x, y, z) => [x / 1000 - offset.cx, z / 1000 - offset.zmin, -y / 1000 - offset.cz];

function parseObj(file) {
  const txt = fs.readFileSync(path.join(OBJ_DIR, `${file}.obj`), 'utf8');
  const v = [], n = [], pos = [], nor = [], idx = [];
  const key = new Map();
  for (const line of txt.split('\n')) {
    if (line.startsWith('v ')) { const a = line.split(/\s+/); v.push(tf(+a[1], +a[2], +a[3])); }
    else if (line.startsWith('vn ')) { const a = line.split(/\s+/); n.push([+a[1], +a[3], -a[2]]); }
    else if (line.startsWith('f ')) {
      const fv = line.trim().split(/\s+/).slice(1).map((t) => {
        if (!key.has(t)) {
          const [vi, , ni] = t.split('/');
          const p = v[+vi - 1];
          const q = ni ? n[+ni - 1] : [0, 1, 0];
          key.set(t, pos.length / 3);
          pos.push(p[0], p[1], p[2]); nor.push(q[0], q[1], q[2]);
        }
        return key.get(t);
      });
      for (let i = 1; i + 1 < fv.length; i++) idx.push(fv[0], fv[i], fv[i + 1]);
    }
  }
  return { pos, nor, idx };
}

function mergeGeoms(list) {
  const pos = [], nor = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3;
    for (const x of g.pos) pos.push(x);
    for (const x of g.nor) nor.push(x);
    for (const i of g.idx) idx.push(i + base);
  }
  return { pos, nor, idx };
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
      const g = geoms.get(p.id);
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.pos)).setBuffer(buffer))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.nor)).setBuffer(buffer))
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(g.idx)).setBuffer(buffer));
      const mesh = doc.createMesh(p.id).addPrimitive(prim);
      const node = doc.createNode(p.id).setMesh(mesh).setExtras({ partId: p.id, layer: p.layer });
      scene.addChild(node);
    }
    // 部品ごとにメッシュが独立しているので、簡略化しても部品単位の選択は保たれる
    const ratioMuscle = lod.muscle, ratioBone = lod.bone;
    const ratio = chunk.startsWith('muscle') ? ratioMuscle : ratioBone;
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio, error: lod.error }),
      dedup(),
      prune(),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    );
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
