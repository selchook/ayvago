// Copy text to the clipboard (slice 5.60, the contact page's "Copy address").

/** What the copy needs from the browser; tests pass stand-ins. */
export type CopyEnv = {
  clipboard?: Pick<Clipboard, 'writeText'>;
  document?: Pick<Document, 'createElement' | 'execCommand'> & {
    body: Pick<HTMLElement, 'append'>;
  };
};

function browserEnv(): CopyEnv {
  if (typeof window === 'undefined') return {};
  return { clipboard: navigator.clipboard, document };
}

/**
 * Copies `text`: the async Clipboard API first, then the old `execCommand('copy')` over an
 * off-screen text area (older browsers, pages without clipboard permission). Resolves `false` when
 * neither works, so the caller can select the text for the player to copy by hand.
 */
export async function copyText(text: string, env: CopyEnv = browserEnv()): Promise<boolean> {
  if (env.clipboard?.writeText) {
    try {
      await env.clipboard.writeText(text);
      return true;
    } catch {
      // Refused (no permission, not focused); try the old way.
    }
  }
  const doc = env.document;
  if (!doc) return false;
  const area = doc.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  area.style.pointerEvents = 'none';
  doc.body.append(area);
  try {
    area.select();
    return doc.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
