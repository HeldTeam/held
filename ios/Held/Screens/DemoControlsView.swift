import SwiftUI

/// Controls for showing HELD in a few minutes instead of a few days.
/// Opened with a long press on the Home heading. None of this is in the product.
struct DemoControlsView: View {
    @Environment(AppModel.self) private var model
    @State private var confirmStartOver = false

    var body: some View {
        @Bindable var model = model
        Page {
            VStack(alignment: .leading, spacing: 6) {
                Text("Demo controls")
                    .font(.heldHeading)
                    .foregroundStyle(Palette.ink)
                Text("Seconds stand in for days here. Everything else is real.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }
            .padding(.top, 24)

            control("Go quiet now",
                    "Asks the question in a few seconds, as if you hadn't opened the app for two days. Lock the phone to see it there.") {
                model.goQuietNow()
            }

            control("Deliver the biller's message",
                    "A \"payment received\" text arrives for the bill in progress, as a Shortcuts automation would hand it over on a real phone.") {
                Task { await model.deliverBillerMessage() }
            }

            if model.offline {
                control("Come back", "The phone is on again.") {
                    Task { await model.comeBack() }
                }
            } else {
                control("Go offline", "The phone goes off. No heartbeats reach the server, so it carries on alone inside the lower limits.") {
                    model.goOffline()
                }
            }

            Card {
                Text("Server")
                    .font(.heldLabel)
                    .foregroundStyle(Palette.soft)
                TextField("http://localhost:8787", text: $model.serverAddress)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .keyboardType(.URL)
                    .font(.system(size: 15, design: .monospaced))
                Text(model.connected ? "Connected." : "Not connected.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }

            Button("Start over") { confirmStartOver = true }
                .buttonStyle(QuietButtonStyle())
                .confirmationDialog("Start over from setup? This phone forgets its key and its runtime.",
                                    isPresented: $confirmStartOver, titleVisibility: .visible) {
                    Button("Start over", role: .destructive) { Task { await model.startOver() } }
                    Button("Keep everything", role: .cancel) {}
                }
        }
    }

    private func control(_ title: String, _ detail: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Card {
                Text(title)
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Palette.ink)
                Text(detail)
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .buttonStyle(.plain)
    }
}
