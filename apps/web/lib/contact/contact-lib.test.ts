import { describe, expect, it, vi } from 'vitest';
import { type CopyEnv, copyText } from './copy';
import { mailtoHref } from './mailto';

// The contact page's helpers (slice 5.60): mailto links and the copy fallback.

describe('mailtoHref', () => {
  it('is a plain mailto link without fields', () => {
    expect(mailtoHref('team@example.com')).toBe('mailto:team@example.com');
  });

  it('encodes the subject with %20 for spaces, never +', () => {
    expect(mailtoHref('team@example.com', { subject: 'Bug report & more?' })).toBe(
      'mailto:team@example.com?subject=Bug%20report%20%26%20more%3F',
    );
  });

  it('encodes Turkish letters as UTF-8', () => {
    expect(mailtoHref('a@b.co', { subject: 'İş birliği teklifi' })).toBe(
      'mailto:a@b.co?subject=%C4%B0%C5%9F%20birli%C4%9Fi%20teklifi',
    );
  });

  it('adds a body with CRLF line breaks after the subject', () => {
    expect(mailtoHref('a@b.co', { subject: 'Bug', body: 'Game:\nDevice:\n' })).toBe(
      'mailto:a@b.co?subject=Bug&body=Game%3A%0D%0ADevice%3A%0D%0A',
    );
  });

  it('leaves out empty fields', () => {
    expect(mailtoHref('a@b.co', { subject: '', body: 'Hi' })).toBe('mailto:a@b.co?body=Hi');
  });
});

/** A stand-in document whose `execCommand('copy')` returns `works` (or throws). */
function fakeDocument(works: boolean | 'throws') {
  const area = {
    value: '',
    style: {} as Record<string, string>,
    setAttribute: vi.fn(),
    select: vi.fn(),
    remove: vi.fn(),
  };
  const doc = {
    createElement: vi.fn(() => area),
    execCommand: vi.fn(() => {
      if (works === 'throws') throw new Error('blocked');
      return works;
    }),
    body: { append: vi.fn() },
  };
  return { area, doc: doc as unknown as NonNullable<CopyEnv['document']> };
}

describe('copyText', () => {
  it('uses the Clipboard API when it works', async () => {
    const writeText = vi.fn(async () => undefined);
    const { doc } = fakeDocument(true);
    expect(await copyText('team@example.com', { clipboard: { writeText }, document: doc })).toBe(
      true,
    );
    expect(writeText).toHaveBeenCalledWith('team@example.com');
    expect(doc.execCommand).not.toHaveBeenCalled();
  });

  it('falls back to execCommand when the Clipboard API is refused, and cleans up', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('NotAllowedError');
    });
    const { area, doc } = fakeDocument(true);
    expect(await copyText('team@example.com', { clipboard: { writeText }, document: doc })).toBe(
      true,
    );
    expect(area.value).toBe('team@example.com');
    expect(area.select).toHaveBeenCalled();
    expect(doc.execCommand).toHaveBeenCalledWith('copy');
    expect(area.remove).toHaveBeenCalled();
  });

  it('falls back to execCommand when there is no Clipboard API', async () => {
    const { doc } = fakeDocument(true);
    expect(await copyText('x@y.z', { document: doc })).toBe(true);
  });

  it('reports failure when neither way works', async () => {
    const refused = fakeDocument(false);
    expect(await copyText('x@y.z', { document: refused.doc })).toBe(false);
    expect(refused.area.remove).toHaveBeenCalled();
    const throwing = fakeDocument('throws');
    expect(await copyText('x@y.z', { document: throwing.doc })).toBe(false);
    expect(await copyText('x@y.z', {})).toBe(false);
  });

  it('does nothing outside a browser', async () => {
    expect(await copyText('x@y.z')).toBe(false);
  });
});
