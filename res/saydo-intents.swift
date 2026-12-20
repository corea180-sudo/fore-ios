// 세이두 — 시리 앱 단축어(설치만 하면 바로 쓴다 · 사용자 설정 없음)
// 「시리야, 세이두에서 일정 등록」 → 시리가 내용을 묻고 받아 적는다 → 세이두 일정 화면 말 입력 칸에 채운다(보내기는 사용자가 누른다)
// 「시리야, 세이두에서 오늘 일정」 → 세이두 일정 화면을 연다
// make.js 가 res/<앱>-intents.swift 를 App/AppIntents.swift 로 넣고 프로젝트에 붙인다(이 파일이 있는 앱만).
import AppIntents
import UIKit
import Capacitor

@available(iOS 17.0, *)
enum SaydoOpen {
    /// 세이두 웹 화면을 연다 — 앱이 막 켜지는 중이면 웹 화면이 설 때까지 최대 8초 기다린다
    @MainActor
    static func open(_ suffix: String) async {
        guard let url = URL(string: "https://saydo-ai.web.app/" + suffix) else { return }
        for _ in 0..<40 {
            let vc = UIApplication.shared.connectedScenes
                .compactMap { ($0 as? UIWindowScene)?.windows.first?.rootViewController as? CAPBridgeViewController }
                .first
            if let wv = vc?.webView {
                wv.load(URLRequest(url: url))
                return
            }
            try? await Task.sleep(nanoseconds: 200_000_000)
        }
    }
}

@available(iOS 17.0, *)
struct SaydoAddScheduleIntent: AppIntent {
    static let title: LocalizedStringResource = "일정 등록"
    static let description = IntentDescription("세이두에 일정을 말로 등록합니다.")
    static let openAppWhenRun: Bool = true

    @Parameter(title: "일정", requestValueDialog: IntentDialog("어떤 일정을 등록할까요?"))
    var content: String

    @MainActor
    func perform() async throws -> some IntentResult {
        var c = URLComponents()
        c.queryItems = [URLQueryItem(name: "say", value: content)]
        await SaydoOpen.open("?" + (c.percentEncodedQuery ?? "") + "#cal")
        return .result()
    }
}

@available(iOS 17.0, *)
struct SaydoTodayIntent: AppIntent {
    static let title: LocalizedStringResource = "오늘 일정"
    static let description = IntentDescription("세이두 일정 화면을 엽니다.")
    static let openAppWhenRun: Bool = true

    @MainActor
    func perform() async throws -> some IntentResult {
        await SaydoOpen.open("#cal")
        return .result()
    }
}

@available(iOS 17.0, *)
struct SaydoShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: SaydoAddScheduleIntent(),
            phrases: [
                "\(.applicationName)에서 일정 등록",
                "\(.applicationName)에 일정 등록",
                "\(.applicationName) 일정 등록",
                "\(.applicationName)에서 일정 잡아 줘"
            ],
            shortTitle: "일정 등록",
            systemImageName: "calendar.badge.plus"
        )
        AppShortcut(
            intent: SaydoTodayIntent(),
            phrases: [
                "\(.applicationName)에서 오늘 일정",
                "\(.applicationName) 오늘 일정",
                "\(.applicationName)에서 일정 확인",
                "\(.applicationName) 일정 보여 줘"
            ],
            shortTitle: "오늘 일정",
            systemImageName: "calendar"
        )
    }
}
