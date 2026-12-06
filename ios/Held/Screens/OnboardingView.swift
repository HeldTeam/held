import SwiftUI

/// Setup. It creates the approval key on this phone and the user's runtime on the server.
struct OnboardingView: View {
    @Environment(AppModel.self) private var model
    @State private var showServer = false

    var body: some View {
        @Bindable var model = model
        Page {
            VStack(alignment: .leading, spacing: 10) {
                Text("HELD")
                    .font(.heldLabel)
                    .tracking(2)
                    .foregroundStyle(Palette.sage)
                    .onLongPressGesture { showServer.toggle() }
                Text("For the days when\neverything is too much.")
                    .font(.heldTitle)
                    .foregroundStyle(Palette.ink)
                Text("I keep track of the everyday things. On a hard day you can hand them to me, inside limits you set today.")
                    .font(.heldBody)
                    .foregroundStyle(Palette.soft)
            }
            .padding(.top, 36)

            Card {
                Text("Your plan to start with")
                    .font(.heldHeading)
                    .foregroundStyle(Palette.ink)
                row("I can hire a helper to pay a bill", "Fee up to \(Money.show(Seed.plan.caps.maxFee))")
                row("For one task", "Up to \(Money.show(Seed.plan.caps.perTask))")
                row("In one week", "Up to \(Money.show(Seed.plan.caps.perWeek))")
                row("If your phone is off", "Up to \(Money.show(Seed.plan.caps.serverPerTask)) a task")
                Text("You can change any of this on a good day. Nothing here lets me send your money anywhere except to a helper you'd approve, through escrow.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }

            if showServer {
                Card {
                    Text("Server")
                        .font(.heldLabel)
                        .foregroundStyle(Palette.soft)
                    TextField("http://localhost:8787", text: $model.serverAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .keyboardType(.URL)
                        .font(.system(size: 15, design: .monospaced))
                }
            }

            if let notice = model.notice {
                Text(notice)
                    .font(.heldSmall)
                    .foregroundStyle(Palette.amber)
            }

            Button {
                Task { await model.onboard() }
            } label: {
                if model.busy {
                    ProgressView().tint(Palette.onSage)
                } else {
                    Text("Set up")
                }
            }
            .buttonStyle(PrimaryButtonStyle())
            .disabled(model.busy)

            Text("Setting up makes a key that stays on this phone. It can approve one thing: funding a task inside your plan.")
                .font(.heldSmall)
                .foregroundStyle(Palette.soft)
        }
    }

    private func row(_ title: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(.heldBody).foregroundStyle(Palette.ink)
            Spacer(minLength: 12)
            Text(value).font(.heldSmall).foregroundStyle(Palette.soft).multilineTextAlignment(.trailing)
        }
    }
}
