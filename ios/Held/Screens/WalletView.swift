import SwiftUI

/// The user's wallet: one vault on each chain a helper can be paid on.
/// Balances and limits are read from the chains, not from HELD's memory.
struct WalletView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Page {
            VStack(alignment: .leading, spacing: 8) {
                Text("Wallet")
                    .font(.heldTitle)
                    .foregroundStyle(Palette.ink)
                Text("Your money stays in your own wallet. I hold one key, and it can do one thing.")
                    .font(.heldBody)
                    .foregroundStyle(Palette.soft)
            }
            .padding(.top, 20)

            RailCard(rail: "sepolia", wallet: model.wallet?.sepolia, vault: model.vaults["sepolia"])
            RailCard(rail: "hedera", wallet: model.wallet?.hedera, vault: model.vaults["hedera"])

            SectionLabel(text: "What HELD's key can do")
            Card(wash: Palette.sageWash) {
                bullet("checkmark", "Fund one task at a time, inside your limits, into escrow.")
                bullet("xmark", "Send your money to any address.")
                bullet("xmark", "Raise a limit or change a setting.")
                bullet("xmark", "Release escrow without a waiting time you can object in.")
            }

            if !model.keyHome.isEmpty {
                Text("This phone's approval key lives in: \(model.keyHome).")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }
        }
        .task { await model.refresh() }
        .refreshable { await model.refresh() }
    }

    private func bullet(_ symbol: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: symbol)
                .font(.system(size: 13, weight: .semibold))
                .foregroundStyle(symbol == "checkmark" ? Palette.sage : Palette.soft)
                .frame(width: 18)
                .padding(.top, 3)
            Text(symbol == "checkmark" ? text : "It can't: " + text.prefix(1).lowercased() + text.dropFirst())
                .font(.heldBody)
                .foregroundStyle(Palette.ink)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}

private struct RailCard: View {
    var rail: String
    var wallet: RailWallet?
    var vault: VaultInfo?

    var body: some View {
        Card {
            HStack {
                Text(Rail.name(rail))
                    .font(.heldHeading)
                    .foregroundStyle(Palette.ink)
                Spacer()
                Tag(text: rail == "sepolia" ? "Sepolia testnet" : "Hedera testnet")
            }

            if let wallet {
                HStack(alignment: .firstTextBaseline, spacing: 18) {
                    balance(Money.show(wallet.usdc), "USDC")
                    balance(Self.trim(wallet.native), wallet.nativeSymbol ?? "")
                }
                if let used = weekLine {
                    Text(used)
                        .font(.heldSmall)
                        .foregroundStyle(Palette.soft)
                }
            } else {
                Text("Reading from the chain…")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }

            if let vault {
                Divider().overlay(Palette.line)
                HStack {
                    Text(vault.address.shortAddress)
                        .font(.system(size: 14, design: .monospaced))
                        .foregroundStyle(Palette.soft)
                    Spacer()
                    ExplorerLink(url: vault.explorerUrl, label: "See the wallet")
                }
            }
        }
    }

    private func balance(_ amount: String, _ symbol: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(amount)
                .font(.system(size: 24, weight: .medium, design: .rounded))
                .foregroundStyle(Palette.ink)
            Text(symbol)
                .font(.heldLabel)
                .foregroundStyle(Palette.soft)
        }
    }

    /// "This week: $70.20 of $250.00 used", when the chain has told us both numbers.
    private var weekLine: String? {
        guard let wallet else { return nil }
        let used = wallet.spent?["week"]?.text
        let limit = wallet.caps?["phone"]?["perWeek"]?.text ?? wallet.caps?["perWeek"]?.text
        guard let used, let limit else { return nil }
        return "This week: \(Money.show(used)) of \(Money.show(limit)) used."
    }

    /// Shortens a long token amount to something readable.
    private static func trim(_ amount: String?) -> String {
        guard let amount, let value = Double(amount) else { return amount ?? "–" }
        if value == 0 { return "0" }
        if value >= 100 { return String(format: "%.1f", value) }
        if value >= 1 { return String(format: "%.2f", value) }
        return String(format: "%.4f", value)
    }
}
