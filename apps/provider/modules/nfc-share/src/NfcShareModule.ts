import { NativeModule, requireNativeModule } from 'expo';

import { NfcShareModuleEvents, NfcShareStatus } from './NfcShare.types';

declare class NfcShareModule extends NativeModule<NfcShareModuleEvents> {
  getStatus(): NfcShareStatus;
  /** Emulate an NFC Forum Type 4 tag holding `url` until stopped or the app is backgrounded. */
  startSharing(url: string): Promise<void>;
  stopSharing(): Promise<void>;
}

export default requireNativeModule<NfcShareModule>('NfcShare');
