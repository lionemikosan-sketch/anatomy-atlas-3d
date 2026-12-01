#!/usr/bin/env bash
# Z-Anatomy（CC BY-SA 4.0）の筋モデル(FBX)を data/raw/zanatomy/ に取得する（再実行可）
# 出典: https://github.com/LluisV/Z-Anatomy （Resources/Models/FBX）
set -euo pipefail
cd "$(dirname "$0")/.."
DIR="data/raw/zanatomy"
BASE="https://raw.githubusercontent.com/LluisV/Z-Anatomy/PC-Version/Resources/Models"
mkdir -p "$DIR"
for f in FBX/MuscularSystem100.fbx License.txt; do
  out="$DIR/$(basename "$f")"
  if [[ -s "$out" && "${FORCE:-0}" != "1" ]]; then echo "skip (exists): $out"; continue; fi
  echo "download: $f"
  curl -fL --retry 3 -o "$out.part" "$BASE/$f"
  mv "$out.part" "$out"
done
ls -l "$DIR"
