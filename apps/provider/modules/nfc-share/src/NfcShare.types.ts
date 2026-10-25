export type NfcShareStatus = {
  /** Device can act as an NFC tag (Android HCE, or iPhone with Apple's HCE entitlement). */
  supported: boolean;
  /** NFC is switched on in system settings. */
  enabled: boolean;
  /** A URL is currently being served. */
  sharing: boolean;
};

export type NfcShareModuleEvents = {
  onSharingStopped: () => void;
};
