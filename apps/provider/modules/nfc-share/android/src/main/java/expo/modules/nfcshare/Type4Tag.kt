package expo.modules.nfcshare

import android.nfc.NdefMessage
import android.nfc.NdefRecord

/**
 * Minimal read-only NFC Forum Type 4 Tag (v2.0) state machine serving one NDEF URI record.
 * Readers (iPhone background reading, Android) walk: SELECT app -> SELECT CC -> READ CC ->
 * SELECT NDEF file -> READ NLEN -> READ NDEF.
 */
class Type4Tag(url: String) {
  private enum class File { NONE, CC, NDEF }

  private var appSelected = false
  private var selected = File.NONE
  private val ndefFile: ByteArray

  init {
    val message = NdefMessage(NdefRecord.createUri(url)).toByteArray()
    ndefFile = byteArrayOf((message.size shr 8).toByte(), message.size.toByte()) + message
  }

  fun process(apdu: ByteArray): ByteArray {
    if (apdu.size < 4) return SW_WRONG_LENGTH
    val ins = apdu[1].toInt() and 0xFF
    val p1 = apdu[2].toInt() and 0xFF
    val p2 = apdu[3].toInt() and 0xFF

    return when (ins) {
      INS_SELECT -> select(apdu, p1)
      INS_READ_BINARY -> readBinary(apdu, (p1 shl 8) or p2)
      else -> SW_INS_NOT_SUPPORTED
    }
  }

  private fun select(apdu: ByteArray, p1: Int): ByteArray {
    if (apdu.size < 5) return SW_WRONG_LENGTH
    val lc = apdu[4].toInt() and 0xFF
    if (apdu.size < 5 + lc) return SW_WRONG_LENGTH
    val data = apdu.copyOfRange(5, 5 + lc)

    if (p1 == 0x04) {
      appSelected = data.contentEquals(NDEF_AID)
      selected = File.NONE
      return if (appSelected) SW_OK else SW_FILE_NOT_FOUND
    }
    if (!appSelected) return SW_FILE_NOT_FOUND
    selected = when {
      data.contentEquals(CC_FILE_ID) -> File.CC
      data.contentEquals(NDEF_FILE_ID) -> File.NDEF
      else -> return SW_FILE_NOT_FOUND
    }
    return SW_OK
  }

  private fun readBinary(apdu: ByteArray, offset: Int): ByteArray {
    val file = when (selected) {
      File.CC -> capabilityContainer()
      File.NDEF -> ndefFile
      File.NONE -> return SW_FILE_NOT_FOUND
    }
    if (offset > file.size) return SW_WRONG_P1P2
    var le = if (apdu.size > 4) apdu[apdu.size - 1].toInt() and 0xFF else 0
    if (le == 0) le = MAX_LE
    val end = minOf(offset + minOf(le, MAX_LE), file.size)
    return file.copyOfRange(offset, end) + SW_OK
  }

  private fun capabilityContainer(): ByteArray {
    val maxNdef = maxOf(ndefFile.size, 0x0100)
    return byteArrayOf(
      0x00, 0x0F, // CCLEN
      0x20, // mapping version 2.0
      (MAX_LE shr 8).toByte(), MAX_LE.toByte(), // MLe
      0x00, 0x34, // MLc
      0x04, 0x06, // NDEF File Control TLV
      NDEF_FILE_ID[0], NDEF_FILE_ID[1],
      (maxNdef shr 8).toByte(), maxNdef.toByte(),
      0x00, // read access: granted
      0xFF.toByte() // write access: none
    )
  }

  companion object {
    private const val INS_SELECT = 0xA4
    private const val INS_READ_BINARY = 0xB0
    private const val MAX_LE = 0xFD

    private val NDEF_AID = byteArrayOf(0xD2.toByte(), 0x76, 0x00, 0x00, 0x85.toByte(), 0x01, 0x01)
    private val CC_FILE_ID = byteArrayOf(0xE1.toByte(), 0x03)
    private val NDEF_FILE_ID = byteArrayOf(0xE1.toByte(), 0x04)

    val SW_OK = byteArrayOf(0x90.toByte(), 0x00)
    val SW_FILE_NOT_FOUND = byteArrayOf(0x6A, 0x82.toByte())
    private val SW_WRONG_P1P2 = byteArrayOf(0x6B, 0x00)
    private val SW_WRONG_LENGTH = byteArrayOf(0x67, 0x00)
    private val SW_INS_NOT_SUPPORTED = byteArrayOf(0x6D, 0x00)
  }
}
