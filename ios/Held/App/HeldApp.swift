import SwiftUI
import UserNotifications

@main
struct HeldApp: App {
    @State private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(Palette.sage)
                .onAppear {
                    UNUserNotificationCenter.current().delegate = model.askDelegate
                    model.start()
                }
                .onChange(of: scenePhase) { _, phase in
                    model.scenePhaseChanged(phase)
                }
        }
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        Group {
            if model.isOnboarded {
                TabView(selection: $model.tab) {
                    HomeView()
                        .tabItem { Label("Home", systemImage: "house") }
                        .tag(AppModel.Tab.home)
                    ActivityView()
                        .tabItem { Label("Activity", systemImage: "list.bullet") }
                        .tag(AppModel.Tab.activity)
                    PlanView()
                        .tabItem { Label("Plan", systemImage: "doc.text") }
                        .tag(AppModel.Tab.plan)
                    WalletView()
                        .tabItem { Label("Wallet", systemImage: "wallet.bifold") }
                        .tag(AppModel.Tab.wallet)
                }
            } else {
                OnboardingView()
            }
        }
        .sheet(isPresented: $model.showAsk) {
            AskSheet()
                .presentationDetents([.height(380)])
                .presentationDragIndicator(.visible)
        }
        .sheet(isPresented: $model.showDemoControls) {
            DemoControlsView()
                .presentationDetents([.medium, .large])
        }
        .fullScreenCover(isPresented: $model.showWelcomeBack) {
            WelcomeBackView()
        }
        .alert("HELD", isPresented: Binding(get: { model.notice != nil && model.isOnboarded },
                                            set: { if !$0 { model.notice = nil } })) {
            Button("OK") { model.notice = nil }
        } message: {
            Text(model.notice ?? "")
        }
    }
}
