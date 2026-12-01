// BodyParts3D の体幹の表層筋を、肋骨・肋軟骨が突き抜けて見える所だけ外側へなめらかに動かす（表示用の補正）。
// 公式データ同士でも、外腹斜筋・大胸筋などの面より肋軟骨や肋骨の先端が外に出ている所がある。
// 骨は動かさず、筋の側を最大 10mm まで動かす。重なりが 8mm より深い所（付着部など）は動かさない。
// 出力: data/build/bp3d-fix.json（lib-geom の loadBp3dGeom が読む）
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, computeOffset, makeTf } from './lib-geom.mjs';
import { loadBp3dGeom } from './lib-geom.mjs';
import { makeCollision, layerFix } from './lib-layers.mjs';

const CATALOG = path.join(ROOT, 'data/build/catalog.json');
if (!fs.existsSync(CATALOG)) { console.error('先に npm run build-catalog を実行してください'); process.exit(1); }
const parts = JSON.parse(fs.readFileSync(CATALOG, 'utf8')).parts.filter((p) => p.source !== 'zanatomy');
const tf = makeTf(computeOffset(parts));

// 肋骨・肋軟骨より表にあるべき筋のうち、実際に肋骨が透けて見えていた所を覆う筋だけ
// （前鋸筋・上後鋸筋は肋骨にじかに付いていて全面で接するため、動かすと膨らむだけなので対象外）
// 大胸筋の腹部は外腹斜筋の上に小さく出ている部品で、動かすと外腹斜筋から大きく突き出るので対象外
const TARGET = /^(right|left) external oblique$|^(sternocostal|clavicular) part of (right|left) pectoralis major$|^(right|left) serratus posterior inferior$/i;
const RIBS = makeCollision(parts.filter((p) => /\brib\b|costal cartilage/i.test(p.en)).map((p) => loadBp3dGeom(p, tf, false)));
const OPTS = { maxDepth: 0.008, sigma: 0.01, maxTotal: 0.01 };

const out = { note: 'BodyParts3D の筋のうち、肋骨・肋軟骨が突き抜けて見える所を外側へ動かした量（頂点番号, dx, dy, dz [m]）', options: OPTS, parts: {} };
for (const p of parts.filter((p) => p.layer === 'muscle' && TARGET.test(p.en))) {
  const g = loadBp3dGeom(p, tf, false);
  const pts = Float64Array.from(g.pos);
  const tris = [];
  for (let t = 0; t < g.idx.length; t += 3) tris.push([g.idx[t], g.idx[t + 1], g.idx[t + 2]]);
  const log = layerFix(pts, tris, RIBS, 'over', OPTS);
  const moves = [];
  for (let i = 0; i < pts.length / 3; i++) {
    const d = [pts[i * 3] - g.pos[i * 3], pts[i * 3 + 1] - g.pos[i * 3 + 1], pts[i * 3 + 2] - g.pos[i * 3 + 2]];
    if (Math.hypot(...d) > 1e-5) moves.push([i, ...d.map((v) => Math.round(v * 1e6) / 1e6)]);
  }
  if (moves.length) out.parts[p.id] = { en: p.en, ja: p.ja, moves, ...log };
  console.log(`  ${p.ja}（${p.en}）: 突き抜け ${log.conflicts} → ${log.remaining}、動かした頂点 ${moves.length}（最大 ${log.maxMove_mm}mm）`);
}
fs.writeFileSync(path.join(ROOT, 'data/build/bp3d-fix.json'), JSON.stringify(out));
console.log('→ data/build/bp3d-fix.json');
