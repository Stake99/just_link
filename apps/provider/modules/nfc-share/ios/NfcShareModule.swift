import CoreNFC
import ExpoModulesCore

public class NfcShareModule: Module {
  private var task: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("NfcShare")

    Events("onSharingStopped")

    Function("getStatus") { () -> [String: Bool] in
      [
        "supported": self.hceAllowed && NFCReaderSession.readingAvailable,
        "enabled": NFCReaderSession.readingAvailable,
        "sharing": self.task != nil,
      ]
    }

    AsyncFunction("startSharing") { (url: String) in
      guard self.hceAllowed else { throw HceUnavailableException() }
      if #available(iOS 17.4, *) {
        guard NFCReaderSession.readingAvailable, CardSession.isSupported, await CardSession.isEligible else {
          throw HceUnavailableException()
        }
        self.task?.cancel()
        self.task = Task { await self.emulate(url: url) }
      } else {
        throw HceUnavailableException()
      }
    }

    AsyncFunction("stopSharing") {
      self.task?.cancel()
      self.task = nil
    }
  }

  /// Set by the config plugin only when the app is built with Apple's HCE entitlement.
  /// CardSession() hits a fatalError without that entitlement, so never touch it otherwise.
  private var hceAllowed: Bool {
    Bundle.main.object(forInfoDictionaryKey: "NfcShareHCEEnabled") as? Bool == true
  }

  @available(iOS 17.4, *)
  private func emulate(url: String) async {
    var presentmentIntent: NFCPresentmentIntentAssertion?
    let session: CardSession
    do {
      presentmentIntent = try await NFCPresentmentIntentAssertion.acquire()
      session = try await CardSession()
    } catch {
      finish()
      return
    }
    _ = presentmentIntent

    var tag = Type4Tag(url: url)
    do {
      for try await event in session.eventStream {
        if Task.isCancelled { break }
        switch event {
        case .sessionStarted:
          session.alertMessage = "Hold near the other phone"
          try await session.startEmulation()
        case .readerDetected:
          tag = Type4Tag(url: url)
        case .readerDeselected:
          await session.stopEmulation(status: .success)
        case .received(let apdu):
          try? await apdu.respond(response: tag.process(apdu.payload))
        case .sessionInvalidated:
          break
        @unknown default:
          break
        }
      }
    } catch {}
    session.invalidate()
    presentmentIntent = nil
    finish()
  }

  private func finish() {
    task = nil
    sendEvent("onSharingStopped")
  }
}

final class HceUnavailableException: Exception {
  override var reason: String {
    "Phone-to-phone NFC sharing needs Apple's HCE entitlement. Use an NFC sticker or the QR code instead."
  }
}
