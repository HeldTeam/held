import Foundation

/// The live feed from the runtime: one WebSocket, one JSON event per message.
/// It reconnects by itself while it is meant to be running.
final class FeedSocket {
    var onEvent: ((FeedEvent) -> Void)?
    var onConnection: ((Bool) -> Void)?

    private var task: URLSessionWebSocketTask?
    private var url: URL?
    private var running = false
    private var generation = 0

    func start(url: URL) {
        stop()
        self.url = url
        running = true
        connect()
    }

    func stop() {
        running = false
        generation += 1
        task?.cancel(with: .goingAway, reason: nil)
        task = nil
        report(false)
    }

    private func connect() {
        guard running, let url else { return }
        generation += 1
        let mine = generation
        let socket = URLSession.shared.webSocketTask(with: url)
        task = socket
        socket.resume()
        receive(on: socket, generation: mine, first: true)
    }

    private func receive(on socket: URLSessionWebSocketTask, generation mine: Int, first: Bool) {
        socket.receive { [weak self] result in
            DispatchQueue.main.async {
                guard let self, self.generation == mine else { return }
                switch result {
                case .success(let message):
                    if first { self.report(true) }
                    let data: Data?
                    switch message {
                    case .string(let text): data = text.data(using: .utf8)
                    case .data(let bytes): data = bytes
                    @unknown default: data = nil
                    }
                    if let data, let event = try? JSONDecoder().decode(FeedEvent.self, from: data) {
                        self.onEvent?(event)
                    }
                    self.receive(on: socket, generation: mine, first: false)
                case .failure:
                    self.report(false)
                    guard self.running else { return }
                    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
                        guard let self, self.generation == mine else { return }
                        self.connect()
                    }
                }
            }
        }
    }

    private func report(_ connected: Bool) {
        if Thread.isMainThread {
            onConnection?(connected)
        } else {
            DispatchQueue.main.async { self.onConnection?(connected) }
        }
    }
}
