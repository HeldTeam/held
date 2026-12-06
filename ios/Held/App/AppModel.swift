import Foundation
import Observation
import SwiftUI

/// Everything the screens show, and everything the phone does on its own:
/// keeping the runtime informed, checking approval requests against the plan, and signing.
@MainActor
@Observable
final class AppModel {
    enum Tab: Hashable { case home, activity, plan, wallet }

    struct LocalLine: Identifiable, Equatable {
        let id = UUID()
        var at: Date
        var text: String
    }

    // MARK: Saved between launches

    var serverAddress: String {
        didSet { defaults.set(serverAddress, forKey: Keys.server) }
    }
    private(set) var runtimeId: String?
    private(set) var vaults: [String: VaultInfo] = [:]

    // MARK: From the runtime

    var plan = Seed.plan
    var items: [Item] = []
    var tasks: [HeldTask] = []
    var events: [FeedEvent] = []
    var darkState = false
    var alone = false
    var wallet: Wallet?

    // MARK: On this phone

    var tab: Tab = .home
    var connected = false
    var offline = false
    var busy = false
    var notice: String?
    var showAsk = false
    var showWelcomeBack = false
    var showDemoControls = false
    /// Requests that need the user's own tap: tasks the server held while the phone was off.
    var waiting: [ApprovalRequest] = []
    /// What the gateway said about each request, by request id.
    var gatewayLines: [String: String] = [:]
    var localLines: [LocalLine] = []
    var keyHome = ""
    var detectorArmed = false

    var isOnboarded: Bool { runtimeId != nil }

    /// Seconds without the app being opened before HELD asks. Twenty seconds stands in for two days.
    let quietSeconds: TimeInterval = 20

    @ObservationIgnored private let defaults = UserDefaults.standard
    @ObservationIgnored private var token: String?
    @ObservationIgnored private let socket = FeedSocket()
    @ObservationIgnored private var heartbeat: Task<Void, Never>?
    @ObservationIgnored private var refreshQueued = false
    @ObservationIgnored private var heldTaskIds: Set<String> = []
    @ObservationIgnored private var handled: Set<String> = []
    @ObservationIgnored private var leftAt: Date?
    @ObservationIgnored let askDelegate = AskDelegate()

    private enum Keys {
        static let server = "held.server"
        static let runtime = "held.runtime"
        static let token = "held.token"
        static let vaults = "held.vaults"
        static let handled = "held.handled"
        static let week = "held.week."
    }

    init() {
        serverAddress = UserDefaults.standard.string(forKey: Keys.server) ?? "http://localhost:8787"
        runtimeId = defaults.string(forKey: Keys.runtime)
        token = defaults.string(forKey: Keys.token)
        if let data = defaults.data(forKey: Keys.vaults),
           let saved = try? JSONDecoder().decode([String: VaultInfo].self, from: data) {
            vaults = saved
        }
        handled = Set(defaults.stringArray(forKey: Keys.handled) ?? [])
        socket.onEvent = { [weak self] event in self?.receive(event) }
        socket.onConnection = { [weak self] up in self?.connected = up }
        askDelegate.onAnswer = { [weak self] action in self?.answerAsk(action) }
    }

    private var api: API {
        API(baseURL: URL(string: serverAddress) ?? URL(string: "http://localhost:8787")!,
            runtimeId: runtimeId, token: token)
    }

    // MARK: Starting up

    func start() {
        Ask.register()
        guard isOnboarded else { return }
        keyHome = (try? ApprovalKey.loadOrCreate().home.rawValue) ?? ""
        connect()
        Task { await refresh() }
    }

    /// Creates the approval key and the user's runtime, and hands the runtime the plan.
    func onboard() async {
        busy = true
        notice = nil
        defer { busy = false }
        do {
            let key = try ApprovalKey.loadOrCreate()
            keyHome = key.home.rawValue
            let ledger = Seed.items()
            let created = try await api.createRuntime(plan: Seed.plan, items: ledger, approvalKey: key.publicKey)
            token = created.token
            vaults = created.vaults ?? [:]
            defaults.set(created.id, forKey: Keys.runtime)
            defaults.set(created.token, forKey: Keys.token)
            defaults.set(try? JSONEncoder().encode(vaults), forKey: Keys.vaults)
            plan = Seed.plan
            items = ledger          // the ledger is the phone's own; the runtime holds a copy
            runtimeId = created.id
            connect()
            await refresh()
            // Asked last, so the answer never holds up setup.
            Task { await Ask.requestPermission() }
        } catch {
            notice = (error as? API.Failure)?.message ?? "Setting up didn't work. Nothing was changed."
        }
    }

