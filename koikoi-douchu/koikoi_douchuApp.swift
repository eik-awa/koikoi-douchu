//
//  koikoi_douchuApp.swift
//  koikoi-douchu
//
//  起動処理(ひとふで勇者と同じ): 計測の準備 → 前面に来たら、同意画面・ATT・広告 SDK の初期化。
//

import SwiftUI
import AppTrackingTransparency
import AVFoundation
import IronSource

@main
struct koikoi_douchuApp: App {
    @Environment(\.scenePhase) private var scenePhase

    init() {
        AppAnalytics.configureIfAvailable()
        // ATT の応答が済むまでは収集を止めておき、応答後に有効化する(同意前収集を避けるため)。
        AppAnalytics.setCollectionEnabled(false)
        // 音はほかのアプリの音楽と混ぜて鳴らす(Apple Music などを止めない)。
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        print("[DebugBadge] Identifier: \(DebugDeviceConfig.persistentDeviceID)")
    }

    @State private var didRequestTracking = false

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .onChange(of: scenePhase) { _, phase in
            guard phase == .active else { return }
            guard AppConfig.adsEnabled else {
                // 広告を使わない間は ATT も同意画面も出さない。計測(設定済みなら)だけ有効にする。
                AppAnalytics.setCollectionEnabled(true)
                return
            }
            if didRequestTracking {
                LevelPlayAdsController.shared.initializeIfNeeded()
            } else {
                requestTrackingThenStartAds()
            }
        }
    }

    private func requestTrackingThenStartAds() {
        guard !didRequestTracking else { return }
        didRequestTracking = true
        LevelPlayAdsController.shared.initialize()
        ConsentManager.shared.requestConsentIfNeeded { resolved in
            Task {
                try? await Task.sleep(nanoseconds: 500_000_000)
                // まだ答えていない人には、何のための許可かを先に1画面で伝える。
                await TrackingIntro.shared.presentIfNeeded()
                await ATTrackingManager.requestTrackingAuthorization()
                if resolved && ConsentManager.shared.canEnableAnalytics {
                    AppAnalytics.setCollectionEnabled(true)
                }
                // 子ども向けではない(13歳未満を対象としない)。
                LPMPrivacySettings.setCOPPA(false)
                LevelPlayAdsController.shared.initializeIfNeeded()
            }
        }
    }
}
