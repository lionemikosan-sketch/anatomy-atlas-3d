// BodyParts3D (IS-A版) の対応表と OBJ ヘッダから、骨・筋の部品カタログを作る。
// 出力:
//   data/build/catalog.json   … モデル変換用（OBJファイル対応を含む）
//   public/data/catalog.json  … アプリ用（名称・左右・グループ）
//   docs/unmapped.md          … 未収録・名称補完・重複除外の一覧
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { supplementName } from './name-supplement.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data/raw');
const OBJ_DIR = path.join(RAW, 'isa_BP3D_4.0_obj_99');

for (const f of ['isa_parts_list.txt', 'isa_inclusion_relation_list.txt', 'isa_element_parts.txt']) {
  if (!fs.existsSync(path.join(RAW, f))) {
    console.error(`見つかりません: data/raw/${f}\n先に npm run fetch-data を実行してください。`);
    process.exit(1);
  }
}
if (!fs.existsSync(OBJ_DIR)) {
  console.error('見つかりません: data/raw/isa_BP3D_4.0_obj_99/ （isa_BP3D_4.0_obj_99.zip を展開したOBJ）');
  process.exit(1);
}

const readTsv = (f) =>
  fs.readFileSync(path.join(RAW, f), 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));

// ---- 対応表 ----
const concept = new Map(); // FMA -> {en, kanji[], kana[]}
for (const [cid, , en, kanji, kana] of readTsv('isa_parts_list.txt')) {
  const hasJa = kanji && kanji !== en;
  concept.set(cid, {
    en,
    ja: hasJa ? kanji.split(/[;|]/).map((s) => s.trim()).filter(Boolean) : [],
    kana: hasJa ? kana.split(/[;|]/).map((s) => s.trim()).filter(Boolean) : [],
  });
}
const parents = new Map();
const enOf = (c) => concept.get(c)?.en;
for (const [p, pn, c, cn] of readTsv('isa_inclusion_relation_list.txt')) {
  if (!parents.has(c)) parents.set(c, new Set());
  parents.get(c).add(p);
  if (!concept.has(p)) concept.set(p, { en: pn, ja: [], kana: [] });
  if (!concept.has(c)) concept.set(c, { en: cn, ja: [], kana: [] });
}
const byEn = new Map();
for (const [c, v] of concept) byEn.set(v.en.toLowerCase(), c);
const ancCache = new Map();
function ancestors(c) {
  if (ancCache.has(c)) return ancCache.get(c);
  const out = new Set();
  for (const p of parents.get(c) ?? []) {
    out.add(p);
    for (const a of ancestors(p)) out.add(a);
  }
  ancCache.set(c, out);
  return out;
}
// 複合部品定義（どの要素ファイルで構成されるか）: 照合用
const elementOf = new Map();
const conceptsOfFile = new Map();
for (const [cid, , fj] of readTsv('isa_element_parts.txt')) {
  if (!elementOf.has(cid)) elementOf.set(cid, new Set());
  elementOf.get(cid).add(fj);
  if (!conceptsOfFile.has(fj)) conceptsOfFile.set(fj, new Set());
  conceptsOfFile.get(fj).add(cid);
}

