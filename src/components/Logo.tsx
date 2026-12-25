"use client";

import { useId } from "react";

interface LogoProps {
  size?: number;
  className?: string;
}

export function Logo({ size = 24, className }: LogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `fr-bg-${uid}`;
  const sheenId = `fr-sheen-${uid}`;
  const pulseId = `fr-pulse-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={bgId} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="52%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={sheenId} x1="16" y1="0" x2="16" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={pulseId} x1="18.5" y1="19" x2="24.5" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
      </defs>

      {/* Luminous cobalt squircle badge */}
      <rect width="32" height="32" rx="9" fill={`url(#${bgId})`} />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="8.25" fill={`url(#${sheenId})`} stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="1.2" />

      {/* Top outgoing relay ribbon */}
      <path
        d="M8.5 10.2C8.5 9.1 9.4 8.2 10.5 8.2H22.1C23.4 8.2 24.1 9.7 23.2 10.7L20.6 13.6C20.2 14.05 19.65 14.3 19.05 14.3H10.5C9.4 14.3 8.5 13.4 8.5 12.3V10.2Z"
        fill="#FFFFFF"
      />

      {/* Secondary retry relay ribbon */}
      <path
        d="M8.5 17.6C8.5 16.6 9.3 15.8 10.3 15.8H18.1C19.3 15.8 19.95 17.2 19.15 18.1L16.95 20.6C16.6 21 16.1 21.2 15.55 21.2H10.3C9.3 21.2 8.5 20.4 8.5 19.4V17.6Z"
        fill="#FFFFFF"
        fillOpacity="0.92"
      />

      {/* Left F-spine anchor pill */}
      <rect x="8.5" y="22.8" width="4.8" height="3.1" rx="1.55" fill="#FFFFFF" fillOpacity="0.72" />

      {/* Verified delivery signal node */}
      <circle cx="21.5" cy="21.9" r="2.85" fill={`url(#${pulseId})`} />
    </svg>
  );
}
