import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from './firebase';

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

export type Enquiry = {
  id: string;
  clientName: string;
  clientPhone: string;
  message: string;
  source: 'form' | 'whatsapp';
  status: 'new' | 'replied' | 'closed';
  autoReplySent: boolean;
  createdAt: Timestamp;
};

/** Mirrors functions/src/types.ts so the app previews exactly what clients receive. */
export const DEFAULT_AUTO_REPLY_AVAILABLE =
  "Thanks for reaching out! We've received your enquiry and will get back to you as soon as possible.";
export const DEFAULT_AUTO_REPLY_BUSY =
  "Thanks for reaching out! We're currently unavailable, but we've received your enquiry and will get back to you as soon as we're available.";

export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Live company profile for the signed-in provider (`undefined` while loading, `null` if none yet). */
export function useCompany(uid: string | undefined) {
  const [company, setCompany] = useState<Company | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'companies', uid),
      (snap) => setCompany(snap.exists() ? (snap.data() as Company) : null),
      () => setCompany(null),
    );
  }, [uid]);
  return company;
}

export function useEnquiries(uid: string | undefined) {
  const [enquiries, setEnquiries] = useState<Enquiry[] | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'enquiries'), where('companyId', '==', uid), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(q, (snap) => setEnquiries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Enquiry, 'id'>) }))));
  }, [uid]);
  return enquiries;
}

export class SlugTakenError extends Error {}

/** Saves the profile and claims its slug atomically; releases the previous slug if it changed. */
export async function saveCompany(uid: string, company: Company, previousSlug?: string) {
  const batch = writeBatch(db);
  if (company.slug !== previousSlug) {
    const slugRef = doc(db, 'slugs', company.slug);
    const existing = await getDoc(slugRef);
    if (existing.exists() && existing.get('companyId') !== uid) throw new SlugTakenError();
    if (!existing.exists()) batch.set(slugRef, { companyId: uid });
    if (previousSlug) batch.delete(doc(db, 'slugs', previousSlug));
  }
  batch.set(doc(db, 'companies', uid), stripEmpty(company));
  await batch.commit();
}

export const setAvailable = (uid: string, available: boolean) => updateDoc(doc(db, 'companies', uid), { available });

export const setEnquiryStatus = (id: string, status: Enquiry['status']) =>
  updateDoc(doc(db, 'enquiries', id), { status });

function stripEmpty<T extends Record<string, unknown>>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== '' && v !== undefined)) as T;
}