// ---- 分類 ----
const MUSCLE_ROOTS = ['FMA5022' /* muscle organ */, 'FMA10474' /* zone of muscle organ */, 'FMA85453' /* head of muscle organ */];
const BONE_ROOT = 'FMA5018'; // bone organ
const CART_ROOT = 'FMA55107'; // cartilage organ
// IS-A木で bone organ / cartilage organ / muscle organ の下に入らないが、骨格・筋の観察に必要なもの
// （公式OBJの英語名で明示的に追加。docs/unmapped.md にも記載）
const EXTRA = [
  [/^(body of sternum|manubrium)$/i, 'bone'],
  [/costal cartilage$/i, 'cartilage'],
];
// 腱・靱帯・支帯・縫線・腸脛靱帯（公式OBJに収録されているもの）。眼球内の毛様体小帯は運動器ではないので除外
const TENDON_RE = /(tendon|ligament|retinaculum|raphe|iliotibial tract|trochlea of (right |left )?superior oblique)/i;
const TENDON_EXCLUDE = /suspensory ligament of (right |left )?lens/i; // 毛様体小帯は「眼球」に入れる
const MUSCULATURE = byEn.get('musculature'); // 「Set of interspinales cervicis」など筋の集合
// 眼球を構成する部品（公式OBJの英語名で指定）。強膜・角膜・虹彩・水晶体・硝子体・脈絡膜・網膜視部・毛様体小帯
const EYE_RE = /^((right|left) (sclera|cornea|iris|lens|vitreous body|choroid)|optic part of (right|left) retina|suspensory ligament of (right|left) lens)$/i;
function layerOf(cid) {
  if (!cid) return null;
  if (EYE_RE.test(enOf(cid) ?? '')) return 'eye';
  const a = ancestors(cid);
  if (MUSCLE_ROOTS.some((r) => a.has(r)) || (MUSCULATURE && a.has(MUSCULATURE))) return 'muscle';
  if (a.has(BONE_ROOT)) return 'bone';
  if (a.has(CART_ROOT)) return 'cartilage';
  const en = enOf(cid) ?? '';
  for (const [re, layer] of EXTRA) if (re.test(en)) return layer;
  if (TENDON_RE.test(en) && !TENDON_EXCLUDE.test(en)) return 'tendon';
  return null;
}

// ---- OBJ ヘッダ ----
function readHeader(file) {
  const fd = fs.openSync(path.join(OBJ_DIR, file), 'r');
  const buf = Buffer.alloc(1200);
  fs.readSync(fd, buf, 0, 1200, 0);
  fs.closeSync(fd);
  const t = buf.toString('utf8');
  const g = (k) => t.match(new RegExp(`# ${k} : (.*)`))?.[1].trim();
  const b = t.match(/Bounds\(mm\): \((.*?)\)-\((.*?)\)/);
  return {
    file,
    fileId: g('File ID'),
    conceptId: g('Concept ID'),
    en: g('English name'),
    min: b[1].split(',').map(Number),
    max: b[2].split(',').map(Number),
  };
}
const headers = fs.readdirSync(OBJ_DIR).filter((f) => f.endsWith('.obj')).map(readHeader);

// OBJヘッダの Concept ID が空のファイルは、公式の複合部品定義(isa_element_parts.txt)で
// そのファイルを含む最も具体的な概念（構成ファイル数が最少の概念）に対応づける
const headerFixLog = [];
const headerById = new Map(headers.map((h) => [h.fileId, h]));
for (const h of headers) {
  if (h.conceptId) continue;
  // 同数で並んだ場合は、鏡像ファイル(FJxxxxM)のヘッダにある概念 → IS-A上でより深い概念 の順に優先
  const twin = headerById.get(`${h.fileId}M`)?.conceptId;
  const cands = [...(conceptsOfFile.get(h.fileId) ?? [])].sort(
    (a, b) => elementOf.get(a).size - elementOf.get(b).size || (b === twin) - (a === twin) || ancestors(b).size - ancestors(a).size,
  );
  if (!cands.length) { headerFixLog.push({ fileId: h.fileId, cid: null, en: null }); continue; }
  h.conceptId = cands[0];
  const en = enOf(cands[0]) ?? '';
  h.en = en.charAt(0).toUpperCase() + en.slice(1);
  headerFixLog.push({ fileId: h.fileId, cid: h.conceptId, en: h.en, elements: [...elementOf.get(cands[0])].join(', ') });
}

// ---- 部品（概念IDごと） ----
const sideOf = (en) => (/\bright\b/i.test(en) ? 'R' : /\bleft\b/i.test(en) ? 'L' : 'N');
const stripSide = (en) => en.toLowerCase().replace(/\b(right|left) /g, '').replace(/\s+/g, ' ').trim();
const norm = (s) => s.replace(/ muscle$/, '');

