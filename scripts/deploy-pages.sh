#!/usr/bin/env bash
# ビルドして dist/ を gh-pages ブランチに公開する（GitHub Pages）
set -euo pipefail
cd "$(dirname "$0")/.."
REMOTE="$(git remote get-url origin)"
NAME="$(git config user.name)"; EMAIL="$(git config user.email)"
npm run build
touch dist/.nojekyll
TMP="$(mktemp -d)"
cp -R dist/. "$TMP"
cd "$TMP"
git init -q -b gh-pages
git add -A
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Deploy $(date '+%Y-%m-%d %H:%M')"
git push -f "$REMOTE" gh-pages
rm -rf "$TMP"
echo "公開しました: https://lionemikosan-sketch.github.io/anatomy-atlas-3d/"
