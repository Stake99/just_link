import type { Timestamp } from 'firebase-admin/firestore';

/** companies/{ownerUid} — public profile shown to clients after a tap. */
export type Company = {
  name: string;
  slug: string;
  description: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  whatsappNumber?: string;
  available: boolean;
  autoReplyAvailable?: string;
  autoReplyBusy?: string;
};

/** enquiries/{id} — written only by Cloud Functions. */
export type Enquiry = {
  companyId: string;
  clientName: string;
  clientPhone: string;
  message: string;
  source: 'form' | 'whatsapp';
  status: 'new' | 'replied' | 'closed';
  autoReplySent: boolean;
  createdAt: Timestamp;
};

export const DEFAULT_AUTO_REPLY_AVAILABLE =
  "Thanks for reaching out! We've received your enquiry and will get back to you as soon as possible.";
export const DEFAULT_AUTO_REPLY_BUSY =
  "Thanks for reaching out! We're currently unavailable, but we've received your enquiry and will get back to you as soon as we're available.";

export function autoReplyText(company: Company): string {
  return company.available
    ? company.autoReplyAvailable?.trim() || DEFAULT_AUTO_REPLY_AVAILABLE
    : company.autoReplyBusy?.trim() || DEFAULT_AUTO_REPLY_BUSY;
}
