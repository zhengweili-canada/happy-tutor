/** The Happy Tutor sun mascot. */
export function Sun({ className = "h-8 w-8", bob = false }: { className?: string; bob?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={`${className} ${bob ? "animate-bob" : ""}`} aria-hidden>
      <g stroke="#f59e0b" strokeWidth="4" strokeLinecap="round">
        <line x1="32" y1="3" x2="32" y2="10" />
        <line x1="32" y1="54" x2="32" y2="61" />
        <line x1="3" y1="32" x2="10" y2="32" />
        <line x1="54" y1="32" x2="61" y2="32" />
        <line x1="11.5" y1="11.5" x2="16.5" y2="16.5" />
        <line x1="47.5" y1="47.5" x2="52.5" y2="52.5" />
        <line x1="11.5" y1="52.5" x2="16.5" y2="47.5" />
        <line x1="47.5" y1="16.5" x2="52.5" y2="11.5" />
      </g>
      <circle cx="32" cy="32" r="18" fill="#ffcb47" />
      <circle cx="25.5" cy="29" r="2.6" fill="#2b2a33" />
      <circle cx="38.5" cy="29" r="2.6" fill="#2b2a33" />
      <path
        d="M24 36.5c2.2 3.6 5 5.2 8 5.2s5.8-1.6 8-5.2"
        fill="none"
        stroke="#2b2a33"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="21.5" cy="35.5" r="2.4" fill="#ff9f7a" opacity=".7" />
      <circle cx="42.5" cy="35.5" r="2.4" fill="#ff9f7a" opacity=".7" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-extrabold tracking-tight ${className}`}>
      <Sun className="h-8 w-8" />
      <span>
        Happy <span className="text-sun-600">Tutor</span>
      </span>
    </span>
  );
}
