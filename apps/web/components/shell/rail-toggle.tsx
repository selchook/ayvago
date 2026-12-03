'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from '@/i18n/navigation';
import {
  PIN_WIDTHS,
  RAIL_ATTRIBUTE,
  RAIL_EVENT,
  RAIL_EXPANDED,
  RAIL_OPEN_ATTRIBUTE,
  RAIL_STORAGE_KEY,
  RAIL_WIDTHS,
  writeRailExpanded,
} from '@/lib/shell/rail';
import { ChevronLeftIcon, MenuIcon } from '../icons';
import styles from './shell.module.css';

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const isRail = () => window.matchMedia(RAIL_WIDTHS).matches;
const isPinWidth = () => window.matchMedia(PIN_WIDTHS).matches;

/** Desktops: pinned open (remembered). */
function readPinned() {
  return document.documentElement.getAttribute(RAIL_ATTRIBUTE) === RAIL_EXPANDED;
}

/** Tablets: open over the page for the moment. */
function readOpen() {
  return document.documentElement.hasAttribute(RAIL_OPEN_ATTRIBUTE);
}

/** What the toggle shows as expanded: pinned on desktops, open on tablets. */
function readExpanded() {
  return isPinWidth() ? readPinned() : readOpen();
}

function applyPinned(pinned: boolean) {
  if (pinned) document.documentElement.setAttribute(RAIL_ATTRIBUTE, RAIL_EXPANDED);
  else document.documentElement.removeAttribute(RAIL_ATTRIBUTE);
  window.dispatchEvent(new Event(RAIL_EVENT));
}

function applyOpen(open: boolean) {
  if (open) document.documentElement.setAttribute(RAIL_OPEN_ATTRIBUTE, '');
  else document.documentElement.removeAttribute(RAIL_OPEN_ATTRIBUTE);
  window.dispatchEvent(new Event(RAIL_EVENT));
}

function subscribe(onChange: () => void) {
  // Another tab changed the pinned choice: follow it.
  const onStorage = (event: StorageEvent) => {
    if (event.key === RAIL_STORAGE_KEY || event.key === null) {
      applyPinned(event.newValue === RAIL_EXPANDED);
    }
  };
  const pin = window.matchMedia(PIN_WIDTHS);
  window.addEventListener(RAIL_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  pin.addEventListener('change', onChange);
  return () => {
    window.removeEventListener(RAIL_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
    pin.removeEventListener('change', onChange);
  };
}

type Tip = { label: string; top: number; left: number };

// The rail toggle (slices 5.26, 5.38, 5.39, 5.42), in the top bar left of the logo on tablets and
// desktops.
// - Desktops: it pins the full menu open, pushing the page, and unpins it (also with Esc while
//   focus is in the menu). The choice is remembered (lib/shell/rail.ts). Unpinned, the rail opens
//   over the page on hover, so desktops need no tips.
// - Tablets: it opens the full menu over the page without moving it, for the moment only. A tap
//   outside the menu, a chosen page, Esc or the screen changing shape closes it. While the rail
//   rests, hovering or focusing an icon shows its label beside it (the rail clips overflow, so
//   the tip is fixed).
export function RailToggle({ controls }: { controls: string }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const expanded = useSyncExternalStore(subscribe, readExpanded, () => false);
  const [tip, setTip] = useState<Tip | null>(null);

  const toggle = useCallback(() => {
    setTip(null);
    if (isPinWidth()) {
      const pinned = !readPinned();
      applyPinned(pinned);
      writeRailExpanded(storage(), pinned);
    } else {
      applyOpen(!readOpen());
    }
  }, []);

  // A chosen page closes a tablet's open menu.
  useEffect(() => {
    applyOpen(false);
  }, [pathname]);

  useEffect(() => {
    const nav = document.getElementById(controls);
    if (!nav) return;
    // The toggle sits in the top bar, left of the logo (slice 5.42), outside the menu itself.
    const button = document.querySelector<HTMLElement>('[data-rail-toggle]');

    const show = (target: EventTarget | null) => {
      if (!isRail() || readOpen() || !(target instanceof Element)) return setTip(null);
      const item = target.closest<HTMLElement>('a, button');
      if (!item || !nav.contains(item) || item === button) return setTip(null);
      const label = item.getAttribute('aria-label') ?? item.textContent?.trim();
      if (!label) return setTip(null);
      const rect = item.getBoundingClientRect();
      setTip({ label, top: rect.top + rect.height / 2, left: rect.right + 10 });
    };
    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') show(event.target);
    };
    const onFocusIn = (event: FocusEvent) => show(event.target);
    const hide = () => setTip(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setTip(null);
      if (readOpen()) {
        applyOpen(false);
        button?.focus();
      } else if (isPinWidth() && readPinned()) {
        applyPinned(false);
        writeRailExpanded(storage(), false);
        button?.focus();
      }
    };
    // A tablet's open menu closes on a tap or click anywhere outside it.
    const onOutside = (event: PointerEvent) => {
      const target = event.target;
      if (
        readOpen() &&
        target instanceof Node &&
        !nav.contains(target) &&
        !button?.contains(target)
      ) {
        applyOpen(false);
      }
    };
    // Growing to a desktop or shrinking to a phone closes it too.
    const rail = window.matchMedia(RAIL_WIDTHS);
    const onShape = () => {
      if (!rail.matches) applyOpen(false);
    };

    nav.addEventListener('pointerover', onPointerOver);
    nav.addEventListener('pointerleave', hide);
    nav.addEventListener('focusin', onFocusIn);
    nav.addEventListener('focusout', hide);
    nav.addEventListener('scroll', hide, { passive: true });
    nav.addEventListener('keydown', onKeyDown);
    button?.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onOutside);
    rail.addEventListener('change', onShape);
    return () => {
      nav.removeEventListener('pointerover', onPointerOver);
      nav.removeEventListener('pointerleave', hide);
      nav.removeEventListener('focusin', onFocusIn);
      nav.removeEventListener('focusout', hide);
      nav.removeEventListener('scroll', hide);
      nav.removeEventListener('keydown', onKeyDown);
      button?.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onOutside);
      rail.removeEventListener('change', onShape);
    };
  }, [controls]);

  const label = expanded ? t('collapseMenu') : t('expandMenu');
  return (
    <>
      <button
        type="button"
        data-rail-toggle
        className={styles.railToggle}
        aria-expanded={expanded}
        aria-controls={controls}
        aria-label={label}
        onClick={toggle}
      >
        {expanded ? <ChevronLeftIcon /> : <MenuIcon />}
      </button>
      {tip && (
        <span
          className={styles.railTip}
          style={{ top: tip.top, left: tip.left }}
          aria-hidden="true"
        >
          {tip.label}
        </span>
      )}
    </>
  );
}