    private func connect() {
        guard !offline, let url = api.feedURL else { return }
        socket.start(url: url)
        heartbeat?.cancel()
        heartbeat = Task { [weak self] in
            while !Task.isCancelled {
                if let self, !self.offline, self.isOnboarded {
                    try? await self.api.heartbeat()
                }
                try? await Task.sleep(for: .seconds(8))
            }
        }
    }

    func refresh() async {
        guard isOnboarded, !offline else { return }
        guard let state = try? await api.state() else { return }
        if let plan = state.plan { self.plan = plan }
        if let items = state.items { self.items = items }
        if let tasks = state.tasks { self.tasks = tasks }
        if let dark = state.darkState { darkState = dark }
        if let alone = state.alone { self.alone = alone }
        wallet = state.wallet ?? wallet
        for task in tasks where task.state == "held" { heldTaskIds.insert(task.id) }
        // A request stops waiting once its task has moved on.
        waiting.removeAll { request in
            guard let task = tasks.first(where: { $0.id == request.taskId }) else { return false }
            return !["held", "chosen"].contains(task.state)
        }
    }

    private func queueRefresh() {
        guard !refreshQueued else { return }
        refreshQueued = true
        Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(400))
            self?.refreshQueued = false
            await self?.refresh()
        }
    }

    // MARK: The feed

    private func receive(_ event: FeedEvent) {
        guard !offline, !events.contains(where: { $0.seq == event.seq }) else { return }
        events.append(event)
        if let last = events.dropLast().last, last.seq > event.seq {
            events.sort { $0.seq < $1.seq }
        }
        switch event.type {
        case "funding.held":
            if let id = event.taskId { heldTaskIds.insert(id) }
        case "continuation.started":
            alone = true
        case "continuation.ended":
            alone = false
        case "approval.request":
            if let request = event.data.flatMap(ApprovalRequest.init(json:)) {
                Task { await consider(request, itemId: event.itemId) }
            }
        default:
            break
        }
        queueRefresh()
    }

    // MARK: Approvals

    /// Decides what to do with a request: sign it now, or keep it for the user's own tap.
    private func consider(_ request: ApprovalRequest, itemId: String?) async {
        guard !handled.contains(request.requestId) else { return }
        if let expires = Clock.date(request.expiresAt), expires < Date() { return }
        if items.isEmpty { await refresh() }
        // A task the server held while the phone was off is the user's call, not the phone's.
        if heldTaskIds.contains(request.taskId) || !darkState {
            waiting.removeAll { $0.taskId == request.taskId }
            waiting.append(request)
            return
        }
        await approve(request, itemId: itemId)
    }

    /// The user tapped Approve on something that was waiting for them.
    func approveWaiting(_ request: ApprovalRequest) async {
        busy = true
        defer { busy = false }
        let itemId = tasks.first { $0.id == request.taskId }?.itemId
        await approve(request, itemId: itemId)
    }

    private func approve(_ request: ApprovalRequest, itemId: String?) async {
        let resolvedId = itemId ?? tasks.first { $0.id == request.taskId }?.itemId
        let item = items.first { $0.id == resolvedId }
        let verdict = Gateway.check(request, plan: plan, item: item, vaults: vaults, approvedThisWeek: approvedThisWeek)
        gatewayLines[request.requestId] = verdict.line
        markHandled(request.requestId)
        guard verdict.allowed else {
            try? await api.decline(requestId: request.requestId)
            waiting.removeAll { $0.requestId == request.requestId }
            return
        }
        do {
            let key = try ApprovalKey.loadOrCreate()
            let signature = try key.sign(try ApprovalMessage.build(request))
            try await api.approve(requestId: request.requestId, signature: signature)
            approvedThisWeek += (UInt64(request.amountUnits) ?? 0) + (UInt64(request.feeUnits) ?? 0)
            heldTaskIds.remove(request.taskId)
            waiting.removeAll { $0.requestId == request.requestId }
        } catch {
            gatewayLines[request.requestId] = "I couldn't approve this just now. It's still waiting, and nothing has been spent."
            handled.remove(request.requestId)
        }
        queueRefresh()
    }

    private func markHandled(_ id: String) {
        handled.insert(id)
        defaults.set(Array(handled.suffix(200)), forKey: Keys.handled)
    }

    /// What this phone has approved in the current week, in USDC units. The vault keeps its own count.
    private var approvedThisWeek: UInt64 {
        get { UInt64(defaults.string(forKey: weekKey) ?? "") ?? 0 }
        set { defaults.set(String(newValue), forKey: weekKey) }
    }

    private var weekKey: String {
        Keys.week + String(Int(Date().timeIntervalSince1970 / (7 * 86_400)))
    }

    // MARK: Handing over and taking back

    func takeOver() async {
        showAsk = false
        Ask.cancel()
        detectorArmed = false
        do {
            try await api.setDarkState(true)
            darkState = true
            tab = .activity
            await refresh()
        } catch {
            notice = (error as? API.Failure)?.message
        }
    }

    /// Returns control at once, from any state.
    func takeBack() async {
        do {
            try await api.setDarkState(false)
            darkState = false
            alone = false
            showWelcomeBack = false
            await refresh()
        } catch {
            notice = (error as? API.Failure)?.message
        }
    }

    func answerAsk(_ action: String) {
        Ask.cancel()
        switch action {
        case Ask.yes:
            Task { await takeOver() }
        case Ask.imOK, Ask.notNow:
            showAsk = false
            detectorArmed = false
        default:
            // The notification itself was tapped: show the same question in the app.
            if !darkState { showAsk = true }
        }
    }

    // MARK: Noticing

    /// The detector runs on app opens: if the app stays closed for `quietSeconds`, HELD asks once.
    func scenePhaseChanged(_ phase: ScenePhase) {
        switch phase {
        case .background:
            leftAt = Date()
            if detectorArmed, !darkState, isOnboarded {
                Ask.schedule(after: quietSeconds)
            }
        case .active:
            let away = leftAt.map { Date().timeIntervalSince($0) } ?? 0
            leftAt = nil
            if darkState, away > 30, !offline {
                Task {
                    await refresh()
                    showWelcomeBack = true
                }
            }
        default:
            break
        }
    }

    // MARK: Demo controls

    /// Arms the detector and asks in a few seconds, so the question can be seen on the lock screen.
    func goQuietNow() {
        detectorArmed = true
        showDemoControls = false
        Ask.schedule(after: 6)
    }

    /// The phone goes off: no heartbeats, no feed. The runtime notices and carries on alone.
    func goOffline() {
        offline = true
        connected = false
        socket.stop()
        showDemoControls = false
    }

    func comeBack() async {
        offline = false
        showDemoControls = false
        try? await api.heartbeat()
        connect()
        await refresh()
        if darkState { showWelcomeBack = true }
    }

    /// Delivers a biller's "payment received" message, as a Shortcuts automation would on a device.
    /// The text goes through the relay to be read, and the facts go to the runtime as evidence.
    func deliverBillerMessage() async {
        showDemoControls = false
        let reported = tasks.first { ["reported", "funded"].contains($0.state) }
        guard let item = items.first(where: { $0.id == reported?.itemId })
                ?? items.first(where: { $0.kind == "bill" && $0.status == "in_progress" }) else {
            notice = "There's no bill in progress to confirm yet."
            return
        }
        let text = Seed.billerMessage(for: item)
        localLines.append(LocalLine(at: Date(), text: "A message arrived from \(item.biller ?? "the biller")."))
        do {
            var facts = try await api.extract(text: text)
            if facts.biller == nil { facts.biller = item.biller }
            try await api.confirm(facts)
        } catch {
            notice = (error as? API.Failure)?.message
        }
    }

    /// Forgets this phone's runtime and key, and starts again from setup.
    func startOver() async {
        try? await api.reset()
        socket.stop()
        heartbeat?.cancel()
        for key in [Keys.runtime, Keys.token, Keys.vaults, Keys.handled] { defaults.removeObject(forKey: key) }
        ApprovalKey.forget()
        runtimeId = nil
        token = nil
        vaults = [:]
        items = []
        tasks = []
        events = []
        waiting = []
        gatewayLines = [:]
        localLines = []
        handled = []
        heldTaskIds = []
        darkState = false
        alone = false
        offline = false
        wallet = nil
        showDemoControls = false
        showWelcomeBack = false
        tab = .home
    }

    // MARK: Lookups for the screens

    func task(for item: Item) -> HeldTask? {
        tasks.last { $0.itemId == item.id }
    }

    func item(for task: HeldTask) -> Item? {
        items.first { $0.id == task.itemId }
    }

    func waitingRequest(for task: HeldTask) -> ApprovalRequest? {
        waiting.first { $0.taskId == task.id }
    }
}

extension ApprovalRequest {
    /// Reads a request out of a feed event's data.
    init?(json: JSONValue) {
        guard let data = try? JSONEncoder().encode(json),
              let request = try? JSONDecoder().decode(ApprovalRequest.self, from: data) else { return nil }
        self = request
    }
}
