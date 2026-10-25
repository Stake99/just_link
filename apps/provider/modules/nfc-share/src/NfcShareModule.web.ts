import { registerWebModule, NativeModule } from 'expo';

import { NfcShareModuleEvents, NfcShareStatus } from './NfcShare.types';

// NFC card emulation is not available on the web platform.
class NfcShareModule extends NativeModule<NfcShareModuleEvents> {
  getStatus(): NfcShareStatus {
    return { supported: false, enabled: false, sharing: false };
  }
  async startSharing(_url: string): Promise<void> {
    throw new Error('NFC sharing is not available on web');
  }
  async stopSharing(): Promise<void> {}
}

export default registerWebModule(NfcShareModule, 'NfcShareModule');
