import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import { autoReplyText, DEFAULT_AUTO_REPLY_BUSY, type Company } from './types.js';
import { extractRef, parseEnquiry, toE164 } from './validation.js';
import { buildVCard } from './vcard.js';
import { incomingMessages, isValidSignature } from './whatsapp.js';

test('toE164 normalises international numbers and rejects local ones', () => {
  assert.equal(toE164('+27 82 123 4567'), '+27821234567');
  assert.equal(toE164('0027-82-123-4567'), '+27821234567');
  assert.equal(toE164('082 123 4567'), null);
  assert.equal(toE164('+12'), null);
});

test('toE164 strips brackets and dots', () => {
  assert.equal(toE164('+27 (82) 123.4567'), '+27821234567');
});

test('parseEnquiry validates fields and requires consent', () => {
  const ok = parseEnquiry({ slug: 'Acme', clientName: ' Thandi ', clientPhone: '+27821234567', message: 'Hi', consent: true });
  assert.deepEqual(ok, { slug: 'acme', clientName: 'Thandi', clientPhone: '+27821234567', message: 'Hi', consent: true });
  assert.equal(typeof parseEnquiry({ slug: 'acme', clientName: 'T', clientPhone: '+27821234567', message: 'Hi' }), 'string');
  assert.equal(typeof parseEnquiry(null), 'string');
});

test('extractRef finds the company slug in a wa.me prefilled message', () => {
  assert.equal(extractRef('Hi Acme, I have an enquiry (ref: acme-plumbing)'), 'acme-plumbing');
  assert.equal(extractRef('hello'), null);
});

test('autoReplyText picks busy text and falls back to defaults', () => {
  const company: Company = { name: 'Acme', slug: 'acme', description: '', available: false };
  assert.equal(autoReplyText(company), DEFAULT_AUTO_REPLY_BUSY);
  assert.equal(autoReplyText({ ...company, available: true, autoReplyAvailable: 'Back soon' }), 'Back soon');
});

test('buildVCard escapes special characters', () => {
  const card = buildVCard(
    { name: 'Acme, Inc', slug: 'acme', description: 'Plumbing; repairs', available: true, phone: '+27821234567' },
    'https://x/c/acme',
  );
  assert.match(card, /^BEGIN:VCARD\r\n/);
  assert.match(card, /FN:Acme\\, Inc\r\n/);
  assert.match(card, /NOTE:Plumbing\\; repairs\r\n/);
});

test('isValidSignature checks Meta HMAC', () => {
  const body = Buffer.from('{"a":1}');
  const sig = 'sha256=' + createHmac('sha256', 'secret').update(body).digest('hex');
  assert.equal(isValidSignature(body, sig, 'secret'), true);
  assert.equal(isValidSignature(body, sig, 'other'), false);
  assert.equal(isValidSignature(body, undefined, 'secret'), false);
});

test('incomingMessages extracts text messages with profile names', () => {
  const payload = {
    entry: [{ changes: [{ value: {
      contacts: [{ wa_id: '27821234567', profile: { name: 'Thandi' } }],
      messages: [
        { from: '27821234567', type: 'text', text: { body: 'Hi (ref: acme)' } },
        { from: '27821234567', type: 'image' },
      ],
    } }] }],
  };
  assert.deepEqual(incomingMessages(payload), [{ from: '+27821234567', name: 'Thandi', text: 'Hi (ref: acme)' }]);
});
