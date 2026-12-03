'use client';

import {
  DEFAULT_THEME,
  THEMES,
  THEME_IDS,
  colorsFor,
  type ModePreference,
  type ThemeId,
} from '@ayvago/themes';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import {
  applyTheme,
  readThemeState,
  THEME_CHANGE_EVENT,
  type ThemeState,
} from '@/lib/theme-client';
import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from './icons';
import styles from './popover.module.css';

const MODES: ModePreference[] = ['system', 'light', 'dark'];

const MODE_ICONS: Record<ModePreference, ReactNode> = {
  system: <MonitorIcon size={16} />,
  light: <SunIcon size={16} />,
  dark: <MoonIcon size={16} />,
};

// Theme and mode pickers, used by the top bar's Settings popover and the profile's settings. Each
// theme is a card with a small preview of its colours; the chosen one is outlined with a check
// (slice 5.56). `name` keeps the radio groups of two instances on one page apart.
export function ThemeControls({ name }: { name: string }) {
  const t = useTranslations('theme');
  // Matches the server render; the real value is read from <html> after mount.
  const [state, setState] = useState<ThemeState>({
    theme: DEFAULT_THEME,
    preference: 'system',
    mode: THEMES[DEFAULT_THEME].modes[0] ?? 'dark',
  });

  useEffect(() => {
    setState(readThemeState());
    // Stay in sync when another control (or a saved account preference) changes the theme.
    const onChange = () => setState(readThemeState());
    window.addEventListener(THEME_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  }, []);

  const singleMode = THEMES[state.theme].modes.length === 1;

  function choose(theme: ThemeId, preference: ModePreference) {
    setState(applyTheme(theme, preference));
  }

  return (
    <>
      <fieldset className={styles.group}>
        <legend>{t('themes')}</legend>
        <div className={styles.themeOptions}>
          {THEME_IDS.map((id) => {
            const swatch = colorsFor(id, THEMES[id].modes[0] ?? 'light');
            return (
              <label key={id} className={styles.themeOption} data-option={id}>
                <input
                  type="radio"
                  name={`${name}-theme`}
                  value={id}
                  checked={state.theme === id}
                  onChange={() => choose(id, state.preference)}
                />
                {/* A tiny page in the theme's colours: its background, a card, a button. */}
                <span
                  className={styles.swatch}
                  style={{ background: swatch.bg, borderColor: swatch.border }}
                  aria-hidden="true"
                >
                  <span
                    className={styles.swatchCard}
                    style={{ background: swatch.surface, borderColor: swatch.border }}
                  >
                    <span style={{ background: swatch.accent }} />
                    <span style={{ background: swatch.accent2 }} />
                  </span>
                </span>
                <span className={styles.themeName}>{t(id)}</span>
                <span className={styles.themeCheck} aria-hidden="true">
                  <CheckIcon size={12} strokeWidth={3.5} />
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset className={styles.group} disabled={singleMode}>
        <legend>{t('mode')}</legend>
        <div className={styles.segmented}>
          {MODES.map((mode) => (
            <label key={mode} className={styles.segment}>
              <input
                type="radio"
                name={`${name}-mode`}
                value={mode}
                checked={state.preference === mode}
                onChange={() => choose(state.theme, mode)}
              />
              <span className={styles.segmentIcon} aria-hidden="true">
                {MODE_ICONS[mode]}
              </span>
              <span className={styles.optionName}>{t(mode)}</span>
            </label>
          ))}
        </div>
        {singleMode ? <p className={styles.hint}>{t('darkOnly')}</p> : null}
      </fieldset>
    </>
  );
}
