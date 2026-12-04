import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_CONTACT } from '@/lib/ads/config';
import { CONTACT_TOPICS, SELF_SERVICE } from '@/lib/contact/mailto';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { ContactView } from './contact-view';
import { CopyAddress } from './copy-address';
import { PRIVACY_SECTIONS } from '@/lib/legal/sections';

// The contact page (slice 5.60): email card, topic mailto links, tips and self-service links.

// next-intl's navigation needs the Next runtime; this link writes the locale prefix itself.
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={`/en${href}`} {...props} />
  ),
}));

vi.mock('next-intl/server', () => ({
  setRequestLocale: () => undefined,
  getTranslations: async ({ locale }: { locale: 'en' | 'tr' }) => {
    const messages = (locale === 'tr' ? tr : en).contact as Record<string, unknown>;
    return (key: string) => messages[key];
  },
}));

const ADDRESS = 'team@example.com';

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

/** The `href` of every `<a>` carrying `attr`, keyed by the attribute's value. */
function hrefs(html: string, attr: string) {
  const out: Record<string, string> = {};
  for (const [tag] of html.matchAll(/<a [^>]*>/g)) {
    const key = tag.match(new RegExp(`${attr}="([^"]*)"`))?.[1];
    const href = tag.match(/href="([^"]*)"/)?.[1];
    if (key !== undefined && href) out[key] = href.replaceAll('&amp;', '&');
  }
  return out;
}

const unescape = (html: string) => html.replaceAll('&#x27;', "'").replaceAll('&amp;', '&');

describe('ContactView', () => {
  it('shows the address as a mailto link with a copy button and a polite status', () => {
    const html = render(<ContactView email={ADDRESS} />);
    expect(html).toMatch(
      new RegExp(
        `<a id="contact-address" class="[^"]*" href="mailto:${ADDRESS}">team@<wbr/>example.com</a>`,
      ),
    );
    expect(html).toMatch(/<h1[^>]*>Contact<\/h1>/);
    expect(html).toContain('data-contact-copy=""');
    expect(html).toContain('role="status"');
    expect(html).toContain('We usually reply within a few days');
    expect(html).toContain('Write in English or Turkish');
  });

  it('gives every topic a mailto link with its encoded subject, in English', () => {
    const links = hrefs(render(<ContactView email={ADDRESS} />), 'data-contact-topic');
    expect(Object.keys(links)).toEqual([...CONTACT_TOPICS]);
    expect(links.bug).toBe(
      `mailto:${ADDRESS}?subject=Bug%20report&body=Game%3A%0D%0ADevice%3A%0D%0ABrowser%3A%0D%0AWhat%20happened%3A%0D%0A`,
    );
    expect(links.idea).toBe(`mailto:${ADDRESS}?subject=Idea%20for%20Ayvago`);
    expect(links.account).toBe(`mailto:${ADDRESS}?subject=Account%20question`);
    expect(links.privacy).toBe(`mailto:${ADDRESS}?subject=Privacy%20request`);
    expect(links.business).toBe(`mailto:${ADDRESS}?subject=Business%20enquiry`);
  });

  it('localizes and encodes the subjects and the bug template in Turkish', () => {
    const html = render(<ContactView email={ADDRESS} />, 'tr');
    const links = hrefs(html, 'data-contact-topic');
    expect(links.bug).toBe(
      `mailto:${ADDRESS}?subject=Hata%20bildirimi&body=Oyun%3A%0D%0ACihaz%3A%0D%0ATaray%C4%B1c%C4%B1%3A%0D%0ANe%20oldu%3A%0D%0A`,
    );
    expect(links.idea).toBe(`mailto:${ADDRESS}?subject=Ayvago%20i%C3%A7in%20bir%20fikir`);
    expect(links.business).toBe(`mailto:${ADDRESS}?subject=%C4%B0%C5%9F%20birli%C4%9Fi%20teklifi`);
    expect(html).toMatch(/<h1[^>]*>İletişim<\/h1>/);
    expect(html).toContain('Bize yaz');
    expect(html).toContain('Adresi kopyala');
  });

  it('only the bug topic carries a body', () => {
    const links = hrefs(render(<ContactView email={ADDRESS} />), 'data-contact-topic');
    for (const topic of CONTACT_TOPICS) {
      expect(links[topic]?.includes('&body=')).toBe(topic === 'bug');
    }
  });

  it('names each "Write to us" link by its topic', () => {
    const html = render(<ContactView email={ADDRESS} />);
    for (const topic of CONTACT_TOPICS) {
      expect(html).toContain(`id="contact-topic-${topic}"`);
      expect(html).toContain(`aria-describedby="contact-topic-${topic}"`);
    }
  });

  it('links the self-service cards to their pages and anchors', () => {
    const links = hrefs(render(<ContactView email={ADDRESS} />), 'data-contact-self');
    expect(links).toEqual({
      data: '/en/profile#data',
      ads: '/en/privacy#ads',
      settings: '/en/profile#settings',
      about: '/en/about',
    });
  });

  it('keeps headings in order and labels every section', () => {
    const html = render(<ContactView email={ADDRESS} />);
    const levels = [...html.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]));
    expect(levels[0]).toBe(1);
    levels.slice(1).forEach((level, i) => expect(level - levels[i]!).toBeLessThanOrEqual(1));
    const sections = [...html.matchAll(/<section [^>]*aria-labelledby="([^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(sections).toEqual([
      'contact-email-label',
      'contact-topics',
      'contact-tips',
      'contact-self',
    ]);
    for (const id of sections) expect(html).toContain(`id="${id}"`);
  });

  it('lists the five bug report tips', () => {
    const html = unescape(render(<ContactView email={ADDRESS} />));
    for (const tip of Object.values(en.contact.tips).slice(2)) expect(html).toContain(tip);
  });
});

