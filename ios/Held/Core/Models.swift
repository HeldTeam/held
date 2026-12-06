import Foundation

// These types mirror shared/api.md. Fields the app can live without are optional,
// so a small change on the server never stops the app from reading a response.

struct Plan: Codable, Equatable {
    struct Caps: Codable, Equatable {
        var perTask: String
        var perWeek: String
        var maxFee: String
        var serverPerTask: String
        var serverPerWeek: String
    }
    struct Hiring: Codable, Equatable {
        var bills: Bool
    }
    var caps: Caps
    var hiring: Hiring
    var swapAllowed: Bool
}

struct Item: Codable, Identifiable, Equatable {
    var id: String
    var title: String
    var kind: String            // "bill" or "reminder"
    var critical: Bool
    var category: String?
    var biller: String?
    var amount: String?
    var reference: String?
    var dueAt: String?
    var status: String          // open, in_progress, held, settling, done
}

struct Bid: Codable, Equatable {
    var helper: String
    var fee: String
    var turnaroundHours: Double?
    var rail: String?
    var at: String?
}

struct HeldTask: Codable, Identifiable, Equatable {
    struct Chosen: Codable, Equatable {
        var helper: String
        var fee: String
        var reason: String?
    }
    struct Funding: Codable, Equatable {
        var decision: String?
        var reason: String?
        var tier: String?
        var shortfall: String?
        var sold: String?
        var tx: String?
        var explorerUrl: String?
    }
    var id: String
    var itemId: String?
    var rail: String?
    var state: String           // posted, chosen, held, funded, reported, proposed, settled, refunded, declined
    var title: String?
    var category: String?
    var amount: String?
    var maxFee: String?
    var deadline: String?
    var bids: [Bid]?
    var chosen: Chosen?
    var funding: Funding?
    var settleableAt: String?
    var byServerAlone: Bool?
}

struct RailWallet: Codable, Equatable {
    var usdc: String?
    var native: String?
    var nativeSymbol: String?
    var caps: JSONValue?
    var spent: JSONValue?
}

struct Wallet: Codable, Equatable {
    var sepolia: RailWallet?
    var hedera: RailWallet?
}

struct RuntimeState: Codable {
    var plan: Plan?
    var items: [Item]?
    var tasks: [HeldTask]?
    var darkState: Bool?
    var alone: Bool?
    var lastHeartbeatAt: String?
    var now: String?
    var wallet: Wallet?
}

struct VaultInfo: Codable, Equatable {
    var address: String
    var chainId: Int?
    var explorerUrl: String?
}

struct CreateRuntimeResponse: Codable {
    var id: String
    var token: String
    var vaults: [String: VaultInfo]?
}

struct FeedEvent: Codable, Identifiable, Equatable {
    var seq: Int
    var at: String
    var type: String
    var taskId: String?
    var itemId: String?
    var line: String
    var data: JSONValue?

    var id: Int { seq }
}

/// What the runtime asks the phone to approve. The phone rebuilds the signed message from these
/// fields itself. See shared/contracts.md.
struct ApprovalRequest: Codable, Identifiable, Equatable {
    struct Display: Codable, Equatable {
        var amount: String?
        var fee: String?
        var swap: String?
        var helper: String?
    }
    var requestId: String
    var rail: String
    var chainId: Int
    var vault: String
    var nonce: String
    var taskId: String
    var helperName: String
    var helper: String
    var amountUnits: String
    var feeUnits: String
    var deadline: String
    var maxIn: String
    var display: Display?
    var expiresAt: String?

    var id: String { requestId }

    enum CodingKeys: String, CodingKey {
        case requestId, rail, chainId, vault, nonce, taskId, helperName, helper
        case amountUnits, feeUnits, deadline, maxIn, display, expiresAt
    }

