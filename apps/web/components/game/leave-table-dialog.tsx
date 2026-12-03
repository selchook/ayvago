'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { ExitIcon } from '../icons';
import styles from './room.module.css';

/**
 * What leaving means right now (slice 5.20): a free seat at a waiting table, a waiting table
 * handed to another player or closed because the host was alone, a game the others play on, or
 * a game at a two-seat table, which the opponent wins (`gameDuel`, docs/adr/0026).
 */
export type LeaveMode = 'seat' | 'host' | 'close' | 'game' | 'gameDuel';

/**
 * "Leave table?" confirmation. A native modal dialog: the page behind it is inert, so the focus
 * stays inside; Escape and a click on the backdrop mean "Stay". The focus starts on "Stay".
 * Since slice 5.52 an exit icon tile, a framed "Stay" and a filled red "Leave".
 */
export function LeaveTableDialog({
  open,
  mode,
  busy,
  failed,
  onLeave,
  onStay,
}: {
  open: boolean;
  mode: LeaveMode;
  busy: boolean;
  failed: boolean;
  onLeave: () => void;
  onStay: () => void;
}) {
  const t = useTranslations('table.leave');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      stayRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="leave-table-title"
      aria-describedby="leave-table-body"
      data-leave-dialog={mode}
      onCancel={(event) => {
        // Escape: the dialog closes through `open`, so React stays the one source of truth.
        event.preventDefault();
        if (!busy) onStay();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onStay();
      }}
    >
      <div className={styles.dialogBody}>
        <span className={styles.dialogIcon} aria-hidden="true">
          <ExitIcon size={24} />
        </span>
        <h2 id="leave-table-title">
          {mode === 'game' || mode === 'gameDuel' ? t('titleGame') : t('titleTable')}
        </h2>
        <p id="leave-table-body">{t(`body.${mode}`)}</p>
        {failed ? <p role="alert">{t('failed')}</p> : null}
        <div className={styles.dialogActions}>
          <button
            ref={stayRef}
            type="button"
            className={styles.stay}
            disabled={busy}
            onClick={onStay}
          >
            {t('stay')}
          </button>
          <button
            type="button"
            className={styles.confirm}
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={onLeave}
            data-leave-confirm
          >
            <ExitIcon size={18} />
            {busy ? t('leaving') : t('confirm')}
          </button>
        </div>
      </div>
    </dialog>
  );
}
