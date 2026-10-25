import { createHash } from 'node:crypto';

import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions';
import { onDocumentCreated } from 'firebase-functions/firestore';
import { HttpsError, onCall, onRequest } from 'firebase-functions/https';
import { logger } from 'firebase-functions/logger';
import { defineSecret, defineString } from 'firebase-functions/params';

import { sendExpoPush } from './push.js';
import { autoReplyText, type Company, type Enquiry } from './types.js';
import { extractRef, parseEnquiry } from './validation.js';
import { buildVCard } from './vcard.js';
import { incomingMessages, isValidSignature, sendTemplate, sendText, type WhatsAppConfig } from './whatsapp.js';

initializeApp();
const db = getFirestore();

setGlobalOptions({ maxInstances: 10 });

const WHATSAPP_TOKEN = defineSecret('WHATSAPP_TOKEN');
const WHATSAPP_APP_SECRET = defineSecret('WHATSAPP_APP_SECRET');
const WHATSAPP_VERIFY_TOKEN = defineSecret('WHATSAPP_VERIFY_TOKEN');
const WHATSAPP_PHONE_ID = defineString('WHATSAPP_PHONE_ID');
const WHATSAPP_API_BASE = defineString('WHATSAPP_API_BASE', { default: 'https://graph.facebook.com' });
const WHATSAPP_API_VERSION = defineString('WHATSAPP_API_VERSION', { default: 'v23.0' });
const WHATSAPP_TEMPLATE = defineString('WHATSAPP_TEMPLATE', { default: 'enquiry_received' });
const WHATSAPP_TEMPLATE_LANG = defineString('WHATSAPP_TEMPLATE_LANG', { default: 'en' });
const PUBLIC_BASE_URL = defineString('PUBLIC_BASE_URL', { description: 'e.g. https://justlink.web.app' });

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 5;
const WHATSAPP_REPLY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function whatsappConfig(): WhatsAppConfig {
  return {
    baseUrl: WHATSAPP_API_BASE.value(),
    token: WHATSAPP_TOKEN.value(),
    phoneNumberId: WHATSAPP_PHONE_ID.value(),
    apiVersion: WHATSAPP_API_VERSION.value(),
  };
}

async function companyBySlug(slug: string): Promise<{ id: string; company: Company } | null> {
  const slugDoc = await db.doc(`slugs/${slug}`).get();
  const companyId = slugDoc.get('companyId') as string | undefined;
  if (!companyId) return null;
  const snap = await db.doc(`companies/${companyId}`).get();
  return snap.exists ? { id: snap.id, company: snap.data() as Company } : null;
}

