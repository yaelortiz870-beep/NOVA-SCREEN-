interface NovaLogoProps {
  size?: number;
  className?: string;
}

export function NovaLogo({ size = 28, className = '' }: NovaLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="novaLogoGrad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22FF88" />
          <stop offset="100%" stopColor="#00D4C8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#0B1116" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="13.5" stroke="url(#novaLogoGrad)" strokeOpacity="0.35" strokeWidth="1.5" />
      <path d="M16 24V18.5C16 17.1193 17.1193 16 18.5 16H24" stroke="url(#novaLogoGrad)" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M40 16H45.5C46.8807 16 48 17.1193 48 18.5V24" stroke="url(#novaLogoGrad)" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M48 40V45.5C48 46.8807 46.8807 48 45.5 48H40" stroke="url(#novaLogoGrad)" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M24 48H18.5C17.1193 48 16 46.8807 16 45.5V40" stroke="url(#novaLogoGrad)" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="32" cy="32" r="10.5" stroke="#FFFFFF" strokeWidth="2.5" strokeOpacity="0.95" />
      <circle cx="32" cy="32" r="5.2" fill="url(#novaLogoGrad)" />
    </svg>
  );
}