function resolveJa(cid, en) {
  const self = concept.get(cid);
  if (self?.ja.length) return { ja: self.ja, kana: self.kana, source: 'official', via: cid };
  const base = stripSide(en);
  for (const p of parents.get(cid) ?? []) {
    const pc = concept.get(p);
    if (pc?.ja.length && norm(pc.en.toLowerCase()) === norm(base)) {
      return { ja: pc.ja, kana: pc.kana, source: 'official', via: p };
    }
  }
  const s = supplementName(base);
  if (s) return { ja: [s.ja], kana: [], source: 'supplement', rule: s.rule };
  return { ja: [], kana: [], source: 'missing' };
}

const dedupLog = [];
const partsMap = new Map();
for (const h of headers) {
  const layer = layerOf(h.conceptId);
  if (!layer) continue;
  if (!partsMap.has(h.conceptId)) partsMap.set(h.conceptId, { cid: h.conceptId, en: h.en, layer, files: [] });
  partsMap.get(h.conceptId).files.push(h);
}
const near = (a, b) => a.min.concat(a.max).every((v, i) => Math.abs(v - b.min.concat(b.max)[i]) < 5);
for (const p of partsMap.values()) {
  // 同一概念で外形がほぼ同じファイル＝重複表示になるので1つだけ残す（Mなしを優先）
  p.files.sort((a, b) => (a.fileId.endsWith('M') ? 1 : 0) - (b.fileId.endsWith('M') ? 1 : 0) || a.fileId.localeCompare(b.fileId));
  const kept = [];
  for (const f of p.files) {
    // FJxxxx と FJxxxxM は左右の鏡像ペアなので重複扱いしない（正中近くの小さな筋は外形が近くなる）
    const isMirror = (k) => k.fileId === `${f.fileId}M` || f.fileId === `${k.fileId}M`;
    const dup = kept.find((k) => !isMirror(k) && near(k, f));
    if (dup) dedupLog.push({ cid: p.cid, en: p.en, removed: f.fileId, kept: dup.fileId });
    else kept.push(f);
  }
  p.files = kept;
}

const centerOf = (files) => {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const f of files) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], f.min[i]); mx[i] = Math.max(mx[i], f.max[i]); }
  return { mn, mx, c: mn.map((v, i) => (v + mx[i]) / 2) };
};
// 読み込みチャンク用の部位（遅延読み込みのためだけに使う）
function regionOf(c) {
  const [x, , z] = c;
  if (z < 760) return 'lower';
  if (Math.abs(x) >= 150 && z < 1420) return 'arm';
  if (z > 1380 && Math.abs(x) < 130) return 'head';
  return 'trunk';
}

const parts = [];
const missingJa = [], supplemented = [], oneSided = [];
for (const p of [...partsMap.values()].sort((a, b) => a.en.localeCompare(b.en))) {
  const side = sideOf(p.en);
  const name = resolveJa(p.cid, p.en);
  const box = centerOf(p.files);
  let sideNote;
  if (side === 'N') {
    // 公式名に左右が無い部品。メッシュが正中を越えず片側だけにある場合は注記する（座標は公式データ）
    if (box.mn[0] > 5) sideNote = 'left-only-mesh';
    else if (box.mx[0] < -5) sideNote = 'right-only-mesh';
    // 左右それぞれに独立したファイルがある（正中をまたがない）場合は「両側」
    else if (
      (p.files.some((f) => f.max[0] < -5) && p.files.some((f) => f.min[0] > 5)) ||
      p.files.some((f) => p.files.some((g) => g.fileId === `${f.fileId}M`))
    ) sideNote = 'bilateral';
  }
  // 部・頭の名称は、公式表の別名のうち「筋名の××部/頭」の完全形を優先して表示（他の別名も保持）
  let primary = name.ja[0] ?? null;
  if (/ (part|head) of /i.test(p.en)) {
    const full = [...name.ja].reverse().find((s) => s.includes('の'));
    if (full) primary = full;
  }
  const part = {
    id: p.cid,
    en: p.en,
    ja: primary,
    jaAlt: name.ja.filter((s) => s !== primary),
    kana: name.kana,
    nameSource: name.source,
    nameRule: name.rule,
    side,
    sideNote,
    layer: p.layer,
    region: regionOf(box.c),
    files: p.files.map((f) => f.fileId),
    bounds: [box.mn, box.mx],
  };
  parts.push(part);
  if (name.source === 'missing') missingJa.push(part);
  if (name.source === 'supplement') supplemented.push(part);
  if (sideNote && sideNote !== 'bilateral') oneSided.push(part);
}

