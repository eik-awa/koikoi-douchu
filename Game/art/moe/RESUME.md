# 花札のイラスト制作を再開する

このフォルダの `00.webp` から `47.webp` は、`game.js` の札IDと対応する対局用イラストです。十月の「紅葉に鹿」(`36.webp`) は承認された試作を使用しています。月番号・札種・花の名前は `card-art.js` で合成します。

```sh
cd ~/koikoi-douchu/Game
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

## 2026-12-10 の描き直し

人物の札は、その月の主(`art/lords/NN.webp`)と同じ人物・同じ髪に描き直した。人物の設定は `spec.json` の `heroines` と `art/lords/prompts.json`。生成は `art/lords/gen_2026-12-10.py`(段階 `cards`)。花だけの札(3・7・11・15・19・23・27・31・35・39・43・46)は前の絵のまま。

## 2026-12-21 黒・茶の髪の版に戻す

利用者の注文「黒髪の画像に差し替えて」で、主・本気の姿・鬼の姿・人物の札を、12-06 までの版(黒・茶の髪)に戻した。9月の主は年配に見えたので若い女性に描き直したもの。上の 12-10 の台本(`gen_2026-12-10.py`)と `spec.json` の `heroines` は外した。
