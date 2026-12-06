import CryptoKit
import Foundation

/// Builds the exact bytes the phone signs to approve funding one task.
///
/// The layout is frozen in shared/contracts.md: eleven 32-byte big-endian fields, 352 bytes.
/// The vault hashes the same fields with SHA-256 and checks the P-256 signature on-chain.
/// The phone builds these bytes itself from the fields it has just checked against the plan.
/// It never signs bytes handed to it by the server.
enum ApprovalMessage {
    enum Failure: Error {
        case badHex(String)
        case badNumber(String)
    }

    static func build(_ r: ApprovalRequest) throws -> Data {
        var out = Data()
        out.append(try word(hex: r.vault))
        out.append(word(UInt64(r.chainId)))
        out.append(try word(number: r.nonce))
        out.append(word(1))                                   // action: fund a task
        out.append(try word(hex: r.taskId))
        out.append(Data(SHA256.hash(data: dnsEncode(r.helperName))))
        out.append(try word(hex: r.helper))
        out.append(try word(number: r.amountUnits))
        out.append(try word(number: r.feeUnits))
        out.append(try word(number: r.deadline))
        out.append(try word(number: r.maxIn))
        return out
    }

    /// ENS DNS encoding: each label as a length byte and its UTF-8 bytes, then a zero byte.
    static func dnsEncode(_ name: String) -> Data {
        var out = Data()
        for label in name.split(separator: ".") {
            let bytes = Array(label.utf8)
            out.append(UInt8(min(bytes.count, 255)))
            out.append(contentsOf: bytes.prefix(255))
        }
        out.append(0)
        return out
    }

    static func word(_ value: UInt64) -> Data {
        var out = Data(repeating: 0, count: 24)
        withUnsafeBytes(of: value.bigEndian) { out.append(contentsOf: $0) }
        return out
    }

    /// Hex of up to 32 bytes, left-padded with zeros.
    static func word(hex: String) throws -> Data {
        guard let bytes = Data(hexString: hex), bytes.count <= 32 else { throw Failure.badHex(hex) }
        return Data(repeating: 0, count: 32 - bytes.count) + bytes
    }

    /// A decimal number of any size (or 0x hex), as 32 big-endian bytes.
    static func word(number: String) throws -> Data {
        if number.hasPrefix("0x") { return try word(hex: number) }
        guard !number.isEmpty else { throw Failure.badNumber(number) }
        var bytes = [UInt8](repeating: 0, count: 32)
        for scalar in number.unicodeScalars {
            guard scalar.value >= 48, scalar.value <= 57 else { throw Failure.badNumber(number) }
            var carry = Int(scalar.value - 48)
            for i in stride(from: 31, through: 0, by: -1) {
                let v = Int(bytes[i]) * 10 + carry
                bytes[i] = UInt8(v & 0xff)
                carry = v >> 8
            }
            guard carry == 0 else { throw Failure.badNumber(number) }
        }
        return Data(bytes)
    }
}

extension Data {
    init?(hexString: String) {
        var text = hexString.hasPrefix("0x") ? String(hexString.dropFirst(2)) : hexString
        if text.count % 2 == 1 { text = "0" + text }
        var out = Data(capacity: text.count / 2)
        var index = text.startIndex
        while index < text.endIndex {
            let next = text.index(index, offsetBy: 2)
            guard let byte = UInt8(text[index..<next], radix: 16) else { return nil }
            out.append(byte)
            index = next
        }
        self = out
    }

    var hexString: String {
        "0x" + map { String(format: "%02x", $0) }.joined()
    }
}
