import { Platform } from 'react-native';
import NfcManager, { Ndef, NfcTech } from 'react-native-nfc-manager';

import NfcShare from '../../modules/nfc-share';

export type ShareMode = 'phone' | 'sticker';

/**
 * 'phone': this phone itself acts as the NFC tag (Android HCE; iPhone only with Apple's HCE
 * entitlement). Otherwise the provider taps with an NFC sticker/card written by writeSticker().
 */
export function phoneShareMode(): { supported: boolean; enabled: boolean } {
  try {
    const { supported, enabled } = NfcShare.getStatus();
    return { supported, enabled };
  } catch {
    return { supported: false, enabled: false };
  }
}

export const startPhoneSharing = (url: string) => NfcShare.startSharing(url);
export const stopPhoneSharing = () => NfcShare.stopSharing();
export const onPhoneSharingStopped = (cb: () => void) => NfcShare.addListener('onSharingStopped', cb);

export async function canWriteStickers(): Promise<boolean> {
  try {
    return await NfcManager.isSupported();
  } catch {
    return false;
  }
}

/** Writes the profile URL to an NTAG213/215/216 sticker or card held near the phone. */
export async function writeSticker(url: string): Promise<void> {
  await NfcManager.start();
  try {
    await NfcManager.requestTechnology(NfcTech.Ndef, {
      alertMessage: 'Hold your NFC sticker or card near the top of your iPhone',
    });
    const bytes = Ndef.encodeMessage([Ndef.uriRecord(url)]);
    await NfcManager.ndefHandler.writeNdefMessage(bytes);
    if (Platform.OS === 'ios') await NfcManager.setAlertMessageIOS('Sticker ready — tap it on any phone');
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}
