import type { Unit } from './types';

// 全角/半角・カタカナ/ひらがな・「趾/指」「頚/頸」などの表記ゆれを吸収して検索する
export function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/趾/g, '指')
    .replace(/頚/g, '頸')
    .replace(/[\s・･,、。()（）]/g, '');
}

interface Entry { unit: Unit; keys: string[]; sideKey: string }
let index: Entry[] = [];

export function buildSearchIndex(units: Unit[]) {
  index = units.map((u) => {
    const names = [u.ja, ...(u.part?.jaAlt ?? []), ...(u.part?.kana ?? []), ...(u.group?.kana ?? [])];
    // 筋の中の腱の部分（腹直筋の「腱画・腱」など）でも探せるように
    if (u.part?.tendonJa) for (const t of u.part.tendonJa.split('・')) names.push(`${u.ja}の${t}`, t);
    const side = u.side === 'R' ? '右' : u.side === 'L' ? '左' : '';
    const sideKana = u.side === 'R' ? 'みぎ' : u.side === 'L' ? 'ひだり' : '';
    const keys = new Set<string>();
    for (const n of names) {
      if (!n) continue;
      keys.add(normalize(n));
      if (side) { keys.add(normalize(side + n)); keys.add(normalize(sideKana + n)); }
    }
    keys.add(normalize(u.en));
    return { unit: u, keys: [...keys], sideKey: side };
  });
}

export function search(q: string, limit = 30): Unit[] {
  const nq = normalize(q);
  if (!nq) return [];
  const scored: { u: Unit; s: number }[] = [];
  for (const e of index) {
    let best = -1;
    for (const k of e.keys) {
      const i = k.indexOf(nq);
      if (i < 0) continue;
      const s = (k === nq ? 1000 : i === 0 ? 500 : 200) - k.length;
      if (s > best) best = s;
    }
    if (best < 0) continue;
    // 筋全体（グループ）を部位より上に
    if (e.unit.kind === 'group') best += 50;
    if (e.unit.part?.group) best -= 30;
    scored.push({ u: e.unit, s: best });
  }
  scored.sort((a, b) => b.s - a.s || a.u.ja.localeCompare(b.u.ja, 'ja') || 'RLN'.indexOf(a.u.side) - 'RLN'.indexOf(b.u.side));
  return scored.slice(0, limit).map((x) => x.u);
}
