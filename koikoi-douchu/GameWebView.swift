//
//  GameWebView.swift
//
//  Game/ フォルダ(おもちゃ箱のおもちゃをそのままの形で入れたもの)を WKWebView で動かす。
//  ファイルはカスタム URL スキーム(gameapp://)でバンドルから配るので、通信なしで遊べる。
//
//  ゲームのコードはブラウザ向けのまま変えずに動くよう、読み込みの前に「つなぎ」の JS を差し込む:
//    - window.adBreak(type: 'reward')  … リワード広告(LevelPlay)。広告を設定したときだけ用意する
//    - navigator.vibrate               … 触覚(iOS の WebView には無いので、ネイティブで鳴らす)
//    - AudioContext                    … 広告や電話のあとに、止まった音を起こし直せるように覚えておく
//    - window.nativeApp                … openURL / requestReview / privacy / track / interstitial(ゲーム側から任意で使う)
//

import SwiftUI
import WebKit
import StoreKit
import UIKit
import AVFoundation

// 色は Assets から Xcode が作る名前で使う:
// .gameBackground(GameBackground。Game/style.css の body と同じ暗い緑。WebView と広告枠の下地)
// .launchBackground(LaunchBackground。起動画面とスプラッシュの藍色。タイトルの絵の夜空)

struct GameWebView: UIViewRepresentable {
    static let scheme = "gameapp"
    static let startURL = URL(string: "\(scheme)://app/index.html")!

    /// ゲームの初回描画が終わったときに呼ばれる(スプラッシュを消す)。
    var onReady: (() -> Void)?

    func makeCoordinator() -> Coordinator { Coordinator(onReady: onReady) }

