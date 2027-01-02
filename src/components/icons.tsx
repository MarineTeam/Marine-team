/**
 * One stroked icon set, shared by the sidebar, the app bar, the tab strip and
 * the profile rows.
 *
 * They live together because the chrome only reads as one app if the icons
 * agree: same 24-unit box, same 1.75 stroke, same round caps. Each takes only
 * a className so callers size and colour them with utilities
 * (`h-6 w-6 text-accent`) rather than baking either in here.
 */

type IconProps = { className?: string };

function Icon({ className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function HomeIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 9.5V19a1 1 0 0 0 1 1H9a1 1 0 0 0 1-1v-4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v4a1 1 0 0 0 1 1h2.5a1 1 0 0 0 1-1V9.5" />
    </Icon>
  );
}

export function SearchIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.9-3.9" />
    </Icon>
  );
}

export function ClockIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

export function StarIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 4.5l2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.5-4.8 2.5.9-5.4-3.9-3.8 5.4-.8L12 4.5z" />
    </Icon>
  );
}

export function PersonIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c0-3.3 3.1-6 7-6s7 2.7 7 6" />
    </Icon>
  );
}

export function SparkleIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M11 4l1.2 3.8L16 9l-3.8 1.2L11 14l-1.2-3.8L6 9l3.8-1.2L11 4z" />
      <path d="M17.5 14.5l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1z" />
    </Icon>
  );
}

export function BellIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M18 8.5a6 6 0 1 0-12 0c0 6-2.5 8-2.5 8h17s-2.5-2-2.5-8" />
      <path d="M13.7 20.5a2 2 0 0 1-3.4 0" />
    </Icon>
  );
}

export function FolderIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3.5 7.5a2 2 0 0 1 2-2h3.2a2 2 0 0 1 1.5.7l1 1.3h7.3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </Icon>
  );
}

export function PlaylistIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 7h11M4 12h11M4 17h7" />
      <path d="m17 12.5 4 2.5-4 2.5z" />
    </Icon>
  );
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="3.5" y="5.5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" />
    </Icon>
  );
}

export function TicketIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3.5 8.5V6.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1v2a2.5 2.5 0 0 0 0 7v2a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-2a2.5 2.5 0 0 0 0-7z" />
      <path d="M14 5.5v13" />
    </Icon>
  );
}

export function QrIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="3.5" y="3.5" width="6" height="6" rx="1" />
      <rect x="14.5" y="3.5" width="6" height="6" rx="1" />
      <rect x="3.5" y="14.5" width="6" height="6" rx="1" />
      <path d="M14.5 14.5h2.5v2.5M20.5 14.5v0M14.5 20.5h6v-3M17 17h0" />
    </Icon>
  );
}

export function CardIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d="M7.5 10h5M7.5 14h9" />
    </Icon>
  );
}

export function ClipboardIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="5" y="4.5" width="14" height="16" rx="2" />
      <path d="M9 4.5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5" />
      <path d="M8.5 11l1.5 1.5 3-3M8.5 16.5h7" />
    </Icon>
  );
}

export function BallotIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 13.5h16v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M8 13.5V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v8.5" />
      <path d="M10 8.5l1.5 1.5 2.5-2.5M8.5 17h7" />
    </Icon>
  );
}

export function StepsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 19.5h4v-4h4v-4h4v-4h4" />
      <circle cx="18" cy="4.5" r="1.5" />
    </Icon>
  );
}

export function CarIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M5 16.5V12l1.8-4.2A1.5 1.5 0 0 1 8.2 7h7.6a1.5 1.5 0 0 1 1.4.8L19 12v4.5" />
      <path d="M4 16.5h16M5 12h14" />
      <circle cx="8" cy="17.5" r="1.5" />
      <circle cx="16" cy="17.5" r="1.5" />
    </Icon>
  );
}

export function HeartIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 20.5s-7.5-4.6-9.2-9.4C1.6 7.8 3.9 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.7 1.1-1.6 2.7-2.7 4.7-2.7 3.4 0 5.7 3.3 4.5 6.6-1.7 4.8-9.2 9.4-9.2 9.4z" />
    </Icon>
  );
}