// ---- 筋のグループ（「X部/X頭 of 右/左 筋名」→ 1つの筋として選択） ----
const groupMap = new Map();
for (const p of parts) {
  if (p.layer !== 'muscle') continue;
  const m = p.en.match(/^(.+?) (part|head) of (right|left) (.+)$/i);
  if (!m) continue;
  const muscleEn = m[4].toLowerCase();
  const gid = `G-${p.side}-${muscleEn.replace(/[^a-z]+/g, '-')}`;
  if (!groupMap.has(gid)) groupMap.set(gid, { id: gid, enBase: muscleEn, side: p.side, layer: 'muscle', members: [] });
  groupMap.get(gid).members.push(p.id);
  p.group = gid;
}
const groups = [];
for (const g of groupMap.values()) {
  // 構成部位が1つしか収録されていない場合は筋全体と誤解されるのでグループにしない
  if (g.members.length < 2) {
    for (const id of g.members) delete parts.find((p) => p.id === id).group;
    continue;
  }
  const members = g.members.map((id) => parts.find((p) => p.id === id));
  // 日本語名: 公式表に筋全体の名称があればそれを使い、無ければ構成部位の公式名「○○の××部/頭」の共通部分○○を使う
  const whole = byEn.get(g.enBase);
  let ja = whole && concept.get(whole).ja[0];
  let source = ja ? 'official' : null;
  let kana = whole ? concept.get(whole).kana : [];
  if (!ja) {
    const pre = members.map((m) => m.ja?.split('の')[0]).filter(Boolean);
    if (pre.length === members.length && pre.every((x) => x === pre[0])) {
      ja = pre[0];
      source = members.every((m) => m.nameSource === 'official') ? 'official-derived' : 'supplement';
    }
  }
  groups.push({
    id: g.id,
    en: `${g.side === 'R' ? 'Right' : 'Left'} ${g.enBase}`,
    ja: ja ?? null,
    kana,
    nameSource: source ?? 'missing',
    side: g.side,
    layer: 'muscle',
    members: g.members,
  });
}

// ---- 眼球（左右それぞれ、構成部品をまとめて1つとして選択） ----
// 公式PART-OF対応表に right/left eyeball（FMA12514/FMA12515）があるが日本語名が無いため「眼球」と表示（名称補完）
for (const [side, en, fma] of [['R', 'Right eyeball', 'FMA12514'], ['L', 'Left eyeball', 'FMA12515']]) {
  // 外側から内側の順に並べる（部位ボタンの順）
  const ORDER = ['cornea', 'sclera', 'iris', 'lens', 'suspensory', 'vitreous', 'choroid', 'retina'];
  const rank = (p) => ORDER.findIndex((k) => p.en.toLowerCase().includes(k));
  const members = parts.filter((p) => p.layer === 'eye' && p.side === side).sort((a, b) => rank(a) - rank(b)).map((p) => p.id);
  if (!members.length) continue;
  for (const id of members) parts.find((p) => p.id === id).group = `G-${side}-eyeball`;
  groups.push({ id: `G-${side}-eyeball`, en, ja: '眼球', kana: ['がんきゅう'], nameSource: 'supplement', nameRule: `定訳（公式PART-OF対応表 ${fma} に日本語名なし）`, side, layer: 'eye', members });
}

