# ADR 0025 — A menu drawer on phones instead of the bottom tab bar

- Status: Accepted (2026-11-12)
- Supersedes: the phone bottom bar of the app shell (UI spec §2, "BottomNav")
- Related: [UI and themes spec](../specs/ui-and-themes.md#2-app-shell),
  [Phase 5 plan §5.26](../plan/phase-5.md#526-mobile-menu-drawer-)

## Context
On phones the side menu was hidden and a bottom tab bar showed four destinations: Home, New,
Recently played and Favorites. The categories were not reachable from the navigation at all on a
phone, only from the home shelves and the tags. The bar also took about 70 px of every screen,
and the content, the footer, the install banner, the ad consent notice and the invite toasts all
had to be kept above it.

The owner asked for a hamburger menu on phones with every category, as on desktop.

## Decision
- **Phones (below 640 px):** a menu button (☰) at the left of the top bar opens the side menu as
  a drawer from the left: a modal `<dialog>` over a dimmed backdrop. It holds exactly the
  desktop menu (Home, New, Recently played, Favorites, the categories, Multiplayer and "Install
  the app"), rendered by the same `NavMenu` component, so the menus cannot drift apart. The
  bottom tab bar is removed, together with the space every page reserved for it.
- **Tablets (640–1023 px):** the icon rail stays (now 72 px) and gets a toggle at its top that
  expands it to icons and text. The expanded rail pushes the content over instead of covering
  it, and the choice is remembered in `localStorage` (`ayvago-rail`), applied before the first
  paint by an inline head script.
- **Desktop (1024 px and wider):** unchanged.
- The breakpoints stay where the side menu already changed (640 and 1024 px), so the phone search
  icon, the footer stacking and the other phone rules keep one boundary.

## Consequences
- Reaching Home, New, Recent or Favorites on a phone takes two taps instead of one; every category
  is two taps away instead of a scroll through the home shelves. The logo still leads home in one
  tap, and the search icon stays in the top bar.
- Fixed elements at the bottom of the screen (install banner, ad consent notice, invite toasts)
  now sit 16 px above the bottom edge plus the safe area, as on larger screens.
- "Install the app" on phones lives in the drawer, like in the desktop menu; the extra link at
  the end of every page on phones is gone. The install banner still offers the app on the first
  visit.
- The top bar on phones has one more button, so the lockup is smaller (26 px tall) and shrinks
  further, down to 64 px wide, when the account menu or an invite bell needs the room.
- While the drawer is open the rest of the page, a running game's iframe included, is inert.
  Nothing listens for gestures or keys while it is closed, so it never takes input from a game.

## Amendment: desktop icon rail (slice 5.38)
*2026-12-03.* The owner asked for the desktop category menu to collapse to icons and open when the
pointer is on it, as large game portals do, so the page and a game's stage get the width.

- **Desktop (1024 px and wider)** now rests as a 76 px icon rail. Pointing at it (after a 120 ms
  pause, fine pointers only) or moving keyboard focus into it opens the full menu **over** the page,
  without moving it; leaving closes it. Opening on hover over the page, rather than pushing it,
  keeps a running game and the page still while the player reaches for the menu.
- The toggle that expands the tablet rail now also exists on desktops, where it **pins** the full
  menu open and pushes the page, for players who want the old layout. It shares the remembered
  `ayvago-rail` choice, so a player who pinned it keeps it pinned.
- Tablets and phones keep this ADR's rail and drawer. Tablets do not open on hover: touch has no
  hover, and their tips already name the icons.
- The game player is capped at a 16:9 stage of the screen's height and centred, so the wider column
  makes the stage bigger without letterboxing the game on very wide screens.

## Amendment: one menu look (slice 5.39)
*2026-12-03.* The owner asked for the mobile menu to follow the desktop rail. Offered a fixed icon
rail on phones or the drawer with the desktop look, the owner chose the drawer, since a rail would
take about 15% of a phone's width from the games.

- **Phones** keep the drawer; its items use the rail's style (44 px rows, the accent bar at the
  current page).
- **Tablets** use the desktop's 76 px rail, and the toggle now opens the menu **over** the page
  instead of pushing it, closing on a tap outside, a chosen page, Esc or a change of screen shape.
  It is not remembered: on a tablet the menu is something you open, use and leave, as the drawer
  is on a phone. Pinning (remembered, pushing the page) stays a desktop choice.