/** A key: hiring the hall, and who holds the keys to it. */
export function KeyIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M14.5 3.5a6 6 0 0 0-5.7 7.9L3.5 16.7V20.5h3.8v-2.2h2.2v-2.2h2.2l1.2-1.2a6 6 0 1 0 1.6-11.4zM16.5 9a1.5 1.5 0 1 1 0-.01z" />
    </Icon>
  );
}

/** A tent: trips and weekends away. */
export function TentIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3.5 21 14 3M20.5 21 10 3M15.5 21 12 15l-3.5 6M2 21h20" />
    </Icon>
  );
}

/** A candle: baptisms, weddings and funerals all light one. */
export function CandleIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M9 21h6M10 21V10h4v11M12 10V8M12 8c-1.2-1-1.2-2.6 0-4.5 1.2 1.9 1.2 3.5 0 4.5z" />
    </Icon>
  );
}

export function FlagIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M5.5 21V4.5M5.5 4.5h11l-2.5 4 2.5 4h-11" />
    </Icon>
  );
}

export function CapIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M2.5 9.5L12 5l9.5 4.5L12 14z" />
      <path d="M6.5 11.5v4c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3v-4M21.5 9.5v5" />
    </Icon>
  );
}

export function HandsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 20.5c-3 0-5.5-2-6.5-4.5L4 12a1.5 1.5 0 0 1 2.6-1.4L8 12V5a1.5 1.5 0 0 1 3 0v5" />
      <path d="M12 20.5c3 0 5.5-2 6.5-4.5L20 12a1.5 1.5 0 0 0-2.6-1.4L16 12V5a1.5 1.5 0 0 0-3 0v5" />
    </Icon>
  );
}

export function PeopleIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="9" cy="8" r="3.25" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 5.5a3.25 3.25 0 0 1 0 6.5M17 14.5a6.5 6.5 0 0 1 4.5 5.5" />
    </Icon>
  );
}

export function TvIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <rect x="2.5" y="4.5" width="19" height="13" rx="2" />
      <path d="M8 20.5h8" />
    </Icon>
  );
}

export function MessageIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4 3.5v-3.5h0a1.5 1.5 0 0 1-1.5-1.5z" />
      <path d="M8.5 9.5h7M8.5 12.5h4.5" />
    </Icon>
  );
}

export function NewsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3.5 6.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V18a1.5 1.5 0 0 0 1.5 1.5H5.5a2 2 0 0 1-2-2z" />
      <path d="M17.5 9h2a1 1 0 0 1 1 1v8a1.5 1.5 0 0 1-3 0" />
      <path d="M7 8.5h7M7 12h7M7 15.5h4" />
    </Icon>
  );
}

export function BookIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 3.5H20v17H6.5A2.5 2.5 0 0 1 4 18V6a2.5 2.5 0 0 1 2.5-2.5z" />
    </Icon>
  );
}

export function LiveIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="2.5" />
      <path d="M8.2 15.8a5.4 5.4 0 0 1 0-7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6" />
      <path d="M5.5 18.5a9.2 9.2 0 0 1 0-13M18.5 5.5a9.2 9.2 0 0 1 0 13" />
    </Icon>
  );
}

export function InboxIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M3.5 13.5h4l1.2 2.2h6.6l1.2-2.2h4" />
      <path d="M5.6 5.5h12.8l2.1 8v3.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V13.5z" />
    </Icon>
  );
}

export function DownloadIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 4v10" />
      <path d="m8 10.5 4 4 4-4" />
      <path d="M4.5 18.5h15" />
    </Icon>
  );
}

export function LinkIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M10 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.2 1.2" />
      <path d="M14 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1.2-1.2" />
    </Icon>
  );
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-2.8-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3.2a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 2.7-1.1V3.2a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 2.8 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.3a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1z" />
    </Icon>
  );
}

export function ChevronRightIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
    </Icon>
  );
}

export function ShieldIcon({ className }: IconProps) {
  return (
    <Icon className={className}>
      <path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6z" />
    </Icon>
  );
}