// ---- Z-Anatomy（CC BY-SA 4.0）から取り込んだ部品を追加（npm run build-zanatomy の結果があれば） ----
for (const p of parts) p.source = 'bp3d';
const ZA_PATH = path.join(ROOT, 'data/build/zanatomy.json');
let zaInfo = null;
const replaced = [];
if (fs.existsSync(ZA_PATH)) {
  const za = JSON.parse(fs.readFileSync(ZA_PATH, 'utf8'));
  // Z-Anatomy 版で置き換える BodyParts3D の部品を外す（重なって二重に表示されるのを防ぐ）
  for (const en of za.replaces) {
    const i = parts.findIndex((p) => p.en.toLowerCase() === en);
    if (i >= 0) { replaced.push({ id: parts[i].id, en: parts[i].en, ja: parts[i].ja }); parts.splice(i, 1); }
  }
  for (const zp of za.parts) {
    const { pieces, appBounds, ...meta } = zp;
    parts.push({ ...meta, files: [], bounds: null, appBounds, tissues: pieces.map((q) => q.tissue) });
  }
  groups.push(...za.groups);
  zaInfo = { source: za.source, fit: za.fit, parts: za.parts.map((p) => ({ id: p.id, ja: p.ja, en: p.en, zaName: p.zaName, rule: p.nameRule })) };
  console.log(`Z-Anatomy: ${za.parts.length} 部品を追加、${replaced.length} 部品を置き換え`);
}

// ---- 触察でよく扱う構造の収録チェック（英語名の部分一致で確認） ----
const KEY = [
  ['僧帽筋', 'trapezius'], ['広背筋', 'latissimus dorsi'], ['大菱形筋', 'rhomboid major'], ['小菱形筋', 'rhomboid minor'],
  ['肩甲挙筋', 'levator scapulae'], ['前鋸筋', 'serratus anterior'], ['大胸筋', 'pectoralis major'], ['小胸筋', 'pectoralis minor'],
  ['三角筋', 'deltoid'], ['棘上筋', 'supraspinatus'], ['棘下筋', 'infraspinatus'], ['小円筋', 'teres minor'], ['大円筋', 'teres major'],
  ['肩甲下筋', 'subscapularis'], ['上腕二頭筋', 'biceps brachii'], ['上腕筋', 'brachialis'], ['烏口腕筋', 'coracobrachialis'],
  ['上腕三頭筋', 'triceps brachii'], ['腕橈骨筋', 'brachioradialis'], ['胸鎖乳突筋', 'sternocleidomastoid'],
  ['腹直筋', 'rectus abdominis'], ['外腹斜筋', 'external oblique'], ['内腹斜筋', 'internal oblique'], ['腹横筋', 'transversus abdominis'],
  ['大殿筋', 'gluteus maximus'], ['中殿筋', 'gluteus medius'], ['小殿筋', 'gluteus minimus'], ['大腿筋膜張筋', 'tensor fasciae latae'],
  ['縫工筋', 'sartorius'], ['大腿直筋', 'rectus femoris'], ['外側広筋', 'vastus lateralis'], ['内側広筋', 'vastus medialis'],
  ['中間広筋', 'vastus intermedius'], ['大腿二頭筋', 'biceps femoris'], ['半腱様筋', 'semitendinosus'], ['半膜様筋', 'semimembranosus'],
  ['薄筋', 'gracilis'], ['長内転筋', 'adductor longus'], ['大内転筋', 'adductor magnus'], ['大腰筋', 'psoas major'], ['腸骨筋', 'iliacus'],
  ['腓腹筋', 'gastrocnemius'], ['ヒラメ筋', 'soleus'], ['前脛骨筋', 'tibialis anterior'], ['長趾伸筋', 'extensor digitorum longus'],
  ['長母趾伸筋', 'extensor hallucis longus'], ['長腓骨筋', 'fibularis longus|peroneus longus'], ['短腓骨筋', 'fibularis brevis|peroneus brevis'],
  ['後脛骨筋', 'tibialis posterior'], ['脊柱起立筋（最長筋）', 'longissimus'], ['腸肋筋', 'iliocostalis'],
  ['肩甲骨', 'scapula'], ['鎖骨', 'clavicle'], ['上腕骨', 'humerus'], ['橈骨', 'radius'], ['尺骨', 'ulna'], ['寛骨', 'hip bone'],
  ['大腿骨', 'femur'], ['膝蓋骨', 'patella'], ['脛骨', 'tibia'], ['腓骨', 'fibula'], ['踵骨', 'calcaneus'], ['距骨', 'talus'],
  ['胸骨', 'sternum|manubrium'], ['仙骨', 'sacrum'], ['尾骨', 'coccyx'], ['第1肋骨', 'first rib'], ['第2肋骨', 'second rib'],
  ['第1胸椎', 'first thoracic vertebra'], ['環椎', 'atlas'], ['軸椎', 'axis'], ['第1頸椎〜第7頸椎のうち第2頸椎以外', 'seventh cervical vertebra'],
];
const keyCheck = KEY.map(([ja, pat]) => {
  const re = new RegExp(`\\b(${pat})\\b`, 'i');
  const hit = parts.filter((p) => re.test(p.en) && !/(artery|vein|nerve|branch|tract)/i.test(p.en));
  // 「tibia」が「tibialis」に当たらないよう単語境界で判定
  return { ja, en: pat, found: hit.map((p) => p.en) };
});