/** Fixed-window counter; returns false once `key` exceeds RATE_LIMIT_MAX in the window. */
async function withinRateLimit(key: string): Promise<boolean> {
  const ref = db.doc(`rateLimits/${createHash('sha256').update(key).digest('hex')}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const windowStart = snap.get('windowStart') as number | undefined;
    if (!windowStart || now - windowStart > RATE_LIMIT_WINDOW_MS) {
      tx.set(ref, { windowStart: now, count: 1 });
      return true;
    }
    const count = (snap.get('count') as number) + 1;
    tx.update(ref, { count });
    return count <= RATE_LIMIT_MAX;
  });
}

/** Client web page → enquiry. The WhatsApp auto-reply is sent by onEnquiryCreated. */
export const submitEnquiry = onCall(async (request) => {
  const input = parseEnquiry(request.data);
  if (typeof input === 'string') throw new HttpsError('invalid-argument', input);

  const ip = request.rawRequest.ip ?? 'unknown';
  const [ipOk, phoneOk] = await Promise.all([
    withinRateLimit(`ip:${ip}`),
    withinRateLimit(`phone:${input.clientPhone}`),
  ]);
  if (!ipOk || !phoneOk) {
    throw new HttpsError('resource-exhausted', 'Too many enquiries. Please try again later.');
  }

  const found = await companyBySlug(input.slug);
  if (!found) throw new HttpsError('not-found', 'Unknown company');

  const enquiry: Enquiry = {
    companyId: found.id,
    clientName: input.clientName,
    clientPhone: input.clientPhone,
    message: input.message,
    source: 'form',
    status: 'new',
    autoReplySent: false,
    createdAt: Timestamp.now(),
  };
  await db.collection('enquiries').add(enquiry);

  return { autoReply: autoReplyText(found.company) };
});

export const onEnquiryCreated = onDocumentCreated(
  { document: 'enquiries/{enquiryId}', secrets: [WHATSAPP_TOKEN] },
  async (event) => {
    const snap = event.data;
    if (!snap) return;
    const enquiry = snap.data() as Enquiry;
    const companySnap = await db.doc(`companies/${enquiry.companyId}`).get();
    if (!companySnap.exists) return;
    const company = companySnap.data() as Company;

    // Enquiries that arrived over WhatsApp were already answered by the webhook.
    if (enquiry.source === 'form' && !enquiry.autoReplySent) {
      try {
        await sendTemplate(
          whatsappConfig(),
          enquiry.clientPhone,
          { name: WHATSAPP_TEMPLATE.value(), language: WHATSAPP_TEMPLATE_LANG.value() },
          [enquiry.clientName, company.name, autoReplyText(company)],
        );
        await snap.ref.update({ autoReplySent: true });
      } catch (err) {
        logger.error('WhatsApp auto-reply failed', { enquiryId: snap.id, err: String(err) });
      }
    }

    const pushToken = (await db.doc(`providers/${enquiry.companyId}`).get()).get('expoPushToken');
    if (typeof pushToken === 'string') {
      try {
        await sendExpoPush(pushToken, `New enquiry from ${enquiry.clientName}`, enquiry.message.slice(0, 120), {
          enquiryId: snap.id,
        });
      } catch (err) {
        logger.warn('Expo push failed', { enquiryId: snap.id, err: String(err) });
      }
    }
  },
);

/** Meta webhook: client messaged the business number directly (e.g. via the wa.me button). */
export const whatsappWebhook = onRequest(
  { secrets: [WHATSAPP_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN] },
  async (req, res) => {
    if (req.method === 'GET') {
      const ok = req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === WHATSAPP_VERIFY_TOKEN.value();
      res.status(ok ? 200 : 403).send(ok ? String(req.query['hub.challenge'] ?? '') : 'Forbidden');
      return;
    }
    if (req.method !== 'POST') {
      res.status(405).send('Method not allowed');
      return;
    }
    if (!isValidSignature(req.rawBody, req.get('x-hub-signature-256'), WHATSAPP_APP_SECRET.value())) {
      res.status(401).send('Bad signature');
      return;
    }

    for (const msg of incomingMessages(req.body)) {
      const slug = extractRef(msg.text);
      const found = slug ? await companyBySlug(slug) : null;
      if (!found) continue;

      const convoRef = db.doc(`waConversations/${found.id}_${msg.from.replace('+', '')}`);
      const shouldReply = await db.runTransaction(async (tx) => {
        const last = (await tx.get(convoRef)).get('lastAutoReplyAt') as Timestamp | undefined;
        if (last && Date.now() - last.toMillis() < WHATSAPP_REPLY_COOLDOWN_MS) return false;
        tx.set(convoRef, { lastAutoReplyAt: FieldValue.serverTimestamp() });
        return true;
      });
      // Every message is logged for the provider (they don't see this number's inbox);
      // only the auto-reply is limited to once per client per 24h.
      let autoReplySent = false;
      if (shouldReply) {
        try {
          await sendText(whatsappConfig(), msg.from, `${found.company.name}: ${autoReplyText(found.company)}`);
          autoReplySent = true;
        } catch (err) {
          logger.error('WhatsApp webhook reply failed', { companyId: found.id, err: String(err) });
        }
      }

      const enquiry: Enquiry = {
        companyId: found.id,
        clientName: msg.name ?? msg.from,
        clientPhone: msg.from,
        message: msg.text,
        source: 'whatsapp',
        status: 'new',
        autoReplySent,
        createdAt: Timestamp.now(),
      };
      await db.collection('enquiries').add(enquiry);
    }

    // Always 200 so Meta doesn't retry messages we deliberately skipped.
    res.status(200).send('OK');
  },
);

/** GET /vcard/{slug} → downloadable contact card. */
export const vcard = onRequest(async (req, res) => {
  const slug = req.path.split('/').filter(Boolean).pop()?.replace(/\.vcf$/, '').toLowerCase() ?? '';
  const found = /^[a-z0-9-]{2,40}$/.test(slug) ? await companyBySlug(slug) : null;
  if (!found) {
    res.status(404).send('Not found');
    return;
  }
  const card = buildVCard(found.company, `${PUBLIC_BASE_URL.value()}/c/${slug}`);
  res
    .set('Content-Type', 'text/vcard; charset=utf-8')
    .set('Content-Disposition', `attachment; filename="${slug}.vcf"`)
    .set('Cache-Control', 'public, max-age=300')
    .send(card);
});
