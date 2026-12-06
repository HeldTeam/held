import SwiftUI

// HELD looks calm on purpose: paper tones, one quiet green, no red anywhere.
// Something that needs the user is amber, never an alarm colour.

extension Color {
    init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(
                red: CGFloat((hex >> 16) & 0xff) / 255,
                green: CGFloat((hex >> 8) & 0xff) / 255,
                blue: CGFloat(hex & 0xff) / 255,
                alpha: 1
            )
        })
    }
}

enum Palette {
    static let paper = Color(light: 0xF4F1EA, dark: 0x111413)
    static let card = Color(light: 0xFFFDF8, dark: 0x1A1E1C)
    static let ink = Color(light: 0x1E2925, dark: 0xECEFEA)
    static let soft = Color(light: 0x5F6B65, dark: 0x9DA8A2)
    static let line = Color(light: 0xE3DED3, dark: 0x2A302D)
    static let sage = Color(light: 0x3C6657, dark: 0x8FC3AE)
    static let sageWash = Color(light: 0xE1EBE5, dark: 0x1F2D27)
    static let amber = Color(light: 0x8A5F17, dark: 0xDDB770)
    static let amberWash = Color(light: 0xF4EAD5, dark: 0x2E2617)
    static let onSage = Color(light: 0xFFFFFF, dark: 0x0F1A16)
}

extension Font {
    static let heldTitle = Font.system(size: 32, weight: .regular, design: .serif)
    static let heldHeading = Font.system(size: 21, weight: .medium, design: .serif)
    static let heldBody = Font.system(size: 17, weight: .regular)
    static let heldSmall = Font.system(size: 14, weight: .regular)
    static let heldLabel = Font.system(size: 12, weight: .semibold)
}

/// A soft surface for one group of things.
struct Card<Content: View>: View {
    var wash: Color = Palette.card
    @ViewBuilder var content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(wash, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(Palette.line, lineWidth: 1))
    }
}

struct SectionLabel: View {
    var text: String

    var body: some View {
        Text(text.uppercased())
            .font(.heldLabel)
            .tracking(1.1)
            .foregroundStyle(Palette.soft)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 6)
    }
}

struct PrimaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 17, weight: .semibold))
            .foregroundStyle(Palette.onSage)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Palette.sage.opacity(configuration.isPressed ? 0.8 : 1),
                        in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}

struct QuietButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 17, weight: .medium))
            .foregroundStyle(Palette.ink)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Palette.card.opacity(configuration.isPressed ? 0.6 : 1),
                        in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.line, lineWidth: 1))
    }
}

/// A small rounded tag, such as "while your phone was off".
struct Tag: View {
    var text: String
    var amber = false

    var body: some View {
        Text(text)
            .font(.system(size: 12, weight: .medium))
            .foregroundStyle(amber ? Palette.amber : Palette.sage)
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(amber ? Palette.amberWash : Palette.sageWash, in: Capsule())
    }
}

/// A link to a transaction or an address on a block explorer.
struct ExplorerLink: View {
    var url: String?
    var label: String?

    var body: some View {
        if let url, let destination = URL(string: url) {
            Link(destination: destination) {
                HStack(spacing: 5) {
                    Text(label ?? "See it on \(Self.name(for: url))")
                    Image(systemName: "arrow.up.right")
                        .font(.system(size: 11, weight: .semibold))
                }
                .font(.system(size: 14, weight: .medium))
                .foregroundStyle(Palette.sage)
            }
        }
    }

    static func name(for url: String) -> String {
        if url.contains("hashscan") { return "HashScan" }
        if url.contains("etherscan") { return "Etherscan" }
        return "the explorer"
    }
}

/// The page every screen sits on.
struct Page<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) { content }
                .padding(.horizontal, 20)
                .padding(.top, 12)
                .padding(.bottom, 32)
        }
        .scrollIndicators(.hidden)
        .background(Palette.paper.ignoresSafeArea())
        // Keeps scrolled content from showing under the status bar.
        .overlay(alignment: .top) {
            Palette.paper.frame(height: 0).ignoresSafeArea(edges: .top)
        }
    }
}

enum Rail {
    static func name(_ rail: String?) -> String {
        switch rail {
        case "sepolia": return "Ethereum"
        case "hedera": return "Hedera"
        default: return ""
        }
    }
}
