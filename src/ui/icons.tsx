import type { ReactElement, SVGProps } from 'react';
import type { ToolId } from '../farming/farming';

/** Original line icons drawn for this game. */

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: IconProps & { children: ReactElement | ReactElement[] }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const AutoIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M11 3.5l1.6 4.4 4.4 1.6-4.4 1.6L11 15.5l-1.6-4.4L5 9.5l4.4-1.6z" />
    <path d="M18 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
  </Svg>
);

export const HoeIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M4 20L15.5 8.5" />
    <path d="M13 4.5c2.2-.6 4.6.3 6.5 2.5l-3.2 3.2" />
  </Svg>
);

export const SeedIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M12 20.5v-8" />
    <path d="M12 12.5c0-3.6 2.3-5.8 6.5-5.8 0 3.6-2.3 5.8-6.5 5.8z" />
    <path d="M12 14.5c0-2.8-1.9-4.5-5.2-4.5 0 2.8 1.9 4.5 5.2 4.5z" />
  </Svg>
);

export const CanIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M4.5 10.5h9.5v7.5a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2z" />
    <path d="M14 13l5.5-4.5" />
    <path d="M7 10.5V9a3 3 0 0 1 3-3h.5a3 3 0 0 1 3 3v1.5" />
    <path d="M20.5 12.5v.5M19 15v.5" />
  </Svg>
);

export const CompostIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M6.5 8h11l1 12h-13z" />
    <path d="M9 8l.8-3.5h4.4L15 8" />
    <path d="M12 17.5c0-2.2 1.3-3.6 3.6-3.6 0 2.2-1.3 3.6-3.6 3.6z" />
  </Svg>
);

export const BackpackIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M5.5 10a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5v9a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19z" />
    <path d="M9 5.5V4.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 4.5v1" />
    <path d="M9 13h6v4H9z" />
  </Svg>
);

/** v1.12: Settings, in the Menu: three sliders. */
export const SettingsIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
    <circle cx="15" cy="6" r="2" />
    <circle cx="9" cy="12" r="2" />
    <circle cx="17" cy="18" r="2" />
  </Svg>
);

/** v1.12: the Menu, which holds what used to be buttons along the top. */
export const MenuIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M4 7h16" />
    <path d="M4 12h16" />
    <path d="M4 17h16" />
  </Svg>
);

export const PauseIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M9 5.5v13M15 5.5v13" />
  </Svg>
);

export const CloseIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);

export const DropIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M12 3.5c3.2 4 5 6.9 5 9.3a5 5 0 0 1-10 0c0-2.4 1.8-5.3 5-9.3z" />
  </Svg>
);

export const RotateIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <rect x="7" y="3" width="10" height="18" rx="2" />
    <path d="M3 13a9 9 0 0 0 6 7.5M21 11a9 9 0 0 0-6-7.5" />
  </Svg>
);

export const HandIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11" />
    <path d="M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5" />
    <path d="M14 10.5V6.5a1.5 1.5 0 0 1 3 0v6.5a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3.8 15a1.6 1.6 0 0 1 2.4-2.1L8 14.5" />
  </Svg>
);

export function ToolIcon({ tool, size }: { tool: ToolId | null; size?: number }): ReactElement {
  const props = size ? { size } : {};
  switch (tool) {
    case 'hoe':
      return <HoeIcon {...props} />;
    case 'seeds':
      return <SeedIcon {...props} />;
    case 'can':
      return <CanIcon {...props} />;
    case 'fertilizer':
      return <CompostIcon {...props} />;
    case 'axe':
      return <AxeIcon {...props} />;
    case 'sickle':
      return <SickleIcon {...props} />;
    case 'auto':
    case null:
      return <HandIcon {...props} />;
  }
}

/** A kepeng: the square-holed coin long used in Bali. */
export const CoinIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" fill="#f2b531" stroke="#8a5a12" />
    <rect x="9.6" y="9.6" width="4.8" height="4.8" rx="0.6" fill="#fff7e3" stroke="#8a5a12" />
  </Svg>
);

export const JournalIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M5.5 4.5h10a3 3 0 0 1 3 3v12h-10a3 3 0 0 1-3-3z" />
    <path d="M5.5 16.5a3 3 0 0 1 3-3h10" />
    <path d="M9 8h6" />
  </Svg>
);

/** The Guide (v1.8): a question mark in a circle. */
export const GuideIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6" />
    <path d="M12 16.9v.1" />
  </Svg>
);

/** A tip (v1.8): a small lamp. */
export const TipIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M9 17.5h6" />
    <path d="M10 20.5h4" />
    <path d="M12 3.5a5.5 5.5 0 0 0-3.3 9.9c.6.5 1 1.2 1 2v.1h4.6v-.1c0-.8.4-1.5 1-2A5.5 5.5 0 0 0 12 3.5z" />
  </Svg>
);

export const HammerIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M14.5 6.5l3 3-9.5 9.5a2.1 2.1 0 0 1-3-3z" />
    <path d="M12.5 4.5l2-1.5 6 6-1.5 2z" />
  </Svg>
);

export const SunIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Svg>
);

export const MoonIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
  </Svg>
);

export const CloudIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M7 18.5h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.4 1.6A3.3 3.3 0 0 0 7 18.5z" />
  </Svg>
);

export const RainIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M7 15h10a3.6 3.6 0 0 0 .5-7.2 5.4 5.4 0 0 0-10.3 1.4A3 3 0 0 0 7 15z" />
    <path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5" />
  </Svg>
);

/** The rainy season (v1.4): an umbrella in the rain. */
export const RainySeasonIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M3.5 12a8.5 8.5 0 0 1 17 0z" />
    <path d="M12 12v6.5a2 2 0 0 1-4 0" />
    <path d="M6 3.5l-.8 1.8M18.8 3.5l-.8 1.8" />
  </Svg>
);

/** The dry season (v1.4): a low sun over cracked ground. */
export const DrySeasonIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M7.5 13a4.5 4.5 0 0 1 9 0" />
    <path d="M12 4.5v2M5 7.5l1.4 1.4M19 7.5l-1.4 1.4" />
    <path d="M3 16.5h18M7 16.5l1.5 2.5-1 2M14 16.5l-1 2 1.8 2.5" />
  </Svg>
);

export const RotateArrowIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
    <path d="M19.5 4v4h-4" />
  </Svg>
);

export const AxeIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M14.5 9.5L5 19" />
    <path d="M13 4.5c3 0 6 2.2 6.5 6l-3 .8c-.5-1.8-1.8-3.2-3.8-3.8z" />
  </Svg>
);

export const SickleIcon = (p: IconProps): ReactElement => (
  <Svg {...p}>
    <path d="M6 19l3.5-3.5" />
    <path d="M9.5 15.5c-1.5-4 1-9.5 6.5-10.5 2 1.5 2.5 4 1.5 6-1.2-2.4-4.3-3-6.5-.5" />
  </Svg>
);
