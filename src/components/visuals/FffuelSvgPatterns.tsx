import React, { useId } from 'react';

export const ArchitecturalGridPattern: React.FC<{
  className?: string;
  tone?: 'dark' | 'light';
}> = ({ className = '', tone = 'dark' }) => {
  const patternId = useId().replace(/:/g, '');
  const stroke = tone === 'dark' ? 'rgba(250, 249, 246, 0.055)' : 'rgba(11, 25, 44, 0.055)';
  const dot = tone === 'dark' ? 'rgba(253, 186, 116, 0.16)' : 'rgba(217, 93, 22, 0.14)';

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      width="100%"
      height="100%"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern
          id={`tp-grid-${patternId}`}
          width="48"
          height="48"
          patternUnits="userSpaceOnUse"
        >
          <path d="M 48 0 L 0 0 0 48" fill="none" stroke={stroke} strokeWidth="1" />
          <circle cx="48" cy="48" r="1.25" fill={dot} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#tp-grid-${patternId})`} />
    </svg>
  );
};

export const TopographicDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1280 56"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`w-full h-10 pointer-events-none select-none ${className}`}
    preserveAspectRatio="none"
  >
    <path
      d="M0 32 C 210 10, 420 52, 640 28 C 860 4, 1070 46, 1280 22"
      stroke="rgba(11, 25, 44, 0.08)"
      strokeWidth="1"
    />
    <path
      d="M0 44 C 240 24, 480 54, 720 34 C 960 14, 1120 42, 1280 32"
      stroke="rgba(217, 93, 22, 0.12)"
      strokeWidth="1"
      strokeDasharray="4 6"
    />
  </svg>
);

export const BlueprintCornerAccent: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    width="40"
    height="40"
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`pointer-events-none select-none ${className}`}
  >
    <path d="M1 16V1H16" stroke="rgba(217, 93, 22, 0.45)" strokeWidth="1.25" />
    <circle cx="1" cy="1" r="1.5" fill="rgba(217, 93, 22, 0.65)" />
  </svg>
);
