const { withEntitlementsPlist, withInfoPlist } = require('expo/config-plugins');

// NFC Forum Type 4 Tag NDEF application identifier.
const NDEF_AID = 'D2760000850101';

/**
 * Turns on iPhone phone-to-phone sharing (CoreNFC CardSession). Only enable `iosHce` once
 * Apple has granted the HCE entitlement to your team — builds without it fail signing.
 */
module.exports = function withNfcShare(config, { iosHce = false } = {}) {
  if (!iosHce) return config;

  config = withEntitlementsPlist(config, (cfg) => {
    cfg.modResults['com.apple.developer.nfc.hce'] = true;
    cfg.modResults['com.apple.developer.nfc.hce.iso7816.select-identifier-prefixes'] = [NDEF_AID];
    return cfg;
  });

  return withInfoPlist(config, (cfg) => {
    cfg.modResults.NfcShareHCEEnabled = true;
    cfg.modResults['com.apple.developer.nfc.hce.iso7816.select-identifier-prefixes'] = [NDEF_AID];
    return cfg;
  });
};
