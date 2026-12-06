import SwiftUI

/// The handoff plan: what HELD may do, and how far it may go. Written on a good day.
struct PlanView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Page {
            VStack(alignment: .leading, spacing: 8) {
                Text("Your plan")
                    .font(.heldTitle)
                    .foregroundStyle(Palette.ink)
                Text("What I may do when you hand things over. You wrote this, and I can't go past it.")
                    .font(.heldBody)
                    .foregroundStyle(Palette.soft)
            }
            .padding(.top, 20)

            SectionLabel(text: "What I may do")
            Card {
                line("Hire a helper to pay a bill", model.plan.hiring.bills ? "On" : "Off")
                Divider().overlay(Palette.line)
                line("Highest helper fee", Money.show(model.plan.caps.maxFee))
                Divider().overlay(Palette.line)
                line("Use other funds to cover a shortfall", model.plan.swapAllowed ? "Allowed" : "Not allowed")
            }

            SectionLabel(text: "Limits when your phone approves")
            Card {
                line("One task", "Up to \(Money.show(model.plan.caps.perTask))")
                Divider().overlay(Palette.line)
                line("One week", "Up to \(Money.show(model.plan.caps.perWeek))")
            }

            SectionLabel(text: "Limits when your phone is off")
            Card {
                line("One task", "Up to \(Money.show(model.plan.caps.serverPerTask))")
                Divider().overlay(Palette.line)
                line("One week", "Up to \(Money.show(model.plan.caps.serverPerWeek))")
                Text("Anything larger waits for you.")
                    .font(.heldSmall)
                    .foregroundStyle(Palette.soft)
            }

            SectionLabel(text: "What matters")
            Card {
                ForEach(Array(model.items.filter(\.critical).enumerated()), id: \.element.id) { index, item in
                    if index > 0 { Divider().overlay(Palette.line) }
                    line(item.title, item.amount.map { Money.show($0) } ?? "Reminder")
                }
            }

            Text("These limits are also kept by your wallet on-chain, so they hold even if I'm wrong. Lowering a limit takes effect at once. Raising one waits a day.")
                .font(.heldSmall)
                .foregroundStyle(Palette.soft)
        }
    }

    private func line(_ title: String, _ value: String) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title)
                .font(.heldBody)
                .foregroundStyle(Palette.ink)
            Spacer(minLength: 12)
            Text(value)
                .font(.system(size: 16, design: .rounded))
                .foregroundStyle(Palette.soft)
        }
    }
}
