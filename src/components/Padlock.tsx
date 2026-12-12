export default function Padlock({ open = false, className = "" }: { open?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 72" aria-hidden="true" className={`${open ? "lock-open" : ""} ${className}`}>
      <path
        className="lock-shackle"
        d="M18 32V22a14 14 0 0 1 28 0v10"
        fill="none"
        stroke="#ffd38a"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <rect x="8" y="30" width="48" height="38" rx="8" fill="#ad4d36" stroke="#57261a" strokeWidth="2" />
      <circle cx="32" cy="46" r="5" fill="#2a1d17" />
      <rect x="30" y="48" width="4" height="10" rx="2" fill="#2a1d17" />
    </svg>
  );
}
