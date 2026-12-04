import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountState } from '@/lib/account/store';
import en from '../messages/en.json';
import tr from '../messages/tr.json';
import { LanguageRadios } from './language-controls';
import { SettingsMenu } from './settings-menu';

// The top bar's Settings popover (slice 5.56): theme and language in one place.

// next-intl's navigation needs the Next runtime; this link writes the locale prefix itself.
vi.mock('@/i18n/navigation', () => ({
  Link: ({
    href,
    locale,
    ...props
  }: { href: string; locale?: string } & Record<string, unknown>) => (
    <a href={locale ? `/${locale}${href === '/' ? '' : href}` : href} {...props} />
  ),
  usePathname: () => '/games/snake',
  useRouter: () => ({ replace: () => undefined }),
}));

let current: AccountState = { status: 'signedOut' };
vi.mock('@/lib/account/store', async (original) => ({
  ...(await original<typeof import('@/lib/account/store')>()),
  useAccount: () => current,
}));

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const links = (html: string) => html.match(/<a [^>]*>/g) ?? [];

describe('SettingsMenu', () => {
  beforeEach(() => {
    current = { status: 'signedOut' };
  });

  it('is one popover with a labelled trigger and the current language code', () => {
    const html = render(<SettingsMenu />);
    expect(html).toContain('data-popover');
    expect(html).toContain('data-testid="settings-trigger"');
    expect(html).toContain('aria-label="Settings: theme and language"');
    expect(html).toMatch(/aria-hidden="true">EN<\/span><\/summary>/);
    expect(html).toContain('>Settings</p>');
    expect(html).toContain('Appearance');
    expect(html).toContain('Color mode');
  });

  it('lists both languages as links to the same page, the current one marked', () => {
    const html = render(<SettingsMenu />);
    const language = links(html).filter((tag) => tag.includes('hrefLang'));
    expect(language).toHaveLength(2);
    const english = language.find((tag) => tag.includes('hrefLang="en"'))!;
    const turkish = language.find((tag) => tag.includes('hrefLang="tr"'))!;
    expect(english).toContain('href="/en/games/snake"');
    expect(english).toContain('lang="en"');
    expect(english).toContain('aria-current="true"');
    expect(turkish).toContain('href="/tr/games/snake"');
    expect(turkish).toContain('lang="tr"');
    expect(turkish).not.toContain('aria-current');
    expect(html).toContain('English');
    expect(html).toContain('Türkçe');
  });

  it('marks Türkçe on /tr and speaks Turkish', () => {
    const html = render(<SettingsMenu />, 'tr');
    const turkish = links(html).find((tag) => tag.includes('hrefLang="tr"'))!;
    expect(turkish).toContain('aria-current="true"');
    expect(html).toContain('aria-label="Ayarlar: tema ve dil"');
    expect(html).toContain('>Ayarlar</p>');
    expect(html).toContain('Görünüm');
    expect(html).toContain('>Dil</p>');
    expect(html).toMatch(/aria-hidden="true">TR<\/span><\/summary>/);
  });

  it('links All settings only for a player with a profile page', () => {
    expect(render(<SettingsMenu />)).not.toContain('data-testid="all-settings"');
    current = {
      status: 'signedIn',
      uid: 'uid-1',
      isGuest: true,
      email: null,
      providers: [],
      profile: null,
      isAdmin: false,
    };
    const html = render(<SettingsMenu />);
    expect(html).toContain('data-testid="all-settings"');
    expect(html).toContain('href="/profile#settings"');
    expect(html).toContain('All settings');
  });
});

describe('LanguageRadios (profile settings)', () => {
  it('is a radio group with the native names, the current one checked', () => {
    const html = render(<LanguageRadios legend="Language" />, 'tr');
    expect(html).toContain('<legend class=');
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toMatch(/checked="" value="tr"/);
    expect(html).not.toMatch(/checked="" value="en"/);
    expect(html).toContain('English');
    expect(html).toContain('Türkçe');
  });
});

describe('the language button is gone from the top bar', () => {
  const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

  it('has no LocaleSwitcher or ThemeSwitcher left', () => {
    expect(existsSync(here('./locale-switcher.tsx'))).toBe(false);
    expect(existsSync(here('./theme-switcher.tsx'))).toBe(false);
    const topBar = readFileSync(here('./shell/top-bar.tsx'), 'utf8');
    expect(topBar).not.toContain('LocaleSwitcher');
    expect(topBar).not.toContain('ThemeSwitcher');
    expect(topBar).toContain('<SettingsMenu />');
  });

  it('dropped the retired message keys in both languages', () => {
    for (const messages of [en, tr] as Record<string, unknown>[]) {
      expect(messages).not.toHaveProperty('localeSwitcher');
      expect(messages).not.toHaveProperty('account.profileLink');
      expect(messages).not.toHaveProperty('account.adminLink');
      expect(messages).toHaveProperty('settings.triggerLabel');
    }
  });
});
