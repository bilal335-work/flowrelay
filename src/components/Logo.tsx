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
      <rect x="3.5" y="4" width="4" height="4" rx="0.5" fill="#e8eae4" />
      <path
        d="M5.5 8V19.5"
        stroke="#e8eae4"
        strokeWidth="2.5"
        strokeLinecap="square"
      />
      <path
        d="M5.5 12.5H13.5L18 17.5"
        stroke="#e8eae4"
        strokeWidth="2.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <rect x="16.5" y="16" width="4" height="4" rx="0.5" fill="#e8eae4" />
      <path
        d="M10 6H19.5"
        stroke="#b7e04a"
        strokeWidth="2.5"
        strokeLinecap="square"
      />
      <path
        d="M16 2.75L19.75 6L16 9.25"
        stroke="#b7e04a"
        strokeWidth="2.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}
