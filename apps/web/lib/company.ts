import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';

import { db, functions } from './firebase';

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
};

export async function loadCompany(slug: string): Promise<Company | null> {
  const slugSnap = await getDoc(doc(db, 'slugs', slug));
  const companyId = slugSnap.get('companyId') as string | undefined;
  if (!companyId) return null;
  const snap = await getDoc(doc(db, 'companies', companyId));
  return snap.exists() ? (snap.data() as Company) : null;
}

export type EnquiryInput = {
  slug: string;
  clientName: string;
  clientPhone: string;
  message: string;
  consent: boolean;
};

export const submitEnquiry = httpsCallable<EnquiryInput, { autoReply: string }>(functions, 'submitEnquiry');
