import type { GameManifest } from '@ayvago/shared';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { ShelfHeader } from '@/components/catalog/shelf-header';
import {
  CheckIcon,
  ChevronDownIcon,
  GamepadIcon,
  HelpIcon,
  InfoIcon,
  KeyboardIcon,
  LightbulbIcon,
  MouseIcon,
  StepsIcon,
  TiltIcon,
  TouchIcon,
} from '@/components/icons';
import { splitKeyCaps } from '@/lib/catalog/game-page';
import type { LocalizedGuide } from '@/lib/catalog/guides';
import styles from './game.module.css';

type Input = GameManifest['input'][number];

const INPUT_ICONS: Record<Input, typeof KeyboardIcon> = {
  keyboard: KeyboardIcon,
  touch: TouchIcon,
  mouse: MouseIcon,
  gamepad: GamepadIcon,
  gyroscope: TiltIcon,
};

export function InputIcon({ input, size = 18 }: { input: Input; size?: number }) {
  const Icon = INPUT_ICONS[input];
  return <Icon size={size} />;
}

/** A keyboard description with its keys drawn as key caps (`<kbd>`). */
export function KeyText({ text }: { text: string }) {
  return (
    <>
      {splitKeyCaps(text).map((segment, i) =>
        segment.key ? (
          <kbd key={i} className={styles.key}>
            {segment.text}
          </kbd>
        ) : (
          segment.text
        ),
      )}
    </>
  );
}

/** One card of the guide: the home page's section header (icon tile and `h2`) over its body. */
export function GuideCard({
  id,
  title,
  icon,
  wide = true,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  /** Spans both columns where the guide has two (tips and features sit side by side). */
  wide?: boolean;
  children: ReactNode;
}) {
  const headingId = `${id}-heading`;
  return (
    <section className={styles.guideCard} data-wide={wide || undefined} aria-labelledby={headingId}>
      <ShelfHeader headingId={headingId} title={title} icon={icon} />
      {children}
    </section>
  );
}

/** Inputs as chips with their icons (inputs a guide does not describe, or the short form). */
export function InputChips({
  items,
  label,
}: {
  items: { input: Input; name: string }[];
  /** The list's accessible name, when the section heading does not already give one. */
  label?: string;
}) {
  return (
    <ul className={styles.inputChips} aria-label={label}>
      {items.map(({ input, name }) => (
        <li key={input}>
          <InputIcon input={input} size={16} />
          {name}
        </li>
      ))}
    </ul>
  );
}

/**
 * The game page's written guide (slice 3.5): about, how to play, controls, tips, features and the
 * FAQ as plain server-rendered HTML, so the page carries its own text beside the game frame.
 * Rendered only when the studio has written a guide; otherwise the page keeps its short form.
 *
 * Slice 5.48: each part is a card with the home page's section header; the steps are numbered
 * discs, the keyboard row draws its keys as key caps, tips and features are icon lists, and each
 * question is a disclosure (`<details>`) whose answer stays in the HTML.
 */
export async function GameGuide({
  guide,
  description,
  inputs,
}: {
  guide: LocalizedGuide;
  /** The manifest description, the lead paragraph of the about section. */
  description: string;
  /** The game's inputs (manifest): any the guide does not describe stay as chips. */
  inputs: GameManifest['input'];
}) {
  const t = await getTranslations();
  const described = new Set<string>(guide.controls.map((row) => row.input));
  const otherInputs = inputs.filter((input) => !described.has(input));
  const paired = guide.features.length > 0;

  return (
    <div className={styles.guide}>
      <GuideCard id="about" title={t('game.description')} icon={<InfoIcon />}>
        <div className={styles.prose}>
          <p className={styles.lead}>{description}</p>
          {guide.about.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </div>
      </GuideCard>

      <GuideCard id="how" title={t('guide.howToPlay')} icon={<StepsIcon />}>
        <ol className={styles.steps}>
          {guide.howToPlay.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      </GuideCard>

      <GuideCard id="controls" title={t('game.controls')} icon={<KeyboardIcon />}>
        <dl className={styles.controls}>
          {guide.controls.map(({ input, text }) => (
            <div key={input}>
              <dt>
                <span className={styles.inputIcon} aria-hidden="true">
                  <InputIcon input={input} />
                </span>
                {t(`input.${input}`)}
              </dt>
              <dd>{input === 'keyboard' ? <KeyText text={text} /> : text}</dd>
            </div>
          ))}
        </dl>
        {otherInputs.length > 0 ? (
          <InputChips
            label={t('guide.otherInputs')}
            items={otherInputs.map((input) => ({ input, name: t(`input.${input}`) }))}
          />
        ) : null}
      </GuideCard>

      <GuideCard id="tips" title={t('guide.tips')} icon={<LightbulbIcon />} wide={!paired}>
        <ul className={styles.iconList}>
          {guide.tips.map((tip, i) => (
            <li key={i}>
              <LightbulbIcon size={18} />
              <span>{tip}</span>
            </li>
          ))}
        </ul>
      </GuideCard>

      {paired ? (
        <GuideCard id="features" title={t('guide.features')} icon={<CheckIcon />} wide={false}>
          <ul className={styles.iconList} data-tone="success">
            {guide.features.map((feature, i) => (
              <li key={i}>
                <CheckIcon size={18} />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </GuideCard>
      ) : null}

      {guide.faq.length > 0 ? (
        <GuideCard id="faq" title={t('guide.faq')} icon={<HelpIcon />}>
          <div className={styles.faq}>
            {guide.faq.map(({ q, a }, i) => (
              <details key={i}>
                <summary>
                  <h3>{q}</h3>
                  <ChevronDownIcon size={20} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </GuideCard>
      ) : null}
    </div>
  );
}
