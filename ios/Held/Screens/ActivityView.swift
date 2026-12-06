import SwiftUI

/// The live feed while HELD is handling things: one calm line per step.
/// Every money step links to the transaction, so nothing HELD did is hidden.
struct ActivityView: View {
    @Environment(AppModel.self) private var model

    private enum Row: Identifiable {
        case event(FeedEvent)
        case local(AppModel.LocalLine)

        var id: String {
            switch self {
            case .event(let e): return "e\(e.seq)"
            case .local(let l): return "l\(l.id)"
            }
        }

        var date: Date {
            switch self {
            case .event(let e): return Clock.date(e.at) ?? .distantPast
            case .local(let l): return l.at
            }
        }
    }

    private var rows: [Row] {
        // A decision to hold is followed by its own "held" step, so only that one is shown.
        let shown = model.events.filter { !($0.type == "funding.decided" && $0.data?["decision"]?.text == "hold") }
        return (shown.map(Row.event) + model.localLines.map(Row.local)).sorted { $0.date < $1.date }
    }

    var body: some View {
        ScrollViewReader { proxy in
            Page {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text("Activity")
                            .font(.heldTitle)
                            .foregroundStyle(Palette.ink)
                        Spacer()
                        if model.offline {
                            Tag(text: "Phone off (demo)", amber: true)
                        } else if model.alone {
                            Tag(text: "Server carried on", amber: true)
                        }
                    }
                    Text("Everything I do, as I do it.")
                        .font(.heldBody)
                        .foregroundStyle(Palette.soft)
                }
                .padding(.top, 20)

                if rows.isEmpty {
                    Card {
                        Text("Nothing is happening right now.")
                            .font(.heldBody)
                            .foregroundStyle(Palette.ink)
                        Text("When you hand things over, each step shows up here.")
                            .font(.heldSmall)
                            .foregroundStyle(Palette.soft)
                    }
                } else {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(rows) { row in
                            switch row {
                            case .event(let event): EventRow(event: event).id(row.id)
                            case .local(let line): LocalRow(line: line).id(row.id)
                            }
                        }
                    }
                }
                Color.clear.frame(height: 1).id("end")
            }
            .onChange(of: rows.count) { _, _ in
                withAnimation(.easeOut(duration: 0.25)) { proxy.scrollTo("end", anchor: .bottom) }
            }
            .onAppear { proxy.scrollTo("end", anchor: .bottom) }
        }
    }
}

private struct LocalRow: View {
    var line: AppModel.LocalLine

    var body: some View {
        StepRow(symbol: "envelope", time: Clock.time(line.at), amber: false) {
            Text(line.text)
                .font(.heldBody)
                .foregroundStyle(Palette.ink)
        }
    }
}

private struct EventRow: View {
    @Environment(AppModel.self) private var model
    var event: FeedEvent

    var body: some View {
        StepRow(symbol: symbol, time: (Clock.date(event.at)).map(Clock.time) ?? "", amber: amber) {
            Text(event.line)
                .font(.heldBody)
                .foregroundStyle(Palette.ink)
                .fixedSize(horizontal: false, vertical: true)
            extras
        }
    }

    @ViewBuilder private var extras: some View {
        switch event.type {
        case "bid.chosen", "funding.decided", "funding.held", "evidence":
            if let reason = event.data?["reason"]?.text, !reason.isEmpty, reason != event.line {
                Text(reason)
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let rail = event.data?["rail"]?.text, event.type == "bid.chosen" {
                Tag(text: "Paid on \(Rail.name(rail))")
            }
        case "approval.request":
            // A request the phone did not sign by itself: the user approves it here, in their own time.
            if let id = event.data?["requestId"]?.text, let request = model.waiting.first(where: { $0.requestId == id }) {
                Button(model.busy ? "Approving…" : "Approve") {
                    Task { await model.approveWaiting(request) }
                }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(model.busy)
                .padding(.top, 4)
            }
            if let id = event.data?["requestId"]?.text, let line = model.gatewayLines[id] {
                HStack(alignment: .top, spacing: 6) {
                    Image(systemName: "key.horizontal")
                        .font(.system(size: 12))
                        .foregroundStyle(Palette.sage)
                        .padding(.top, 3)
                    Text(line)
                        .font(.heldSmall)
                        .foregroundStyle(Palette.soft)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        case "tx.sent", "tx.confirmed", "settlement.settled":
            ExplorerLink(url: event.data?["explorerUrl"]?.text)
        case "settlement.proposed":
            if let at = Clock.date(event.data?["settleableAt"]?.text) {
                Countdown(until: at)
            }
        default:
            EmptyView()
        }
    }

    private var amber: Bool {
        event.type == "funding.held" || (event.type == "tx.confirmed" && event.data?["reverted"]?.bool == true)
    }

    private var symbol: String {
        switch event.type {
        case "task.posted": return "paperplane"
        case "bid.received": return "hand.raised"
        case "bid.chosen": return "person.crop.circle.badge.checkmark"
        case "funding.decided": return "scalemass"
        case "funding.held": return "pause.circle"
        case "approval.request": return "iphone"
        case "tx.sent": return "arrow.up.right.circle"
        case "tx.confirmed": return amber ? "xmark.shield" : "lock.shield"
        case "helper.done": return "checkmark.circle"
        case "evidence": return "envelope.open"
        case "settlement.proposed": return "clock"
        case "settlement.objected": return "exclamationmark.bubble"
        case "settlement.settled": return "checkmark.seal"
        case "continuation.started": return "server.rack"
        case "continuation.ended": return "iphone.radiowaves.left.and.right"
        default: return "circle"
        }
    }
}

/// One step on the timeline.
private struct StepRow<Content: View>: View {
    var symbol: String
    var time: String
    var amber: Bool
    @ViewBuilder var content: Content

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(spacing: 0) {
                Image(systemName: symbol)
                    .font(.system(size: 15))
                    .foregroundStyle(amber ? Palette.amber : Palette.sage)
                    .frame(width: 34, height: 34)
                    .background(amber ? Palette.amberWash : Palette.sageWash, in: Circle())
                Rectangle()
                    .fill(Palette.line)
                    .frame(width: 1)
                    .frame(maxHeight: .infinity)
            }
            VStack(alignment: .leading, spacing: 6) {
                content
                Text(time)
                    .font(.system(size: 12))
                    .foregroundStyle(Palette.soft)
            }
            .padding(.bottom, 20)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

/// Counts down a cool-off, then says it has ended. No alarm, no colour change.
struct Countdown: View {
    var until: Date

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let left = Int(until.timeIntervalSince(context.date).rounded(.up))
            if left > 0 {
                Text("Waiting time: \(left / 60):\(String(format: "%02d", left % 60)) left. You can tell me if something's wrong.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
                    .monospacedDigit()
            } else {
                Text("The waiting time has ended.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }
        }
    }
}
