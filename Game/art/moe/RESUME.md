# 花札のイラスト制作を再開する

このフォルダの `00.webp` から `47.webp` は、`game.js` の札IDと対応する対局用イラストです。十月の「紅葉に鹿」(`36.webp`) は承認された試作を使用しています。月番号・札種・花の名前は `card-art.js` で合成します。

```sh
cd /Users/awa/toy_box/22_hana
python3 art/moe/deck_art.py pending
python3 art/moe/deck_art.py prompts
```

出力された未完成のIDだけ、対応するプロンプトを組み込み imagegen に渡して一枚ずつ生成します。生成ツールの出力にあるPNGのパスを使い、戻ってきた順に取り込みます。

```sh
python3 art/moe/deck_art.py put 0 '/absolute/path/to/generated-image.png'
python3 art/moe/deck_art.py check
```

取り込みは一枚ずつ完了します。再開時の `pending` はファイル本体を検査するため、成功した札を生成し直す必要はありません。`spec.json` には全48枚のプロンプトを保存しています。

承認済みの試作を復元する場合は、ID 36 に元のPNGを取り込みます。

```sh
python3 art/moe/deck_art.py put 36 '/Users/awa/.codex/generated_images/01a22c69-43ea-7752-84e9-19f18313c505/exec-b787b75a-8d42-4e37-8d40-a981fc816d10.png'
```
