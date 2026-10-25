package expo.modules.nfcshare

import android.content.Context
import android.nfc.cardemulation.HostApduService
import android.os.Bundle

/** Answers reader APDUs while sharing is on; stays silent (file not found) otherwise. */
class NdefHostApduService : HostApduService() {
  private var tag: Type4Tag? = null

  override fun processCommandApdu(commandApdu: ByteArray, extras: Bundle?): ByteArray {
    val url = sharedUrl(this) ?: return Type4Tag.SW_FILE_NOT_FOUND
    val current = tag ?: Type4Tag(url).also { tag = it }
    return current.process(commandApdu)
  }

  override fun onDeactivated(reason: Int) {
    tag = null
  }

  companion object {
    private const val PREFS = "expo.modules.nfcshare"
    private const val KEY_URL = "url"

    fun sharedUrl(context: Context): String? =
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_URL, null)

    fun setSharedUrl(context: Context, url: String?) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().apply {
        if (url == null) remove(KEY_URL) else putString(KEY_URL, url)
      }.apply()
    }
  }
}
