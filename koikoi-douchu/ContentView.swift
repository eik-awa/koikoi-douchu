//
//  ContentView.swift
//  koikoi-douchu
//
//  ゲーム(WebView)と、画面最下部のバナー広告を並べる。
//

import SwiftUI
import UIKit

struct ContentView: View {
    @State private var gameReady = false
    @ObservedObject private var trackingIntro = TrackingIntro.shared
    @Environment(\.scenePhase) private var scenePhase

    /// バナー枠を出すか(広告を設定済み、またはデバッグ端末でテストモード表示をするとき)。
    private var showsBanner: Bool { (AppConfig.adsEnabled && !AppConfig.bannerAdUnitID.isEmpty) || DebugDeviceConfig.isDebugDevice }

    var body: some View {
        ZStack {
            VStack(spacing: 0) {
                GameWebView(onReady: { gameReady = true })
                if showsBanner {
                    AdBannerView(adUnitID: AppConfig.bannerAdUnitID)
                        .frame(height: 50)
                }
            }
            .background(Color.gameBackground)
            // セーフエリア(ノッチ・下のバー)はゲーム側の CSS(env(safe-area-inset-*))で避ける。バナーがあるときは下はバナーの上まで
            .ignoresSafeArea(.container, edges: showsBanner ? .top : .all)

            if !gameReady {
                SplashView()
                    .transition(.opacity)
                    .ignoresSafeArea()
            }

            if trackingIntro.isPresented {
                TrackingIntroView(onNext: trackingIntro.proceed)
                    .transition(.opacity)
            }

            // アプリスイッチャーのスクリーンショットにゲーム画面を映さない
            if scenePhase != .active {
                SplashView(showsLoading: false).ignoresSafeArea()
            }
        }
        .animation(.easeOut(duration: 0.5), value: gameReady)
        .animation(.easeOut(duration: 0.25), value: trackingIntro.isPresented)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .task {
            // 読み込みの知らせが届かなくても、スプラッシュで固まらないようにする
            try? await Task.sleep(nanoseconds: 8_000_000_000)
            gameReady = true
        }
    }
}

// MARK: - Splash Screen

/// 起動画面(Info.plist の UILaunchScreen)と同じ絵を同じ位置に出し、継ぎ目なくゲームへ切り替える。
/// 起動と読み込み中は月の下に「Loading...」と書いた絵(LaunchArt)、アプリを切り替えたときの目隠しは月だけの絵(LaunchMoon)。
struct SplashView: View {
    var showsLoading = true

    var body: some View {
        ZStack {
            Color.launchBackground.ignoresSafeArea()
            Image(showsLoading ? "LaunchArt" : "LaunchMoon")
                .resizable()
                .frame(width: 200, height: 200)
                .accessibilityLabel(showsLoading ? "読み込み中" : "")
        }
    }
}

#Preview {
    ContentView()
}