    static var rewardAvailable: Bool { AppConfig.adsEnabled || DebugDeviceConfig.isDebugDevice }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(GameSchemeHandler(), forURLScheme: Self.scheme)

        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
        config.userContentController.addUserScript(WKUserScript(
            source: Self.bridgeJS(version: version, reward: Self.rewardAvailable),
            injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let proxy = WeakScriptMessageProxy(target: context.coordinator)
        var names = ["openURL", "requestReview", "privacy", "track", "haptic"]
        if Self.rewardAvailable { names.append("rewardAd") }
        if InterstitialAdController.isConfigured || DebugDeviceConfig.isDebugDevice { names.append("interstitial") }
        for name in names { config.userContentController.add(proxy, name: name) }

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.isOpaque = false
        webView.backgroundColor = .gameBackground
        webView.scrollView.backgroundColor = .gameBackground
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsLinkPreview = false
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        webView.load(URLRequest(url: Self.startURL))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    /// 読み込みの前に差し込むつなぎ。ブラウザ向けのゲームのコードを変えずに、アプリの機能へつなぐ。
    static func bridgeJS(version: String, reward: Bool) -> String {
        """
        (function () {
          var H = window.webkit && window.webkit.messageHandlers;
          if (!H) return;
          function post(name, body) { try { if (H[name]) H[name].postMessage(body || {}); } catch (e) {} }
          window.nativeApp = {
            version: \(String(reflecting: version)),
            openURL: function (url) { post('openURL', { url: String(url) }); },
            requestReview: function () { post('requestReview'); },
            privacy: function () { post('privacy', { action: 'manageConsent' }); },
            track: function (event, params) { post('track', { event: String(event), params: params || {} }); },
            consentApplicable: false,
            // 区切りの広告。cb(出せたか)。設定が無い・出せないときはすぐ false で返す(待たせない)
            interstitial: function (cb) {
              if (!H.interstitial) { if (cb) setTimeout(function () { cb(false); }, 0); return; }
              window.__onInterstitialDone__ = function (shown) {
                window.__onInterstitialDone__ = null;
                if (window.__resumeAudio__) window.__resumeAudio__();
                if (cb) cb(!!shown);
              };
              post('interstitial');
            }
          };
          window.__setConsentApplicable__ = function (v) {
            window.nativeApp.consentApplicable = !!v;
            try { window.dispatchEvent(new CustomEvent('nativeconsent', { detail: !!v })); } catch (e) {}
          };
          // 触覚: 短い振動は軽く、長い振動は重く
          try {
            navigator.vibrate = function (ms) {
              var n = Array.isArray(ms) ? ms.reduce(function (a, b) { return a + b; }, 0) : +ms || 0;
              if (n > 0) post('haptic', { s: n >= 40 ? 'heavy' : n >= 15 ? 'medium' : 'light' });
              return true;
            };
          } catch (e) {}
          // 音: 作られた AudioContext を覚えておき、広告・電話のあとに起こし直す
          var ctxs = [];
          ['AudioContext', 'webkitAudioContext'].forEach(function (n) {
            var C = window[n]; if (!C) return;
            try { window[n] = new Proxy(C, { construct: function (t, a) { var c = Reflect.construct(t, a); ctxs.push(c); return c; } }); } catch (e) {}
          });
          window.__resumeAudio__ = function () {
            ctxs.forEach(function (c) { if (c.state !== 'closed') { try { c.resume(); } catch (e) {} } });
          };
          if (!\(reward)) return;
          // リワード広告: ブラウザのゲーム向けの adBreak と同じ順番で呼ぶ
          var pending = null;
          // 計測: 視聴完了(rewarded)が届いたら、報酬を渡せたか(reward_granted)・渡せなかったか
          // (reward_lost)を送る。ネイティブの reward_ad_completed と突き合わせてレポートで検知する。
          var trackReward = function (ev, ctx, reason) {
            var params = { context: String(ctx || '') }; if (reason) params.reason = reason;
            post('track', { event: ev, params: params });
          };
          window.__onRewardAdResult__ = function (context, result) {
            var o = pending; pending = null;
            if (!o) { if (result === 'rewarded') trackReward('reward_lost', context, 'not_pending'); return; }
            window.__resumeAudio__();
            var ok = result === 'rewarded';
            if (ok) {
              try { if (!o.adViewed) throw new Error('no adViewed'); o.adViewed(); trackReward('reward_granted', context); }
              catch (e) { trackReward('reward_lost', context, 'error'); }
            }
            try { if (!ok) o.adDismissed && result === 'dismissed' && o.adDismissed(); } catch (e) {}
            try { o.afterAd && o.afterAd(); } catch (e) {}
            try { o.adBreakDone && o.adBreakDone({ breakStatus: ok ? 'viewed' : result === 'dismissed' ? 'dismissed' : 'notReady' }); } catch (e) {}
          };
          window.adConfig = function () {};
          window.adBreak = function (o) {
            o = o || {};
            if (o.type !== 'reward' || typeof o.beforeReward !== 'function') {
              try { o.adBreakDone && o.adBreakDone({ breakStatus: 'notReady' }); } catch (e) {}
              return;
            }
            var name = String(o.name || 'reward').replace(/[^a-z0-9_]/gi, '_').slice(0, 40);
            setTimeout(function () {
              o.beforeReward(function () {
                if (pending) return;
                pending = o;
                try { o.beforeAd && o.beforeAd(); } catch (e) {}
                post('rewardAd', { context: name });
              });
            }, 0);
          };
        })();
        """
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
        func webView(_ webView: WKWebView, contextMenuConfigurationForElement elementInfo: WKContextMenuElementInfo,
                     completionHandler: @escaping (UIContextMenuConfiguration?) -> Void) {
            completionHandler(nil)
        }

        var onReady: (() -> Void)?
        private weak var readyWebView: WKWebView?
        private var observing = false
        private let lightImpact = UIImpactFeedbackGenerator(style: .light)
        private let mediumImpact = UIImpactFeedbackGenerator(style: .medium)
        private let heavyImpact = UIImpactFeedbackGenerator(style: .heavy)

        init(onReady: (() -> Void)? = nil) { self.onReady = onReady }

        deinit { NotificationCenter.default.removeObserver(self) }

        // MARK: - WKNavigationDelegate

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            readyWebView = webView
            // 最初の絵が出るまで少し待ってからスプラッシュを消す
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { self.onReady?() }
            pushConsentApplicable()
            startObserving()
        }

        /// メモリ逼迫で WebContent プロセスが破棄されると真っ白のままになるため、読み込み直す(保存は localStorage)。
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            if webView.url != nil { webView.reload() } else { webView.load(URLRequest(url: GameWebView.startURL)) }
        }

        /// ゲームの外へのリンクは WebView の中で開かない(外の URL は nativeApp.openURL で Safari へ)。
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = navigationAction.request.url
            if url?.scheme == GameWebView.scheme || url?.scheme == "about" { decisionHandler(.allow); return }
            if let url, ["https", "http", "mailto"].contains(url.scheme ?? ""), navigationAction.navigationType == .linkActivated {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }

        // window.open(target=_blank)は Safari で開く
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = navigationAction.request.url, ["https", "http", "mailto"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
            }
            return nil
        }

