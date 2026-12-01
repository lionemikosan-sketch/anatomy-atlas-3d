// BodyParts3D OBJ の読み込みと座標変換（build-models / build-zanatomy で共用）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const OBJ_DIR = path.join(ROOT, 'data/raw/isa_BP3D_4.0_obj_99');

/**
 * 全体の座標変換。BodyParts3D の部品の外形だけから決める（Z-Anatomy の部品は含めない）。
 * 元データ(mm, X=右→左, Y=前→後, Z=下→上) → アプリ(m, X=右→左, Y=上, Z=後→前)
 *   X' = x/1000 - cx, Y' = z/1000 - zmin, Z' = -y/1000 - cz  （回転＋平行移動のみ。鏡像化なし）
 */
export function computeOffset(parts) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) {
    if (p.source === 'zanatomy') continue;
    for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p.bounds[0][i]); mx[i] = Math.max(mx[i], p.bounds[1][i]); }
  }
  return { cx: (mn[0] + mx[0]) / 2000, cz: -(mn[1] + mx[1]) / 2000, zmin: mn[2] / 1000 };
}
export const makeTf = (o) => (x, y, z) => [x / 1000 - o.cx, z / 1000 - o.zmin, -y / 1000 - o.cz];
/** 外形(mm)をアプリ座標の [min, max] に変換 */
export function boundsToApp(b, o) {
  const [[x0, y0, z0], [x1, y1, z1]] = b;
  return [[x0 / 1000 - o.cx, z0 / 1000 - o.zmin, -y1 / 1000 - o.cz], [x1 / 1000 - o.cx, z1 / 1000 - o.zmin, -y0 / 1000 - o.cz]];
}

/**
 * OBJ を読み、同じ位置の頂点を結合して閉じた立体にする。
 * 元OBJは三角形ごとに頂点が分かれている（筋で顕著）ため、結合しないと簡略化で面が裂けて隙間ができ、陰影も角張る
 */
export function parseObj(file, tf) {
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

export function mergeGeoms(list) {
  const pos = [], idx = [];
  for (const g of list) {
    const base = pos.length / 3;
    for (const x of g.pos) pos.push(x);
    for (const i of g.idx) idx.push(i + base);
  }
  return { pos, idx };
}

/** 位置で頂点を結合（Z-Anatomy の FBX は面ごとに頂点が分かれているため） */
export function weldByPosition(pos, idx, eps = 1e-6) {
  const key = new Map(), out = [], remap = new Uint32Array(pos.length / 3);
  for (let i = 0; i < pos.length / 3; i++) {
    const k = `${Math.round(pos[i * 3] / eps)},${Math.round(pos[i * 3 + 1] / eps)},${Math.round(pos[i * 3 + 2] / eps)}`;
    if (!key.has(k)) { key.set(k, out.length / 3); out.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); }
    remap[i] = key.get(k);
  }
  const ix = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = remap[idx[t]], b = remap[idx[t + 1]], c = remap[idx[t + 2]];
    if (a !== b && b !== c && a !== c) ix.push(a, b, c);
  }
  return { pos: out, idx: ix };
}

// ---- BodyParts3D の筋の表示用補正（肋骨の突き抜けを直す。npm run build-bp3d-fix で作成） ----
const FIX_PATH = path.join(ROOT, 'data/build/bp3d-fix.json');
let fixCache;
function fixes() {
  if (fixCache === undefined) fixCache = fs.existsSync(FIX_PATH) ? JSON.parse(fs.readFileSync(FIX_PATH, 'utf8')).parts : {};
  return fixCache;
}
/** BodyParts3D の部品の形（頂点結合済み）。補正があれば適用する（useFix=false で元のまま） */
export function loadBp3dGeom(part, tf, useFix = true) {
  const g = mergeGeoms(part.files.map((f) => parseObj(f, tf)));
  const fx = useFix ? fixes()[part.id] : null;
  if (fx) for (const [i, dx, dy, dz] of fx.moves) { g.pos[i * 3] += dx; g.pos[i * 3 + 1] += dy; g.pos[i * 3 + 2] += dz; }
  return g;
}
