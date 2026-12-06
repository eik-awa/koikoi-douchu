# 月表示・役・お守りの画像制作を再開する

対局と札一覧の月表示には `plate.webp`、役には `yaku-*.webp`、お守りには `charm-*.webp` を使います。月の数字と花の名前はアプリ側で表示します。

```sh
cd /Users/awa/toy_box/22_hana
python3 art/effects/build.py pending
python3 art/effects/build.py prompts
```

不足している画像だけ、出力されたプロンプトを組み込み imagegen に渡して生成します。月表示の枠 `plate` は透過背景で、そのほかは背景ありで生成します。各画像を受け取ったらファイルのパスを指定して取り込みます。

```sh
python3 art/effects/build.py put yaku-hanami '/absolute/path/to/generated-image.png'
python3 art/effects/build.py check
```

`pending` は各ファイルを開いて形式と寸法を確認するので、中断後は未完成のものから再開できます。

## 透過のお守り画像

棚・お守り詳細・旅支度では `cutouts/<名前>.webp` を表示します。`python3 art/effects/cutouts.py` は不足している画像だけを表示します。再開時は `cutout-prompt.txt` と対応する `charm-<名前>.webp` を組み込み imagegen に渡し、透過PNGを取り込みます。

```sh
python3 art/effects/cutouts.py ougi '/absolute/path/to/generated-image.png'
```

雨乞いの鈴と雷鯉の棚と詳細には、横に寝かせた別ポーズの `resting/amagoi.webp` と `resting/thunder.webp` を使います。生成元の指示は `resting/prompts.json` にあります。