        // MARK: - 同意・音の復帰

        private func pushConsentApplicable() {
            let applicable = AppConfig.adsEnabled && ConsentManager.shared.isRegulationApplicable
            readyWebView?.evaluateJavaScript("window.__setConsentApplicable__ && window.__setConsentApplicable__(\(applicable))", completionHandler: nil)
        }

        private func startObserving() {
            guard !observing else { return }
            observing = true
            let nc = NotificationCenter.default
            nc.addObserver(self, selector: #selector(consentMayHaveChanged), name: ConsentManager.didUpdateNotification, object: nil)
            nc.addObserver(self, selector: #selector(appBecameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
            nc.addObserver(self, selector: #selector(audioInterrupted(_:)), name: AVAudioSession.interruptionNotification,
                           object: AVAudioSession.sharedInstance())
        }

        @objc private func consentMayHaveChanged() {
            DispatchQueue.main.async { [weak self] in self?.pushConsentApplicable() }
        }

        @objc private func appBecameActive() {
            DispatchQueue.main.async { [weak self] in self?.pushConsentApplicable(); self?.wakeWebAudio() }
        }

        @objc private func audioInterrupted(_ note: Notification) {
            guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
            DispatchQueue.main.async { [weak self] in self?.wakeWebAudio() }
        }

        private func wakeWebAudio() {
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
            try? session.setActive(true)
            readyWebView?.evaluateJavaScript("window.__resumeAudio__ && window.__resumeAudio__()", completionHandler: nil)
        }

        // MARK: - JS からのメッセージ

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            let body = message.body as? [String: Any] ?? [:]
            switch message.name {
            case "openURL":
                guard let s = body["url"] as? String, let url = URL(string: s),
                      ["https", "http", "mailto"].contains(url.scheme ?? "") else { return }
                DispatchQueue.main.async { UIApplication.shared.open(url) }
            case "requestReview":
                DispatchQueue.main.async {
                    guard let scene = UIApplication.shared.connectedScenes
                        .first(where: { $0.activationState == .foregroundActive }) as? UIWindowScene else { return }
                    AppStore.requestReview(in: scene)
                }
            case "privacy":
                guard (body["action"] as? String) == "manageConsent" else { return }
                DispatchQueue.main.async { ConsentManager.shared.reopenConsentUI() }
            case "rewardAd":
                guard let context = body["context"] as? String,
                      context.range(of: "^[A-Za-z0-9_]{1,40}$", options: .regularExpression) != nil else { return }
                let webView = message.webView
                DispatchQueue.main.async {
                    RewardedAdController.shared.show(onShowStart: {
                        // 広告の表示が始まった合図。JS 側はここから先の「結果待ちの見張り」を止める。
                        let js = "window.__onRewardAdShowing__ && window.__onRewardAdShowing__('\(context)')"
                        webView?.evaluateJavaScript(js, completionHandler: nil)
                    }) { result in
                        // 広告SDKが視聴完了を返した回数。ゲーム側の reward_granted と突き合わせ、
                        // 視聴完了したのに報酬が渡っていないことをレポートで検知する。
                        if result == .rewarded { AppAnalytics.log("reward_ad_completed", parameters: ["context": context]) }
                        AppAnalytics.log("reward_ad_result", parameters: ["context": context, "result": result.rawValue])
                        let js = "window.__onRewardAdResult__ && window.__onRewardAdResult__('\(context)', '\(result.rawValue)')"
                        webView?.evaluateJavaScript(js, completionHandler: nil)
                        self.wakeWebAudio()
                    }
                }
            case "interstitial":
                let webView = message.webView
                DispatchQueue.main.async {
                    InterstitialAdController.shared.show { shown in
                        AppAnalytics.log("interstitial_result", parameters: ["shown": shown ? "1" : "0"])
                        webView?.evaluateJavaScript("window.__onInterstitialDone__ && window.__onInterstitialDone__(\(shown))", completionHandler: nil)
                        if shown { self.wakeWebAudio() }
                    }
                }
            case "haptic":
                let style = body["s"] as? String ?? "light"
                DispatchQueue.main.async {
                    switch style {
                    case "heavy": self.heavyImpact.impactOccurred()
                    case "medium": self.mediumImpact.impactOccurred()
                    default: self.lightImpact.impactOccurred()
                    }
                }
            case "track":
                // ゲーム側の任意のイベント。名前は英小文字・数字・_ だけ、値は文字列か数(40個まで)
                guard let event = body["event"] as? String,
                      event.range(of: "^[a-z][a-z0-9_]{0,39}$", options: .regularExpression) != nil else { return }
                var params: [String: Any] = [:]
                for (k, v) in (body["params"] as? [String: Any] ?? [:]).prefix(25)
                    where k.range(of: "^[a-z][a-z0-9_]{0,39}$", options: .regularExpression) != nil {
                    if let s = v as? String { params[k] = String(s.prefix(100)) } else if let n = v as? NSNumber { params[k] = n.stringValue }
                }
                AppAnalytics.log(event, parameters: params)
            default:
                break
            }
        }
    }
}

