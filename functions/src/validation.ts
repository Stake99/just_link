export type EnquiryInput = {
  slug: string;
  clientName: string;
  clientPhone: string;
  message: string;
  consent: boolean;
};

/** Normalises a phone number to E.164 (+ and 8–15 digits). Returns null when it can't. */
export function toE164(raw: string): string | null {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  const withPlus = trimmed.startsWith('+') ? digits : trimmed.startsWith('00') ? digits.slice(2) : null;
  if (withPlus === null) return null;
  return /^[1-9]\d{7,14}$/.test(withPlus) ? `+${withPlus}` : null;
}

export function parseEnquiry(data: unknown): EnquiryInput | string {
  if (typeof data !== 'object' || data === null) return 'Invalid request';
  const d = data as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  const slug = str(d.slug).toLowerCase();
  const clientName = str(d.clientName);
  const message = str(d.message);
  const clientPhone = toE164(str(d.clientPhone));

  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return 'Unknown company';
  if (clientName.length < 1 || clientName.length > 80) return 'Please enter your name';
  if (!clientPhone) return 'Please enter your WhatsApp number with country code, e.g. +27 82 123 4567';
  if (message.length < 1 || message.length > 1000) return 'Please enter a message (up to 1000 characters)';
  if (d.consent !== true) return 'Please allow us to reply on WhatsApp';

  return { slug, clientName, clientPhone, message, consent: true };
}

/** wa.me prefilled messages carry "ref: <slug>" so the webhook knows which company was enquired. */
export function extractRef(text: string): string | null {
  const match = /ref:\s*([a-z0-9-]{2,40})/i.exec(text);
  return match ? match[1].toLowerCase() : null;
}
