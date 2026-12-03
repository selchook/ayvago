import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PendingLink } from '@/lib/account/store';
import { IDLE, type SignInUiState } from '@/lib/account/sign-in-ui';
import en from '../../messages/en.json';
import tr from '../../messages/tr.json';
import { SignInWelcome } from './account-menu';
import { SignInButtonsView, type SignInPurpose } from './sign-in-buttons';
import { GuestSavePanel, SignInPanel } from './sign-in-panel';

// The shared sign-in panel, its button states and the welcome note (slice 5.54).

// next-intl's navigation needs the Next runtime; a plain link renders the same markup here.
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, ...props }: { href: string } & Record<string, unknown>) => (
    <a href={href} {...props} />
  ),
  usePathname: () => '/',
  useRouter: () => ({ replace: () => undefined }),
}));

function render(node: ReactNode, locale: 'en' | 'tr' = 'en') {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : tr} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

const pending: PendingLink = { attempted: 'facebook', existing: 'google', credential: {} as never };

function buttons(state: SignInUiState, purpose: SignInPurpose = 'continue', locale?: 'en' | 'tr') {
  return render(
    <SignInButtonsView
      providers={['google', 'facebook']}
      purpose={purpose}
      state={state}
      onAttempt={() => undefined}
      onDismiss={() => undefined}
      onCancelPending={() => undefined}
    />,
    locale,
  );
}

// Text of the element with the given data attribute value, tags removed.
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('SignInPanel', () => {
  it('says signing in creates the account, lists what it brings and links the terms', () => {
    const html = render(<SignInPanel headingLevel={3} headingId="auth" />);
    expect(html).toContain('<h3 id="auth"');
    expect(html).toContain('Sign in or create your account');
    expect(html).toContain('New here? Signing in creates your free account.');
    expect(html).toContain('Your best scores and XP saved on every device');
    expect(html).toContain('A place on the leaderboards with your character');
    expect(html).toContain('Your favorites wherever you play');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/privacy"');
    // Facebook's switch is off in tests, so Google is the only provider offered.
    expect(html).toContain('data-provider="google"');
    expect(html).toContain('Continue with Google');
  });

  it('is shorter in the account menu and can leave the benefits to the page', () => {
    const compact = render(<SignInPanel compact />);
    expect(compact).toContain('<strong');
    expect(compact).toContain('Sign in to Ayvago');
    expect(compact).toContain('data-compact="true"');
    const bare = render(<SignInPanel benefits={false} />);
    expect(bare).not.toContain('Your favorites wherever you play');
  });

  it('is in Turkish on /tr', () => {
    const html = render(<SignInPanel />, 'tr');
    expect(html).toContain('Giriş yap veya hesabını oluştur');
    expect(html).toContain('Google ile devam et');
    expect(html).toContain('Kullanım koşullarını');
  });
});

describe('GuestSavePanel', () => {
  it('explains the risk, shows what is at stake and offers to save', () => {
    const html = render(<GuestSavePanel level={3} xp={1420} headingLevel={3} />);
    expect(html).toContain('data-testid="guest-save"');
    expect(html).toContain('Save your progress');
    expect(html).toContain('Your progress lives only in this browser');
    expect(html).toContain('At stake: level 3 and 1,420 XP');
    expect(html).toContain('Link your Google account');
    expect(html).toContain('Save progress with Google');
    expect(html).toContain('Save with Google');
  });

  it('leaves out the stake while the profile loads or before any XP', () => {
    expect(render(<GuestSavePanel />)).not.toContain('data-testid="guest-stake"');
    expect(render(<GuestSavePanel level={1} xp={0} />)).not.toContain('guest-stake');
  });

  it('is compact in the account menu', () => {
    const html = render(<GuestSavePanel compact />);
    expect(html).toContain('data-compact="true"');
    expect(html).not.toContain('Your favorites wherever you play');
  });
});

describe('SignInButtonsView', () => {
  it('shows one button per provider, none busy', () => {
    const html = buttons(IDLE);
    expect(html).toContain('Continue with Google');
    expect(html).toContain('Continue with Facebook');
    expect(html).not.toContain('disabled');
    expect(html).not.toContain('aria-busy');
  });

  it('says which popup is opening and holds the other buttons', () => {
    const html = buttons({ ...IDLE, busy: 'google' });
    expect(html).toContain('aria-busy="true"');
    expect(count(html, 'Opening Google…')).toBe(2); // the button and the status line
    expect(count(html, 'disabled=""')).toBe(2);
    expect(html).toContain('Continue with Facebook');
  });

  it('shows a failure as an alert with the code and Retry', () => {
    const html = buttons({
      ...IDLE,
      error: {
        kind: 'popupBlocked',
        code: 'auth/popup-blocked',
        attempt: { step: 'signIn', provider: 'google' },
      },
    });
    expect(html).toContain('role="alert"');
    expect(html).toContain('Sign-in did not finish');
    expect(html).toContain('The sign-in window was blocked.');
    expect(html).toContain('Error code: auth/popup-blocked');
    expect(html).toContain('data-retry');
    expect(html).toContain('Try again');
    expect(html).toContain('aria-label="Dismiss"');
  });

  it('offers no Retry while the method is not available on the site', () => {
    const html = buttons({
      ...IDLE,
      error: {
        kind: 'notAvailable',
        code: 'auth/operation-not-allowed',
        attempt: { step: 'signIn', provider: 'facebook' },
      },
    });
    expect(html).toContain('This sign-in method is not available');
    expect(html).not.toContain('data-retry');
  });

  it('shows the same-email case as two steps', () => {
    const html = buttons({ ...IDLE, pending });
    expect(html).toContain('data-testid="sign-in-existing-account"');
    expect(html).toContain('You already have an account');
    expect(html).toContain('an Ayvago account that signs in with Google.');
    expect(html).toContain('<ol');
    expect(html).toContain('Continue with Google');
    expect(html).toContain('Then Facebook is connected to it');
    expect(html).toContain('Cancel');
    // Only the provider that has the email is offered in this step.
    expect(html).not.toContain('data-provider="facebook"');
  });

  it('keeps a failed second step on the card with Retry', () => {
    const html = buttons({
      busy: null,
      pending,
      error: { kind: 'generic', code: undefined, attempt: { step: 'continue', pending } },
    });
    expect(html).toContain('sign-in-existing-account');
    expect(html).toContain('Sign-in failed. Please try again.');
    expect(html).toContain('data-retry');
  });

  it('labels the save buttons, with a short label for narrow stacks', () => {
    const html = buttons(IDLE, 'save', 'tr');
    expect(html).toContain('İlerlemeni Google ile kaydet');
    expect(html).toContain('Facebook ile kaydet');
  });
});

describe('SignInWelcome', () => {
  it('greets the player by name, or Ayvago-wide while the profile loads', () => {
    const named = render(<SignInWelcome name="PixelKnight" onClose={() => undefined} />);
    expect(named).toContain('role="status"');
    expect(named).toContain('Welcome, PixelKnight!');
    expect(named).toContain('aria-label="Close"');
    const plain = render(<SignInWelcome name={null} onClose={() => undefined} />, 'tr');
    expect(plain).toContain('Ayvago&#x27;ya hoş geldin!');
  });
});
