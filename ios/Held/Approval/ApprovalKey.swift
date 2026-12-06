import CryptoKit
import Foundation
import Security

/// The phone's approval key: a P-256 key that can do one thing, approve funding a task.
///
/// On a device it lives in the Secure Enclave and cannot be copied out. The Simulator has no
/// Secure Enclave, so there it is a CryptoKit software key kept in the Keychain. Both produce
/// the same signature format, so the vault cannot tell the difference.
final class ApprovalKey {
    enum Home: String {
        case secureEnclave = "Secure Enclave"
        case keychain = "Keychain (Simulator)"
    }

    let home: Home
    private let enclaveKey: SecureEnclave.P256.Signing.PrivateKey?
    private let softwareKey: P256.Signing.PrivateKey?

    private init(enclave: SecureEnclave.P256.Signing.PrivateKey) {
        home = .secureEnclave
        enclaveKey = enclave
        softwareKey = nil
    }

    private init(software: P256.Signing.PrivateKey) {
        home = .keychain
        enclaveKey = nil
        softwareKey = software
    }

    /// Loads the key saved under `tag`, or creates and saves one.
    static func loadOrCreate(tag: String = "approval") throws -> ApprovalKey {
        if SecureEnclave.isAvailable {
            if let blob = Keychain.read(tag + ".enclave") {
                return ApprovalKey(enclave: try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: blob))
            }
            let key = try SecureEnclave.P256.Signing.PrivateKey()
            Keychain.write(tag + ".enclave", key.dataRepresentation)   // an encrypted handle, not the key
            return ApprovalKey(enclave: key)
        }
        if let raw = Keychain.read(tag + ".software") {
            return ApprovalKey(software: try P256.Signing.PrivateKey(rawRepresentation: raw))
        }
        let key = P256.Signing.PrivateKey()
        Keychain.write(tag + ".software", key.rawRepresentation)
        return ApprovalKey(software: key)
    }

    static func forget(tag: String = "approval") {
        Keychain.delete(tag + ".enclave")
        Keychain.delete(tag + ".software")
    }

    /// The public key as two 32-byte hex values, the form the vault stores.
    var publicKey: (x: String, y: String) {
        let raw = enclaveKey?.publicKey.rawRepresentation ?? softwareKey!.publicKey.rawRepresentation
        return (raw.prefix(32).hexString, raw.suffix(32).hexString)
    }

    /// Signs `message`. CryptoKit hashes it with SHA-256 first. Returns r then s, 64 bytes.
    func sign(_ message: Data) throws -> Data {
        if let enclaveKey {
            return try enclaveKey.signature(for: message).rawRepresentation
        }
        return try softwareKey!.signature(for: message).rawRepresentation
    }
}

/// A very small Keychain wrapper for the app's own items.
enum Keychain {
    private static let service = "app.held.ios"

    static func write(_ account: String, _ data: Data) {
        delete(account)
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            kSecValueData as String: data,
        ]
        SecItemAdd(query as CFDictionary, nil)
    }

    static func read(_ account: String) -> Data? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var result: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess else { return nil }
        return result as? Data
    }

    static func delete(_ account: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        SecItemDelete(query as CFDictionary)
    }
}
