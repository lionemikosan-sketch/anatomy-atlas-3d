#!/usr/bin/env bash
# BodyParts3D 公式配布データを data/raw/ に取得・展開する（再実行可）
# 出典: https://dbarchive.biosciencedbc.jp/jp/bodyparts3d/download.html
set -euo pipefail
cd "$(dirname "$0")/.."
BASE="https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST"
RAW="data/raw"
mkdir -p "$RAW"
FILES=(README.html isa_parts_list.txt isa_element_parts.txt isa_inclusion_relation_list.txt partof_parts_list.txt partof_element_parts.txt isa_BP3D_4.0_obj_99.zip)
for f in "${FILES[@]}"; do
  if [[ -s "$RAW/$f" && "${FORCE:-0}" != "1" ]]; then
    echo "skip (exists): $f"; continue
  fi
  echo "download: $f"
  curl -fL --retry 3 -o "$RAW/$f.part" "$BASE/$f"
  mv "$RAW/$f.part" "$RAW/$f"
done
if [[ ! -d "$RAW/isa_BP3D_4.0_obj_99" || "${FORCE:-0}" == "1" ]]; then
  echo "unzip: isa_BP3D_4.0_obj_99.zip"
  rm -rf "$RAW/isa_obj_tmp"; mkdir -p "$RAW/isa_obj_tmp"
  unzip -q "$RAW/isa_BP3D_4.0_obj_99.zip" -d "$RAW/isa_obj_tmp"
  # zip 内のフォルダ構成を問わず OBJ を1ディレクトリに集約
  mkdir -p "$RAW/isa_BP3D_4.0_obj_99"
  find "$RAW/isa_obj_tmp" -name '*.obj' -exec mv {} "$RAW/isa_BP3D_4.0_obj_99/" \;
  rm -rf "$RAW/isa_obj_tmp"
fi
echo "OBJ files: $(ls "$RAW/isa_BP3D_4.0_obj_99" | wc -l)"
