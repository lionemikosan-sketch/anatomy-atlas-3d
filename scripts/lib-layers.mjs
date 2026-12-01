// 層の前後関係の補正（build-bp3d-fix / build-zanatomy で共用）
//
// 2つの形が重なる所で、本来は下にある形（肋骨の先端など）が上の形（筋）を突き抜けて表に出ることがある。
//   mode 'over' : 動かす形を相手より外（体表側）へ
//   mode 'under': 動かす形を相手より内側へ
// 交差を「位置と移動ベクトル」の標本として集め、なめらかな移動量の場（半径 sigma）を作って全頂点に適用する。
// 膜状の筋の表裏が同じだけ動くので厚みが保たれ、段差もできない。
// 重なりが maxDepth より深い所は付着部（骨に筋が付く所）か作りの違いとみなして動かさない。
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/** 衝突判定用の形（複数の部品をまとめる） */
export function makeCollision(geoms) {
  const pos = [], idx = [];
  for (const g of geoms) {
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

/**
 * pts（Float64 の頂点座標、書き換える）と tris（[[a,b,c], ...]）を相手 col に対して補正する
 * @returns {{conflicts:number, remaining:number, maxMove_mm:number}}
 */
export function layerFix(pts, tris, col, mode, opts = {}) {
  const { maxDepth = 0.008, sigma = 0.008, maxTotal = 0.012, maxFix = 0.025, margin = 0.0015, xLimit = null, iterations = 5 } = opts;
  const { bvh, geo } = col;
  const P = geo.attributes.position, I = geo.index.array, N = geo.attributes.normal;
  const n = pts.length / 3;
  const orig = Float64Array.from(pts);
  const hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
  const faceNormal = (A, B, C, out) => out.subVectors(C, B).cross(B.clone().sub(A)).normalize().negate();
  const radialOf = (x, z) => new THREE.Vector3(x, 0, z).normalize(); // 体の中心軸から外へ向かう向き
  const skipX = (x) => xLimit !== null && Math.abs(x) > xLimit;
  const flatTris = tris.flatMap(([a, b, c]) => [a, b, c]);

  const collect = () => {
    const samples = [];
    const v = new THREE.Vector3(), nq = new THREE.Vector3();
    // (a) 動かす形の頂点が、相手の体表側の面の反対側にある
    for (let i = 0; i < n; i++) {
      v.set(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]);
      if (skipX(v.x)) continue;
      bvh.closestPointToPoint(v, hit);
      if (hit.distance > maxFix) continue;
      const f = hit.faceIndex * 3;
      va.fromBufferAttribute(P, I[f]); vb.fromBufferAttribute(P, I[f + 1]); vc.fromBufferAttribute(P, I[f + 2]);
      faceNormal(va, vb, vc, nq);
      if (nq.dot(radialOf(v.x, v.z)) < 0.2) continue;
      const sd = v.clone().sub(hit.point).dot(nq); // +: 相手の面より外
      if (mode === 'under' && sd > -margin && sd < maxDepth) samples.push([v.x, v.y, v.z, ...nq.clone().multiplyScalar(-(sd + margin)).toArray()]);
      if (mode === 'over' && sd < margin && sd > -maxDepth) samples.push([v.x, v.y, v.z, ...nq.clone().multiplyScalar(margin - sd).toArray()]);
    }
    // (b) 相手の頂点（肋骨の先端など細く尖った所）が、動かす形の頂点の間を突き抜けている
    const zg = new THREE.BufferGeometry();
    zg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    zg.setIndex(flatTris);
    const zb = new MeshBVH(zg), ZI = zg.index.array;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pts[i * 3 + k]); mx[k] = Math.max(mx[k], pts[i * 3 + k]); }
    const q = new THREE.Vector3(), qn = new THREE.Vector3(), np = new THREE.Vector3();
    for (let j = 0; j < P.count; j++) {
      q.fromBufferAttribute(P, j);
      if (q.x < mn[0] - maxFix || q.x > mx[0] + maxFix || q.y < mn[1] - maxFix || q.y > mx[1] + maxFix || q.z < mn[2] - maxFix || q.z > mx[2] + maxFix) continue;
      if (skipX(q.x)) continue;
      qn.fromBufferAttribute(N, j);
      if (qn.dot(radialOf(q.x, q.z)) < 0.2) continue;
      zb.closestPointToPoint(q, hit);
      if (hit.distance > maxFix) continue;
      const f = hit.faceIndex * 3;
      va.fromArray(pts, ZI[f] * 3); vb.fromArray(pts, ZI[f + 1] * 3); vc.fromArray(pts, ZI[f + 2] * 3);
      faceNormal(va, vb, vc, np);
      if (np.dot(radialOf(hit.point.x, hit.point.z)) < 0.2) continue;
      const sd = q.clone().sub(hit.point).dot(np); // +: 相手の頂点が動かす形より外
      const p = hit.point;
      if (mode === 'over' && sd > -margin && sd < maxDepth) samples.push([p.x, p.y, p.z, ...np.clone().multiplyScalar(sd + margin).toArray()]);
      if (mode === 'under' && sd < margin && sd > -maxDepth) samples.push([p.x, p.y, p.z, ...np.clone().multiplyScalar(-(margin - sd)).toArray()]);
    }
    return samples;
  };

  const applyField = (samples) => {
    const cell = sigma * 3, grid = new Map();
    const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (const s of samples) { const k = key(s[0], s[1], s[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); }
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      let sw = 0, dx = 0, dy = 0, dz = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        for (const s of grid.get(`${cx + a},${cy + b},${cz + c}`) ?? []) {
          const w = Math.exp(-((x - s[0]) ** 2 + (y - s[1]) ** 2 + (z - s[2]) ** 2) / (2 * sigma * sigma));
          sw += w; dx += w * s[3]; dy += w * s[4]; dz += w * s[5];
        }
      }
      if (!sw) continue;
      const k = 1 / Math.max(1, sw);
      pts[i * 3] += dx * k; pts[i * 3 + 1] += dy * k; pts[i * 3 + 2] += dz * k;
    }
    let maxMove = 0;
    for (let i = 0; i < n; i++) { // 元の位置からの移動量を maxTotal 以内に
      const ddx = pts[i * 3] - orig[i * 3], ddy = pts[i * 3 + 1] - orig[i * 3 + 1], ddz = pts[i * 3 + 2] - orig[i * 3 + 2];
      const l = Math.hypot(ddx, ddy, ddz);
      if (l > maxTotal) { const k = maxTotal / l; pts[i * 3] = orig[i * 3] + ddx * k; pts[i * 3 + 1] = orig[i * 3 + 1] + ddy * k; pts[i * 3 + 2] = orig[i * 3 + 2] + ddz * k; }
      maxMove = Math.max(maxMove, Math.min(l, maxTotal));
    }
    return maxMove;
  };

  let conflicts = 0, maxMove = 0;
  for (let it = 0; it < iterations; it++) {
    const samples = collect();
    if (it === 0) conflicts = samples.length;
    if (!samples.length) break;
    maxMove = applyField(samples);
  }
  const remaining = collect().length;
  return { conflicts, remaining, maxMove_mm: +(maxMove * 1000).toFixed(1) };
}
