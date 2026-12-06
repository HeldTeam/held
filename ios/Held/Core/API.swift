import Foundation

/// The HTTP side of the HELD runtime. Routes and shapes are in shared/api.md.
struct API {
    struct Failure: LocalizedError {
        var message: String
        var errorDescription: String? { message }
    }

    var baseURL: URL
    var runtimeId: String?
    var token: String?

    private static let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 20
        config.waitsForConnectivity = false
        return URLSession(configuration: config)
    }()

    // MARK: Runtime

    func createRuntime(plan: Plan, items: [Item], approvalKey: (x: String, y: String)) async throws -> CreateRuntimeResponse {
        struct Body: Encodable {
            struct Phone: Encodable {
                struct Key: Encodable { var x: String; var y: String }
                var approvalKey: Key
            }
            var plan: Plan
            var items: [Item]
            var phone: Phone
        }
        let body = Body(plan: plan, items: items, phone: .init(approvalKey: .init(x: approvalKey.x, y: approvalKey.y)))
        return try await send("POST", "/v1/runtimes", body: body, authorised: false, timeout: 90)
    }

    func state() async throws -> RuntimeState {
        try await send("GET", runtimePath(""))
    }

    func heartbeat() async throws {
        let _: OKResponse = try await send("POST", runtimePath("/heartbeat"), body: Empty())
    }

    func setDarkState(_ on: Bool) async throws {
        struct Body: Encodable { var on: Bool }
        let _: OKResponse = try await send("POST", runtimePath("/dark-state"), body: Body(on: on))
    }

    func approve(requestId: String, signature: Data) async throws {
        struct Body: Encodable { var requestId: String; var signature: String }
        let _: OKResponse = try await send("POST", runtimePath("/approvals"),
                                           body: Body(requestId: requestId, signature: signature.hexString))
    }

    func decline(requestId: String) async throws {
        struct Body: Encodable { var requestId: String; var declined: Bool }
        let _: OKResponse = try await send("POST", runtimePath("/approvals"),
                                           body: Body(requestId: requestId, declined: true))
    }

    func confirm(_ facts: ExtractedFacts) async throws {
        struct Body: Encodable { var biller: String; var amount: String; var reference: String }
        let _: OKResponse = try await send("POST", runtimePath("/confirmations"),
                                           body: Body(biller: facts.biller ?? "", amount: facts.amount ?? "", reference: facts.reference ?? ""))
    }

    func reset() async throws {
        let _: OKResponse = try await send("POST", runtimePath("/reset"), body: Empty())
    }

    /// The relay: message text in, facts out. Nothing is stored.
    func extract(text: String) async throws -> ExtractedFacts {
        struct Body: Encodable { var text: String }
        return try await send("POST", "/v1/ai/extract", body: Body(text: text), authorised: false, timeout: 45)
    }

    var feedURL: URL? {
        guard let runtimeId, let token,
              var parts = URLComponents(url: baseURL.appendingPathComponent("/v1/runtimes/\(runtimeId)/feed"), resolvingAgainstBaseURL: false)
        else { return nil }
        parts.scheme = parts.scheme == "https" ? "wss" : "ws"
        parts.queryItems = [URLQueryItem(name: "token", value: token)]
        return parts.url
    }

    // MARK: Plumbing

    private struct Empty: Encodable {}

    private func runtimePath(_ tail: String) -> String {
        "/v1/runtimes/\(runtimeId ?? "none")\(tail)"
    }

    private func send<T: Decodable>(_ method: String, _ path: String, authorised: Bool = true, timeout: TimeInterval = 20) async throws -> T {
        try await perform(method, path, bodyData: nil, authorised: authorised, timeout: timeout)
    }

    private func send<T: Decodable, B: Encodable>(_ method: String, _ path: String, body: B, authorised: Bool = true, timeout: TimeInterval = 20) async throws -> T {
        try await perform(method, path, bodyData: try JSONEncoder().encode(body), authorised: authorised, timeout: timeout)
    }

    private func perform<T: Decodable>(_ method: String, _ path: String, bodyData: Data?, authorised: Bool, timeout: TimeInterval) async throws -> T {
        guard let url = URL(string: path, relativeTo: baseURL) else { throw Failure(message: "That address doesn't look right.") }
        var request = URLRequest(url: url, timeoutInterval: timeout)
        request.httpMethod = method
        if let bodyData {
            request.httpBody = bodyData
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if authorised, let token {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        let (data, response): (Data, URLResponse)
        do {
            (data, response) = try await Self.session.data(for: request)
        } catch {
            throw Failure(message: "I couldn't reach HELD's server.")
        }
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let detail = (try? JSONDecoder().decode([String: JSONValue].self, from: data))?["error"]?.text
            throw Failure(message: detail ?? "HELD's server didn't accept that.")
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw Failure(message: "HELD's server sent something I couldn't read.")
        }
    }
}
