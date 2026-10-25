import type { Company } from './types.js';

function escape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);
}

export function buildVCard(company: Company, profileUrl: string): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${escape(company.name)}`, `ORG:${escape(company.name)}`];
  if (company.phone) lines.push(`TEL;TYPE=WORK,VOICE:${escape(company.phone)}`);
  if (company.whatsappNumber) lines.push(`TEL;TYPE=CELL:${escape(company.whatsappNumber)}`);
  if (company.email) lines.push(`EMAIL;TYPE=WORK:${escape(company.email)}`);
  if (company.website) lines.push(`URL:${escape(company.website)}`);
  if (company.address) lines.push(`ADR;TYPE=WORK:;;${escape(company.address)};;;;`);
  if (company.logoUrl) lines.push(`PHOTO;VALUE=URI:${company.logoUrl}`);
  lines.push(`NOTE:${escape(company.description)}`, `URL;TYPE=PROFILE:${profileUrl}`, 'END:VCARD');
  return lines.join('\r\n') + '\r\n';
}
