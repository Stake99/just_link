// Re-export the native module. On web, it will be resolved to NfcShareModule.web.ts
// and on native platforms to NfcShareModule.ts
export { default } from './src/NfcShareModule';
export * from './src/NfcShare.types';
