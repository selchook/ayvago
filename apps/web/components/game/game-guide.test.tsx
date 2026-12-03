import type { GameManifest } from '@ayvago/shared';
import { createTranslator } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { localizeGuide } from '@/lib/catalog/guides';
import { FIXTURE_GUIDE } from '@/lib/catalog/guides.fixture';

// The written guide as server HTML (slice 3.5): every section's text is in the markup itself,
// not loaded later, so readers and crawlers get it with the page. Slice 5.48: section cards with
// the home page's header, key caps on the keyboard row, FAQ disclosures.

const catalogs = { en, tr } as const;
let locale: 'en' | 'tr' = 'en';
// The section header imports next-intl's navigation, which needs the Next runtime.
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
}));
vi.mock('next-intl/server', () => ({
  getTranslations: async () => createTranslator({ locale, messages: catalogs[locale] }),
}));

async function render(lang: 'en' | 'tr', inputs: GameManifest['input'] = ['keyboard', 'touch']) {
  locale = lang;
  const { GameGuide } = await import('./game-guide');
  const element = await GameGuide({
    guide: localizeGuide(FIXTURE_GUIDE, lang),
    description: 'Lead paragraph from the manifest.',
    inputs,
  });
  return renderToStaticMarkup(element);
}

describe('GameGuide', () => {
  it('renders every section with its heading and text', async () => {
    const html = await render('en');
    for (const heading of [
      'About this game',
      'How to play',
      'Controls',
      'Tips',
      'Features',
      'Frequently asked questions',
    ]) {
      expect(html, heading).toContain(`<span>${heading}</span></h2>`);
    }
    expect(html).toContain('Lead paragraph from the manifest.');
    // Three about paragraphs after the lead, steps as an ordered list.
    expect(html.match(/<p>/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain('<ol');
    expect(html).toContain('Move the falling piece left or right');
    expect(html).toMatch(/<dt>.*?Keyboard<\/dt>/);
    expect(html).toMatch(/<dt>.*?Touch<\/dt>/);
    expect(html).toContain('<h3>Is Block Drop free?</h3>');
    expect(html).toContain('Yes. It runs in your browser');
  });

  it("draws the keyboard row's keys as key caps and leaves other rows as text", async () => {
    const html = await render('en');
    expect(html).toMatch(/<kbd class="[^"]*key[^"]*">P<\/kbd> pauses\./);
    // The touch row has no caps.
    expect(html).toContain(
      '<dd>Swipe left or right to move, tap to rotate, swipe down to drop.</dd>',
    );
  });

  it('shows each question as a disclosure with its answer in the HTML', async () => {
    const html = await render('en');
    expect(html).toMatch(
      /<details><summary><h3>Is Block Drop free\?<\/h3><svg[^>]*aria-hidden="true"/,
    );
    expect(html).toContain('</summary><p>Yes. It runs in your browser');
    expect(html).not.toContain('<details open');
  });

  it('puts tips and features side by side, other parts across the guide', async () => {
    const html = await render('en');
    expect(html).toMatch(
      /<section class="[^"]*guideCard[^"]*" data-wide="true" aria-labelledby="about-heading">/,
    );
    expect(html).toMatch(/<section class="[^"]*guideCard[^"]*" aria-labelledby="tips-heading">/);
    expect(html).toMatch(
      /<section class="[^"]*guideCard[^"]*" aria-labelledby="features-heading">/,
    );
  });

  it('uses Turkish text and labels, with English where a text has no Turkish', async () => {
    const html = await render('tr');
    expect(html).toContain('<span>Nasıl oynanır</span></h2>');
    expect(html).toMatch(/<dt>.*?Klavye<\/dt>/);
    expect(html).toContain('<h3>Blok Düşür ücretsiz mi?</h3>');
    expect(html).toContain('<h3>Does every score count?</h3>');
  });

  it('keeps inputs the guide does not describe as chips', async () => {
    const html = await render('en', ['keyboard', 'touch', 'gamepad']);
    expect(html).toContain('aria-label="Other controls"');
    expect(html).toMatch(/<li><svg[^>]*>.*?<\/svg>Gamepad<\/li>/);
    expect(await render('en')).not.toContain('Other controls');
  });
});
