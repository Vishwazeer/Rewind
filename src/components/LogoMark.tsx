interface LogoMarkProps {
  size?: number;
  className?: string;
  title?: string;
}

/**
 * Rewind's mark: a counter-clockwise arc that comes to rest on a solid point,
 * the last clean snapshot. The faint tail is the time being rolled back.
 */
export function LogoMark({ size = 24, className, title }: LogoMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d="M18.13 6.86 A8 8 0 0 0 14.74 4.48" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2.2" strokeLinecap="round" />
      <path className="arc" d="M12 4 A8 8 0 1 0 18.13 17.14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" pathLength={60} />
      <circle cx="18.13" cy="17.14" r="2.6" fill="currentColor" />
    </svg>
  );
}
