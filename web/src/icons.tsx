import type { ReactNode, SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function Svg({ size = 18, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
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

export function BrandIcon({ size = 30, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" focusable="false" {...rest}>
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path
        d="M10 8.5h9.2L23 12.3V23.5a1 1 0 0 1-1 1H10a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1Z"
        stroke="#fff"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M12.5 15.2h7M12.5 18.4h7M12.5 21.4h4.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function SearchIcon({ size = 18, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </Svg>
  );
}

export function CloseIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

export function RefreshIcon({ size = 17, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M20 11a8 8 0 0 0-14.6-4.4L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.6 4.4L20 16" />
      <path d="M20 20v-4h-4" />
    </Svg>
  );
}

export function SettingsIcon({ size = 17, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08A1.7 1.7 0 0 0 10 4.09V4a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08c.14.56.6.98 1.17 1.11H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51.8Z" />
    </Svg>
  );
}

export function ChevronRightIcon({ size = 14, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="m9 6 6 6-6 6" />
    </Svg>
  );
}

export function AllNotesIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
    </Svg>
  );
}

export function FolderIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M3.5 7.2A1.7 1.7 0 0 1 5.2 5.5h3.2l1.6 1.9h8.8a1.7 1.7 0 0 1 1.7 1.7v7.2a1.7 1.7 0 0 1-1.7 1.7H5.2a1.7 1.7 0 0 1-1.7-1.7V7.2Z" />
    </Svg>
  );
}

export function FolderOpenIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M3.5 8V6.7a1.7 1.7 0 0 1 1.7-1.7h3.2l1.6 1.9h7.3a1.7 1.7 0 0 1 1.7 1.7V10" />
      <path d="M3.5 9.4h17l-1.6 7.4a1.6 1.6 0 0 1-1.56 1.2H5.7a1.6 1.6 0 0 1-1.56-1.2L3.5 9.4Z" />
    </Svg>
  );
}

export function NoteIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M6.5 3.5h7.2l4.3 4.3v11.7a1 1 0 0 1-1 1h-10.5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
      <path d="M13.5 3.7V8h4.2" />
      <path d="M9 12.4h6M9 15.6h6M9 18.6h3.6" />
    </Svg>
  );
}

export function WarningIcon({ size = 15, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M10.3 4.4 2.9 17.2a1.9 1.9 0 0 0 1.65 2.8h14.9a1.9 1.9 0 0 0 1.65-2.8L13.7 4.4a1.9 1.9 0 0 0-3.4 0Z" />
      <path d="M12 9v4.4" />
      <path d="M12 16.7h.01" />
    </Svg>
  );
}

export function AlertCircleIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.8v5" />
      <path d="M12 16.2h.01" />
    </Svg>
  );
}

export function InfoIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11v5.2" />
      <path d="M12 7.8h.01" />
    </Svg>
  );
}

export function CheckCircleIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="m8.2 12.2 2.5 2.5 5-5.3" />
    </Svg>
  );
}

export function KeyIcon({ size = 18, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 8.5-8.5" />
      <path d="m16.2 6.8 2.6 2.6" />
      <path d="m13.6 9.4 2.2 2.2" />
    </Svg>
  );
}

export function ImageIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" />
      <circle cx="8.6" cy="9.4" r="1.5" />
      <path d="m4.2 17.4 4.7-4.2 3.4 3 2.5-2.2 4.8 4.1" />
    </Svg>
  );
}

export function TrashIcon({ size = 15, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M4 7h16" />
      <path d="M9.5 7V4.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7" />
      <path d="M6.3 7l.8 12.1a1.6 1.6 0 0 0 1.6 1.4h6.6a1.6 1.6 0 0 0 1.6-1.4L17.7 7" />
      <path d="M10.2 11v5.4M13.8 11v5.4" />
    </Svg>
  );
}

export function ClockIcon({ size = 15, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.4V12l3.1 1.9" />
    </Svg>
  );
}

export function ShieldIcon({ size = 16, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M12 3.2 5 6v5.4c0 4.3 2.9 7.5 7 9.4 4.1-1.9 7-5.1 7-9.4V6l-7-2.8Z" />
      <path d="m9 12.1 2.2 2.2 4-4.3" />
    </Svg>
  );
}

export function ReaderEmptyIcon({ size = 34, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M5 5.4A2.4 2.4 0 0 1 7.4 3h9.2A2.4 2.4 0 0 1 19 5.4v13.2A2.4 2.4 0 0 1 16.6 21H7.4A2.4 2.4 0 0 1 5 18.6V5.4Z" />
      <path d="M8.6 8h6.8M8.6 11.6h6.8M8.6 15.2h4" />
    </Svg>
  );
}

export function SearchEmptyIcon({ size = 34, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <circle cx="10.8" cy="10.8" r="6.6" />
      <path d="m19.6 19.6-4-4" />
      <path d="M8.4 10.8h4.8" />
    </Svg>
  );
}

export function EmptyFolderIcon({ size = 34, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M3.4 8V6.6A1.8 1.8 0 0 1 5.2 4.8h3.5l1.7 2h8.4a1.8 1.8 0 0 1 1.8 1.8V10" />
      <path d="M3.4 9.5h17.2l-1.7 7.6a1.7 1.7 0 0 1-1.66 1.3H6.76a1.7 1.7 0 0 1-1.66-1.3L3.4 9.5Z" />
      <path d="M9.6 13.5h4.8" />
    </Svg>
  );
}

export function EmptyDocIcon({ size = 34, ...rest }: IconProps) {
  return (
    <Svg size={size} {...rest}>
      <path d="M6.4 3.6h7.3l4.3 4.3v12.5a1 1 0 0 1-1 1H6.4a1 1 0 0 1-1-1V4.6a1 1 0 0 1 1-1Z" />
      <path d="M13.6 3.8V8h4.2" />
      <path d="M9 13.4h6" />
    </Svg>
  );
}

/** 整屏状态卡片上使用的图标底座。 */
export function StateIcon({ tone, children }: { tone: 'accent' | 'warn' | 'danger' | 'muted'; children: ReactNode }) {
  return <div className={`state-icon state-icon-${tone}`}>{children}</div>;
}
