// The one deliberate visual flourish used across the app: a single
// heartbeat line that draws itself in once on page load. Used sparingly —
// one per page, never animated on scroll or hover.
export default function PulseDivider({ className = '' }) {
  return (
    <svg viewBox="0 0 400 40" className={`h-8 w-full max-w-xs ${className}`} fill="none" aria-hidden="true">
      <path
        className="pulse-draw"
        d="M0 20 H120 L140 6 L160 34 L180 20 H220 L235 4 L250 36 L262 20 H400"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
