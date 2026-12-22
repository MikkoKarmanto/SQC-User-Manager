import { useId } from "react";

interface AppLogoProps {
  className?: string;
}

export default function AppLogo({ className = "h-8 w-8" }: AppLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `sqc-bg-${uid}`;
  const sheenId = `sqc-sheen-${uid}`;

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="12" y1="8" x2="108" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3588f7" />
          <stop offset="100%" stopColor="#1452bd" />
        </linearGradient>
        <linearGradient id={sheenId} x1="60" y1="6" x2="60" y2="72" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Rounded app tile */}
      <rect x="6" y="6" width="108" height="108" rx="26" fill={`url(#${bgId})`} />
      <rect x="6" y="6" width="108" height="108" rx="26" fill={`url(#${sheenId})`} />
      <rect x="7" y="7" width="106" height="106" rx="25" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="2" />

      {/* Subtle cloud backdrop */}
      <path
        d="M36 52H85C91.6 52 97 46.8 97 40.5C97 34.6 92.3 29.8 86.4 29.1C84.2 21.6 77.2 16 68.8 16C59.8 16 52.3 22.4 50.8 30.8C49.4 30.3 47.9 30 46.3 30C38.4 30 32 36.2 32 43.8C32 48.3 33.8 52 36 52Z"
        fill="#ffffff"
        fillOpacity="0.18"
      />

      {/* Primary user silhouette */}
      <circle cx="46" cy="51" r="12" fill="#ffffff" />
      <path
        d="M24 89C24 75.5 33.2 67 46 67C58.8 67 68 75.5 68 89C68 91.2 66.2 93 64 93H28C25.8 93 24 91.2 24 89Z"
        fill="#ffffff"
      />

      {/* Access card / credential badge */}
      <rect x="62" y="62" width="38" height="27" rx="6" fill="#ffffff" fillOpacity="0.96" />
      <rect x="62" y="62" width="38" height="27" rx="6" stroke="#185ac9" strokeWidth="2.5" />
      <rect x="68" y="69" width="9" height="7" rx="2" fill="#2575e8" />
      <rect x="81" y="70" width="12" height="3" rx="1.5" fill="#185ac9" fillOpacity="0.7" />
      <rect x="81" y="76" width="9" height="3" rx="1.5" fill="#185ac9" fillOpacity="0.45" />
      <rect x="68" y="81" width="25" height="2.5" rx="1.25" fill="#185ac9" fillOpacity="0.25" />
    </svg>
  );
}
