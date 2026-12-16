interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 18, className }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect x="3.5" y="4" width="4" height="4" rx="0.5" fill="#E9ECF2" />
      <path
        d="M5.5 8V19.5"
        stroke="#E9ECF2"
        strokeWidth="2.4"
        strokeLinecap="square"
      />
      <path
        d="M5.5 13H13.5L18 17.5"
        stroke="#E9ECF2"
        strokeWidth="2.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <rect x="16.5" y="16" width="4" height="4" rx="0.5" fill="#E9ECF2" />
      <path
        d="M10.5 6H19.25"
        stroke="#FF5A36"
        strokeWidth="2.4"
        strokeLinecap="square"
      />
      <path
        d="M16 2.75L19.75 6L16 9.25"
        stroke="#FF5A36"
        strokeWidth="2.4"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}
