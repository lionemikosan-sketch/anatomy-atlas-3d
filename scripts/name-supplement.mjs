// 公式対応表(isa_parts_list.txt)に日本語名が無い部品への「名称補完」規則。
// - モデルID・OBJファイルとの対応は公式データのまま。ここでは表示ラベルだけを
//   解剖学用語の定訳で機械的に組み立てる。
// - 補完した部品はアプリ上で「名称補完」と表示し、docs/unmapped.md に全件を出力する。
// - ここに無いものは英語名のまま「日本語名未収録」として扱う（推測で補わない）。

const ORD = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6,
  seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
};
const ordRe = Object.keys(ORD).join('|');

const DIGIT = {
  thumb: '母指', 'index finger': '示指', 'middle finger': '中指', 'ring finger': '環指', 'little finger': '小指',
  'big toe': '母趾', 'second toe': '第2趾', 'third toe': '第3趾', 'fourth toe': '第4趾', 'little toe': '小趾',
};
const PHALANX = { distal: '末節骨', middle: '中節骨', proximal: '基節骨' };

const FIXED = {
  'abductor digiti minimi of foot': '小趾外転筋',
  'abductor digiti minimi of hand': '小指外転筋',
  'flexor digiti minimi brevis of foot': '短小趾屈筋',
  'flexor digiti minimi brevis of hand': '短小指屈筋',
  'sesamoid bone of foot': '足の種子骨',
  'iliocostalis thoracis': '胸腸肋筋',
  'interspinalis thoracis': '胸棘間筋',
  'lateral lumbar intertransversarius': '腰外側横突間筋',
  'medial lumbar intertransversarius': '腰内側横突間筋',
  'superior oblique part of longus colli': '頸長筋の上斜部',
  'inferior oblique part of longus colli': '頸長筋の下斜部',
  'vertical intermediate part of longus colli': '頸長筋の垂直部',
  'lateral nasal cartilage': '外側鼻軟骨',
  'major alar cartilage': '大鼻翼軟骨',
  'longus colli': '頸長筋',
  'check ligament of medial rectus': '内側直筋制動靱帯',
  'tendon of levator palpebrae superioris': '上眼瞼挙筋の腱',
};

/** 側性を除いた英語名(小文字)から補完名を返す。該当しなければ null */
export function supplementName(base) {
  if (FIXED[base]) return { ja: FIXED[base], rule: '定訳辞書' };
  let m;
  if ((m = base.match(new RegExp(`^(${ordRe}) (cervical|thoracic|lumbar) vertebra$`)))) {
    const t = { cervical: '頸椎', thoracic: '胸椎', lumbar: '腰椎' }[m[2]];
    return { ja: `第${ORD[m[1]]}${t}`, rule: '序数＋椎骨' };
  }
  if ((m = base.match(/^intervertebral disk of (.+)$/))) {
    const v = m[1] === 'axis' ? { ja: '軸椎' } : supplementName(m[1]);
    if (v) return { ja: `${v.ja}の椎間円板`, rule: '椎骨名＋椎間円板（公式語）' };
  }
  if ((m = base.match(new RegExp(`^(${ordRe}) rib$`)))) return { ja: `第${ORD[m[1]]}肋骨`, rule: '序数＋肋骨' };
  if ((m = base.match(new RegExp(`^(${ordRe}) costal cartilage$`)))) return { ja: `第${ORD[m[1]]}肋軟骨`, rule: '序数＋肋軟骨（公式語）' };
  if ((m = base.match(new RegExp(`^(${ordRe}) (metacarpal|metatarsal) bone$`)))) {
    return { ja: `第${ORD[m[1]]}${m[2] === 'metacarpal' ? '中手骨' : '中足骨'}`, rule: '序数＋中手骨/中足骨' };
  }
  if ((m = base.match(new RegExp(`^(distal|middle|proximal) phalanx of (${Object.keys(DIGIT).join('|')})$`)))) {
    return { ja: `${DIGIT[m[2]]}の${PHALANX[m[1]]}`, rule: '指趾名＋指節骨' };
  }
  if ((m = base.match(new RegExp(`^(${ordRe}) lumbrical of foot$`)))) return { ja: `足の第${ORD[m[1]]}虫様筋`, rule: '序数＋虫様筋' };
  if ((m = base.match(new RegExp(`^(${ordRe}) plantar interosseous of foot$`)))) return { ja: `第${ORD[m[1]]}底側骨間筋`, rule: '序数＋底側骨間筋' };
  return null;
}
