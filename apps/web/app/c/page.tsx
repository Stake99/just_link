'use client';

import { FirebaseError } from 'firebase/app';
import { useEffect, useState, type FormEvent } from 'react';

import { loadCompany, submitEnquiry, type Company } from '@/lib/company';

const BUSINESS_WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_BUSINESS_NUMBER?.replace(/[^\d]/g, '');

/** Tap URLs look like /c/<slug>; `?s=<slug>` also works for local `next dev`. */
function slugFromLocation(): string {
  const fromPath = window.location.pathname.split('/').filter(Boolean)[1];
  return (fromPath ?? new URLSearchParams(window.location.search).get('s') ?? '').toLowerCase();
}

type State = { kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; slug: string; company: Company };

export default function CompanyPage() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    const slug = slugFromLocation();
    if (!slug) {
      setState({ kind: 'missing' });
      return;
    }
    loadCompany(slug)
      .then((company) => {
        setState(company ? { kind: 'ready', slug, company } : { kind: 'missing' });
        if (company) document.title = company.name;
      })
      .catch(() => setState({ kind: 'missing' }));
  }, []);

  if (state.kind === 'loading') {
    return (
      <main>
        <p className="center">Loading…</p>
      </main>
    );
  }
  if (state.kind === 'missing') {
    return (
      <main>
        <p className="center">We couldn’t find this company. Ask them to tap again.</p>
      </main>
    );
  }

  const { slug, company } = state;
  return (
    <main>
      <Profile slug={slug} company={company} />
      <EnquiryForm slug={slug} company={company} />
      <p className="footer">Shared with JustLink</p>
    </main>
  );
}

function Profile({ slug, company }: { slug: string; company: Company }) {
  const enquiryText = encodeURIComponent(`Hi ${company.name}, I'd like to make an enquiry. (ref: ${slug})`);
  const whatsappHref = BUSINESS_WHATSAPP
    ? `https://wa.me/${BUSINESS_WHATSAPP}?text=${enquiryText}`
    : company.whatsappNumber
      ? `https://wa.me/${company.whatsappNumber.replace(/[^\d]/g, '')}`
      : null;

  return (
    <section className="card">
      <div className="header">
        {company.logoUrl ? (
          <img className="logo" src={company.logoUrl} alt="" />
        ) : (
          <div className="logo" aria-hidden>
            {company.name.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div>
          <h1>{company.name}</h1>
          <span className={`status ${company.available ? 'available' : 'busy'}`}>
            {company.available ? 'Available now' : 'Currently unavailable'}
          </span>
        </div>
      </div>

      {company.description && <p className="description">{company.description}</p>}

      <div className="actions">
        {company.phone && <Action href={`tel:${company.phone}`} label="Call" icon={PhoneIcon} />}
        {whatsappHref && <Action href={whatsappHref} label="WhatsApp" icon={ChatIcon} />}
        {company.email && <Action href={`mailto:${company.email}`} label="Email" icon={MailIcon} />}
        {company.website && <Action href={withScheme(company.website)} label="Website" icon={GlobeIcon} />}
        {company.address && (
          <Action
            href={`https://maps.google.com/?q=${encodeURIComponent(company.address)}`}
            label="Directions"
            icon={PinIcon}
          />
        )}
      </div>

      <a className="button" href={`/vcard/${slug}`} style={{ marginTop: 16 }}>
        Save contact
      </a>
    </section>
  );
}

function EnquiryForm({ slug, company }: { slug: string; company: Company }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSending(true);
    setError(null);
    try {
      const res = await submitEnquiry({
        slug,
        clientName: String(form.get('name') ?? ''),
        clientPhone: String(form.get('phone') ?? ''),
        message: String(form.get('message') ?? ''),
        consent: form.get('consent') === 'on',
      });
      setReply(res.data.autoReply);
    } catch (err) {
      setError(err instanceof FirebaseError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSending(false);
    }
  }

  if (reply) {
    return (
      <section className="card" aria-live="polite">
        <h2>Enquiry sent</h2>
        <p className="reply">{reply}</p>
        <p className="hint">We’ve also sent this to you on WhatsApp.</p>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>Send an enquiry</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" autoComplete="name" required maxLength={80} />

        <label htmlFor="phone">WhatsApp number</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+27 82 123 4567"
          required
        />
        <p className="hint">Include your country code.</p>

        <label htmlFor="message">Message</label>
        <textarea id="message" name="message" required maxLength={1000} placeholder={`What can ${company.name} help with?`} />

        <label className="consent">
          <input type="checkbox" name="consent" required />
          <span>{company.name} may reply to me on WhatsApp.</span>
        </label>

        {error && <p className="error">{error}</p>}

        <button className="button" type="submit" disabled={sending} style={{ marginTop: 16 }}>
          {sending ? 'Sending…' : 'Send enquiry'}
        </button>
      </form>
    </section>
  );
}

function withScheme(url: string) {
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

function Action({ href, label, icon: Icon }: { href: string; label: string; icon: () => React.ReactElement }) {
  const external = href.startsWith('http');
  return (
    <a className="action" href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      <Icon />
      {label}
    </a>
  );
}

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

const PhoneIcon = () => (
  <svg {...iconProps}>
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
  </svg>
);
const ChatIcon = () => (
  <svg {...iconProps}>
    <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.5A8.5 8.5 0 1 1 21 11.5z" />
  </svg>
);
const MailIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </svg>
);
const GlobeIcon = () => (
  <svg {...iconProps}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);
const PinIcon = () => (
  <svg {...iconProps}>
    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
    <circle cx="12" cy="9.5" r="2.5" />
  </svg>
);
