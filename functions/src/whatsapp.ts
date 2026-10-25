import { createHmac, timingSafeEqual } from 'node:crypto';

export type WhatsAppConfig = {
  baseUrl: string;
  token: string;
  phoneNumberId: string;
  apiVersion: string;
};

async function send(config: WhatsAppConfig, body: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${config.baseUrl}/${config.apiVersion}/${config.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', ...body }),
  });
  if (!res.ok) {
    throw new Error(`WhatsApp API ${res.status}: ${await res.text()}`);
  }
}

/** E.164 "+27821234567" → WhatsApp "27821234567". */
const waId = (phone: string) => phone.replace(/^\+/, '');

/**
 * Business-initiated message (client filled in the web form). Must use a template approved in
 * WhatsApp Manager. Expected body: "Hi {{1}}, thanks for contacting {{2}}. {{3}}"
 */
export function sendTemplate(
  config: WhatsAppConfig,
  to: string,
  template: { name: string; language: string },
  params: string[],
): Promise<void> {
  return send(config, {
    to: waId(to),
    type: 'template',
    template: {
      name: template.name,
      language: { code: template.language },
      components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }],
    },
  });
}

/** Free-form reply; only allowed within 24h of the client messaging us. */
export function sendText(config: WhatsAppConfig, to: string, text: string): Promise<void> {
  return send(config, { to: waId(to), type: 'text', text: { body: text } });
}

/** Validates Meta's X-Hub-Signature-256 header against the raw request body. */
export function isValidSignature(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = Buffer.from(createHmac('sha256', appSecret).update(rawBody).digest('hex'));
  const received = Buffer.from(header.slice('sha256='.length));
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export type IncomingMessage = { from: string; name?: string; text: string };

/** Pulls text messages out of a webhook payload, ignoring status updates and media. */
export function incomingMessages(payload: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  const entries = (payload as { entry?: unknown[] })?.entry ?? [];
  for (const entry of entries as { changes?: { value?: any }[] }[]) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const names = new Map<string, string>(
        (value.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name] as [string, string]),
      );
      for (const m of value.messages ?? []) {
        if (m.type !== 'text' || typeof m.text?.body !== 'string') continue;
        out.push({ from: `+${m.from}`, name: names.get(m.from), text: m.text.body });
      }
    }
  }
  return out;
}
