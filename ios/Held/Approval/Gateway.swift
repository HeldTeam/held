import Foundation

/// The permission gateway on the phone.
///
/// Before the approval key signs anything, this checks the request against the plan the user
/// wrote on a good day and against the phone's own copy of the ledger. It is ordinary code:
/// no model is involved. The vault checks the same limits again on-chain.
enum Gateway {
    struct Verdict: Equatable {
        var allowed: Bool
        /// One calm line for the user.
        var line: String
    }

    static func check(
        _ request: ApprovalRequest,
        plan: Plan,
        item: Item?,
        vaults: [String: VaultInfo],
        approvedThisWeek: UInt64,
        now: Date = Date()
    ) -> Verdict {
        guard plan.hiring.bills else {
            return refuse("Hiring a helper for bills is switched off in your plan.")
        }
        guard let item, item.kind == "bill", item.critical else {
            return refuse("This isn't one of the things you asked me to handle.")
        }
        guard let amount = UInt64(request.amountUnits), let fee = UInt64(request.feeUnits) else {
            return refuse("I couldn't read the amounts, so I left this alone.")
        }
        // The amount must be the bill the phone knows about, not a number the server chose.
        guard let billed = item.amount.flatMap(Money.units), billed == amount else {
            return refuse("The amount doesn't match the bill I have on record.")
        }
        guard let maxFee = Money.units(plan.caps.maxFee), fee <= maxFee else {
            return refuse("The helper's fee is above the limit in your plan.")
        }
        guard let perTask = Money.units(plan.caps.perTask), amount + fee <= perTask else {
            return refuse("This is larger than your limit for one task.")
        }
        guard let perWeek = Money.units(plan.caps.perWeek), approvedThisWeek + amount + fee <= perWeek else {
            return refuse("This would go over your limit for the week.")
        }
        // Only ever approve for the user's own vault on that chain.
        guard let vault = vaults[request.rail],
              vault.address.lowercased() == request.vault.lowercased(),
              vault.chainId == nil || vault.chainId == request.chainId else {
            return refuse("This isn't your wallet, so I left it alone.")
        }
        if request.display?.swap != nil, !plan.swapAllowed {
            return refuse("Your plan doesn't allow swapping to cover a bill.")
        }
        guard let deadline = TimeInterval(request.deadline), Date(timeIntervalSince1970: deadline) > now else {
            return refuse("The date on this has already passed.")
        }
        return Verdict(allowed: true, line: "Checked against your plan. It's inside your limits, so this phone approved it.")
    }

    private static func refuse(_ line: String) -> Verdict {
        Verdict(allowed: false, line: line)
    }
}
