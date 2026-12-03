# こいこい道中(iOS アプリ)

おもちゃ箱(`~/toy_box/22_hana`)で作ったゲームを、iOS アプリとして公開するためのリポジトリ。

## 構成

| 場所 | 中身 |
|---|---|
| `Game/` | ゲーム本体(HTML・JS・CSS・絵・音)。おもちゃ箱のフォルダの形のまま入れる。**公開までは `tools/sync_from_toybox.sh` でおもちゃ箱から写す**(ここで直接直さない) |
| `koikoi-douchu/` | iOS の包み(Swift)。ひとふで勇者と同じ作り: WKWebView・LevelPlay の広告・InMobi の同意画面・Firebase の計測 |
| `koikoi-douchu/AppConfig.swift` | 広告の ID。空のあいだは広告・ATT・同意画面がすべて止まり、ゲームの動画のボタンも出ない |
| `docs/リリースの手順.md` | 公開までに人が行うこと |

## ゲームとアプリのつなぎ

ゲームのコードはブラウザ向けのまま。`GameWebView.swift` が読み込みの前に次を差し込む:

- `window.adBreak({type: 'reward', ...})` → リワード広告(広告の ID があるときだけ)
- `navigator.vibrate(ms)` → 触覚
- `window.nativeApp.openURL(url) / requestReview() / privacy() / track(event, params)`
- `window.nativeApp.consentApplicable` と `nativeconsent` のイベント → 同意の設定のボタンを出すか

## 守ること

- このリポジトリは公開する予定。収益・利用者数などの数字を書かない。
- `GoogleService-Info.plist` と `debug-config.js` は git に入れない(`.gitignore` 済み)。
- 書くものは日本語。コミットと PR に AI の署名行を付けない。
