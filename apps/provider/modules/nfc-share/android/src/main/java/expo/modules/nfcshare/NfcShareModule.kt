package expo.modules.nfcshare

import android.content.ComponentName
import android.content.pm.PackageManager
import android.nfc.NfcAdapter
import android.nfc.cardemulation.CardEmulation
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NfcShareModule : Module() {
  private val context
    get() = requireNotNull(appContext.reactContext)

  private val adapter: NfcAdapter?
    get() = NfcAdapter.getDefaultAdapter(context)

  private val component
    get() = ComponentName(context, NdefHostApduService::class.java)

  override fun definition() = ModuleDefinition {
    Name("NfcShare")

    Function("getStatus") {
      val nfc = adapter
      mapOf(
        "supported" to (nfc != null &&
          context.packageManager.hasSystemFeature(PackageManager.FEATURE_NFC_HOST_CARD_EMULATION)),
        "enabled" to (nfc?.isEnabled == true),
        "sharing" to (NdefHostApduService.sharedUrl(context) != null)
      )
    }

    AsyncFunction("startSharing") { url: String ->
      val nfc = adapter ?: throw NfcUnavailableException()
      NdefHostApduService.setSharedUrl(context, url)
      appContext.currentActivity?.let { activity ->
        CardEmulation.getInstance(nfc).setPreferredService(activity, component)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopSharing") {
      NdefHostApduService.setSharedUrl(context, null)
      val nfc = adapter
      val activity = appContext.currentActivity
      if (nfc != null && activity != null) {
        CardEmulation.getInstance(nfc).unsetPreferredService(activity)
      }
    }.runOnQueue(Queues.MAIN)

    OnActivityEntersBackground {
      // Only emulate while the Share screen is visible so a pocketed phone never broadcasts.
      NdefHostApduService.setSharedUrl(context, null)
      sendEvent("onSharingStopped")
    }

    Events("onSharingStopped")
  }
}

class NfcUnavailableException : CodedException("ERR_NFC_UNAVAILABLE", "This device has no NFC hardware", null)
