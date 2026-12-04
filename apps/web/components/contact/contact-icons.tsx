// Contact page icons (slice 5.60), drawn like `components/icons.tsx`: 24×24, 2 px strokes,
// decorative (the control around them carries the name).

import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Two speech bubbles: the page's hero. */
export const ChatIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h8A2.5 2.5 0 0 1 17 5.5v5a2.5 2.5 0 0 1-2.5 2.5H9l-4 3v-3.2A2.5 2.5 0 0 1 4 10.5Z" />
    <path d="M17 8h.5A2.5 2.5 0 0 1 20 10.5v5a2.5 2.5 0 0 1-1 2V21l-3.5-2.5H12a2.5 2.5 0 0 1-2.4-1.8" />
  </Icon>
);

export const MailIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="m4 7 8 6 8-6" />
  </Icon>
);

export const BugIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M9 6.5a3 3 0 0 1 6 0" />
    <rect x="7" y="7.5" width="10" height="12" rx="5" />
    <path d="M12 11v8.5M3.5 9.5 7 11M20.5 9.5 17 11M3 14h4M17 14h4M4 19l3.3-2M20 19l-3.3-2" />
  </Icon>
);

export const ShieldIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </Icon>
);

export const BriefcaseIcon = (p: IconProps) => (
  <Icon {...p}>
    <rect x="3" y="7" width="18" height="13" rx="2.5" />
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18M12 11.5v2" />
  </Icon>
);

/** A cookie with a bite out of it: the ad and cookie choices. */
export const CookieIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M20.9 12.6A9 9 0 1 1 11.4 3.1a3 3 0 0 0 3.6 3.6 3 3 0 0 0 3.6 3.6 2.5 2.5 0 0 0 2.3 2.3Z" />
    <path d="M8.5 9.5h.01M8 14.5h.01M12.5 12.5h.01M15.5 16h.01M11.5 17.5h.01" />
  </Icon>
);

/** A paper plane: the topic cards' "Write to us" (it opens the mail app). */
export const SendIcon = (p: IconProps) => (
  <Icon {...p}>
    <path d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5Z" />
  </Icon>
);
