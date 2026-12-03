import type { ReactNode } from 'react';
import styles from './profile.module.css';

/**
 * One settings row (slice 5.45): the title and its hint on the left, the control on the right on
 * wide screens; stacked on phones. `wide` stacks it everywhere, for controls that need the width.
 */
export function SettingRow({
  title,
  titleId,
  hint,
  hintId,
  wide = false,
  testId,
  children,
}: {
  title: ReactNode;
  titleId?: string;
  hint?: ReactNode;
  hintId?: string;
  wide?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.row} data-wide={wide || undefined} data-testid={testId}>
      <div className={styles.rowLabel}>
        <h3 id={titleId}>{title}</h3>
        {hint ? (
          <p id={hintId} className={styles.muted}>
            {hint}
          </p>
        ) : null}
      </div>
      <div className={styles.rowControl}>{children}</div>
    </div>
  );
}