/// WKUserContentController との強参照ループを断ち切るプロキシ。
private final class WeakScriptMessageProxy: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?
    init(target: WKScriptMessageHandler) { self.target = target }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}

/// gameapp://app/<パス> のリクエストを、バンドルの Game/<パス> で返す(フォルダの形のまま)。
final class GameSchemeHandler: NSObject, WKURLSchemeHandler {
    private static let root: URL? = Bundle.main.resourceURL?.appendingPathComponent("Game", isDirectory: true).standardizedFileURL

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url, let root = Self.root else {
            urlSchemeTask.didFailWithError(URLError(.badURL)); return
        }
        var path = url.path.removingPercentEncoding ?? url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let fileURL = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        // Game/ の外は読ませない
        guard fileURL.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: fileURL) else {
            urlSchemeTask.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!)
            urlSchemeTask.didReceive(Data())
            urlSchemeTask.didFinish()
            return
        }
        let ext = fileURL.pathExtension.lowercased()
        let headers = ["Content-Type": Self.mime(for: ext), "Content-Length": String(data.count), "Cache-Control": "no-cache"]
        urlSchemeTask.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}

    static func mime(for ext: String) -> String {
        switch ext {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "gif": return "image/gif"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "ogg": return "audio/ogg"
        case "wav": return "audio/wav"
        case "ttf": return "font/ttf"
        case "otf": return "font/otf"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        default: return "application/octet-stream"
        }
    }
}
