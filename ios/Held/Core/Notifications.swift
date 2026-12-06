import Foundation
import UserNotifications

/// The one question HELD asks when the user has gone quiet (decision 24).
/// It is asked once, with three buttons, and "Not now" has no consequences.
enum Ask {
    static let category = "HELD_ASK"
    static let yes = "HELD_YES"
    static let imOK = "HELD_OK"
    static let notNow = "HELD_NOT_NOW"
    static let identifier = "held.ask"

    static let question = "You've been quiet for a bit. Want me to take a few things off your plate?"

    static func register() {
        let actions = [
            UNNotificationAction(identifier: yes, title: "Yes, take over", options: [.foreground]),
            UNNotificationAction(identifier: imOK, title: "I'm OK", options: []),
            UNNotificationAction(identifier: notNow, title: "Not now", options: []),
        ]
        let category = UNNotificationCategory(identifier: category, actions: actions, intentIdentifiers: [])
        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    @discardableResult
    static func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge])) ?? false
    }

    /// Schedules the question. No sound: HELD is quiet unless the user chose otherwise.
    static func schedule(after seconds: TimeInterval) {
        let content = UNMutableNotificationContent()
        content.title = "HELD"
        content.body = question
        content.categoryIdentifier = category
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
        let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
        UNUserNotificationCenter.current().add(request)
    }

    static func cancel() {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [identifier])
        center.removeDeliveredNotifications(withIdentifiers: [identifier])
    }
}

/// Routes the answer to the question back into the app.
final class AskDelegate: NSObject, UNUserNotificationCenterDelegate {
    var onAnswer: ((String) -> Void)?

    /// The question arrived while the app is open: ask it in the app instead of over it.
    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        await MainActor.run { onAnswer?(UNNotificationDefaultActionIdentifier) }
        return []
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse) async {
        let action = response.actionIdentifier
        await MainActor.run { onAnswer?(action) }
    }
}
