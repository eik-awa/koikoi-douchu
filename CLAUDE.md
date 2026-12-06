# こいこい道中(iOS アプリ)

花札(こいこい)のローグライト。十二の月の主(花の精)に挑み、お守りを集めて倍率を育てる。
2026-12-06 におもちゃ箱(`~/toy_box/22_hana`)から**全面移管**した。おもちゃ箱にはもう無い。**ゲームはこのリポジトリの `Game/` で直接直す。**

## 構成

| 場所 | 中身 |
|---|---|
| `Game/` | ゲーム本体(HTML・JS・CSS・絵・音)。`game.js` はルールだけ(画面に触らない。`module.exports` でも読める)、`app.js` が画面・演出・保存、`card-art.js` が札の絵、`style.css` |
| `Game/art/` | 絵。生成の指示(`*.json`)と取り込みの台本(`*.py`)も絵と同じフォルダに置く(台本は自分の場所を基準に動く) |
| `docs/design.md` | 企画書(仕組み・難しさ・お守り・旅の風・絵の作り方の経緯) |
| `docs/育成計画.md` | おもちゃ箱で進めていた育成計画(8段) |
| `docs/おもちゃ箱での経緯.md` | おもちゃ箱の作品一覧に書いていた記録 |
| `tools/sim_hana*.js` | 自動プレイ(下の「確かめ方」) |
| `koikoi-douchu/` | iOS の包み(Swift)。ひとふで勇者と同じ作り: WKWebView・LevelPlay の広告・InMobi の同意画面・Firebase の計測 |
| `koikoi-douchu/AppConfig.swift` | 広告の ID。空のあいだは広告・ATT・同意画面がすべて止まり、ゲームの動画のボタンも出ない |
| `docs/リリースの手順.md` | 公開までに人が行うこと |

## ゲームとアプリのつなぎ

ゲームのコードはブラウザ向けのまま。`GameWebView.swift` が読み込みの前に次を差し込む:

- `window.adBreak({type: 'reward', ...})` → リワード広告(広告の ID があるときだけ)
- `navigator.vibrate(ms)` → 触覚
- `window.nativeApp.openURL(url) / requestReview() / privacy() / track(event, params)`
- `window.nativeApp.consentApplicable` と `nativeconsent` のイベント → 同意の設定のボタンを出すか

## 確かめ方

- ブラウザで: `cd Game && python3 -m http.server 8765` で `http://127.0.0.1:8765/` を開く。スマホ縦(390×844)で崩れないこと。
- 難しさ: `node tools/sim_hana_diff.js <normal|hard|oni> <回数> <並列数> ['{"targetRamp":x}']`。「よく考える」自動プレイが十二か月を越える率。目安は ふつう約80%・難しい約5%・鬼約0.01%(鬼は100万回で測る)。主の癖・お守り・旅の風を変えたら測り直し、`game.js` の `DIFFS` の `targetRamp` で合わせる。
- 偏り: `node tools/sim_hana_build.js` で、お守りごとの持たれやすさと踏破率、旅の風ごとの踏破率。
- 画面: ヘッドレスの Chrome で茶屋・旅支度・手引き・主の登場を開き、`pageerror` と画像の読み込み失敗が0件かを見る。

## 守ること

- このリポジトリは公開する予定。収益・利用者数などの数字を書かない。
- `GoogleService-Info.plist` と `debug-config.js` は git に入れない(`.gitignore` 済み)。
- 書くものは日本語。コミットと PR に AI の署名行を付けない。
- 調整したい数値は `game.js` の `P` と `DIFFS` にまとめ、【日本語名】のコメントを付ける。
- 絵は主役。文字・数字・飾りで絵を隠さない。押す所を光らせる。
