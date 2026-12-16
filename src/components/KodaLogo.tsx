export function KodaLogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Squircle outer frame */}
      <path
        d="M32 6C49.5 6 58 14.5 58 32C58 49.5 49.5 58 32 58C14.5 58 6 49.5 6 32C6 14.5 14.5 6 32 6Z"
        stroke="#0D9488"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Left chevron < */}
      <path
        d="M23 23.5L15 32L23 40.5"
        stroke="#0D9488"
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Vertical K spine */}
      <path
        d="M29.5 22V42"
        stroke="#0D9488"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {/* Diagonal K branches from middle node */}
      <path
        d="M42.5 20.5L29.5 32L42.5 43.5"
        stroke="#0D9488"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Circuit nodes */}
      <circle cx="29.5" cy="19.5" r="3" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.8" />
      <circle cx="29.5" cy="32" r="3" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.8" />
      <circle cx="29.5" cy="44.5" r="3" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.8" />
      <circle cx="44" cy="19.5" r="3.2" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.8" />
      <circle cx="44" cy="44.5" r="3.2" fill="#FFFFFF" stroke="#0D9488" strokeWidth="2.8" />
    </svg>
  );
}
