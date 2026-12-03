'use client';

import {
  TABLE_HANDS,
  TABLE_TURN_SECONDS,
  type TableSettings,
  type TableTurnSeconds,
  type TableVisibility,
} from '@ayvago/shared';
import { useTranslations } from 'next-intl';
import styles from './table-settings.module.css';

// Table settings (docs/adr/0020-quick-play-settings-host-handover.md): chosen when a table opens,
// changed by the host while it waits, shown in the lobby and on the table page.

const TURN_KEY: Record<TableTurnSeconds, 'turnFast' | 'turnNormal' | 'turnRelaxed'> = {
  15: 'turnFast',
  30: 'turnNormal',
  60: 'turnRelaxed',
};

/**
 * "Normal · 30 s": the value after the dot moves to its own line in a narrow form (slice 5.52),
 * so a phone never breaks it in the middle.
 */
function OptionLabel({ label }: { label: string }) {
  const at = label.indexOf(' · ');
  if (at < 0) return <span>{label}</span>;
  return (
    <span>
      {label.slice(0, at)}
      <span className={styles.optionSub}>
        <span className={styles.optionDot}> · </span>
        {label.slice(at + 3)}
      </span>
    </span>
  );
}

function Choice<T extends string | number | boolean>({
  name,
  legend,
  options,
  value,
  disabled,
  onChange,
}: {
  name: string;
  legend: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  disabled?: boolean;
  onChange(value: T): void;
}) {
  return (
    <fieldset className={styles.group} disabled={disabled}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {options.map((option) => (
          <label key={String(option.value)} className={styles.option}>
            <input
              type="radio"
              name={name}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <OptionLabel label={option.label} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The settings as radio groups; `visibility` adds the "who can sit down" choice. A two-seat table
 * (`duel`, docs/adr/0026) has no hands, turn time or bots: only the visibility is left.
 */
export function TableSettingsFields({
  id,
  settings,
  onChange,
  disabled,
  visibility,
  onVisibility,
  duel = false,
}: {
  /** Unique per form on the page (radio group names). */
  id: string;
  settings: TableSettings;
  onChange(settings: TableSettings): void;
  disabled?: boolean;
  visibility?: TableVisibility;
  onVisibility?(visibility: TableVisibility): void;
  duel?: boolean;
}) {
  const t = useTranslations('table.settings');
  return (
    <div className={styles.fields}>
      {duel ? null : (
        <>
          <Choice
            name={`${id}-hands`}
            legend={t('hands')}
            value={settings.hands}
            disabled={disabled}
            options={TABLE_HANDS.map((hands) => ({
              value: hands,
              label: t('handsValue', { count: hands }),
            }))}
            onChange={(hands) => onChange({ ...settings, hands })}
          />
          <Choice
            name={`${id}-turn`}
            legend={t('turn')}
            value={settings.turnSeconds}
            disabled={disabled}
            options={TABLE_TURN_SECONDS.map((seconds) => ({
              value: seconds,
              label: t(TURN_KEY[seconds]),
            }))}
            onChange={(turnSeconds) => onChange({ ...settings, turnSeconds })}
          />
          <Choice
            name={`${id}-bots`}
            legend={t('bots')}
            value={settings.bots}
            disabled={disabled}
            options={[
              { value: true, label: t('botsOn') },
              { value: false, label: t('botsOff') },
            ]}
            onChange={(bots) => onChange({ ...settings, bots })}
          />
        </>
      )}
      {visibility && onVisibility ? (
        <Choice<TableVisibility>
          name={`${id}-visibility`}
          legend={t('visibility')}
          value={visibility}
          disabled={disabled}
          options={[
            { value: 'public', label: t('public') },
            { value: 'private', label: t('private') },
          ]}
          onChange={onVisibility}
        />
      ) : null}
    </div>
  );
}

/** The settings as short tags (lobby rows, the table page for players who are not the host). */
export function TableSettingsSummary({
  settings,
  autoStart = false,
  duel = false,
}: {
  settings: TableSettings;
  autoStart?: boolean;
  /** A two-seat table shows only the auto start (docs/adr/0026). */
  duel?: boolean;
}) {
  const t = useTranslations('table.settings');
  if (duel && !autoStart) return null;
  return (
    <ul className={styles.summary} aria-label={t('title')}>
      {duel ? null : (
        <>
          <li>{t('handsValue', { count: settings.hands })}</li>
          <li>{t('summaryTurn', { seconds: settings.turnSeconds })}</li>
          <li>{settings.bots ? t('summaryBots') : t('summaryNoBots')}</li>
        </>
      )}
      {autoStart ? <li data-tone="accent">{t('summaryAutoStart')}</li> : null}
    </ul>
  );
}
