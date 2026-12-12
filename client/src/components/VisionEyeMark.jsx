import React from 'react';

export default function VisionEyeMark({ size = 44 }) {
  const height = Math.round((size * 40) / 64);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 64 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M16 7C25 2 39 2 48 7"
        stroke="#60A5FA"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M4 20C13 9 23 5 32 5C41 5 51 9 60 20C51 31 41 35 32 35C23 35 13 31 4 20Z"
        fill="#FFFFFF"
      />
      <circle cx="32" cy="20" r="10.5" fill="#2563EB" />
      <circle cx="32" cy="20" r="5" fill="#0B1F3A" />
      <circle cx="36" cy="16" r="2.2" fill="#FFFFFF" />
      <path
        d="M18 33C28 38 42 36 52 28"
        stroke="#60A5FA"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
