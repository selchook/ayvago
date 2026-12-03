'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { APP_CHECK_READY_SHARE, verifiedShare } from '@/lib/admin/panel';
import { appCheckStatus, setAppCheckMode, type AppCheckStatus } from '@/lib/admin/queries';
import { SettingRow } from '../account/setting-row';
import { ShelfHeader } from '../catalog/shelf-header';
import { CheckIcon } from '../icons';
import { AlertIcon, ShieldIcon } from './admin-icons';
import { ConfirmDialog, LoadError, Pill, Skeleton, Toast, useLoad, useToast } from './admin-parts';
import styles from './admin.module.css';

/**
 * App Check rollout (slice 2.4; a setting card since slice 5.55): the share of the last day's
 * score sessions that carried a verified token, and the switch between monitoring and enforcing
 * (docs/setup/phase-2.md §2). Enforcing always asks first.
 */
export function AppCheckPanel({ onMode }: { onMode: (mode: AppCheckStatus['mode']) => void }) {
  const t = useTranslations('admin.appCheck');
  const ta = useTranslations('admin');
  const { data, error, setData, reload } = useLoad<AppCheckStatus>(appCheckStatus);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'enforce' | 'force' | null>(null);
  const { toast, show, close } = useToast();

  useEffect(() => {
    if (data) onMode(data.mode);
  }, [data, onMode]);

  async function change(mode: 'monitor' | 'enforce', force = false) {
    setBusy(true);
    close();
    try {
      setData(await setAppCheckMode(mode, force));
      show(t(mode === 'enforce' ? 'enforced' : 'monitoring'));
    } catch (e) {
      const reason = (e as { details?: { reason?: string } }).details?.reason;
      show(reason === 'not-ready' ? t('notReady') : ta('actionFailed'), 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  return (
    <section
      className={styles.card}
      aria-labelledby="appcheck-heading"
      data-testid="appcheck-panel"
    >
      <div className={styles.panelHead}>
        <ShelfHeader headingId="appcheck-heading" title={t('title')} icon={<ShieldIcon />} />
        {data ? <ModePill mode={data.mode} /> : null}
      </div>
      <p className={styles.note}>{t('intro')}</p>
      {error ? (
        <LoadError onRetry={reload} />
      ) : !data ? (
        <Skeleton kind="card" />
      ) : (
        <AppCheckCard
          data={data}
          busy={busy}
          onEnforce={() => setConfirm('enforce')}
          onForce={() => setConfirm('force')}
          onMonitor={() => void change('monitor')}
        />
      )}
      <ConfirmDialog
        open={confirm !== null}
        busy={busy}
        danger={confirm === 'force'}
        testId="appcheck-confirm"
        title={t('confirmTitle')}
        body={t('confirmBody')}
        warning={confirm === 'force' ? t('confirmForce') : undefined}
        confirmLabel={confirm === 'force' ? t('force') : t('enforce')}
        cancelLabel={ta('cancel')}
        onConfirm={() => void change('enforce', confirm === 'force')}
        onCancel={() => setConfirm(null)}
      />
      <Toast toast={toast} onClose={close} />
    </section>
  );
}

function ModePill({ mode }: { mode: AppCheckStatus['mode'] }) {
  const t = useTranslations('admin.appCheck');
  return mode === 'enforce' ? (
    <Pill tone="success" icon={<CheckIcon size={14} />} testId="appcheck-mode">
      {t('statusEnforce')}
    </Pill>
  ) : (
    <Pill tone="warning" testId="appcheck-mode">
      {t('statusMonitor')}
    </Pill>
  );
}

/** The mode, the verified share against the 95% mark, and the actions (exported for the test). */
export function AppCheckCard({
  data,
  busy,
  onEnforce,
  onForce,
  onMonitor,
}: {
  data: AppCheckStatus;
  busy: boolean;
  onEnforce: () => void;
  onForce: () => void;
  onMonitor: () => void;
}) {
  const t = useTranslations('admin.appCheck');
  const format = useFormatter();
  const share = verifiedShare(data.verified, data.sessions);
  const percent = (value: number) =>
    format.number(value, { style: 'percent', maximumFractionDigits: 1 });
  return (
    <div className={styles.settings}>
      <SettingRow
        title={t('modeTitle')}
        hint={data.mode === 'enforce' ? t('modeEnforce') : t('modeMonitor')}
      >
        <div className={styles.rowActions}>
          {data.mode === 'monitor' ? (
            <>
              <button
                type="button"
                className={styles.button}
                disabled={busy || !data.ready}
                aria-busy={busy}
                onClick={onEnforce}
              >
                {t('enforce')}
              </button>
              {!data.ready ? (
                <button type="button" className={styles.danger} disabled={busy} onClick={onForce}>
                  {t('force')}
                </button>
              ) : null}
            </>
          ) : (
            <button
              type="button"
              className={styles.plain}
              disabled={busy}
              aria-busy={busy}
              onClick={onMonitor}
            >
              {t('monitor')}
            </button>
          )}
        </div>
      </SettingRow>
      <SettingRow title={t('shareTitle')} hint={t('shareHint')}>
        <div className={styles.meterBlock}>
          <p className={styles.meterValue}>
            <strong>{percent(share)}</strong>
            <span className={styles.note}>
              {t('shareCount', {
                verified: format.number(data.verified),
                sessions: format.number(data.sessions),
              })}
            </span>
          </p>
          <span
            className={styles.meter}
            data-ready={data.ready || undefined}
            style={{ '--share': share, '--mark': APP_CHECK_READY_SHARE } as React.CSSProperties}
            aria-hidden="true"
          >
            <span className={styles.meterFill} />
            <span className={styles.meterMark} />
          </span>
          <p className="visually-hidden" data-testid="appcheck-share">
            {t('share', {
              verified: format.number(data.verified),
              sessions: format.number(data.sessions),
              percent: percent(share),
            })}
          </p>
          <p className={styles.readiness} data-ready={data.ready || undefined}>
            {data.ready ? <CheckIcon size={16} /> : <AlertIcon size={16} />}
            <span>{data.ready ? t('ready') : t('notReadyHint')}</span>
          </p>
        </div>
      </SettingRow>
    </div>
  );
}
