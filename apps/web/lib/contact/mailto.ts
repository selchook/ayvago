// The contact page (slice 5.60): what players can write about and where they can help themselves.

/** The topics on the contact page, in order; each has a title, a line, a subject and maybe a body. */
export const CONTACT_TOPICS = ['bug', 'idea', 'account', 'privacy', 'business'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

/** Topics whose email starts with a short template (the bug report asks for game, device, browser). */
export const TOPICS_WITH_BODY: readonly ContactTopic[] = ['bug'];

/**
 * Things players can do without writing to us. `anchor` is the `id` of the section on the target
 * page (`profile-view.tsx`, the privacy page); the contact tests check that each one still exists.
 */
export const SELF_SERVICE = [
  { id: 'data', path: '/profile', anchor: 'data' },
  { id: 'ads', path: '/privacy', anchor: 'ads' },
  { id: 'settings', path: '/profile', anchor: 'settings' },
  { id: 'about', path: '/about' },
] as const satisfies readonly { id: string; path: string; anchor?: string }[];
export type SelfServiceId = (typeof SELF_SERVICE)[number]['id'];

/**
 * A `mailto:` link with an optional subject and body (RFC 6068): both percent-encoded, spaces as
 * `%20` (never `+`, which mail apps show literally) and line breaks as CRLF.
 */
export function mailtoHref(address: string, fields: { subject?: string; body?: string } = {}) {
  const query = (['subject', 'body'] as const)
    .filter((key) => fields[key])
    .map((key) => `${key}=${encodeURIComponent(fields[key]!.replace(/\r?\n/g, '\r\n'))}`);
  return `mailto:${address}${query.length ? `?${query.join('&')}` : ''}`;
}
