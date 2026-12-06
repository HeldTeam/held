import Foundation

/// The plan and the ledger the demo starts with: scenario B from the knowledge base.
/// In the product the user writes the plan with HELD on a good day, and the ledger fills
/// from their bills and messages.
enum Seed {
    static let plan = Plan(
        caps: .init(perTask: "150.00", perWeek: "400.00", maxFee: "10.00",
                    serverPerTask: "50.00", serverPerWeek: "100.00"),
        hiring: .init(bills: true),
        swapAllowed: true
    )

    static func items(now: Date = Date()) -> [Item] {
        func due(hours: Double) -> String { Clock.iso(now.addingTimeInterval(hours * 3600)) }
        return [
            Item(id: "meds", title: "Evening meds", kind: "reminder", critical: true,
                 category: nil, biller: nil, amount: nil, reference: nil, dueAt: nil, status: "open"),
            Item(id: "phone-bill", title: "Phone bill", kind: "bill", critical: true,
                 category: "phone", biller: "Telco", amount: "64.20", reference: "TL-48213",
                 dueAt: due(hours: 20), status: "open"),
            Item(id: "power-bill", title: "Power bill", kind: "bill", critical: true,
                 category: "utilities", biller: "Northside Power", amount: "30.00", reference: "NP-77120",
                 dueAt: due(hours: 44), status: "open"),
            Item(id: "car-insurance", title: "Car insurance", kind: "bill", critical: true,
                 category: "insurance", biller: "Harbour Insurance", amount: "120.00", reference: "HI-30981",
                 dueAt: due(hours: 46), status: "open"),
        ]
    }

    /// The message the demo inbox delivers, as a biller would send it.
    static func billerMessage(for item: Item) -> String {
        "\(item.biller ?? "Biller"): Payment received, thank you. $\(item.amount ?? "") for account ref \(item.reference ?? "")."
    }
}