    /// Numbers may arrive as JSON numbers or as strings. Either is read as text.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        func text(_ key: CodingKeys) throws -> String {
            if let s = try? c.decode(String.self, forKey: key) { return s }
            if let n = try? c.decode(UInt64.self, forKey: key) { return String(n) }
            if let d = try? c.decode(Double.self, forKey: key) { return String(UInt64(d)) }
            throw DecodingError.dataCorruptedError(forKey: key, in: c, debugDescription: "Expected text or a number")
        }
        requestId = try c.decode(String.self, forKey: .requestId)
        rail = try c.decode(String.self, forKey: .rail)
        chainId = Int(try text(.chainId)) ?? 0
        vault = try c.decode(String.self, forKey: .vault)
        nonce = try text(.nonce)
        taskId = try c.decode(String.self, forKey: .taskId)
        helperName = try c.decode(String.self, forKey: .helperName)
        helper = try c.decode(String.self, forKey: .helper)
        amountUnits = try text(.amountUnits)
        feeUnits = try text(.feeUnits)
        deadline = try text(.deadline)
        maxIn = try text(.maxIn)
        display = try? c.decode(Display.self, forKey: .display)
        expiresAt = try? c.decode(String.self, forKey: .expiresAt)
    }
}

struct ExtractedFacts: Codable, Equatable {
    var biller: String?
    var amount: String?
    var reference: String?
    var kind: String?
}

struct OKResponse: Codable {
    var ok: Bool?
}

// MARK: - Small helpers

enum Money {
    /// "64.20" to 64200000 (USDC has six decimals). Nil if the text is not a plain amount.
    static func units(_ dollars: String) -> UInt64? {
        let parts = dollars.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count <= 2, let whole = UInt64(parts.first ?? "") else { return nil }
        var fraction = parts.count == 2 ? String(parts[1]) : ""
        guard fraction.allSatisfy(\.isNumber), fraction.count <= 6 else { return nil }
        fraction = fraction.padding(toLength: 6, withPad: "0", startingAt: 0)
        guard let f = UInt64(fraction) else { return nil }
        return whole * 1_000_000 + f
    }

    /// 64200000 to "64.20".
    static func dollars(units: UInt64) -> String {
        let whole = units / 1_000_000
        let cents = (units % 1_000_000 + 5_000) / 10_000
        if cents == 100 { return "\(whole + 1).00" }
        return "\(whole).\(cents < 10 ? "0" : "")\(cents)"
    }

    /// "64.2" or "64.20" to "$64.20". Leaves anything else as it is.
    static func show(_ dollars: String?) -> String {
        guard let dollars, let u = units(dollars) else { return dollars ?? "" }
        return "$" + self.dollars(units: u)
    }
}

enum Clock {
    private static let withFraction: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()
    private static let plain = ISO8601DateFormatter()

    static func date(_ text: String?) -> Date? {
        guard let text else { return nil }
        return withFraction.date(from: text) ?? plain.date(from: text)
    }

    static func iso(_ date: Date) -> String { plain.string(from: date) }

    /// "today", "tomorrow", "in 2 days", or a weekday.
    static func dueLine(_ date: Date, now: Date = Date()) -> String {
        let cal = Calendar.current
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: date)).day ?? 0
        switch days {
        case ..<0: return "still open"
        case 0: return "due today"
        case 1: return "due tomorrow"
        case 2...6: return "due " + date.formatted(.dateTime.weekday(.wide))
        default: return "due " + date.formatted(.dateTime.day().month(.wide))
        }
    }

    static func time(_ date: Date) -> String {
        date.formatted(.dateTime.hour().minute())
    }
}

extension String {
    /// "0x1234…abcd"
    var shortAddress: String {
        guard count > 12 else { return self }
        return prefix(6) + "…" + suffix(4)
    }

    /// "mira.heldapp.eth" to "Mira".
    var helperFirstName: String {
        let label = split(separator: ".").first.map(String.init) ?? self
        return label.prefix(1).uppercased() + label.dropFirst()
    }
}
