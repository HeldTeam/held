import SwiftUI

/// Coming back after a low period. No backlog, no list of everything that happened:
/// three short sections, closed until tapped (decision 9 in the knowledge base's handoff notes).
struct WelcomeBackView: View {
    @Environment(AppModel.self) private var model
    @State private var open: Set<String> = []

    private var did: [HeldTask] {
        model.tasks.filter { ["funded", "reported", "proposed", "settled"].contains($0.state) }
    }
    private var settling: [HeldTask] {
        model.tasks.filter { ["funded", "reported", "proposed"].contains($0.state) }
    }
    private var waitingTasks: [HeldTask] {
        // Held by the server, or decided again now the phone is back and waiting for the user's own tap.
        Array(model.tasks.filter { $0.state == "held" || model.waitingRequest(for: $0) != nil }.prefix(3))
    }

    var body: some View {
        Page {
            VStack(alignment: .leading, spacing: 10) {
                Text("Welcome back.")
                    .font(.heldTitle)
                    .foregroundStyle(Palette.ink)
                Text("Nothing is on fire.")
                    .font(.system(size: 22, weight: .regular, design: .serif))
                    .foregroundStyle(Palette.sage)
                Text("Here's the short version. Open whatever you want to see.")
                    .font(.heldBody)
                    .foregroundStyle(Palette.soft)
            }
            .padding(.top, 44)

            section("What I did", key: "did", count: did.count) {
                if did.isEmpty {
                    quiet("Nothing needed doing.")
                }
                ForEach(did) { task in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(didLine(task))
                            .font(.heldBody)
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        if let reason = task.chosen?.reason, !reason.isEmpty {
                            Text(reason)
                                .font(.heldSmall)
                                .foregroundStyle(Palette.soft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        HStack(spacing: 8) {
                            if task.byServerAlone == true { Tag(text: "While your phone was off", amber: true) }
                            if let rail = task.rail { Tag(text: "Paid on \(Rail.name(rail))") }
                        }
                        ExplorerLink(url: task.funding?.explorerUrl)
                    }
                    .padding(.vertical, 4)
                }
            }

            section("Settling", key: "settling", count: settling.count) {
                if settling.isEmpty {
                    quiet("Nothing is settling.")
                }
                ForEach(settling) { task in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(settlingLine(task))
                            .font(.heldBody)
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        if let at = Clock.date(task.settleableAt) {
                            Countdown(until: at)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }

            section("What's waiting", key: "waiting", count: waitingTasks.count) {
                if waitingTasks.isEmpty {
                    quiet("Nothing is waiting for you.")
                }
                ForEach(waitingTasks) { task in
                    VStack(alignment: .leading, spacing: 8) {
                        Text(waitingLine(task))
                            .font(.heldBody)
                            .foregroundStyle(Palette.ink)
                            .fixedSize(horizontal: false, vertical: true)
                        if let reason = task.funding?.reason, !reason.isEmpty {
                            Text(reason)
                                .font(.heldSmall)
                                .foregroundStyle(Palette.soft)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        if let request = model.waitingRequest(for: task) {
                            Button(model.busy ? "Approving…" : "Approve") {
                                Task { await model.approveWaiting(request) }
                            }
                            .buttonStyle(PrimaryButtonStyle())
                            .disabled(model.busy)
                            if let line = model.gatewayLines[request.requestId] {
                                Text(line).font(.heldSmall).foregroundStyle(Palette.soft)
                            }
                        } else {
                            Text("This can wait. Approve it when you're ready.")
                                .font(.heldSmall)
                                .foregroundStyle(Palette.soft)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }

            Button("Thanks") { model.showWelcomeBack = false }
                .buttonStyle(PrimaryButtonStyle())
                .padding(.top, 8)
            Button("Take back") { Task { await model.takeBack() } }
                .buttonStyle(QuietButtonStyle())
            Text("Take back returns everything to you at once. I go back to reminders.")
                .font(.heldSmall)
                .foregroundStyle(Palette.soft)
        }
        .task { await model.refresh() }
    }

    // MARK: Lines

    private func name(_ task: HeldTask) -> String {
        model.item(for: task)?.title.lowercased() ?? "bill"
    }

    private func helper(_ task: HeldTask) -> String {
        task.chosen?.helper.helperFirstName ?? "A helper"
    }

    private func didLine(_ task: HeldTask) -> String {
        let fee = task.chosen.map { " for \(Money.show($0.fee))" } ?? ""
        switch task.state {
        case "settled": return "The \(name(task)) is paid. \(helper(task)) did it\(fee) and has been paid."
        case "proposed": return "The \(name(task)) is paid. \(helper(task)) did it\(fee)."
        default: return "\(helper(task)) is paying the \(name(task))\(fee). The money is in escrow."
        }
    }

    private func settlingLine(_ task: HeldTask) -> String {
        switch task.state {
        case "proposed":
            if let at = Clock.date(task.settleableAt) {
                return "The \(name(task)): \(helper(task)) is paid at \(Clock.time(at)) unless you tell me something's wrong."
            }
            return "The \(name(task)): \(helper(task)) is paid soon unless you tell me something's wrong."
        default:
            return "The \(name(task)): the money is in escrow until \(helper(task)) has paid it and I've checked."
        }
    }

    private func waitingLine(_ task: HeldTask) -> String {
        let amount = task.amount.map { Money.show($0) } ?? ""
        return "The \(name(task)), \(amount). I kept this one for you."
    }

    // MARK: Pieces

    private func quiet(_ text: String) -> some View {
        Text(text).font(.heldSmall).foregroundStyle(Palette.soft)
    }

    private func section<Content: View>(_ title: String, key: String, count: Int, @ViewBuilder content: () -> Content) -> some View {
        let isOpen = open.contains(key)
        return Card {
            Button {
                withAnimation(.easeInOut(duration: 0.2)) {
                    if isOpen { open.remove(key) } else { open.insert(key) }
                }
            } label: {
                HStack {
                    Text(title)
                        .font(.heldHeading)
                        .foregroundStyle(Palette.ink)
                    Spacer()
                    Image(systemName: "chevron.down")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundStyle(Palette.soft)
                        .rotationEffect(.degrees(isOpen ? 180 : 0))
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if isOpen {
                content()
            }
        }
    }
}
