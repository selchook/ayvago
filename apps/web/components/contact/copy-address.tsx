'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { CheckIcon, CopyIcon } from '@/components/icons';
import { copyText } from '@/lib/contact/copy';
import styles from './contact.module.css';

type State = 'idle' | 'copied' | 'manual';

/** How long the button says "Copied". */
const COPIED_MS = 2500;

/**
 * "Copy address" on the contact page (slice 5.60), the page's only client component. It copies
 * through the Clipboard API (or the old `execCommand` way); where both are refused it selects the
 * address on the page (`targetId`) for the player to copy. A polite live region that stays in the
 * page says what happened. Both labels share one grid cell, so the button never changes width.
 */
export function CopyAddress({ address, targetId }: { address: string; targetId: string }) {
  const t = useTranslations('contact.email');
  const [state, setState] = useState<State>('idle');

  useEffect(() => {
    if (state !== 'copied') return;
    const timer = window.setTimeout(() => setState('idle'), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function copy() {
    if (await copyText(address)) {
      setState('copied');
      return;
    }
    const target = document.getElementById(targetId);
    const selection = window.getSelection();
    if (target && selection) selection.selectAllChildren(target);
    setState('manual');
  }

  const copied = state === 'copied';
  return (
    <>
      <button
        type="button"
        className={styles.copy}
        onClick={copy}
        data-contact-copy=""
        data-state={state}
      >
        <span className={styles.copyIcon}>{copied ? <CheckIcon /> : <CopyIcon />}</span>
        <span className={styles.copyLabels}>
          <span aria-hidden={copied || undefined}>{t('copy')}</span>
          <span aria-hidden={!copied || undefined}>{t('copied')}</span>
        </span>
      </button>
      <p className={styles.copyStatus} role="status" data-state={state}>
        {state === 'copied' ? t('copiedStatus') : state === 'manual' ? t('manualStatus') : ''}
      </p>
    </>
  );
}