// ---- 対応表にあるが OBJ が無い骨・筋（左右つき個別名） ----
const haveIds = new Set(parts.map((p) => p.id));
const noObj = [];
for (const [cid, v] of concept) {
  if (haveIds.has(cid)) continue;
  if (!/^(right|left) /i.test(v.en)) continue;
  const layer = layerOf(cid);
  if (layer !== 'muscle' && layer !== 'bone') continue;
  noObj.push({ cid, en: v.en, layer, composite: elementOf.has(cid) });
}

// ---- 出力 ----
fs.mkdirSync(path.join(ROOT, 'data/build'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'public/data'), { recursive: true });
fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/build/catalog.json'), JSON.stringify({ parts, groups }, null, 1));

const appParts = parts.map(({ bounds, appBounds, region, zaName, tendonJa, ...rest }) => ({ ...rest, region, ...(tendonJa ? { tendonJa } : {}) }));
fs.writeFileSync(
  path.join(ROOT, 'public/data/catalog.json'),
  JSON.stringify({
    source: 'BodyParts3D 4.0 IS-A tree (isa_BP3D_4.0_obj_99.zip, isa_parts_list.txt, isa_inclusion_relation_list.txt, isa_element_parts.txt)',
    generated: new Date().toISOString(),
    parts: appParts,
    groups,
    report: {
      supplemented: supplemented.map((p) => ({ id: p.id, en: p.en, ja: p.ja, rule: p.nameRule })),
      missingJa: missingJa.map((p) => ({ id: p.id, en: p.en })),
      dedup: dedupLog,
      oneSided: oneSided.map((p) => ({ id: p.id, en: p.en, ja: p.ja, note: p.sideNote })),
      headerFix: headerFixLog,
      tendons: parts.filter((p) => p.layer === 'tendon').map((p) => ({ id: p.id, en: p.en, ja: p.ja })),
      keyMissing: keyCheck.filter((k) => !k.found.length).map((k) => ({ ja: k.ja, en: k.en })),
      partial: [{ ja: '僧帽筋', note: '公式OBJは「横行部(transverse part)」のみ。下行部・上行部は未収録' }].filter(() =>
        !parts.some((p) => /descending part of (right|left) trapezius/i.test(p.en))),
      replaced,
      zanatomy: zaInfo,
      noObjCount: noObj.length,
    },
  }),
);

