#!/bin/sh
# おもちゃ箱(~/toy_box/22_hana)のゲームを Game/ に取り込む。公開するまでの微調整はおもちゃ箱で行い、これで写す。
# 作業用のメモ(*.md・絵の指示の json・.で始まるもの)はアプリに入れない。
set -eu
cd "$(dirname "$0")/.."
rsync -a --delete --exclude '.*' --exclude '*.md' --exclude 'prompts.json' --exclude 'spec.json' "$HOME/toy_box/22_hana/" Game/
echo "取り込んだ: $(du -sh Game | cut -f1)"
