import SwiftUI

/// Home: what's on the user's plate, in calm words. No red, no counts, no "overdue".
struct HomeView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Page {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("HELD")
                        .font(.heldLabel)
                        .tracking(2)
                        .foregroundStyle(Palette.sage)
                    Spacer()
                    if model.offline {
                        Tag(text: "Phone off (demo)", amber: true)
                    }
                }
                Text(model.darkState ? "I've got the essentials." : "A normal day.")
                    .font(.heldTitle)
                    .foregroundStyle(Palette.ink)
                Text(model.darkState
                     ? "Rest. I'll handle what's on your plan and tell you when you're back."
                     : "A few things are waiting. None of them need you right now.")
                    .font(.heldBody)
                    .foregroundStyle(Palette.soft)
            }
            .padding(.top, 20)
            .contentShape(Rectangle())
            .onLongPressGesture { model.showDemoControls = true }

            SectionLabel(text: "What matters this week")

            VStack(spacing: 10) {
                ForEach(model.items.filter(\.critical)) { item in
                    ItemRow(item: item, task: model.task(for: item), needsUser: model.tasks.contains { $0.itemId == item.id && model.waitingRequest(for: $0) != nil })
                }
            }

            if model.darkState {
                Button("Show me what you did") { model.showWelcomeBack = true }
                    .buttonStyle(PrimaryButtonStyle())
                Button("Take back") { Task { await model.takeBack() } }
                    .buttonStyle(QuietButtonStyle())
                Text("Take back returns everything to you at once.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            } else {
                Button("Take a few things off my plate") { Task { await model.takeOver() } }
                    .buttonStyle(PrimaryButtonStyle())
                    .padding(.top, 6)
                Text("I'll only do what your plan allows.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }
        }
        .refreshable { await model.refresh() }
    }
}

private struct ItemRow: View {
    var item: Item
    var task: HeldTask?
    /// HELD has asked for the user's own approval on this one.
    var needsUser = false

    var body: some View {
        Card {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: symbol)
                    .font(.system(size: 18))
                    .foregroundStyle(item.status == "held" || needsUser ? Palette.amber : Palette.sage)
                    .frame(width: 26)
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(item.title)
                            .font(.system(size: 17, weight: .medium))
                            .foregroundStyle(Palette.ink)
                        Spacer()
                        if let amount = item.amount {
                            Text(Money.show(amount))
                                .font(.system(size: 16, design: .rounded))
                                .foregroundStyle(Palette.soft)
                        }
                    }
                    Text(line)
                        .font(.heldSmall)
                        .foregroundStyle(Palette.soft)
                }
            }
        }
    }

    private var symbol: String {
        if needsUser { return "hand.raised" }
        switch item.status {
        case "done": return "checkmark.circle"
        case "settling": return "clock"
        case "in_progress": return "person.2"
        case "held": return "hand.raised"
        default: return item.kind == "reminder" ? "pills" : "doc.plaintext"
        }
    }

    /// One calm line about where this stands.
    private var line: String {
        let helper = task?.chosen?.helper.helperFirstName
        if needsUser { return "Waiting for you." }
        switch item.status {
        case "done":
            return "Handled."
        case "settling":
            return "Paid. \(helper ?? "The helper") is paid once the waiting time ends."
        case "in_progress":
            if let helper { return "\(helper) is taking care of this." }
            return "I'm finding someone to take care of this."
        case "held":
            // The reason varies (over the limit for acting alone, or short of funds); it is on Activity.
            return "Waiting for you."
        default:
            if item.kind == "reminder" { return "I'll remind you this evening." }
            if let due = Clock.date(item.dueAt) { return Clock.dueLine(due).prefix(1).uppercased() + Clock.dueLine(due).dropFirst() + "." }
            return "Still open."
        }
    }
}

/// The question, inside the app. The same three answers as the notification.
struct AskSheet: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("You've been quiet for a bit.")
                .font(.heldHeading)
                .foregroundStyle(Palette.ink)
                .padding(.top, 28)
            Text("Want me to take a few things off your plate?")
                .font(.heldBody)
                .foregroundStyle(Palette.soft)
            Spacer(minLength: 4)
            Button("Yes, take over") { model.answerAsk(Ask.yes) }
                .buttonStyle(PrimaryButtonStyle())
            Button("I'm OK") { model.answerAsk(Ask.imOK) }
                .buttonStyle(QuietButtonStyle())
            Button("Not now") { model.answerAsk(Ask.notNow) }
                .buttonStyle(QuietButtonStyle())
        }
        .padding(.horizontal, 22)
        .padding(.bottom, 18)
        .background(Palette.paper.ignoresSafeArea())
    }
}
