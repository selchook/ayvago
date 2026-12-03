'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, CloseIcon } from '../icons';
import { AlertIcon, RefreshIcon } from './admin-icons';
import styles from './admin.module.css';

// Shared parts of the admin panel (slice 5.55): loading skeletons, the error card with Retry, the
// toast that reports an action, status pills and the confirmation dialog.

/** Loads once on mount and again on `reload`; `setData` lets a panel apply its own changes. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const reload = useCallback(() => {
    setError(false);
    load()
      .then(setData)
      .catch((e) => {
        console.warn('[admin] load failed', e);
        setError(true);
      });
  }, [load]);
  useEffect(reload, [reload]);
  return { data, error, setData, reload };
}

export type Tone = 'success' | 'warning' | 'danger' | 'accent' | 'neutral';

/** A small rounded status label ("Monitoring", "ON", "Banned"). */
export function Pill({
  tone = 'neutral',
  icon,
  children,
  testId,
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <span className={styles.pill} data-tone={tone} data-testid={testId}>
      {icon}
      {children}
    </span>
  );
}

/** Placeholders in the shape of what is loading: review cards or table rows. */
export function Skeleton({ kind, count = 3 }: { kind: 'cards' | 'rows' | 'card'; count?: number }) {
  const t = useTranslations('admin');
  return (
    <div className={styles.skeleton} data-kind={kind} aria-busy="true" data-testid="admin-skeleton">
      <p role="status" className="visually-hidden">
        {t('loading')}
      </p>
      {Array.from({ length: kind === 'card' ? 1 : count }, (_, i) => (
        <div key={i} className={styles.skeletonItem} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

/** A load that failed: what happened and a Retry button. */
export function LoadError({ onRetry, text }: { onRetry: () => void; text?: string }) {
  const t = useTranslations('admin');
  return (
    <div className={styles.errorCard} role="alert" data-testid="admin-error">
      <span className={styles.errorIcon} aria-hidden="true">
        <AlertIcon size={22} />
      </span>
      <div className={styles.errorText}>
        <p className={styles.errorTitle}>{t('loadFailedTitle')}</p>
        <p>{text ?? t('loadFailed')}</p>
      </div>
      <button type="button" className={styles.plain} onClick={onRetry}>
        <RefreshIcon size={18} />
        {t('retry')}
      </button>
    </div>
  );
}

export type ToastMessage = { text: string; tone: 'success' | 'error'; id: number };

/** One toast per panel: `show` replaces the current message. */
export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const show = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'success') =>
      setToast({ text, tone, id: Date.now() }),
    [],
  );
  const close = useCallback(() => setToast(null), []);
  return { toast, show, close };
}

// A success closes itself after this long; an error stays until it is closed.
const TOAST_MS = 6000;

/**
 * The result of an action as a bar at the bottom of the screen: a check or an alert, the text and
 * a close button. The status line stays in the page so screen readers hear every message.
 */
export function Toast({ toast, onClose }: { toast: ToastMessage | null; onClose: () => void }) {
  const t = useTranslations('admin');
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || toast.tone === 'error' || held) return;
    const timer = window.setTimeout(onClose, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast, held, onClose]);
  return (
    <div className={styles.toastRegion}>
      <p role="status" className="visually-hidden">
        {toast?.text ?? ''}
      </p>
      {toast ? (
        <div
          key={toast.id}
          className={styles.toast}
          data-tone={toast.tone}
          data-testid="admin-toast"
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
        >
          <span className={styles.toastIcon} aria-hidden="true">
            {toast.tone === 'success' ? <CheckIcon size={18} /> : <AlertIcon size={18} />}
          </span>
          <span className={styles.toastText}>{toast.text}</span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={t('close')}
            onClick={onClose}
          >
            <CloseIcon size={18} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A confirmation before a step that is hard to undo (a ban, App Check enforcement, ads on):
 * a native modal dialog. Escape and the backdrop cancel; the focus starts on Cancel.
 */
export function ConfirmDialog({
  open,
  busy,
  title,
  body,
  warning,
  confirmLabel,
  cancelLabel,
  danger = false,
  testId,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  busy: boolean;
  title: string;
  body: string;
  /** An extra line in the warning colour (setup steps still missing, not enough verified). */
  warning?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** The confirm button in the danger colour (a ban, enforcing before it is ready). */
  danger?: boolean;
  testId?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      data-testid={testId}
      data-danger={danger ? '' : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div className={styles.dialogBody}>
        <span className={styles.dialogIcon} aria-hidden="true">
          <AlertIcon size={24} />
        </span>
        <h2 id={`${id}-title`}>{title}</h2>
        <p id={`${id}-body`}>{body}</p>
        {warning ? <p className={styles.warn}>{warning}</p> : null}
        <div className={styles.dialogActions}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.plain}
            disabled={busy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? styles.dangerSolid : styles.button}
            disabled={busy}
            aria-busy={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
