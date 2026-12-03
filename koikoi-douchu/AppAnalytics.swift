//
//  AppAnalytics.swift
//  koikoi-douchu
//
//  Firebase Analytics の薄いラッパー。GoogleService-Info.plist がバンドルに無い間は
//  Firebase を初期化せず、記録もすべて何もしない(未設定のまま FirebaseApp.configure() を
//  呼ぶと起動時にクラッシュするため)。
//

import Foundation
import FirebaseCore
import FirebaseAnalytics

enum AppAnalytics {
    /// GoogleService-Info.plist があれば Firebase を初期化する。アプリ起動時に一度だけ呼ぶ。
    static func configureIfAvailable() {
        guard FirebaseApp.app() == nil,
              Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil else {
            if FirebaseApp.app() == nil { print("[Analytics] GoogleService-Info.plist not found — analytics disabled") }
            return
        }
        FirebaseApp.configure()
    }

    static var isAvailable: Bool { FirebaseApp.app() != nil }

    /// このアプリのイベント名の前置き。Firebase のプロジェクトを他のアプリと共有しているので、
    /// GA4 の一覧で見分けられるようにすべてのイベントに付ける(例: koikoi_wave_clear)。
    /// 広告収益の集計に使う標準イベント(ad_impression)だけは名前を変えない。
    static let eventPrefix = "koikoi_"

    static func log(_ name: String, parameters: [String: Any]? = nil) {
        guard isAvailable else { return }
        let full = (name == AnalyticsEventAdImpression || name.hasPrefix(eventPrefix)) ? name : eventPrefix + name
        Analytics.logEvent(full, parameters: parameters)
    }

    static func setUserProperty(_ value: String?, forName name: String) {
        guard isAvailable else { return }
        Analytics.setUserProperty(value, forName: name)
    }

    static func setCollectionEnabled(_ enabled: Bool) {
        guard isAvailable else { return }
        Analytics.setAnalyticsCollectionEnabled(enabled)
    }
}
