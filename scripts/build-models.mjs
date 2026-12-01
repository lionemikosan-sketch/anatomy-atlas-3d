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
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { ROOT, computeOffset, makeTf, parseObj, mergeGeoms } from './lib-geom.mjs';

const OUT = path.join(ROOT, 'public/models');
const catalogPath = path.join(ROOT, 'data/build/catalog.json');
if (!fs.existsSync(catalogPath)) {
  console.error('data/build/catalog.json がありません。先に npm run build-catalog を実行してください。');
  process.exit(1);
}
const { parts } = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
// Z-Anatomy から取り込んだ部品の形状（位置合わせ済み、アプリ座標）
const zaPath = path.join(ROOT, 'data/build/zanatomy.json');
const zaGeom = new Map();
if (parts.some((p) => p.source === 'zanatomy')) {
  if (!fs.existsSync(zaPath)) { console.error('data/build/zanatomy.json がありません。npm run build-zanatomy を実行してください。'); process.exit(1); }
  for (const p of JSON.parse(fs.readFileSync(zaPath, 'utf8')).parts) zaGeom.set(p.id, p.pieces);
}

// LOD: ratio = 残す三角形の割合の目安（元データはすでに公式で99%削減済み）
// cap = 1部品あたりの三角形数の上限（肋間筋・外腹斜筋など極端に細かい部品だけが対象）
const LODS = [
  { name: 'high', muscle: 0.75, bone: 0.85, error: 0.0008, cap: 30000 },
  { name: 'low', muscle: 0.4, bone: 0.5, error: 0.003, cap: 12000 },
];

// 部品ごとに簡略化し、使われなくなった頂点を詰める
// lockBorder: 筋と腱に分けた部品（Z-Anatomy）は境目を固定して、簡略化で裂け目ができないようにする
function simplifyPart(g, ratio, lod, lockBorder = false) {
  const n = g.idx.length / 3;
  const want = Math.min(Math.round(n * ratio), lod.cap);
  const err = n * ratio > lod.cap ? 0.02 : lod.error;
  const [ix] = MeshoptSimplifier.simplify(new Uint32Array(g.idx), new Float32Array(g.pos), 3, Math.max(want, 4) * 3, err, lockBorder ? ['LockBorder'] : []);
  const map = new Map(), pos = [], idx = new Uint32Array(ix.length);
  for (let i = 0; i < ix.length; i++) {
    const v = ix[i];
    if (!map.has(v)) { map.set(v, pos.length / 3); pos.push(g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]); }
    idx[i] = map.get(v);
  }
  return { pos: new Float32Array(pos), idx };
}

// ---- 全体の変換（BodyParts3D の部品だけで決める。共通処理は lib-geom.mjs） ----
const offset = computeOffset(parts);
const tf = makeTf(offset);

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

// ---- 反対側に紛れ込んだ小さな断片を除く ----
// 公式OBJの一部（右眼の強膜・角膜など）に、左右反対側の位置にある数十頂点の小さな断片が含まれている。
// 左右の決まった部品で「正中から1.5cm以上反対側にだけある、全体の5%未満の離れた断片」を取り除く（docs/unmapped.md に記録）
const strayLog = [];
function dropStray(g, p) {
  if (p.side !== 'R' && p.side !== 'L') return g;
  const n = g.pos.length / 3, parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let t = 0; t < g.idx.length; t += 3) { const a = find(g.idx[t]), b = find(g.idx[t + 1]), c = find(g.idx[t + 2]); parent[b] = a; parent[find(c)] = a; }
  const comp = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(i); }
  const wrong = (x) => (p.side === 'R' ? x > 0.015 : x < -0.015); // 患者の右 = −X。正中から1.5cm以上反対側
  const drop = new Set();
  for (const vs of comp.values()) if (vs.length < n * 0.05 && vs.every((i) => wrong(g.pos[i * 3]))) for (const i of vs) drop.add(i);
  if (!drop.size) return g;
  strayLog.push({ id: p.id, en: p.en, vertices: drop.size });
  const idx = [];
  for (let t = 0; t < g.idx.length; t += 3) if (!drop.has(g.idx[t])) idx.push(g.idx[t], g.idx[t + 1], g.idx[t + 2]);
  return { pos: g.pos, idx };
}

// ---- OBJ を一度だけ読む ----
console.log(`parse ${parts.length} parts ...`);
const geoms = new Map();
let triTotal = 0;
for (const p of parts) {
  // BodyParts3D: 1部品1形状 / Z-Anatomy: 筋の部分と腱の部分に分かれた形状
  const pieces = p.source === 'zanatomy' ? zaGeom.get(p.id) : [{ tissue: p.layer === 'tendon' ? 'tendon' : 'main', ...dropStray(mergeGeoms(p.files.map((f) => parseObj(f, tf))), p) }];
  geoms.set(p.id, pieces);
  for (const q of pieces) triTotal += q.idx.length / 3;
}
console.log(`source triangles: ${triTotal}`);
if (strayLog.length) console.log('反対側の断片を除去:', strayLog.map((x) => `${x.en}(${x.vertices})`).join(', '));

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
      const pieces = geoms.get(p.id);
      const mesh = doc.createMesh(p.id);
      for (const q of pieces) {
        const g = simplifyPart(q, p.layer === 'muscle' ? lod.muscle : lod.bone, lod, pieces.length > 1);
        const prim = doc.createPrimitive()
          .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.pos).setBuffer(buffer))
          .setIndices(doc.createAccessor().setType('SCALAR').setArray(g.idx).setBuffer(buffer))
          .setExtras({ tissue: q.tissue });
        mesh.addPrimitive(prim);
      }
      const node = doc.createNode(p.id).setMesh(mesh).setExtras({ partId: p.id, layer: p.layer, source: p.source });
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
manifest.strayFragmentsRemoved = strayLog;
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
// 記録を docs/unmapped.md に追記
const md = path.join(ROOT, 'docs/unmapped.md');
if (fs.existsSync(md)) {
  const body = fs.readFileSync(md, 'utf8').replace(/\n## 反対側の断片を除いた部品[\s\S]*$/, '\n');
  fs.writeFileSync(md, body + `\n## 反対側の断片を除いた部品（build-models）\n\n左右の決まった部品で、正中から1.5cm以上反対側にだけある小さな離れた断片（全体の5%未満）を除いています。\n\n${strayLog.map((x) => `- ${x.id} ${x.en}: ${x.vertices} 頂点`).join('\n') || '- なし'}\n`);
}
console.log('done');