const md = [];
md.push('# 未収録・名称補完・重複除外の一覧', '', `自動生成: scripts/build-catalog.mjs（${new Date().toISOString().slice(0, 10)}）`, '');
md.push(`- 収録部品: ${parts.length}（骨 ${parts.filter((p) => p.layer === 'bone').length} / 軟骨 ${parts.filter((p) => p.layer === 'cartilage').length} / 筋 ${parts.filter((p) => p.layer === 'muscle').length} / 腱・靱帯 ${parts.filter((p) => p.layer === 'tendon').length} / 眼球 ${parts.filter((p) => p.layer === 'eye').length}）`);
md.push(`- 筋のグループ（部・頭をまとめて1つの筋として選択）: ${groups.length}`, '');
md.push('## 触察で扱う主な構造のうち、公式OBJに見当たらないもの', '');
for (const k of keyCheck.filter((k) => !k.found.length)) md.push(`- ${k.ja}（${k.en}）`);
if (!zaInfo) md.push('- 僧帽筋: 公式OBJ（IS-A版）には「横行部」のみ。下行部・上行部は未収録');
md.push('');
if (zaInfo) {
  md.push('## Z-Anatomy（CC BY-SA 4.0）から追加した構造', '');
  md.push(`出典: ${zaInfo.source}`, '');
  md.push(`位置合わせ: 共通の筋 ${zaInfo.fit.landmarkPairs} 組を目印にアフィン変換＋局所補正。共通の筋の表面距離 中央値 ${zaInfo.fit.stats.at(-1).median_mm}mm / 90% ${zaInfo.fit.stats.at(-1).p90_mm}mm（アフィンのみでは ${zaInfo.fit.stats[0].median_mm}mm / ${zaInfo.fit.stats[0].p90_mm}mm）`, '');
  for (const p of zaInfo.parts) md.push(`- ${p.ja}（${p.en}）← ${p.zaName}${p.rule.includes('高さ') ? '（名称は高さで判定）' : ''}`);
  md.push('', '僧帽筋の3部は、Z-Anatomy のオブジェクト名（Ascending/Descending）と公式対応表の和名がいずれも解剖学用語(TA)の定義（下行部＝上部線維、上行部＝下部線維）と食い違うため、各部の高さで上・中・下部を判定して TA の名称で表示しています。', '');
  md.push('Z-Anatomy 版で置き換えた BodyParts3D の部品:', '');
  for (const r of replaced) md.push(`- ${r.id} ${r.en}（${r.ja}）`);
  md.push('');
}
md.push('## 日本語名を補完したもの（公式対応表に日本語名なし）', '', '表示ラベルのみ解剖学用語の定訳で補完。モデルID・ファイル対応は公式のまま。アプリでは「名称補完」と表示。', '');
md.push('| モデルID | 英語名（公式） | 補完名 | 規則 |', '|---|---|---|---|');
for (const p of supplemented) md.push(`| ${p.id} | ${p.en} | ${p.ja} | ${p.nameRule} |`);
md.push('', '## 日本語名が確認できず英語名のまま表示するもの', '');
if (!missingJa.length) md.push('- なし');
for (const p of missingJa) md.push(`- ${p.id} ${p.en}`);
md.push('', '## 重複のため除外したOBJ（同じ概念IDで外形がほぼ同一）', '');
for (const d of dedupLog) md.push(`- ${d.cid} ${d.en}: ${d.removed} を除外（${d.kept} を使用）`);
md.push('', '## 収録した腱・靱帯（公式OBJにあるもののみ）', '');
for (const p of parts.filter((p) => p.layer === 'tendon')) md.push(`- ${p.id} ${p.en}（${p.ja ?? ''}）`);
md.push('', '※ 筋の腱部分の多くは筋のOBJに含まれており、独立した腱・靱帯のOBJは上記のみ。', '');
md.push('## OBJヘッダの Concept ID が空だったファイル（複合部品定義で対応づけ）', '');
for (const h of headerFixLog) md.push(`- ${h.fileId} → ${h.cid ? `${h.cid} ${h.en}（構成: ${h.elements}）` : '対応なし（未使用）'}`);
md.push('', '## 公式名に左右が無く、メッシュが片側にしか無いもの', '');
if (!oneSided.length) md.push('- なし');
for (const p of oneSided) md.push(`- ${p.id} ${p.en}（${p.ja ?? ''}）: ${p.sideNote === 'left-only-mesh' ? '左側' : '右側'}のみ`);
md.push('', '## 対応表に左右つきの骨・筋名があるが、IS-A版OBJに要素ファイルが無いもの', '');
md.push(`${noObj.length} 件（多くは上位概念・複合部品の名称）`, '');
for (const n of noObj.sort((a, b) => a.en.localeCompare(b.en))) md.push(`- ${n.cid} ${n.en}${n.composite ? '（複合部品定義あり）' : ''}`);
fs.writeFileSync(path.join(ROOT, 'docs/unmapped.md'), md.join('\n') + '\n');

console.log(`parts=${parts.length} groups=${groups.length} supplemented=${supplemented.length} missingJa=${missingJa.length} dedup=${dedupLog.length} oneSided=${oneSided.length} noObj=${noObj.length}`);
console.log('key missing:', keyCheck.filter((k) => !k.found.length).map((k) => k.ja).join(', '));
