export type Layer = 'bone' | 'cartilage' | 'muscle';
export type Side = 'R' | 'L' | 'N';

export interface Part {
  id: string; // FMA概念ID（安定ID）
  en: string;
  ja: string | null;
  jaAlt: string[];
  kana: string[];
  nameSource: 'official' | 'supplement' | 'missing';
  nameRule?: string;
  side: Side;
  sideNote?: 'left-only-mesh' | 'right-only-mesh';
  layer: Layer;
  region: string;
  files: string[]; // BodyParts3D 要素ファイルID (FJxxxx)
  group?: string;
}

export interface Group {
  id: string;
  en: string;
  ja: string | null;
  kana: string[];
  nameSource: 'official' | 'official-derived' | 'supplement' | 'missing';
  side: Side;
  layer: Layer;
  members: string[];
}

export interface Catalog {
  source: string;
  parts: Part[];
  groups: Group[];
  report: {
    supplemented: { id: string; en: string; ja: string; rule: string }[];
    missingJa: { id: string; en: string }[];
    dedup: { cid: string; en: string; removed: string; kept: string }[];
    oneSided: { id: string; en: string; ja: string | null; note: string }[];
    keyMissing: { ja: string; en: string }[];
    partial: { ja: string; note: string }[];
  };
}

export interface Manifest {
  lods: Record<string, Record<string, { file: string; bytes: number; triangles: number; parts: number }>>;
  chunks: string[];
}

/** 選択・外す・単独表示の単位（筋グループ または 単一部品） */
export interface Unit {
  id: string;
  kind: 'group' | 'part';
  ja: string;
  en: string;
  side: Side;
  layer: Layer;
  members: string[];
  supplemented: boolean;
  part?: Part;
  group?: Group;
}
