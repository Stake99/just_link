import Foundation

/// Read-only NFC Forum Type 4 Tag serving one NDEF URI record. Mirrors android/.../Type4Tag.kt.
final class Type4Tag {
  private enum File { case none, cc, ndef }

  static let swOk = Data([0x90, 0x00])
  static let swFileNotFound = Data([0x6A, 0x82])
  private static let swWrongP1P2 = Data([0x6B, 0x00])
  private static let swWrongLength = Data([0x67, 0x00])
  private static let swInsNotSupported = Data([0x6D, 0x00])

  private static let ndefAid = Data([0xD2, 0x76, 0x00, 0x00, 0x85, 0x01, 0x01])
  private static let ccFileId = Data([0xE1, 0x03])
  private static let ndefFileId = Data([0xE1, 0x04])
  private static let maxLe = 0xFD

  private var appSelected = false
  private var selected = File.none
  private let ndefFile: Data

  init(url: String) {
    let message = Type4Tag.uriMessage(url)
    ndefFile = Data([UInt8(message.count >> 8), UInt8(message.count & 0xFF)]) + message
  }

  func process(_ apdu: Data) -> Data {
    let bytes = [UInt8](apdu)
    guard bytes.count >= 4 else { return Type4Tag.swWrongLength }
    switch bytes[1] {
    case 0xA4: return select(bytes)
    case 0xB0: return readBinary(bytes, offset: Int(bytes[2]) << 8 | Int(bytes[3]))
    default: return Type4Tag.swInsNotSupported
    }
  }

  private func select(_ bytes: [UInt8]) -> Data {
    guard bytes.count >= 5 else { return Type4Tag.swWrongLength }
    let lc = Int(bytes[4])
    guard bytes.count >= 5 + lc else { return Type4Tag.swWrongLength }
    let data = Data(bytes[5..<(5 + lc)])

    if bytes[2] == 0x04 {
      appSelected = data == Type4Tag.ndefAid
      selected = .none
      return appSelected ? Type4Tag.swOk : Type4Tag.swFileNotFound
    }
    guard appSelected else { return Type4Tag.swFileNotFound }
    switch data {
    case Type4Tag.ccFileId: selected = .cc
    case Type4Tag.ndefFileId: selected = .ndef
    default: return Type4Tag.swFileNotFound
    }
    return Type4Tag.swOk
  }

  private func readBinary(_ bytes: [UInt8], offset: Int) -> Data {
    let file: Data
    switch selected {
    case .cc: file = capabilityContainer()
    case .ndef: file = ndefFile
    case .none: return Type4Tag.swFileNotFound
    }
    guard offset <= file.count else { return Type4Tag.swWrongP1P2 }
    var le = bytes.count > 4 ? Int(bytes[bytes.count - 1]) : 0
    if le == 0 { le = Type4Tag.maxLe }
    let end = min(offset + min(le, Type4Tag.maxLe), file.count)
    return file.subdata(in: offset..<end) + Type4Tag.swOk
  }

  private func capabilityContainer() -> Data {
    let maxNdef = max(ndefFile.count, 0x0100)
    return Data([
      0x00, 0x0F, // CCLEN
      0x20, // mapping version 2.0
      0x00, UInt8(Type4Tag.maxLe), // MLe
      0x00, 0x34, // MLc
      0x04, 0x06, // NDEF File Control TLV
      0xE1, 0x04,
      UInt8(maxNdef >> 8), UInt8(maxNdef & 0xFF),
      0x00, // read access: granted
      0xFF, // write access: none
    ])
  }

  /// Single well-known "U" record, using the NFC Forum URI prefix abbreviations.
  private static func uriMessage(_ url: String) -> Data {
    let prefixes: [(String, UInt8)] = [("https://www.", 0x02), ("http://www.", 0x01), ("https://", 0x04), ("http://", 0x03)]
    var code: UInt8 = 0x00
    var rest = url
    if let match = prefixes.first(where: { url.hasPrefix($0.0) }) {
      code = match.1
      rest = String(url.dropFirst(match.0.count))
    }
    let payload = Data([code]) + Data(rest.utf8)
    if payload.count <= 0xFF {
      // MB | ME | SR | TNF=well-known
      return Data([0xD1, 0x01, UInt8(payload.count), 0x55]) + payload
    }
    let n = UInt32(payload.count)
    return Data([0xC1, 0x01, UInt8(n >> 24), UInt8((n >> 16) & 0xFF), UInt8((n >> 8) & 0xFF), UInt8(n & 0xFF), 0x55]) + payload
  }
}