describe('CopyAddress', () => {
  it('renders "Copy address" with "Copied" reserved but hidden, and an empty live region', () => {
    const html = render(<CopyAddress address={ADDRESS} targetId="contact-address" />);
    expect(html).toContain('type="button"');
    expect(html).toContain('data-state="idle"');
    expect(html).toContain('<span>Copy address</span><span aria-hidden="true">Copied</span>');
    expect(html).toMatch(/<p class="[^"]*" role="status" data-state="idle"><\/p>/);
  });

  it('speaks Turkish', () => {
    const html = render(<CopyAddress address={ADDRESS} targetId="contact-address" />, 'tr');
    expect(html).toContain('<span>Adresi kopyala</span><span aria-hidden="true">Kopyalandı</span>');
  });
});

describe('contact page', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function renderPage() {
    const page = await import('@/app/[locale]/contact/page');
    return (await page.default({ params: Promise.resolve({ locale: 'en' }) })) as ReactElement<{
      email: string;
    }>;
  }

  it('passes PRIVACY_CONTACT to the view', async () => {
    expect((await renderPage()).props.email).toBe(PRIVACY_CONTACT);
  });

  it('follows NEXT_PUBLIC_PRIVACY_CONTACT, so the address is never hard-coded', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_PRIVACY_CONTACT', 'other@example.org');
    expect((await renderPage()).props.email).toBe('other@example.org');
    const dir = fileURLToPath(new URL('./', import.meta.url));
    for (const file of [
      'contact-view.tsx',
      'copy-address.tsx',
      '../../app/[locale]/contact/page.tsx',
    ])
      expect(readFileSync(dir + file, 'utf8')).not.toMatch(/@gmail\.com|ayvagogames@/);
  });

  it('keeps the title, description and language alternates', async () => {
    const page = await import('@/app/[locale]/contact/page');
    const meta = await page.generateMetadata({ params: Promise.resolve({ locale: 'tr' }) });
    expect(meta.title).toBe('İletişim');
    expect(meta.description).toBe(tr.contact.description);
    expect(meta.alternates?.canonical).toContain('/tr/contact');
  });
});

describe('self-service anchors', () => {
  const read = (path: string) =>
    readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

  it('exist on their target pages', () => {
    const profile = read('../account/profile-view.tsx');
    const privacyIds: string[] = PRIVACY_SECTIONS.map((section) => section.id);
    for (const item of SELF_SERVICE) {
      if (!('anchor' in item)) continue;
      if (item.path === '/profile') expect(profile).toContain(`id="${item.anchor}"`);
      else expect(privacyIds).toContain(item.anchor);
    }
  });

  it('point at pages that exist', () => {
    for (const item of SELF_SERVICE) {
      expect(() => read(`../../app/[locale]${item.path}/page.tsx`)).not.toThrow();
    }
  });
});

describe('contact messages', () => {
  const flat = (value: unknown, prefix = ''): string[] =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).flatMap(([k, v]) => flat(v, prefix ? `${prefix}.${k}` : k))
      : [prefix];

  it('has the same keys in English and Turkish', () => {
    expect(flat(tr.contact).sort()).toEqual(flat(en.contact).sort());
  });

  it('has every key the page reads, and none of the retired ones', () => {
    const keys = flat(en.contact);
    for (const topic of CONTACT_TOPICS) {
      for (const field of ['title', 'text', 'subject'])
        expect(keys).toContain(`topics.${topic}.${field}`);
    }
    for (const item of SELF_SERVICE) expect(keys).toContain(`self.${item.id}.title`);
    for (const retired of ['topicsTitle', 'selfServiceTitle', 'selfService', 'topics.bug'])
      expect(keys).not.toContain(retired);
  });

  it('keeps the intro short enough to skip "Read more"', () => {
    expect(en.contact.intro.length).toBeLessThanOrEqual(120);
    expect(tr.contact.intro.length).toBeLessThanOrEqual(120);
  });
});
