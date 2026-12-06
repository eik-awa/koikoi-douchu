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

            // アプリスイッチャーのスクリーンショットにゲーム画面を映さない
            if scenePhase != .active {
                SplashView(showsLoading: false).ignoresSafeArea()
            }
        }
        .animation(.easeOut(duration: 0.5), value: gameReady)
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
struct SplashView: View {
    /// 月の下に「読み込み中」を出すか(アプリ切り替え時の目隠しでは出さない)
    var showsLoading = true

    var body: some View {
        ZStack {
            Color.launchBackground.ignoresSafeArea()
            Image("LaunchArt")
                .resizable()
                .frame(width: 200, height: 200)
                // 月の位置は起動画面と同じに保ち、文字は月の下に重ねる
                .overlay(alignment: .bottom) {
                    if showsLoading { LoadingLabel().offset(y: 40) }
                }
        }
    }
}

/// 「読み込み中」のあとに点が1つずつ増えていく(0.45秒ごと)
private struct LoadingLabel: View {
    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.45)) { context in
            let dots = Int(context.date.timeIntervalSinceReferenceDate / 0.45) % 4
            // 点の分の幅を左右に取って、「読み込み中」が動かないようにする
            HStack(spacing: 0) {
                Color.clear.frame(width: 56, height: 1)
                Text("読み込み中")
                Text(String(repeating: "・", count: dots)).lineLimit(1).fixedSize().frame(width: 56, alignment: .leading)
            }
            .font(.system(size: 15, weight: .semibold, design: .serif))
            .tracking(3)
            .foregroundStyle(Color(red: 0.95, green: 0.86, blue: 0.66))
            .fixedSize()
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("読み込み中")
        }
    }
}

#Preview {
    ContentView()
}
