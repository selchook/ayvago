import type { AchievementIcon as IconKey } from '@ayvago/shared';
import {
  BallIcon,
  BoltIcon,
  CardIcon,
  ClockIcon,
  CrownIcon,
  FlameIcon,
  GlobeIcon,
  HourglassIcon,
  JoystickIcon,
  LetterIcon,
  MedalIcon,
  PixelIcon,
  PlayIcon,
  PuzzleIcon,
  SmileIcon,
  SparkleIcon,
  StarIcon,
  TrophyIcon,
} from '../icons';

const ICONS: Record<IconKey, typeof PlayIcon> = {
  play: PlayIcon,
  joystick: JoystickIcon,
  globe: GlobeIcon,
  sparkle: SparkleIcon,
  bolt: BoltIcon,
  trophy: TrophyIcon,
  crown: CrownIcon,
  clock: ClockIcon,
  flame: FlameIcon,
  star: StarIcon,
  hourglass: HourglassIcon,
  medal: MedalIcon,
  // Category mastery badges use the category's own icon (components/category-icon.tsx).
  smile: SmileIcon,
  puzzle: PuzzleIcon,
  pixel: PixelIcon,
  ball: BallIcon,
  card: CardIcon,
  letter: LetterIcon,
};

/** The SVG icon behind an achievement's icon key (packages/shared/src/achievements.ts). */
export function AchievementIcon({ icon, size = 22 }: { icon: IconKey; size?: number }) {
  const Icon = ICONS[icon];
  return <Icon size={size} />;
}
